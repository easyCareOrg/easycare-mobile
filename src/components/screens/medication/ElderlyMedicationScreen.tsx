import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Check, Clock, Info, Pill, RefreshCw, WifiOff, X } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  SuccessToast,
  type BadgeTone,
} from '@/components/ds';
import { ElderlyLinkingStatusPanel } from '@/components/ui/ElderlyLinkingStatusPanel';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { captureLocalWriteToken, type LocalWriteToken } from '@/database/localWrites';
import { DoseAlreadyRecordedError, recordDose } from '@/database/repositories/medicationLogs';
import { resolveElderlyLinkingStatus } from '@/domain/elderlyLinkingStatus';
import { elderlyDoseStatusLabel, isActionableElderlyDose } from '@/domain/elderlyMedication';
import { formatMadridTime } from '@/domain/madridTime';
import { formatDoseText } from '@/domain/medication';
import { useTodayDoses, type Dose } from '@/hooks/useTodayDoses';
import { runSyncSafe } from '@/services/syncService';
import {
  dismissDoseSyncNotice,
  getDoseSyncNotices,
  subscribeDoseSyncNotices,
} from '@/sync/doseSyncNotices';
import { useSyncStatus } from '@/sync/SyncProvider';
import { iconStrokes, palette, useRoleTheme } from '@/theme';
import { ElderlyDoseConfirmSheet } from './ElderlyDoseConfirmSheet';

type DoseSession = {
  scopeKey: string;
  dose: Dose;
  writeToken: LocalWriteToken;
  errorMessage: string | null;
};

function doseBadgeTone(status: Dose['status']): BadgeTone {
  switch (status) {
    case 'PENDING':
      return 'warning';
    case 'ADMINISTERED':
      return 'brand';
    default:
      return 'neutral';
  }
}

function DoseRow({ dose, onRegister }: { dose: Dose; onRegister: (dose: Dose) => void }) {
  const { t } = useTranslation('medication');
  const theme = useRoleTheme();
  const name = dose.medication?.name ?? t('elderly.medicationFallback');
  const doseText = formatDoseText(dose.prescription.doseAmount, dose.prescription.doseUnit);
  const scheduled = formatMadridTime(dose.scheduledTime);
  const label = elderlyDoseStatusLabel(dose.status);
  const actionable = isActionableElderlyDose(dose.status);
  const administeredAt = dose.log?.administeredAt
    ? formatMadridTime(dose.log.administeredAt.getTime())
    : null;

  return (
    <View
      accessibilityLabel={t('elderly.doseA11y', {
        name,
        dose: doseText,
        time: scheduled,
        status: label,
      })}
    >
      <Card variant="outlined" className="rounded-card p-4">
        <View className="flex-row gap-3.5">
          <IconBadge
            tone="brand"
            size={48}
            icon={<Pill color={theme.brand.dark} size={24} strokeWidth={iconStrokes.regular} />}
          />
          <View className="flex-1 gap-1.5">
            <View className="flex-row flex-wrap items-center gap-2">
              <Text className="font-sans-semibold text-[18px] leading-[24px] text-ink">{name}</Text>
              <Badge
                label={label}
                tone={doseBadgeTone(dose.status)}
                textClassName="font-sans-semibold text-[13px]"
              />
            </View>
            <Text className="font-sans-medium text-[16px] leading-[22px] text-ink">{doseText}</Text>
            <View className="mt-0.5 flex-row flex-wrap items-center gap-x-3 gap-y-1.5">
              <View className="flex-row items-center gap-1.5">
                <Clock color={theme.neutral.muted} size={18} strokeWidth={iconStrokes.regular} />
                <Text className="font-sans-medium text-[16px] leading-[22px] text-ink-muted">
                  {scheduled}
                </Text>
              </View>
              {dose.status === 'ADMINISTERED' && administeredAt ? (
                <View className="flex-row items-center gap-1.5">
                  <Check
                    color={palette.status.success}
                    size={18}
                    strokeWidth={iconStrokes.active}
                  />
                  <Text
                    style={{ color: palette.status.success }}
                    className="font-sans-semibold text-[16px] leading-[22px]"
                  >
                    {t('elderly.recordedAt', { time: administeredAt })}
                  </Text>
                </View>
              ) : null}
            </View>
            {dose.prescription.instructions ? (
              <View className="mt-2 flex-row items-start gap-2.5 rounded-compact border border-accent-yellow bg-accent-yellow-soft px-3.5 py-2.5">
                <Info
                  color={theme.neutral.ink}
                  size={18}
                  strokeWidth={iconStrokes.regular}
                  style={{ marginTop: 2 }}
                />
                <Text className="flex-1 font-sans text-[15px] leading-[21px] text-ink">
                  {dose.prescription.instructions}
                </Text>
              </View>
            ) : null}
            {actionable ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                className="mt-3 min-h-14"
                label={t('health.dose.record')}
                accessibilityLabel={t('elderly.recordA11y', { name })}
                onPress={() => onRegister(dose)}
              />
            ) : null}
          </View>
        </View>
      </Card>
    </View>
  );
}

export default function ElderlyMedicationScreen() {
  const { t } = useTranslation(['medication', 'common', 'errors']);
  const { user } = useAuth();
  const theme = useRoleTheme();
  const insets = useSafeAreaInsets();
  const { activeElderlyId, isLoading: membershipLoading } = useActiveElderly();
  const { dosesByElderly, isLoading, error, retry, madridToday } = useTodayDoses(activeElderlyId);
  const sync = useSyncStatus();
  const [doseSession, setDoseSession] = useState<DoseSession | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [joinOpen, setJoinOpen] = useState(false);
  const dismissToast = useCallback(() => setToast(null), []);

  const allNotices = useSyncExternalStore(subscribeDoseSyncNotices, getDoseSyncNotices);
  const notices = useMemo(
    () =>
      user?.userId && activeElderlyId
        ? allNotices.filter(
            (notice) => notice.userId === user.userId && notice.elderlyId === activeElderlyId,
          )
        : [],
    [allNotices, user?.userId, activeElderlyId],
  );

  const doseScopeKey = `${user?.userId ?? ''}|${activeElderlyId ?? ''}|${madridToday}`;
  const activeDose = doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.dose : null;
  const writeToken =
    doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.writeToken : null;
  const errorMessage =
    doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.errorMessage : null;

  const doses = activeElderlyId ? (dosesByElderly.get(activeElderlyId) ?? []) : [];
  const isSyncing = sync.status === 'syncing' || sync.status === 'pending';
  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';
  const waitingFirstSync =
    Boolean(activeElderlyId) && sync.lastSyncedAt == null && isSyncing && doses.length === 0;
  const linkingPhase = resolveElderlyLinkingStatus({
    activeElderlyId,
    connection: sync.connection,
    status: sync.status,
    lastSyncedAt: sync.lastSyncedAt,
  });

  function open(dose: Dose) {
    if (!user || !activeElderlyId || !isActionableElderlyDose(dose.status)) {
      return;
    }
    setDoseSession({
      scopeKey: doseScopeKey,
      dose,
      writeToken: captureLocalWriteToken(user.userId, activeElderlyId),
      errorMessage: null,
    });
  }

  function close() {
    if (!isSaving) {
      setDoseSession(null);
    }
  }

  async function confirm() {
    if (!activeDose || !user || !writeToken || isSaving) {
      return;
    }
    setSaving(true);
    setDoseSession((current) =>
      current && current.scopeKey === doseScopeKey ? { ...current, errorMessage: null } : current,
    );
    try {
      await recordDose({
        prescription: activeDose.prescription,
        scheduledTime: activeDose.scheduledTime,
        caregiverId: user.userId,
        outcome: 'ADMINISTERED',
        reason: '',
        moduleDate: madridToday,
        token: writeToken,
      });
      setDoseSession(null);
      setToast(t('elderly.toast.recorded'));
      void runSyncSafe();
    } catch (caught) {
      if (caught instanceof DoseAlreadyRecordedError) {
        setDoseSession(null);
        setToast(
          caught.status === 'ADMINISTERED'
            ? t('elderly.toast.alreadyRecorded')
            : t('elderly.toast.alreadyNotAdministered'),
        );
      } else {
        setDoseSession((current) =>
          current && current.scopeKey === doseScopeKey
            ? {
                ...current,
                errorMessage:
                  caught instanceof Error && caught.message
                    ? caught.message
                    : t('errors:generic.saveFailed'),
              }
            : current,
        );
      }
    } finally {
      setSaving(false);
    }
  }

  function retryAll() {
    retry();
    void sync.retry();
  }

  if (membershipLoading || !user) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <AppText variant="body1" tone="muted">
          {t('elderly.loading')}
        </AppText>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-4 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-1">
          <AppText variant="title" tone="brandDark" accessibilityRole="header">
            {t('elderly.title')}
          </AppText>
          <Text className="font-sans text-[16px] leading-[22px] text-ink-muted">
            {t('elderly.subtitle')}
          </Text>
        </View>

        {linkingPhase === 'active' && offline ? (
          <Card variant="outlined" className="rounded-card p-4">
            <View accessibilityRole="alert" className="flex-row items-start gap-3">
              <IconBadge
                tone="neutral"
                size={38}
                icon={
                  <WifiOff
                    color={theme.neutral.muted}
                    size={18}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
              <Text className="flex-1 font-sans text-[16px] leading-[23px] text-ink">
                {t('health.offline.caregiver')}
              </Text>
            </View>
          </Card>
        ) : null}

        {linkingPhase === 'active'
          ? notices.map((notice) => (
              <View
                key={notice.id}
                accessibilityRole="alert"
                className="flex-row items-start gap-3 rounded-card border border-accent-yellow bg-accent-yellow-soft px-4 py-3.5"
              >
                <Text className="flex-1 font-sans-medium text-[16px] leading-[23px] text-ink">
                  {notice.message}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('elderly.closeNotice')}
                  hitSlop={8}
                  className="h-11 w-11 items-center justify-center rounded-full bg-surface active:opacity-80"
                  onPress={() => dismissDoseSyncNotice(notice.id)}
                >
                  <X color={theme.neutral.ink} size={20} strokeWidth={iconStrokes.regular} />
                </Pressable>
              </View>
            ))
          : null}

        {linkingPhase !== 'active' ? (
          <ElderlyLinkingStatusPanel
            phase={linkingPhase}
            onRetry={() => {
              void sync.retry();
            }}
            onIntroduceCode={() => setJoinOpen(true)}
          />
        ) : error ? (
          <View className="gap-4 rounded-card border border-red-200 bg-red-50 p-4">
            <Text
              accessibilityRole="alert"
              className="font-sans-medium text-[16px] leading-[23px] text-red-800"
            >
              {error}
            </Text>
            <Button
              variant="outline"
              size="lg"
              fullWidth
              className="min-h-14 border-red-200"
              textClassName="font-sans-semibold text-red-700"
              label={t('common:actions.retry')}
              leftIcon={
                <RefreshCw
                  color={palette.status.danger}
                  size={18}
                  strokeWidth={iconStrokes.regular}
                />
              }
              onPress={retryAll}
            />
          </View>
        ) : waitingFirstSync ? (
          <Card variant="outlined" className="items-center gap-3 rounded-card px-5 py-8">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="text-center font-sans text-[16px] leading-[22px] text-ink-muted">
              {t('elderly.downloading')}
            </Text>
          </Card>
        ) : isLoading ? (
          <Card variant="soft" className="items-center gap-3 px-5 py-8">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="text-center font-sans text-[16px] leading-[22px] text-ink-muted">
              {t('elderly.loading')}
            </Text>
          </Card>
        ) : doses.length === 0 ? (
          <Card variant="soft" className="items-center gap-3 px-5 py-8">
            <IconBadge
              tone="brand"
              size={52}
              className="bg-surface"
              icon={<Pill color={theme.brand.dark} size={26} strokeWidth={iconStrokes.regular} />}
            />
            <Text className="text-center font-sans-medium text-[18px] leading-[25px] text-ink">
              {t('elderly.empty')}
            </Text>
          </Card>
        ) : (
          doses.map((dose) => <DoseRow key={dose.key} dose={dose} onRegister={open} />)
        )}
      </ScrollView>

      <SuccessToast message={toast ?? ''} onDismiss={dismissToast} visible={toast !== null} />

      {activeDose ? (
        <ElderlyDoseConfirmSheet
          dose={activeDose}
          errorMessage={errorMessage}
          isSaving={isSaving}
          onCancel={close}
          onConfirm={() => {
            void confirm();
          }}
        />
      ) : null}

      <JoinCircleModal
        visible={joinOpen}
        onJoined={() => {
          setJoinOpen(false);
          setToast(t('elderly.toast.rejoinedCircle'));
          void runSyncSafe();
        }}
        onClose={() => setJoinOpen(false)}
      />
    </View>
  );
}
