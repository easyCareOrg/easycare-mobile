import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  Calendar as CalendarIcon,
  Filter,
  Mic,
  Plus,
  TriangleAlert,
} from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Button,
  Card,
  DatePillSelector,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  SuccessToast,
  WeekStripCard,
  type WeekStripDay,
} from '@/components/ds';
import AttachmentViewerModal from '@/components/screens/logbook/AttachmentViewerModal';
import IncidentCard from '@/components/screens/logbook/IncidentCard';
import IncidentModal from '@/components/screens/logbook/IncidentModal';
import LogbookCalendarModal from '@/components/screens/logbook/LogbookCalendarModal';
import LogbookCategoryTabs from '@/components/screens/logbook/LogbookCategoryTabs';
import NewEntryModal from '@/components/screens/logbook/NewEntryModal';
import TurnoverCard from '@/components/screens/logbook/TurnoverCard';
import TurnoverRecordModal, {
  type TurnoverSavePayload,
} from '@/components/screens/logbook/TurnoverRecordModal';
import VitalSignCard from '@/components/screens/logbook/VitalSignCard';
import VitalSignFilterChips from '@/components/screens/logbook/VitalSignFilterChips';
import VitalSignModal, {
  type CreateCustomVitalActionResult,
} from '@/components/screens/logbook/VitalSignModal';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_TYPES,
  VITAL_SIGN_TYPES,
  type CustomVitalTypeOption,
  type IncidentItem,
  type IncidentSeverityKey,
  type IncidentTypeKey,
  type LogbookAttachmentItem,
  type LogbookCategoryTab,
  type TurnoverItem,
  type VitalSignItem,
  type VitalSignTypeKey,
} from '@/components/screens/logbook/types';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type {
  AudioProcessingStatus,
  AudioUrlType,
  HandoverAudio,
} from '@/database/models/HandoverAudio';
import type { HandoverExtraction } from '@/database/models/HandoverExtraction';
import type { Incident } from '@/database/models/Incident';
import type { LogbookAttachment } from '@/database/models/LogbookAttachment';
import type { Prescription } from '@/database/models/Prescription';
import type { User } from '@/database/models/User';
import type { VitalSign } from '@/database/models/VitalSign';
import {
  createIncidentWithAttachments,
  createVitalSignWithAttachments,
} from '@/database/repositories/logbookAttachments';
import { createCustomVitalType } from '@/database/repositories/customVitalTypes';
import { fetchElderlyIds } from '@/database/scope';
import { buildAttachmentEntryKey, type DraftAttachment } from '@/domain/attachments';
import { sanitizeSelectedVitalFilters } from '@/domain/customVitals';
import {
  buildLogbookFeed,
  buildLogbookWeekStripDays,
  formatLogbookDatePillLabel,
  isPrescriptionActiveOnIsoDate,
  isSameLocalCalendarDay,
  toLocalDateKey,
} from '@/domain/logbook';
import { useCustomVitalTypes } from '@/hooks/useCustomVitalTypes';
import { idsFromScopeKey, useElderlyScopeKey } from '@/hooks/useElderlyIds';
import { useToday } from '@/hooks/useToday';
import { useVisits } from '@/hooks/useVisits';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { drainHandoverAudioUploads } from '@/services/handoverAudioUploadWorker';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';

function parseIsoToLocalDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) {
    return new Date();
  }
  return new Date(year, month - 1, day);
}

function formatDisplayTime(date: Date, language: string): string {
  try {
    return new Intl.DateTimeFormat(getDateBcp47Tag(language), {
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

export default function BitacoraScreen() {
  const { t, i18n } = useTranslation(['logbook', 'common', 'errors']);
  const language = i18n.language;
  const { user } = useAuth();
  const { activeElderlyId, canCaregive, canCoordinate } = useCurrentElderlyPermissions();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const { today } = useToday();
  const { visits } = useVisits();
  const scopeKey = useElderlyScopeKey();

  const isDualRole = canCoordinate && canCaregive;
  const referenceToday = useMemo(() => parseIsoToLocalDate(today), [today]);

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

  // Raw reactive WatermelonDB collections
  const [loadedUsers, setLoadedUsers] = useState<Record<string, string>>({});
  const [loadedVitals, setLoadedVitals] = useState<{
    key: string | null;
    records: VitalSign[];
  }>({ key: null, records: [] });
  const [loadedIncidents, setLoadedIncidents] = useState<{
    key: string | null;
    records: Incident[];
  }>({ key: null, records: [] });
  const [loadedTurnovers, setLoadedTurnovers] = useState<{
    key: string | null;
    records: HandoverAudio[];
  }>({ key: null, records: [] });
  const [loadedPrescriptions, setLoadedPrescriptions] = useState<{
    key: string | null;
    records: Prescription[];
  }>({ key: null, records: [] });
  const [loadedAttachments, setLoadedAttachments] = useState<{
    key: string | null;
    records: LogbookAttachment[];
  }>({ key: null, records: [] });
  const [viewerState, setViewerState] = useState<{
    attachments: LogbookAttachmentItem[];
    initialIndex: number;
    authorName: string;
    entryTime: string;
  } | null>(null);
  const [pendingReviewByHandover, setPendingReviewByHandover] = useState<Record<string, number>>(
    {},
  );
  const [isVitalsLoading, setIsVitalsLoading] = useState(true);
  const [isIncidentsLoading, setIsIncidentsLoading] = useState(true);
  const [isTurnoversLoading, setIsTurnoversLoading] = useState(true);

  // Date and category filter states
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [activeCategoryTab, setActiveCategoryTab] = useState<LogbookCategoryTab>('ALL');
  const [vitalFilterState, setVitalFilterState] = useState<{
    elderlyId: string | null;
    types: string[];
  }>({ elderlyId: null, types: [] });
  const { customVitalTypes } = useCustomVitalTypes(selectedElderlyId);
  const { customVitalTypes: entryCustomVitalTypes } = useCustomVitalTypes(
    entryElderlyId ?? selectedElderlyId,
  );
  const customVitalIds = useMemo(() => customVitalTypes.map((item) => item.id), [customVitalTypes]);
  const selectedVitalTypes = useMemo(
    () =>
      vitalFilterState.elderlyId === selectedElderlyId
        ? sanitizeSelectedVitalFilters(vitalFilterState.types, customVitalIds)
        : [],
    [vitalFilterState, selectedElderlyId, customVitalIds],
  );

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setVitalFilterState((prev) =>
        prev.elderlyId === selectedElderlyId ? prev : { elderlyId: selectedElderlyId, types: [] },
      );
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [selectedElderlyId]);

  // Modals state
  const [isNewEntryModalOpen, setIsNewEntryModalOpen] = useState(false);
  const [isVitalSignModalOpen, setIsVitalSignModalOpen] = useState(false);
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);
  const [isTurnoverModalOpen, setIsTurnoverModalOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToastMessage(null), []);

  const currentUserId = user?.userId ?? null;
  const currentUserFirstName = user?.firstName ?? null;
  const fallbackAuthorName =
    currentUserFirstName ??
    (canCoordinate ? t('authorFallback.family') : t('authorFallback.caregiver'));

  const resolveAuthorName = useCallback(
    (caregiverId?: string | null): string => {
      if (caregiverId && loadedUsers[caregiverId]) {
        return loadedUsers[caregiverId];
      }
      if (caregiverId && currentUserId === caregiverId && currentUserFirstName) {
        return currentUserFirstName;
      }
      return fallbackAuthorName;
    },
    [loadedUsers, currentUserId, currentUserFirstName, fallbackAuthorName],
  );

  // Observe local users to show the real author name on each entry
  useEffect(() => {
    if (viewIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<User>('users')
      .query()
      .observeWithColumns(['first_name', 'last_name'])
      .subscribe({
        next: (records) => {
          const map: Record<string, string> = {};
          for (const record of records) {
            const first = record.firstName?.trim();
            if (first) {
              map[record.id] = first;
            }
          }
          setLoadedUsers(map);
        },
        error: (err) => {
          console.warn('[logbook] Error observing users:', err);
        },
      });
    return () => subscription.unsubscribe();
  }, [viewIds.length]);

  // Subscribe reactively to WatermelonDB vital_signs collection
  useEffect(() => {
    if (viewIds.length === 0) {
      return undefined;
    }
    const query = database
      .get<VitalSign>('vital_signs')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)), Q.sortBy('measured_at', Q.desc));
    const subscription = query
      .observeWithColumns([
        'caregiver_id',
        'type',
        'value_primary',
        'value_secondary',
        'unit',
        'measured_at',
        'custom_vital_type_id',
        'custom_name',
      ])
      .subscribe({
        next: (records) => {
          setLoadedVitals({ key: viewKey, records });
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
  }, [viewKey, viewIds]);

  // Subscribe reactively to WatermelonDB incidents collection
  useEffect(() => {
    if (viewIds.length === 0) {
      return undefined;
    }
    const query = database
      .get<Incident>('incidents')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)), Q.sortBy('occurred_at', Q.desc));
    const subscription = query
      .observeWithColumns([
        'caregiver_id',
        'severity',
        'type',
        'description',
        'occurred_at',
        'requires_medical_attention',
      ])
      .subscribe({
        next: (records) => {
          setLoadedIncidents({ key: viewKey, records });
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
  }, [viewKey, viewIds]);

  // Subscribe reactively to WatermelonDB handover_audios collection
  useEffect(() => {
    if (viewIds.length === 0) {
      return undefined;
    }
    const query = database
      .get<HandoverAudio>('handover_audios')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)), Q.sortBy('recorded_at', Q.desc));
    const subscription = query
      .observeWithColumns([
        'caregiver_id',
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
          setLoadedTurnovers({ key: viewKey, records });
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
  }, [viewKey, viewIds]);

  // Subscribe reactively to prescriptions for the "Medicación" highlight in WeekStripCard
  useEffect(() => {
    if (viewIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<Prescription>('prescriptions')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)))
      .observeWithColumns(['start_date', 'end_date'])
      .subscribe({
        next: (records) => {
          setLoadedPrescriptions({ key: viewKey, records });
        },
        error: (err) => {
          console.warn('[logbook] Error observing prescriptions:', err);
        },
      });
    return () => subscription.unsubscribe();
  }, [viewKey, viewIds]);

  // Subscribe to pending handover extractions
  useEffect(() => {
    if (viewIds.length === 0) {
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

  // Subscribe reactively to logbook_attachments for incidents and vital signs
  useEffect(() => {
    if (viewIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<LogbookAttachment>('logbook_attachments')
      .query(Q.where('elderly_id', Q.oneOf(viewIds)), Q.sortBy('created_at', Q.asc))
      .observeWithColumns([
        'entry_type',
        'entry_id',
        'file_name',
        'mime_type',
        'file_size',
        'file_url',
        'local_file_path',
        'url_type',
        'upload_status',
      ])
      .subscribe({
        next: (records) => {
          setLoadedAttachments({ key: viewKey, records });
        },
        error: (err) => {
          console.warn('[logbook] Error observing logbook attachments:', err);
        },
      });
    return () => subscription.unsubscribe();
  }, [viewKey, viewIds]);

  const attachmentsByEntry = useMemo(() => {
    const map = new Map<string, LogbookAttachmentItem[]>();
    if (loadedAttachments.key !== viewKey) {
      return map;
    }
    for (const record of loadedAttachments.records) {
      const key = buildAttachmentEntryKey(record.entryType, record.entryId);
      const list = map.get(key) ?? [];
      list.push({
        id: record.id,
        entryType: record.entryType,
        entryId: record.entryId,
        fileName: record.fileName,
        mimeType: record.mimeType,
        fileSize: record.fileSize,
        fileUrl: record.fileUrl,
        localFilePath: record.localFilePath ?? null,
        urlType: record.urlType,
        uploadStatus: record.uploadStatus,
      });
      map.set(key, list);
    }
    return map;
  }, [loadedAttachments, viewKey]);

  const handleOpenAttachment = useCallback(
    (
      attachments: LogbookAttachmentItem[],
      index: number,
      meta: { authorName: string; entryTime: string },
    ) => {
      setViewerState({
        attachments,
        initialIndex: index,
        authorName: meta.authorName,
        entryTime: meta.entryTime,
      });
    },
    [],
  );

  const customVitalOptions = useMemo<CustomVitalTypeOption[]>(
    () =>
      customVitalTypes.map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
      })),
    [customVitalTypes],
  );

  const modalCustomVitalOptions = useMemo<CustomVitalTypeOption[]>(
    () =>
      entryCustomVitalTypes.map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
      })),
    [entryCustomVitalTypes],
  );

  const customVitalNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of customVitalTypes) {
      map.set(item.id, item.name);
    }
    return map;
  }, [customVitalTypes]);

  // Map raw DB models into UI items with resolved author names
  const vitalSigns = useMemo<VitalSignItem[]>(() => {
    if (loadedVitals.key !== viewKey) return [];
    return loadedVitals.records.map((record) => {
      const isCustom = record.type === 'CUSTOM';
      const typeDef = isCustom ? undefined : VITAL_SIGN_TYPES.find((t) => t.key === record.type);
      const isDual = typeDef?.isDual ?? false;
      const valueDisplay =
        isDual && record.valueSecondary != null
          ? `${record.valuePrimary}/${record.valueSecondary}`
          : `${record.valuePrimary}`;
      const measuredDate = record.measuredAt ? new Date(record.measuredAt) : new Date();
      const customLabel =
        record.customName?.trim() ||
        (record.customVitalTypeId
          ? customVitalNameById.get(record.customVitalTypeId)
          : undefined) ||
        t('customVitals.badge');

      return {
        id: record.id,
        type: (record.type as VitalSignTypeKey) || 'BLOOD_PRESSURE',
        label: isCustom ? customLabel : (typeDef?.label ?? record.type),
        valueDisplay,
        unit: record.unit,
        userName: resolveAuthorName(record.caregiverId),
        time: formatDisplayTime(measuredDate, language),
        measuredAt: measuredDate,
        customVitalTypeId: record.customVitalTypeId ?? null,
        isCustom,
        attachments: attachmentsByEntry.get(buildAttachmentEntryKey('VITAL_SIGN', record.id)) ?? [],
      };
    });
  }, [
    loadedVitals,
    viewKey,
    customVitalNameById,
    t,
    resolveAuthorName,
    language,
    attachmentsByEntry,
  ]);

  const incidents = useMemo<IncidentItem[]>(() => {
    if (loadedIncidents.key !== viewKey) return [];
    return loadedIncidents.records.map((record) => {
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
        userName: resolveAuthorName(record.caregiverId),
        time: formatDisplayTime(occurredDate, language),
        dateStr: formatDisplayTime(occurredDate, language),
        occurredAt: occurredDate,
        attachments: attachmentsByEntry.get(buildAttachmentEntryKey('INCIDENT', record.id)) ?? [],
      };
    });
  }, [loadedIncidents, viewKey, resolveAuthorName, language, attachmentsByEntry]);

  const turnovers = useMemo<TurnoverItem[]>(() => {
    if (loadedTurnovers.key !== viewKey) return [];
    return loadedTurnovers.records.map((record) => {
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
        userName: resolveAuthorName(record.caregiverId),
        dateStr: toLocalDateKey(recordedDate),
        time: formatDisplayTime(recordedDate, language),
        audioUrl: record.audioUrl,
        localAudioPath: record.localAudioPath ?? null,
        urlType: inferredUrlType,
        processingStatus: inferredStatus,
        tags: parseExtractedTags(record.extractedTags),
        summary: record.summaryText ?? null,
        excerpt: record.transcriptionText,
        recordedAt: recordedDate,
      };
    });
  }, [loadedTurnovers, viewKey, resolveAuthorName, language]);

  const prescriptions = useMemo(
    () => (loadedPrescriptions.key === viewKey ? loadedPrescriptions.records : []),
    [loadedPrescriptions, viewKey],
  );

  // Build "Esta semana" WeekStripCard days from real visits + active prescriptions
  const weekStripDays = useMemo(() => {
    const visitDateKeys = new Set<string>();
    for (const visit of visits) {
      if (visit.visitDate) {
        visitDateKeys.add(visit.visitDate);
      }
    }

    const baseWeek = buildLogbookWeekStripDays(
      referenceToday,
      selectedDate,
      visitDateKeys,
      new Set<string>(),
    );
    const medicationDateKeys = new Set<string>();
    for (const day of baseWeek) {
      if (
        prescriptions.some((rx) => isPrescriptionActiveOnIsoDate(rx.startDate, rx.endDate, day.id))
      ) {
        medicationDateKeys.add(day.id);
      }
    }

    return buildLogbookWeekStripDays(
      referenceToday,
      selectedDate,
      visitDateKeys,
      medicationDateKeys,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visits, prescriptions, referenceToday, selectedDate, language]);

  // Filter chips handlers
  const handleToggleVitalType = useCallback(
    (type: string) => {
      setVitalFilterState((prev) => {
        const base =
          prev.elderlyId === selectedElderlyId
            ? sanitizeSelectedVitalFilters(prev.types, customVitalIds)
            : [];
        const nextTypes = base.includes(type) ? base.filter((t) => t !== type) : [...base, type];
        return { elderlyId: selectedElderlyId, types: nextTypes };
      });
    },
    [selectedElderlyId, customVitalIds],
  );

  const handleSelectAllVitalTypes = useCallback(() => {
    setVitalFilterState({ elderlyId: selectedElderlyId, types: [] });
  }, [selectedElderlyId]);

  // Set of dates that have entries (for calendar dots)
  const datesWithEntries = useMemo(() => {
    const set = new Set<string>();
    for (const v of vitalSigns) {
      if (v.measuredAt) set.add(toLocalDateKey(v.measuredAt));
    }
    for (const i of incidents) {
      if (i.occurredAt) set.add(toLocalDateKey(i.occurredAt));
    }
    for (const t of turnovers) {
      if (t.recordedAt) set.add(toLocalDateKey(t.recordedAt));
    }
    return set;
  }, [vitalSigns, incidents, turnovers]);

  // Entries for the currently selected day
  const dayVitalSigns = useMemo(
    () => vitalSigns.filter((v) => isSameLocalCalendarDay(v.measuredAt, selectedDate)),
    [vitalSigns, selectedDate],
  );

  const dayIncidents = useMemo(
    () => incidents.filter((i) => isSameLocalCalendarDay(i.occurredAt, selectedDate)),
    [incidents, selectedDate],
  );

  const dayTurnovers = useMemo(
    () => turnovers.filter((t) => isSameLocalCalendarDay(t.recordedAt, selectedDate)),
    [turnovers, selectedDate],
  );

  // Combined chronologically sorted feed according to active tab (4 Figma tabs)
  const feedItems = useMemo(
    () =>
      buildLogbookFeed({
        activeTab: activeCategoryTab,
        dayVitalSigns,
        dayIncidents,
        dayTurnovers,
        selectedVitalTypes,
      }),
    [activeCategoryTab, dayVitalSigns, dayIncidents, dayTurnovers, selectedVitalTypes],
  );

  const isSelectedToday = isSameLocalCalendarDay(selectedDate, referenceToday);
  const datePillLabel = formatLogbookDatePillLabel(selectedDate, referenceToday);

  const handlePrevDay = useCallback(() => {
    setSelectedDate((current) => {
      const prev = new Date(current);
      prev.setDate(prev.getDate() - 1);
      return prev;
    });
  }, []);

  const handleNextDay = useCallback(() => {
    if (isSelectedToday) return;
    setSelectedDate((current) => {
      const next = new Date(current);
      next.setDate(next.getDate() + 1);
      return next;
    });
  }, [isSelectedToday]);

  const handleSelectWeekDay = useCallback(
    (day: WeekStripDay) => {
      const match = weekStripDays.find((d) => d.id === day.id);
      if (match && !match.disabled) {
        setSelectedDate(match.date);
      }
    },
    [weekStripDays],
  );

  const handleOpenNewEntry = useCallback(() => {
    if (!selectedElderlyId) return;
    setEntryElderlyId(selectedElderlyId);
    setIsNewEntryModalOpen(true);
  }, [selectedElderlyId]);

  // Create Custom Vital Type handler
  const handleCreateCustomVitalType = async (input: {
    name: string;
    unit: string;
  }): Promise<CreateCustomVitalActionResult> => {
    const targetElderlyId = entryElderlyId ?? selectedElderlyId;
    if (!user || !targetElderlyId) {
      return { ok: false, message: t('toasts.selectElderly') };
    }

    try {
      const result = await createCustomVitalType({
        user,
        elderlyId: targetElderlyId,
        name: input.name,
        unit: input.unit,
      });
      if (!result.ok) {
        return result;
      }
      setToastMessage(t('toasts.customVitalCreated'));
      return {
        ok: true,
        item: {
          id: result.record.id,
          name: result.record.name,
          unit: result.record.unit,
        },
      };
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB create custom vital failed:', err);
      return { ok: false, message: t('customVitals.errors.saveFailed') };
    }
  };

  // Save Vital Sign handler
  const handleSaveVitalSign = async (payload: {
    type: VitalSignTypeKey;
    label: string;
    unit: string;
    valueDisplay: string;
    primaryValue: number;
    secondaryValue: number | null;
    customVitalTypeId?: string | null;
    customName?: string | null;
    attachments?: DraftAttachment[];
  }) => {
    const targetElderlyId = entryElderlyId;
    if (!user || !targetElderlyId) {
      setToastMessage(t('toasts.selectElderly'));
      return;
    }

    try {
      await createVitalSignWithAttachments({
        user,
        elderlyId: targetElderlyId,
        payload,
      });

      setSelectedDate(new Date());
      setToastMessage(t('toasts.vitalSaved'));
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB write failed:', err);
      setToastMessage(t('toasts.vitalSaveFailed'));
    }
  };

  // Save Incident handler
  const handleSaveIncident = async (payload: {
    type: IncidentTypeKey;
    severity: IncidentSeverityKey;
    description: string;
    requiresMedicalAttention: boolean;
    attachments?: DraftAttachment[];
  }) => {
    const targetElderlyId = entryElderlyId;
    if (!user || !targetElderlyId) {
      setToastMessage(t('toasts.selectElderly'));
      return;
    }

    try {
      await createIncidentWithAttachments({
        user,
        elderlyId: targetElderlyId,
        payload,
      });

      setSelectedDate(new Date());
      setToastMessage(t('toasts.incidentSaved'));
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB write incident failed:', err);
      setToastMessage(t('toasts.incidentSaveFailed'));
    }
  };

  // Save Handover Audio handler (local storage + PENDING status)
  const handleSaveTurnover = async (payload: TurnoverSavePayload) => {
    const targetElderlyId = entryElderlyId;
    if (!user || !targetElderlyId) {
      setToastMessage(t('toasts.selectElderly'));
      return;
    }
    const caregiverId = user.userId;

    try {
      const collection = database.get<HandoverAudio>('handover_audios');

      await writeLocal(async () => {
        if (!(await fetchElderlyIds(user)).includes(targetElderlyId))
          throw new Error(t('errors:generic.elderlyUnavailable'));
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
      setToastMessage(t('toasts.turnoverSaved'));
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB write handover_audio failed:', err);
      setToastMessage(t('toasts.turnoverSaveFailed'));
    }
  };

  const isLoading = isVitalsLoading || isIncidentsLoading || isTurnoversLoading;
  const hasElderly = Boolean(selectedElderlyId);

  const isVitalsEmptyDueToFilter =
    activeCategoryTab === 'VITALS' &&
    selectedVitalTypes.length > 0 &&
    dayVitalSigns.length > 0 &&
    feedItems.length === 0;

  const emptyStateDetails = useMemo(() => {
    if (isVitalsEmptyDueToFilter) {
      return {
        icon: <Filter size={22} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />,
        title: t('empty.filteredTitle'),
        subtitle: t('empty.filteredSubtitle'),
        showReset: true,
      };
    }

    if (activeCategoryTab === 'VITALS') {
      return {
        icon: <Activity size={22} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />,
        title: t('empty.vitalsTitle'),
        subtitle: canCaregive ? t('empty.vitalsSubtitleCaregiver') : t('empty.vitalsSubtitle'),
        showReset: false,
      };
    }

    if (activeCategoryTab === 'INCIDENTS') {
      return {
        icon: (
          <TriangleAlert size={22} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
        ),
        title: t('empty.incidentsTitle'),
        subtitle: canCaregive
          ? t('empty.incidentsSubtitleCaregiver')
          : t('empty.incidentsSubtitle'),
        showReset: false,
      };
    }

    if (activeCategoryTab === 'TURNOVERS') {
      return {
        icon: <Mic size={22} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />,
        title: t('empty.turnoversTitle'),
        subtitle: canCaregive
          ? t('empty.turnoversSubtitleCaregiver')
          : t('empty.turnoversSubtitle'),
        showReset: false,
      };
    }

    return {
      icon: <CalendarIcon size={22} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />,
      title: t('empty.allTitle'),
      subtitle: canCaregive ? t('empty.allSubtitleCaregiver') : t('empty.allSubtitle'),
      showReset: false,
    };
  }, [isVitalsEmptyDueToFilter, activeCategoryTab, canCaregive, theme.brand.dark, t]);

  if (!user) {
    return (
      <View className="flex-1 items-center justify-center gap-2.5 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <AppText variant="body2" tone="muted">
          {t('screen.loading')}
        </AppText>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface">
      <SuccessToast
        message={toastMessage ?? ''}
        visible={Boolean(toastMessage)}
        onDismiss={dismissToast}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-4 px-5 pt-5"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        {/* 1. Editorial header + Opción A "+ Añadir" pill button for caregiver / combined role */}
        <View className="flex-row items-center justify-between gap-3">
          <AppText variant="title" tone="brandDark" accessibilityRole="header">
            {t('screen.title')}
          </AppText>

          {canCaregive && hasElderly ? (
            isDualRole ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('screen.addEntryA11y')}
                onPress={handleOpenNewEntry}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.96 : 1 }] }]}
              >
                {/* TODO(dual-role-gradient): provisional, revisar estilo final */}
                <DualRoleGradientSurface
                  tone="border"
                  borderRadius={radii.pill}
                  className="min-h-[36px] flex-row items-center justify-center gap-1.5 px-3.5 py-1.5"
                >
                  <Plus
                    size={iconSizes.sm}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.active}
                  />
                  <Text
                    style={{ position: 'relative', zIndex: 1 }}
                    className="font-sans-medium text-[13px] leading-[18px] text-brand-dark"
                  >
                    {t('common:actions.add')}
                  </Text>
                </DualRoleGradientSurface>
              </Pressable>
            ) : (
              <Button
                label={t('common:actions.add')}
                variant="brand"
                size="sm"
                accessibilityLabel={t('screen.addEntryA11y')}
                leftIcon={
                  <Plus
                    size={iconSizes.sm}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.active}
                  />
                }
                onPress={handleOpenNewEntry}
              />
            )
          ) : null}
        </View>

        {scopeKey !== null && !hasElderly ? (
          // TODO(dual-role-gradient): provisional, revisar estilo final
          <DualRoleGradientSurface
            tone="soft"
            borderRadius={radii.card}
            className="p-5"
            style={{ borderWidth: 1.5, borderColor: palette.coordinator.border }}
          >
            <View className="gap-1.5" style={{ position: 'relative', zIndex: 1 }}>
              <AppText variant="subtitle" tone="ink" accessibilityRole="header">
                {t('screen.noElderlyTitle')}
              </AppText>
              <AppText variant="body2" tone="muted">
                {t('screen.noElderlyBody')}
              </AppText>
            </View>
          </DualRoleGradientSurface>
        ) : (
          <>
            {/* 2. "Esta semana" card (Figma WeekStripCard -> navigates to /shifts) */}
            <WeekStripCard
              title={t('common:weekStrip.title')}
              days={weekStripDays}
              dualRole={isDualRole}
              headerAccessibilityLabel={t('screen.weekStripA11y')}
              onHeaderPress={
                canOpenShifts
                  ? () =>
                      router.push({
                        pathname: '/shifts',
                        params: { from: 'logbook', tab: 'visits' },
                      } as Href)
                  : undefined
              }
              onSelectDay={handleSelectWeekDay}
            />

            {/* 3. Full-width date pill selector (< Hoy >) — tapping center opens monthly calendar */}
            <DatePillSelector
              label={datePillLabel}
              dualRole={isDualRole}
              fullWidth
              onPrev={handlePrevDay}
              onNext={handleNextDay}
              nextDisabled={isSelectedToday}
              onLabelPress={() => setIsCalendarOpen(true)}
              labelAccessibilityLabel={t('screen.datePillA11y', { label: datePillLabel })}
              labelAccessibilityHint={t('screen.datePillHint')}
              className="mt-1"
            />

            {/* 4. 4-tab Segmented Control: Todo | Constantes | Incidencias | Traspaso */}
            <LogbookCategoryTabs
              activeTab={activeCategoryTab}
              onChangeTab={setActiveCategoryTab}
              dualRole={isDualRole}
            />

            {/* 5. Vital sign filter chips (exclusively inside "Constantes" tab) */}
            {activeCategoryTab === 'VITALS' ? (
              <VitalSignFilterChips
                selectedTypes={selectedVitalTypes}
                onToggleType={handleToggleVitalType}
                onSelectAll={handleSelectAllVitalTypes}
                customVitalTypes={customVitalOptions}
              />
            ) : null}

            {/* 6. Chronological feed / Loading / Empty state */}
            {isLoading ? (
              <View className="items-center gap-2.5 py-12">
                <ActivityIndicator color={theme.brand.primary} />
                <AppText variant="body2" tone="muted">
                  {t('screen.loading')}
                </AppText>
              </View>
            ) : feedItems.length === 0 ? (
              <Card variant="muted" className="items-center gap-2.5 px-6 py-8">
                <IconBadge icon={emptyStateDetails.icon} tone="brand" size={48} />
                <Text className="text-center font-sans-semibold text-[15px] leading-[21px] text-ink">
                  {emptyStateDetails.title}
                </Text>
                <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
                  {emptyStateDetails.subtitle}
                </Text>
                {emptyStateDetails.showReset ? (
                  <Button
                    label={t('screen.showAllVitals')}
                    variant="brand"
                    size="sm"
                    onPress={handleSelectAllVitalTypes}
                    className="mt-1 self-center"
                  />
                ) : null}
              </Card>
            ) : (
              <View className="gap-3.5">
                {feedItems.map((entry) => {
                  if (entry.kind === 'vital_sign') {
                    return (
                      <VitalSignCard
                        key={entry.id}
                        item={entry.data}
                        onOpenAttachment={handleOpenAttachment}
                      />
                    );
                  }
                  if (entry.kind === 'turnover') {
                    return (
                      <TurnoverCard
                        key={entry.id}
                        item={entry.data}
                        pendingReviewCount={pendingReviewByHandover[entry.data.id] ?? 0}
                        dualRole={isDualRole}
                      />
                    );
                  }
                  return (
                    <IncidentCard
                      key={entry.id}
                      item={entry.data}
                      onOpenAttachment={handleOpenAttachment}
                    />
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Modal: Visor de archivos adjuntos */}
      <AttachmentViewerModal
        visible={viewerState !== null}
        attachments={viewerState?.attachments ?? []}
        initialIndex={viewerState?.initialIndex ?? 0}
        authorName={viewerState?.authorName}
        entryTime={viewerState?.entryTime}
        onClose={() => setViewerState(null)}
      />

      {/* Modal: Calendario mensual para saltar a cualquier fecha */}
      <LogbookCalendarModal
        visible={isCalendarOpen}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onClose={() => setIsCalendarOpen(false)}
        datesWithEntries={datesWithEntries}
      />

      {canCaregive ? (
        <>
          <NewEntryModal
            visible={isNewEntryModalOpen}
            onClose={() => setIsNewEntryModalOpen(false)}
            onSelectVitalSign={() => setIsVitalSignModalOpen(true)}
            onSelectIncident={() => setIsIncidentModalOpen(true)}
            onSelectTurnover={() => setIsTurnoverModalOpen(true)}
          />

          <VitalSignModal
            visible={isVitalSignModalOpen}
            customVitalTypes={modalCustomVitalOptions}
            onCreateCustomVitalType={handleCreateCustomVitalType}
            onClose={() => setIsVitalSignModalOpen(false)}
            onSave={handleSaveVitalSign}
          />

          <IncidentModal
            visible={isIncidentModalOpen}
            onClose={() => setIsIncidentModalOpen(false)}
            onSave={handleSaveIncident}
          />

          <TurnoverRecordModal
            visible={isTurnoverModalOpen}
            onClose={() => setIsTurnoverModalOpen(false)}
            onSave={handleSaveTurnover}
          />
        </>
      ) : null}
    </View>
  );
}
