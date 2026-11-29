import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, ClipboardList, FileText, Lock, MicOff } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AccordionCard,
  AppText,
  Badge,
  Button,
  Card,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  Input,
  NoticeBanner,
  SectionHeader,
} from '@/components/ds';
import ExtractionDraftCard from '@/components/screens/logbook/ExtractionDraftCard';
import HandoverAudioHeroCard from '@/components/screens/logbook/HandoverAudioHeroCard';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { AudioUrlType, HandoverAudio } from '@/database/models/HandoverAudio';
import type { HandoverExtraction } from '@/database/models/HandoverExtraction';
import type { User } from '@/database/models/User';
import {
  confirmExtraction,
  dismissExtraction,
  observeExtractionsForHandover,
  recoverDuplicateExtraction,
  updateExtractionPayload,
} from '@/database/repositories/handoverExtractions';
import {
  formatHandoverRecordedAt,
  getHandoverProcessingStatusMeta,
  sortExtractionsForDisplay,
} from '@/domain/handoverExtraction';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';

type SummarySaveState = 'idle' | 'saving' | 'saved';

function formatUserDisplayName(record: User | null | undefined): string | null {
  if (!record) {
    return null;
  }
  const full = `${record.firstName ?? ''} ${record.lastName ?? ''}`.trim();
  return full || null;
}

export default function HandoverDetailScreen() {
  const { t } = useTranslation(['logbook', 'common', 'errors']);
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const { user } = useAuth();
  const { canCoordinate, canCaregive } = useCurrentElderlyPermissions();

  const isDualRole = canCoordinate && canCaregive;

  const [audioState, setAudioState] = useState<{
    id: string | null;
    record: HandoverAudio | null;
    revision: number;
  }>({ id: null, record: null, revision: 0 });
  const [extractionsState, setExtractionsState] = useState<{
    id: string | null;
    rows: HandoverExtraction[];
    revision: number;
  }>({ id: null, rows: [], revision: 0 });
  const [authorState, setAuthorState] = useState<{
    caregiverId: string | null;
    name: string | null;
  }>({ caregiverId: null, name: null });
  const [summaryDraft, setSummaryDraft] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<{
    id: string | null;
    state: SummarySaveState;
  }>({ id: null, state: 'idle' });
  const [busyId, setBusyId] = useState<string | null>(null);

  const audio = id && audioState.id === id ? audioState.record : null;
  const extractions = useMemo(
    () => (id && extractionsState.id === id ? extractionsState.rows : []),
    [id, extractionsState.id, extractionsState.rows],
  );
  const loading = Boolean(id) && audioState.id !== id;
  const summarySaveState: SummarySaveState =
    id && saveFeedback.id === id ? saveFeedback.state : 'idle';

  const audioRef = useRef<HandoverAudio | null>(null);
  const summaryDraftRef = useRef('');
  const summaryDirtyRef = useRef(false);
  const canReviewRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    audioRef.current = audio;
  }, [audio, audioState.revision]);

  useEffect(() => {
    summaryDraftRef.current = summaryDraft;
  }, [summaryDraft]);

  const canReview = Boolean(user?.userId && audio?.caregiverId === user.userId);

  useEffect(() => {
    canReviewRef.current = canReview;
  }, [canReview]);

  const persistSummary = useCallback(async () => {
    const currentAudio = audioRef.current;
    if (!currentAudio || !canReviewRef.current || !summaryDirtyRef.current) return;

    const next = summaryDraftRef.current.trim() || null;
    const prev = currentAudio.summaryText ?? null;
    if (next === prev) {
      summaryDirtyRef.current = false;
      return;
    }

    const targetId = currentAudio.id;
    setSaveFeedback({ id: targetId, state: 'saving' });

    try {
      await writeLocal(async () => {
        await currentAudio.update((r) => {
          r.summaryText = next;
        });
      });
      summaryDirtyRef.current = false;
      setSaveFeedback({ id: targetId, state: 'saved' });
    } catch (err) {
      console.warn('[handover-detail] save summary failed', err);
      setSaveFeedback({ id: targetId, state: 'idle' });
      Alert.alert(t('detail.summarySaveFailed'));
    }
  }, [t]);

  useEffect(() => {
    if (!id) {
      return;
    }
    summaryDirtyRef.current = false;
    const query = database.get<HandoverAudio>('handover_audios').query(Q.where('id', id));
    const sub = query
      .observeWithColumns([
        'processing_status',
        'transcription_text',
        'summary_text',
        'audio_url',
        'local_audio_path',
        'url_type',
        'caregiver_id',
        'recorded_at',
      ])
      .subscribe({
        next: (rows) => {
          const row = rows[0] ?? null;
          setAudioState((prev) => ({
            id,
            record: row,
            revision: prev.revision + 1,
          }));
          if (row && !summaryDirtyRef.current) {
            setSummaryDraft(row.summaryText ?? '');
          }
        },
        error: () => {
          setAudioState((prev) => ({ id, record: null, revision: prev.revision + 1 }));
        },
      });
    return () => {
      sub.unsubscribe();
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      void persistSummary();
    };
  }, [id, persistSummary]);

  useEffect(() => {
    if (!id) return;
    const sub = observeExtractionsForHandover(id).subscribe({
      next: (rows) => {
        setExtractionsState((prev) => ({
          id,
          rows: [...rows],
          revision: prev.revision + 1,
        }));
      },
      error: (err) => console.warn('[handover-detail] extractions observe failed', err),
    });
    return () => sub.unsubscribe();
  }, [id]);

  const caregiverId = audio?.caregiverId ?? null;
  useEffect(() => {
    if (!caregiverId) {
      return;
    }
    const sub = database
      .get<User>('users')
      .query(Q.where('id', caregiverId))
      .observeWithColumns(['first_name', 'last_name'])
      .subscribe({
        next: (rows) => {
          setAuthorState({
            caregiverId,
            name: formatUserDisplayName(rows[0]),
          });
        },
        error: () => {
          setAuthorState({ caregiverId, name: null });
        },
      });
    return () => sub.unsubscribe();
  }, [caregiverId]);

  const onSummaryChange = useCallback((text: string) => {
    summaryDirtyRef.current = true;
    setSummaryDraft(text);
    setSaveFeedback((prev) => (prev.state === 'idle' ? prev : { id: prev.id, state: 'idle' }));
  }, []);

  useEffect(() => {
    if (!canReview || !summaryDirtyRef.current) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void persistSummary();
    }, 700);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [summaryDraft, canReview, persistSummary]);

  const orderedExtractions = useMemo(() => {
    void extractionsState.revision;
    return sortExtractionsForDisplay(extractions);
  }, [extractions, extractionsState.revision]);

  const pendingCount = useMemo(() => {
    void extractionsState.revision;
    return extractions.filter((e) => e.status === 'PENDING_REVIEW').length;
  }, [extractions, extractionsState.revision]);

  const runAction = useCallback(
    async (extractionId: string, action: () => Promise<void>) => {
      setBusyId(extractionId);
      try {
        await action();
      } catch (err) {
        console.warn('[handover-detail] action failed', err);
        Alert.alert(
          t('detail.actionFailedTitle'),
          err instanceof Error ? err.message : t('detail.actionFailedBody'),
        );
      } finally {
        setBusyId(null);
      }
    },
    [t],
  );

  function goBack() {
    void persistSummary();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface px-6">
        <ActivityIndicator color={theme.brand.primary} />
        <Text className="font-sans text-[14px] text-ink-muted">{t('detail.loading')}</Text>
      </View>
    );
  }

  if (!id || !audio) {
    const notFoundIcon = (
      <MicOff size={iconSizes.md} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
    );

    return (
      <View className="flex-1 justify-center bg-surface px-5">
        <Card
          variant="outlined"
          className="w-full max-w-md items-center gap-3 self-center rounded-card p-6"
        >
          {isDualRole ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.full}
              className="items-center justify-center"
              style={{ width: 52, height: 52 }}
            >
              <View style={{ position: 'relative', zIndex: 1 }}>{notFoundIcon}</View>
            </DualRoleGradientSurface>
          ) : (
            <IconBadge size={52} tone="brand" icon={notFoundIcon} />
          )}
          <AppText variant="subtitle" tone="brandDark" className="text-center">
            {t('detail.notFoundTitle')}
          </AppText>
          <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
            {t('detail.notFoundBody')}
          </Text>
          <Button
            label={t('common:actions.back')}
            variant="brand"
            size="md"
            className="mt-1 self-center"
            onPress={goBack}
          />
        </Card>
      </View>
    );
  }

  const statusMeta = getHandoverProcessingStatusMeta(audio.processingStatus);
  const inferredUrlType: AudioUrlType =
    audio.urlType === 'LOCAL' || audio.urlType === 'REMOTE'
      ? audio.urlType
      : audio.audioUrl?.startsWith('file://')
        ? 'LOCAL'
        : 'REMOTE';

  const resolvedAuthorName =
    (authorState.caregiverId === audio.caregiverId ? authorState.name : null) ??
    (user?.userId && user.userId === audio.caregiverId
      ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || null
      : null) ??
    t('authorFallback.caregiver');

  const recordedLabel = formatHandoverRecordedAt(audio.recordedAt);
  const transcriptionText = audio.transcriptionText?.trim() ?? '';
  const readOnlySummaryText = summaryDraft.trim();

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerClassName="w-full max-w-3xl self-center gap-5 px-5 pt-3"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Cabecera y navegación atrás */}
        <View className="gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.back')}
            hitSlop={8}
            onPress={goBack}
            className="flex-row items-center gap-1.5 self-start rounded-pill py-1 pr-3 active:opacity-70"
          >
            <ArrowLeft size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="font-sans-semibold text-[14px] leading-[18px] text-brand-dark">
              {t('common:actions.back')}
            </Text>
          </Pressable>

          <View className="gap-2">
            <AppText variant="title" tone="brandDark" accessibilityRole="header">
              {t('detail.title')}
            </AppText>

            <View className="flex-row flex-wrap items-center gap-2">
              {statusMeta.tone === 'success' ? (
                <View
                  style={{ backgroundColor: palette.status.successSoft }}
                  className="self-start rounded-pill px-3 py-1"
                >
                  <Text
                    style={{ color: palette.status.success }}
                    className="font-sans-medium text-[12px]"
                  >
                    {statusMeta.label}
                  </Text>
                </View>
              ) : (
                <Badge label={statusMeta.label} tone={statusMeta.tone} />
              )}

              {pendingCount > 0 ? (
                <Badge
                  label={t('turnoverCard.pendingReview', { count: pendingCount })}
                  tone="warning"
                />
              ) : null}
            </View>
          </View>
        </View>

        {/* Tarjeta cabecera con reproductor inline + metadatos */}
        <HandoverAudioHeroCard
          key={audio.id}
          audioId={audio.id}
          audioUrl={audio.audioUrl}
          localAudioPath={audio.localAudioPath ?? null}
          urlType={inferredUrlType}
          authorName={resolvedAuthorName}
          recordedLabel={recordedLabel}
          dualRole={isDualRole}
        />

        {/* Aviso de solo lectura para usuarios distintos al autor */}
        {!canReview ? (
          <NoticeBanner
            message={t('detail.readOnlyNotice')}
            icon={
              <Lock
                size={iconSizes.sm}
                color={theme.neutral.ink}
                strokeWidth={iconStrokes.regular}
              />
            }
          />
        ) : null}

        {/* Resumen */}
        <View className="gap-2.5">
          <SectionHeader title={t('detail.summaryTitle')} />

          {canReview ? (
            <View className="gap-1.5">
              <Input
                value={summaryDraft}
                onChangeText={onSummaryChange}
                onEndEditing={() => void persistSummary()}
                multiline
                placeholder={t('detail.summaryPlaceholder')}
                accessibilityLabel={t('detail.summaryA11y')}
              />
              <View className="flex-row items-center gap-1.5 px-1">
                {summarySaveState === 'saved' ? (
                  <Check
                    size={13}
                    color={palette.status.success}
                    strokeWidth={iconStrokes.active}
                  />
                ) : null}
                <Text
                  style={
                    summarySaveState === 'saved' ? { color: palette.status.success } : undefined
                  }
                  className="font-sans text-[12px] leading-[16px] text-ink-muted"
                >
                  {summarySaveState === 'saving'
                    ? t('detail.summarySaving')
                    : summarySaveState === 'saved'
                      ? t('detail.summarySaved')
                      : t('detail.summaryAutoSave')}
                </Text>
              </View>
            </View>
          ) : (
            <Card variant="outlined" className="rounded-card">
              <Text
                className={
                  readOnlySummaryText
                    ? 'font-sans text-[14px] leading-[21px] text-ink'
                    : 'font-sans text-[14px] leading-[21px] text-ink-muted'
                }
              >
                {readOnlySummaryText || t('detail.noSummary')}
              </Text>
            </Card>
          )}
        </View>

        {/* Transcripción en acordeón colapsado por defecto */}
        <View className="gap-2.5">
          <SectionHeader title={t('detail.transcriptionTitle')} />
          <AccordionCard
            key={audio.id}
            title={t('detail.showTranscription')}
            defaultExpanded={false}
            dualRole={isDualRole}
            leading={
              <FileText size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            }
          >
            {transcriptionText ? (
              <Text selectable className="font-sans text-[14px] leading-[22px] text-ink">
                {transcriptionText}
              </Text>
            ) : statusMeta.isInProgress ? (
              <View className="flex-row items-center gap-2.5 py-1">
                <ActivityIndicator size="small" color={theme.brand.primary} />
                <Text className="flex-1 font-sans text-[13px] leading-[19px] text-ink-muted">
                  {statusMeta.transcriptionFallback}
                </Text>
              </View>
            ) : audio.processingStatus === 'ERROR' ? (
              <Text className="font-sans text-[13px] leading-[19px] text-red-700">
                {statusMeta.transcriptionFallback}
              </Text>
            ) : (
              <Text className="font-sans text-[13px] leading-[19px] text-ink-muted">
                {statusMeta.transcriptionFallback}
              </Text>
            )}
          </AccordionCard>
        </View>

        {/* Extracciones (Opción A: lista continua ordenada por tipo) */}
        <View className="gap-3">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <SectionHeader title={t('detail.extractionsTitle')} className="min-w-0 flex-1" />
            {orderedExtractions.length > 0 ? (
              <Badge
                label={t('detail.drafts', { count: orderedExtractions.length })}
                tone="brand"
              />
            ) : null}
          </View>

          {orderedExtractions.length === 0 ? (
            <Card variant="muted" className="items-center gap-2.5 rounded-card px-5 py-6">
              {statusMeta.isInProgress ? (
                <ActivityIndicator color={theme.brand.primary} />
              ) : (
                <IconBadge
                  size={44}
                  tone="neutral"
                  className="bg-surface"
                  icon={
                    <ClipboardList
                      size={20}
                      color={theme.neutral.muted}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                />
              )}
              <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
                {statusMeta.extractionsEmptyMessage}
              </Text>
            </Card>
          ) : (
            <View className="gap-3">
              {orderedExtractions.map((item) => (
                <ExtractionDraftCard
                  key={item.id}
                  extraction={item}
                  canReview={canReview}
                  busy={busyId === item.id}
                  onConfirm={() =>
                    void runAction(item.id, async () => {
                      if (!user?.userId) throw new Error(t('errors:generic.invalidSession'));
                      await confirmExtraction(item, user.userId);
                    })
                  }
                  onDismiss={() => void runAction(item.id, () => dismissExtraction(item))}
                  onRecover={() => void runAction(item.id, () => recoverDuplicateExtraction(item))}
                  onSavePayload={(payload) =>
                    void runAction(item.id, () => updateExtractionPayload(item, payload))
                  }
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
