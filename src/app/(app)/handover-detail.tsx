import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import { ArrowLeft } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import ExtractionDraftCard from '@/components/screens/logbook/ExtractionDraftCard';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { HandoverAudio } from '@/database/models/HandoverAudio';
import type { HandoverExtraction } from '@/database/models/HandoverExtraction';
import {
  confirmExtraction,
  dismissExtraction,
  observeExtractionsForHandover,
  recoverDuplicateExtraction,
  updateExtractionPayload,
} from '@/database/repositories/handoverExtractions';
import { colors, ui } from '@/constants/theme';

export default function HandoverDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { user } = useAuth();
  const [audio, setAudio] = useState<HandoverAudio | null>(null);
  const [extractions, setExtractions] = useState<HandoverExtraction[]>([]);
  const [summaryDraft, setSummaryDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => Boolean(id));

  const audioRef = useRef<HandoverAudio | null>(null);
  const summaryDraftRef = useRef('');
  const summaryDirtyRef = useRef(false);
  const canReviewRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    audioRef.current = audio;
  }, [audio]);

  useEffect(() => {
    summaryDraftRef.current = summaryDraft;
  }, [summaryDraft]);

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
        'caregiver_id',
      ])
      .subscribe({
        next: (rows) => {
          const row = rows[0] ?? null;
          setAudio(row);
          if (row && !summaryDirtyRef.current) {
            setSummaryDraft(row.summaryText ?? '');
          }
          setLoading(false);
        },
        error: () => setLoading(false),
      });
    return () => sub.unsubscribe();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const sub = observeExtractionsForHandover(id).subscribe({
      next: setExtractions,
      error: (err) => console.warn('[handover-detail] extractions observe failed', err),
    });
    return () => sub.unsubscribe();
  }, [id]);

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

    try {
      await writeLocal(async () => {
        await currentAudio.update((r) => {
          r.summaryText = next;
        });
      });
      summaryDirtyRef.current = false;
    } catch (err) {
      console.warn('[handover-detail] save summary failed', err);
      Alert.alert('No se pudo guardar el resumen');
    }
  }, []);

  const onSummaryChange = useCallback((text: string) => {
    summaryDirtyRef.current = true;
    setSummaryDraft(text);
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

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      void persistSummary();
    };
  }, [persistSummary]);

  const grouped = useMemo(() => {
    const order = ['TASK', 'INCIDENT', 'MEDICATION_LOG', 'VITAL_SIGN', 'NOTE'] as const;
    return order
      .map((type) => ({
        type,
        items: extractions.filter((e) => e.type === type),
      }))
      .filter((g) => g.items.length > 0);
  }, [extractions]);

  const pendingCount = extractions.filter((e) => e.status === 'PENDING_REVIEW').length;

  const runAction = useCallback(async (extractionId: string, action: () => Promise<void>) => {
    setBusyId(extractionId);
    try {
      await action();
    } catch (err) {
      console.warn('[handover-detail] action failed', err);
      Alert.alert(
        'No se pudo completar',
        err instanceof Error ? err.message : 'Inténtalo de nuevo.',
      );
    } finally {
      setBusyId(null);
    }
  }, []);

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
      <View className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!id || !audio) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-center text-base text-slate-600">Traspaso no encontrado.</Text>
        <Pressable onPress={goBack} className="mt-4 rounded-xl bg-teal-700 px-4 py-2">
          <Text className="font-semibold text-white">Volver</Text>
        </Pressable>
      </View>
    );
  }

  const statusSubtitle =
    pendingCount > 0
      ? `${audio.processingStatus} · ${pendingCount} pendientes`
      : audio.processingStatus;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-slate-50"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName={ui.content}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={goBack}
          className="self-start flex-row items-center gap-1.5 rounded-lg py-1 pr-3 active:opacity-70"
        >
          <ArrowLeft size={18} color="#0f766e" />
          <Text className="text-sm font-bold text-teal-800">Volver</Text>
        </Pressable>

        <ScreenHeading title="Detalle del traspaso" subtitle={statusSubtitle} />

        {!canReview ? (
          <View className="mb-3 rounded-xl bg-amber-50 px-3 py-2">
            <Text className="text-xs text-amber-800">
              Solo quien grabó este traspaso puede confirmar o editar los borradores.
            </Text>
          </View>
        ) : null}

        <Text className="mb-1.5 text-sm font-bold text-slate-800">Resumen</Text>
        <TextInput
          editable={canReview}
          value={summaryDraft}
          onChangeText={onSummaryChange}
          onEndEditing={() => void persistSummary()}
          multiline
          className="min-h-[96px] rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800"
          placeholder="Resumen del traspaso..."
          placeholderTextColor="#94a3b8"
        />
        {canReview ? (
          <Text className="mt-1.5 text-[11px] text-slate-400">Se guarda automáticamente.</Text>
        ) : null}

        <Text className="mb-1.5 mt-5 text-sm font-bold text-slate-800">Transcripción</Text>
        <View className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5">
          <Text className="text-sm leading-5 text-slate-700">
            {audio.transcriptionText?.trim()
              ? audio.transcriptionText
              : audio.processingStatus === 'EXTRACTING' || audio.processingStatus === 'PROCESSING'
                ? 'Procesando en el servidor...'
                : 'Aún no hay transcripción.'}
          </Text>
        </View>

        <Text className="mb-1.5 mt-5 text-sm font-bold text-slate-800">
          Extracciones ({extractions.length})
        </Text>
        {grouped.length === 0 ? (
          <Text className="text-sm text-slate-500">
            {audio.processingStatus === 'COMPLETED'
              ? 'No se extrajeron elementos de este audio.'
              : 'Los borradores aparecerán cuando termine el procesamiento.'}
          </Text>
        ) : (
          grouped.map((group) => (
            <View key={group.type} className="mb-2">
              {group.items.map((item) => (
                <ExtractionDraftCard
                  key={item.id}
                  extraction={item}
                  canReview={canReview}
                  busy={busyId === item.id}
                  onConfirm={() =>
                    void runAction(item.id, async () => {
                      if (!user?.userId) throw new Error('Sesión no válida');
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
          ))
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
