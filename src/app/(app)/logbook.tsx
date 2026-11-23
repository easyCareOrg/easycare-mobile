import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors } from '@/constants/theme';
import { Plus, Activity, Calendar as CalendarIcon, Filter, Users } from 'lucide-react-native';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/auth/AuthContext';
import WeeklyReportCard from '@/components/screens/logbook/WeeklyReportCard';
import { useToday } from '@/hooks/useToday';
import LogbookDateSelector from '@/components/screens/logbook/LogbookDateSelector';
import LogbookCalendarModal from '@/components/screens/logbook/LogbookCalendarModal';
import LogbookCategoryTabs from '@/components/screens/logbook/LogbookCategoryTabs';
import VitalSignFilterChips from '@/components/screens/logbook/VitalSignFilterChips';
import VitalSignCard from '@/components/screens/logbook/VitalSignCard';
import VitalSignModal from '@/components/screens/logbook/VitalSignModal';
import IncidentCard from '@/components/screens/logbook/IncidentCard';
import IncidentModal from '@/components/screens/logbook/IncidentModal';
import NewEntryModal from '@/components/screens/logbook/NewEntryModal';
import TurnoverCard from '@/components/screens/logbook/TurnoverCard';
import TurnoverRecordModal, {
  type TurnoverSavePayload,
} from '@/components/screens/logbook/TurnoverRecordModal';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import { fetchElderlyIds } from '@/database/scope';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { useElderlyScopeKey, idsFromScopeKey } from '@/hooks/useElderlyIds';
import type { VitalSign } from '@/database/models/VitalSign';
import type { Incident } from '@/database/models/Incident';
import type {
  HandoverAudio,
  AudioProcessingStatus,
  AudioUrlType,
} from '@/database/models/HandoverAudio';
import type { HandoverExtraction } from '@/database/models/HandoverExtraction';
import { drainHandoverAudioUploads } from '@/services/handoverAudioUploadWorker';
import {
  VITAL_SIGN_TYPES,
  INCIDENT_TYPES,
  INCIDENT_SEVERITIES,
  type VitalSignItem,
  type VitalSignTypeKey,
  type IncidentItem,
  type IncidentSeverityKey,
  type IncidentTypeKey,
  type TurnoverItem,
  type LogbookCategoryTab,
} from '@/components/screens/logbook/types';

function formatDisplayTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      timeZone: 'Europe/Madrid',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }
}

function isSameCalendarDay(d1?: Date, d2?: Date): boolean {
  if (!d1 || !d2) return false;
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseExtractedTags(raw: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((t) => String(t).trim()).filter(Boolean);
      }
    } catch {
      // Fallback to comma-separated parsing
    }
  }
  return trimmed
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

type FeedEntry =
  | { kind: 'vital_sign'; id: string; timestamp: number; data: VitalSignItem }
  | { kind: 'incident'; id: string; timestamp: number; data: IncidentItem }
  | { kind: 'turnover'; id: string; timestamp: number; data: TurnoverItem };

export default function BitacoraScreen() {
  const { user } = useAuth();
  const { activeElderlyId, canCaregive, canCoordinate } = useCurrentElderlyPermissions();
  const router = useRouter();
  const { today } = useToday();
  const scopeKey = useElderlyScopeKey();
  const elderlyIds = useMemo(() => idsFromScopeKey(scopeKey), [scopeKey]);
  const [entryElderlyId, setEntryElderlyId] = useState<string | null>(null);
  const selectedElderlyId =
    activeElderlyId && elderlyIds.includes(activeElderlyId)
      ? activeElderlyId
      : (elderlyIds[0] ?? null);
  const canOpenShifts = Boolean(activeElderlyId && elderlyIds.includes(activeElderlyId));
  const viewKey = scopeKey === null ? null : scopeKey + ':' + (selectedElderlyId ?? 'none');
  const viewIds = useMemo(
    () => (selectedElderlyId ? [selectedElderlyId] : []),
    [selectedElderlyId],
  );
  const [loadedVitals, setLoadedVitals] = useState<{
    key: string | null;
    records: VitalSignItem[];
  }>({ key: null, records: [] });
  const vitalSigns = useMemo(
    () => (loadedVitals.key === viewKey ? loadedVitals.records : []),
    [loadedVitals, viewKey],
  );
  const [loadedIncidents, setLoadedIncidents] = useState<{
    key: string | null;
    records: IncidentItem[];
  }>({ key: null, records: [] });
  const incidents = useMemo(
    () => (loadedIncidents.key === viewKey ? loadedIncidents.records : []),
    [loadedIncidents, viewKey],
  );
  const [loadedTurnovers, setLoadedTurnovers] = useState<{
    key: string | null;
    records: TurnoverItem[];
  }>({ key: null, records: [] });
  const [pendingReviewByHandover, setPendingReviewByHandover] = useState<Record<string, number>>(
    {},
  );
  const turnovers = useMemo(
    () => (loadedTurnovers.key === viewKey ? loadedTurnovers.records : []),
    [loadedTurnovers, viewKey],
  );
  const [isVitalsLoading, setIsVitalsLoading] = useState(true);
  const [isIncidentsLoading, setIsIncidentsLoading] = useState(true);
  const [isTurnoversLoading, setIsTurnoversLoading] = useState(true);

  // Date and category filter states
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [activeCategoryTab, setActiveCategoryTab] = useState<LogbookCategoryTab>('ALL');
  const [selectedVitalTypes, setSelectedVitalTypes] = useState<VitalSignTypeKey[]>([]);

  // Modals state
  const [isNewEntryModalOpen, setIsNewEntryModalOpen] = useState(false);
  const [isVitalSignModalOpen, setIsVitalSignModalOpen] = useState(false);
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);
  const [isTurnoverModalOpen, setIsTurnoverModalOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const authorName =
    user?.firstName ?? (user?.role === 'FAMILY_COORDINATOR' ? 'Familiar' : 'Cuidador');

  // Helper to map a WatermelonDB VitalSign record into UI VitalSignItem
  const mapVitalRecordToItem = useCallback(
    (record: VitalSign): VitalSignItem => {
      const typeDef = VITAL_SIGN_TYPES.find((t) => t.key === record.type);
      const isDual = typeDef?.isDual ?? false;

      const valueDisplay =
        isDual && record.valueSecondary != null
          ? `${record.valuePrimary}/${record.valueSecondary}`
          : `${record.valuePrimary}`;

      const measuredDate = record.measuredAt ? new Date(record.measuredAt) : new Date();

      return {
        id: record.id,
        type: (record.type as VitalSignTypeKey) || 'BLOOD_PRESSURE',
        label: typeDef?.label ?? record.type,
        valueDisplay,
        unit: record.unit,
        userName: authorName,
        time: formatDisplayTime(measuredDate),
        measuredAt: measuredDate,
      };
    },
    [authorName],
  );

  // Helper to map a WatermelonDB Incident record into UI IncidentItem
  const mapIncidentRecordToItem = useCallback(
    (record: Incident): IncidentItem => {
      const typeDef = INCIDENT_TYPES.find((t) => t.key === record.type);
      const severityDef = INCIDENT_SEVERITIES.find((s) => s.key === record.severity);
      const occurredDate = record.occurredAt ? new Date(record.occurredAt) : new Date();

      return {
        id: record.id,
        type: (record.type as IncidentTypeKey) || 'FALL',
        typeLabel: typeDef?.label ?? record.type,
        severity: (record.severity as IncidentSeverityKey) || 'LOW',
        severityLabel: severityDef?.label ?? record.severity,
        description: record.description,
        requiresMedicalAttention: record.requiresMedicalAttention,
        userName: authorName,
        time: formatDisplayTime(occurredDate),
        dateStr: formatDisplayTime(occurredDate),
        occurredAt: occurredDate,
      };
    },
    [authorName],
  );

  // Helper to map a WatermelonDB HandoverAudio record into UI TurnoverItem
  const mapTurnoverRecordToItem = useCallback(
    (record: HandoverAudio): TurnoverItem => {
      const recordedDate = record.recordedAt ? new Date(record.recordedAt) : new Date();
      const inferredUrlType: AudioUrlType =
        record.urlType === 'LOCAL' || record.urlType === 'REMOTE'
          ? record.urlType
          : record.audioUrl?.startsWith('file://')
            ? 'LOCAL'
            : 'REMOTE';

      const inferredStatus: AudioProcessingStatus =
        record.processingStatus ||
        (record.transcriptionText || inferredUrlType === 'REMOTE' ? 'COMPLETED' : 'PENDING');

      return {
        id: record.id,
        userName: authorName,
        dateStr: toDateKey(recordedDate),
        time: formatDisplayTime(recordedDate),
        audioUrl: record.audioUrl,
        localAudioPath: record.localAudioPath ?? null,
        urlType: inferredUrlType,
        processingStatus: inferredStatus,
        tags: parseExtractedTags(record.extractedTags),
        excerpt: record.transcriptionText,
        recordedAt: recordedDate,
      };
    },
    [authorName],
  );

  // Subscribe reactively to WatermelonDB vital_signs collection
  useEffect(() => {
    const query = database
      .get<VitalSign>('vital_signs')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)), Q.sortBy('measured_at', Q.desc));
    const subscription = query
      .observeWithColumns(['type', 'value_primary', 'value_secondary', 'unit', 'measured_at'])
      .subscribe({
        next: (records) => {
          setLoadedVitals({ key: viewKey, records: records.map(mapVitalRecordToItem) });
          setIsVitalsLoading(false);
        },
        error: (err) => {
          console.warn('[logbook] Error observing vital signs:', err);
          setIsVitalsLoading(false);
        },
      });

    return () => {
      subscription.unsubscribe();
    };
  }, [mapVitalRecordToItem, viewKey, viewIds]);

  // Subscribe reactively to WatermelonDB incidents collection
  useEffect(() => {
    const query = database
      .get<Incident>('incidents')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)), Q.sortBy('occurred_at', Q.desc));
    const subscription = query
      .observeWithColumns([
        'severity',
        'type',
        'description',
        'occurred_at',
        'requires_medical_attention',
      ])
      .subscribe({
        next: (records) => {
          setLoadedIncidents({ key: viewKey, records: records.map(mapIncidentRecordToItem) });
          setIsIncidentsLoading(false);
        },
        error: (err) => {
          console.warn('[logbook] Error observing incidents:', err);
          setIsIncidentsLoading(false);
        },
      });

    return () => {
      subscription.unsubscribe();
    };
  }, [mapIncidentRecordToItem, viewKey, viewIds]);

  // Subscribe reactively to WatermelonDB handover_audios collection (including real-time status & transcription updates)
  useEffect(() => {
    const query = database
      .get<HandoverAudio>('handover_audios')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)), Q.sortBy('recorded_at', Q.desc));
    const subscription = query
      .observeWithColumns([
        'audio_url',
        'local_audio_path',
        'url_type',
        'processing_status',
        'transcription_text',
        'summary_text',
        'extracted_tags',
        'recorded_at',
      ])
      .subscribe({
        next: (records) => {
          setLoadedTurnovers({ key: viewKey, records: records.map(mapTurnoverRecordToItem) });
          setIsTurnoversLoading(false);
        },
        error: (err) => {
          console.warn('[logbook] Error observing handover audios:', err);
          setIsTurnoversLoading(false);
        },
      });

    return () => {
      subscription.unsubscribe();
    };
  }, [mapTurnoverRecordToItem, viewKey, viewIds]);

  useEffect(() => {
    if (viewIds.length === 0) {
      // Defer setState so it is not synchronous with the effect body
      // (react-hooks/set-state-in-effect + React Compiler).
      const timeoutId = setTimeout(() => {
        setPendingReviewByHandover({});
      }, 0);
      return () => clearTimeout(timeoutId);
    }
    const subscription = database
      .get<HandoverExtraction>('handover_extractions')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)), Q.where('status', 'PENDING_REVIEW'))
      .observeWithColumns(['handover_audio_id', 'status'])
      .subscribe({
        next: (records) => {
          const counts: Record<string, number> = {};
          for (const record of records) {
            counts[record.handoverAudioId] = (counts[record.handoverAudioId] ?? 0) + 1;
          }
          setPendingReviewByHandover(counts);
        },
        error: (err) => {
          console.warn('[logbook] Error observing handover extractions:', err);
        },
      });
    return () => subscription.unsubscribe();
  }, [viewIds]);

  // Filter chips handlers
  const handleToggleVitalType = useCallback((type: VitalSignTypeKey) => {
    setSelectedVitalTypes((prev) => {
      if (prev.includes(type)) {
        return prev.filter((t) => t !== type);
      }
      return [...prev, type];
    });
  }, []);

  const handleSelectAllVitalTypes = useCallback(() => {
    setSelectedVitalTypes([]);
  }, []);

  // Set of dates that have entries (for calendar dots)
  const datesWithEntries = useMemo(() => {
    const set = new Set<string>();
    vitalSigns.forEach((v) => {
      if (v.measuredAt) set.add(toDateKey(v.measuredAt));
    });
    incidents.forEach((i) => {
      if (i.occurredAt) set.add(toDateKey(i.occurredAt));
    });
    turnovers.forEach((t) => {
      if (t.recordedAt) set.add(toDateKey(t.recordedAt));
    });
    return set;
  }, [vitalSigns, incidents, turnovers]);

  // Entries for the currently selected day
  const dayVitalSigns = useMemo(() => {
    return vitalSigns.filter((v) => isSameCalendarDay(v.measuredAt, selectedDate));
  }, [vitalSigns, selectedDate]);

  const dayIncidents = useMemo(() => {
    return incidents.filter((i) => isSameCalendarDay(i.occurredAt, selectedDate));
  }, [incidents, selectedDate]);

  const dayTurnovers = useMemo(() => {
    return turnovers.filter((t) => isSameCalendarDay(t.recordedAt, selectedDate));
  }, [turnovers, selectedDate]);

  // Counts for Category Tabs (for the selected day)
  const tabCounts = useMemo(() => {
    return {
      all: dayVitalSigns.length + dayIncidents.length + dayTurnovers.length,
      vitals: dayVitalSigns.length,
      incidents: dayIncidents.length,
    };
  }, [dayVitalSigns, dayIncidents, dayTurnovers]);

  // Filter day vital signs by selected types (or all if empty)
  const filteredDayVitals = useMemo(() => {
    if (selectedVitalTypes.length === 0) {
      return dayVitalSigns;
    }
    return dayVitalSigns.filter((v) => selectedVitalTypes.includes(v.type));
  }, [dayVitalSigns, selectedVitalTypes]);

  // Combined chronologically sorted feed according to active tab
  const feedItems = useMemo<FeedEntry[]>(() => {
    const list: FeedEntry[] = [];

    if (activeCategoryTab === 'ALL' || activeCategoryTab === 'VITALS') {
      filteredDayVitals.forEach((item) => {
        list.push({
          kind: 'vital_sign',
          id: `vital-${item.id}`,
          timestamp: item.measuredAt ? item.measuredAt.getTime() : 0,
          data: item,
        });
      });
    }

    if (activeCategoryTab === 'ALL' || activeCategoryTab === 'INCIDENTS') {
      dayIncidents.forEach((item) => {
        list.push({
          kind: 'incident',
          id: `incident-${item.id}`,
          timestamp: item.occurredAt ? item.occurredAt.getTime() : 0,
          data: item,
        });
      });
    }

    if (activeCategoryTab === 'ALL') {
      dayTurnovers.forEach((item) => {
        list.push({
          kind: 'turnover',
          id: `turnover-${item.id}`,
          timestamp: item.recordedAt ? item.recordedAt.getTime() : 0,
          data: item,
        });
      });
    }

    // Sort newest first
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [activeCategoryTab, filteredDayVitals, dayIncidents, dayTurnovers]);

  // Save Vital Sign handler
  const handleSaveVitalSign = async (payload: {
    type: VitalSignTypeKey;
    label: string;
    unit: string;
    valueDisplay: string;
    primaryValue: number;
    secondaryValue: number | null;
  }) => {
    const targetElderlyId = entryElderlyId;
    if (!user || !targetElderlyId) {
      setToastMessage('Selecciona un adulto mayor antes de guardar.');
      return;
    }
    const caregiverId = user.userId;

    try {
      const collection = database.get<VitalSign>('vital_signs');

      await writeLocal(async () => {
        if (!(await fetchElderlyIds(user)).includes(targetElderlyId))
          throw new Error('Este adulto mayor ya no está disponible en tu cuenta.');
        await collection.create((record) => {
          record.elderlyId = targetElderlyId;
          record.caregiverId = caregiverId;
          record.type = payload.type;
          record.valuePrimary = payload.primaryValue;
          record.valueSecondary = payload.secondaryValue;
          record.unit = payload.unit;
          record.measuredAt = new Date();
        });
      });

      // Jump to today if registered today so the user immediately sees it
      setSelectedDate(new Date());
      setToastMessage('Constante registrada con éxito');
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB write failed:', err);
      setToastMessage('Error al guardar la constante');
    }
  };

  // Save Incident handler
  const handleSaveIncident = async (payload: {
    type: IncidentTypeKey;
    severity: IncidentSeverityKey;
    description: string;
    requiresMedicalAttention: boolean;
  }) => {
    const targetElderlyId = entryElderlyId;
    if (!user || !targetElderlyId) {
      setToastMessage('Selecciona un adulto mayor antes de guardar.');
      return;
    }
    const caregiverId = user.userId;

    try {
      const collection = database.get<Incident>('incidents');

      await writeLocal(async () => {
        if (!(await fetchElderlyIds(user)).includes(targetElderlyId))
          throw new Error('Este adulto mayor ya no está disponible en tu cuenta.');
        await collection.create((record) => {
          record.elderlyId = targetElderlyId;
          record.caregiverId = caregiverId;
          record.type = payload.type;
          record.severity = payload.severity;
          record.description = payload.description;
          record.occurredAt = new Date();
          record.requiresMedicalAttention = payload.requiresMedicalAttention;
        });
      });

      // Jump to today if registered today so the user immediately sees it
      setSelectedDate(new Date());
      setToastMessage('Incidencia registrada con éxito');
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB write incident failed:', err);
      setToastMessage('Error al guardar la incidencia');
    }
  };

  // Save Handover Audio handler (local storage + PENDING status)
  const handleSaveTurnover = async (payload: TurnoverSavePayload) => {
    const targetElderlyId = entryElderlyId;
    if (!user || !targetElderlyId) {
      setToastMessage('Selecciona un adulto mayor antes de guardar.');
      return;
    }
    const caregiverId = user.userId;

    try {
      const collection = database.get<HandoverAudio>('handover_audios');

      await writeLocal(async () => {
        if (!(await fetchElderlyIds(user)).includes(targetElderlyId))
          throw new Error('Este adulto mayor ya no está disponible en tu cuenta.');
        await collection.create((record) => {
          record.elderlyId = targetElderlyId;
          record.caregiverId = caregiverId;
          record.audioUrl = payload.audioUri;
          record.localAudioPath = payload.audioUri;
          record.urlType = 'LOCAL';
          record.processingStatus = 'PENDING';
          record.transcriptionText = null;
          record.summaryText = null;
          record.extractedTags = null;
          record.recordedAt = new Date();
        });
      });

      void drainHandoverAudioUploads();

      setSelectedDate(new Date());
      setToastMessage('Traspaso de turno guardado en el dispositivo');
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB write handover_audio failed:', err);
      setToastMessage('Error al guardar el traspaso de turno');
    }
  };

  const isLoading = isVitalsLoading || isIncidentsLoading || isTurnoversLoading;

  const hasFilterActive = selectedVitalTypes.length > 0;
  const isVitalsEmptyDueToFilter =
    hasFilterActive && dayVitalSigns.length > 0 && filteredDayVitals.length === 0;

  const emptyStateDetails = useMemo(() => {
    if (isVitalsEmptyDueToFilter) {
      return {
        icon: <Filter size={30} color="#0d9488" strokeWidth={2.2} />,
        title: 'Sin constantes de este tipo',
        subtitle: 'Prueba a seleccionar otro tipo de constante o pulsa en "Todas".',
        showReset: true,
      };
    }

    if (activeCategoryTab === 'VITALS') {
      return {
        icon: <Activity size={30} color="#0d9488" strokeWidth={2.2} />,
        title: 'No hay constantes para este día',
        subtitle: canCaregive
          ? 'No se han registrado constantes en esta fecha. Pulsa "+" para añadir una.'
          : 'No se han registrado constantes en esta fecha.',
        showReset: false,
      };
    }

    if (activeCategoryTab === 'INCIDENTS') {
      return {
        icon: <Activity size={30} color="#0d9488" strokeWidth={2.2} />,
        title: 'No hay incidencias para este día',
        subtitle: canCaregive
          ? 'No se han reportado incidencias en esta fecha. Pulsa "+" si necesitas registrar una.'
          : 'No se han reportado incidencias en esta fecha.',
        showReset: false,
      };
    }

    return {
      icon: <CalendarIcon size={30} color="#0d9488" strokeWidth={2.2} />,
      title: 'No hay entradas para este día',
      subtitle: canCaregive
        ? 'No hay registros en la fecha seleccionada. Pulsa "+" para añadir uno o cambia de día.'
        : 'No hay registros en la fecha seleccionada. Puedes cambiar de día en el calendario.',
      showReset: false,
    };
  }, [isVitalsEmptyDueToFilter, activeCategoryTab, canCaregive]);

  if (!user) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <Text className="text-slate-500">Cargando bitácora...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-slate-50">
      {/* Floating Success Feedback Toast */}
      <SuccessToast
        message={toastMessage ?? ''}
        visible={Boolean(toastMessage)}
        onDismiss={() => setToastMessage(null)}
      />

      <View className="w-full max-w-3xl flex-1 self-center px-5 pt-6">
        {/* Title and subtitle + secondary access to team shifts */}
        <View className="mb-4 gap-3">
          <ScreenHeading
            title="Bitácora"
            subtitle="Registro de constantes, incidencias y traspasos de turno"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Turnos del equipo"
            accessibilityState={{ disabled: !canOpenShifts }}
            disabled={!canOpenShifts}
            onPress={() =>
              router.push({
                pathname: '/shifts',
                params: { from: 'logbook', tab: 'shifts' },
              } as Href)
            }
            className={`min-h-11 flex-row items-center gap-2 self-start rounded-xl border px-3 py-2 ${
              canOpenShifts
                ? 'border-teal-200 bg-teal-50 active:bg-teal-100'
                : 'border-slate-200 bg-slate-100 opacity-60'
            }`}
          >
            <Users size={16} color={canOpenShifts ? '#0f766e' : '#94a3b8'} />
            <Text
              className={`text-sm font-semibold ${
                canOpenShifts ? 'text-teal-900' : 'text-slate-500'
              }`}
            >
              Turnos del equipo
            </Text>
          </Pressable>
        </View>

        {canCoordinate && selectedElderlyId ? (
          <WeeklyReportCard
            today={today}
            onGenerate={() => router.push('/weekly-report?generate=1' as Href)}
          />
        ) : null}

        {/* Date Selector Bar */}
        <LogbookDateSelector
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onOpenCalendar={() => setIsCalendarOpen(true)}
        />

        {/* Category Tabs: Todo | Constantes | Incidencias */}
        <LogbookCategoryTabs
          activeTab={activeCategoryTab}
          onChangeTab={setActiveCategoryTab}
          counts={tabCounts}
        />

        {/* Chips en 2 filas fijas para constantes (en pestaña Constantes o en Todo si hay constantes) */}
        {(activeCategoryTab === 'VITALS' ||
          (activeCategoryTab === 'ALL' && dayVitalSigns.length > 0)) && (
          <VitalSignFilterChips
            selectedTypes={selectedVitalTypes}
            onToggleType={handleToggleVitalType}
            onSelectAll={handleSelectAllVitalTypes}
          />
        )}

        {/* Content list / Loading / Empty states */}
        {isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#0d9488" />
            <Text className="mt-3 text-sm text-slate-500">Cargando bitácora...</Text>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 110 }}
          >
            {feedItems.length === 0 ? (
              <View className="items-center justify-center px-6 py-12">
                <View className="mb-4 h-16 w-16 items-center justify-center rounded-2xl bg-teal-50">
                  {emptyStateDetails.icon}
                </View>
                <Text className="text-center text-base font-bold text-slate-800">
                  {emptyStateDetails.title}
                </Text>
                <Text className="mt-1.5 text-center text-xs leading-5 text-slate-400">
                  {emptyStateDetails.subtitle}
                </Text>

                {emptyStateDetails.showReset && (
                  <Pressable onPress={handleSelectAllVitalTypes} style={styles.resetButton}>
                    <Text style={styles.resetButtonText}>Ver todas las constantes</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              feedItems.map((entry) => {
                if (entry.kind === 'vital_sign') {
                  return <VitalSignCard key={entry.id} item={entry.data} />;
                }
                if (entry.kind === 'turnover') {
                  return (
                    <TurnoverCard
                      key={entry.id}
                      item={entry.data}
                      pendingReviewCount={pendingReviewByHandover[entry.data.id] ?? 0}
                    />
                  );
                }
                return <IncidentCard key={entry.id} item={entry.data} />;
              })
            )}
          </ScrollView>
        )}
      </View>

      {/* Floating Action Button (+) opens NewEntryModal selection sheet — exclusive to users with caregiver role */}
      {canCaregive && selectedElderlyId ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nueva entrada en bitácora"
          style={styles.fab}
          onPress={() => {
            setEntryElderlyId(selectedElderlyId);
            setIsNewEntryModalOpen(true);
          }}
        >
          <Plus size={28} color="white" />
        </Pressable>
      ) : null}

      {/* Modal: Calendario para saltar a cualquier fecha */}
      <LogbookCalendarModal
        visible={isCalendarOpen}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onClose={() => setIsCalendarOpen(false)}
        datesWithEntries={datesWithEntries}
      />

      {canCaregive ? (
        <>
          {/* Modal: Selector de tipo de entrada */}
          <NewEntryModal
            visible={isNewEntryModalOpen}
            onClose={() => setIsNewEntryModalOpen(false)}
            onSelectVitalSign={() => setIsVitalSignModalOpen(true)}
            onSelectIncident={() => setIsIncidentModalOpen(true)}
            onSelectTurnover={() => {
              setIsTurnoverModalOpen(true);
            }}
          />

          {/* Form modal: Constante vital */}
          <VitalSignModal
            visible={isVitalSignModalOpen}
            onClose={() => setIsVitalSignModalOpen(false)}
            onSave={handleSaveVitalSign}
          />

          {/* Form modal: Reportar incidencia */}
          <IncidentModal
            visible={isIncidentModalOpen}
            onClose={() => setIsIncidentModalOpen(false)}
            onSave={handleSaveIncident}
          />

          {/* Recording modal: Traspaso de turno (real audio recording + local file persistence) */}
          <TurnoverRecordModal
            visible={isTurnoverModalOpen}
            onClose={() => setIsTurnoverModalOpen(false)}
            onSave={handleSaveTurnover}
          />
        </>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  resetButton: {
    marginTop: 16,
    borderRadius: 12,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  resetButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    height: 56,
    width: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.primary,
    elevation: 6,
    shadowColor: '#042f2e',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    zIndex: 50,
  },
  buttonPressed: {
    opacity: 0.8,
  },
});
