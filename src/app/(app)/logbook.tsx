import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, Activity } from 'lucide-react-native';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/auth/AuthContext';
import LogbookHeader from '@/components/screens/logbook/LogbookHeader';
import VitalSignCard from '@/components/screens/logbook/VitalSignCard';
import VitalSignModal from '@/components/screens/logbook/VitalSignModal';
import IncidentCard from '@/components/screens/logbook/IncidentCard';
import IncidentModal from '@/components/screens/logbook/IncidentModal';
import NewEntryModal from '@/components/screens/logbook/NewEntryModal';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import { database } from '@/database';
import type { VitalSign } from '@/database/models/VitalSign';
import type { Incident } from '@/database/models/Incident';
import type { Elderly } from '@/database/models/Elderly';
import { runSyncSafe } from '@/services/syncService';
import { setAuthTokenGetter } from '@/api/client';
import {
  VITAL_SIGN_TYPES,
  INCIDENT_TYPES,
  INCIDENT_SEVERITIES,
  type VitalSignItem,
  type VitalSignTypeKey,
  type IncidentItem,
  type IncidentSeverityKey,
  type IncidentTypeKey,
} from '@/components/screens/logbook/types';

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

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

type FeedEntry =
  | { kind: 'vital_sign'; id: string; timestamp: number; data: VitalSignItem }
  | { kind: 'incident'; id: string; timestamp: number; data: IncidentItem };

export default function BitacoraScreen() {
  const { user, accessToken } = useAuth();
  const [vitalSigns, setVitalSigns] = useState<VitalSignItem[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [isVitalsLoading, setIsVitalsLoading] = useState(true);
  const [isIncidentsLoading, setIsIncidentsLoading] = useState(true);

  // Modals state
  const [isNewEntryModalOpen, setIsNewEntryModalOpen] = useState(false);
  const [isVitalSignModalOpen, setIsVitalSignModalOpen] = useState(false);
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const authorName = user?.firstName ? user.firstName : 'Cuidador';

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

  // Subscribe reactively to WatermelonDB vital_signs collection
  useEffect(() => {
    const query = database.get<VitalSign>('vital_signs').query(Q.sortBy('measured_at', Q.desc));
    const subscription = query.observe().subscribe({
      next: (records) => {
        setVitalSigns(records.map(mapVitalRecordToItem));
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
  }, [mapVitalRecordToItem]);

  // Subscribe reactively to WatermelonDB incidents collection
  useEffect(() => {
    const query = database.get<Incident>('incidents').query(Q.sortBy('occurred_at', Q.desc));
    const subscription = query.observe().subscribe({
      next: (records) => {
        setIncidents(records.map(mapIncidentRecordToItem));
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
  }, [mapIncidentRecordToItem]);

  // Keep Axios auth token getter in sync with active session
  useEffect(() => {
    if (accessToken) {
      setAuthTokenGetter(() => accessToken);
    }
  }, [accessToken]);

  // Combined chronologically sorted feed
  const feedItems = useMemo<FeedEntry[]>(() => {
    const list: FeedEntry[] = [];

    vitalSigns.forEach((item) => {
      list.push({
        kind: 'vital_sign',
        id: `vital-${item.id}`,
        timestamp: 0,
        data: item,
      });
    });

    incidents.forEach((item) => {
      list.push({
        kind: 'incident',
        id: `incident-${item.id}`,
        timestamp: item.occurredAt ? item.occurredAt.getTime() : 0,
        data: item,
      });
    });

    return list;
  }, [vitalSigns, incidents]);

  // Save Vital Sign handler
  const handleSaveVitalSign = async (payload: {
    type: VitalSignTypeKey;
    label: string;
    unit: string;
    valueDisplay: string;
    primaryValue: number;
    secondaryValue: number | null;
  }) => {
    let targetElderlyId: string | null = null;
    try {
      const elderlies = await database.get<Elderly>('elderlies').query().fetch();
      if (elderlies.length > 0) {
        targetElderlyId = elderlies[0].id;
      }
    } catch (err) {
      console.warn('[BitacoraScreen] Error loading elderlies:', err);
    }

    if (!targetElderlyId) {
      targetElderlyId = 'e1de411e-0000-4000-8000-000000000001';
    }

    const caregiverId = user?.userId ?? '603a64e1-578f-4e8a-bb04-83c36c98b290';

    try {
      const collection = database.get<VitalSign>('vital_signs');
      const newId = generateUuid();

      await database.write(async () => {
        await collection.create((record) => {
          record._raw.id = newId;
          record.elderlyId = targetElderlyId;
          record.caregiverId = caregiverId;
          record.type = payload.type;
          record.valuePrimary = payload.primaryValue;
          record.valueSecondary = payload.secondaryValue;
          record.unit = payload.unit;
          record.measuredAt = new Date();
        });
      });

      setToastMessage('Constante registrada con éxito');

      if (accessToken) {
        setAuthTokenGetter(() => accessToken);
      }
      void runSyncSafe();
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
    let targetElderlyId: string | null = null;
    try {
      const elderlies = await database.get<Elderly>('elderlies').query().fetch();
      if (elderlies.length > 0) {
        targetElderlyId = elderlies[0].id;
      }
    } catch (err) {
      console.warn('[BitacoraScreen] Error loading elderlies:', err);
    }

    if (!targetElderlyId) {
      targetElderlyId = 'e1de411e-0000-4000-8000-000000000001';
    }

    const caregiverId = user?.userId ?? '603a64e1-578f-4e8a-bb04-83c36c98b290';

    try {
      const collection = database.get<Incident>('incidents');
      const newId = generateUuid();

      await database.write(async () => {
        await collection.create((record) => {
          record._raw.id = newId;
          record.elderlyId = targetElderlyId;
          record.caregiverId = caregiverId;
          record.type = payload.type;
          record.severity = payload.severity;
          record.description = payload.description;
          record.occurredAt = new Date();
          record.requiresMedicalAttention = payload.requiresMedicalAttention;
        });
      });

      setToastMessage('Incidencia registrada con éxito');

      if (accessToken) {
        setAuthTokenGetter(() => accessToken);
      }
      void runSyncSafe();
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB write incident failed:', err);
      setToastMessage('Error al guardar la incidencia');
    }
  };

  const isLoading = isVitalsLoading || isIncidentsLoading;

  if (!user) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <Text className="text-slate-500">Cargando bitácora...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-slate-50">
      {/* Top Header Bar */}
      <LogbookHeader />

      {/* Floating Success Feedback Toast */}
      <SuccessToast
        message={toastMessage ?? ''}
        visible={Boolean(toastMessage)}
        onDismiss={() => setToastMessage(null)}
      />

      <View className="flex-1 px-5 pt-4">
        {/* Title and subtitle */}
        <View className="mb-4">
          <Text className="text-2xl font-bold tracking-tight text-slate-900">Bitácora</Text>
          <Text className="mt-0.5 text-xs text-slate-500">
            Registro de constantes, incidencias y traspasos de turno
          </Text>
        </View>

        {/* Content */}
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
            {/* Empty state if no vitals and no incidents */}
            {feedItems.length === 0 ? (
              <View className="items-center justify-center px-6 py-10">
                <View className="mb-4 h-16 w-16 items-center justify-center rounded-2xl bg-teal-50">
                  <Activity size={32} color="#0d9488" strokeWidth={2.2} />
                </View>
                <Text className="text-center text-base font-bold text-slate-800">
                  No hay entradas registradas
                </Text>
                <Text className="mt-1 text-center text-xs leading-5 text-slate-400">
                  Pulsa el botón "+" en la esquina inferior derecha para registrar una constante o
                  incidencia.
                </Text>
              </View>
            ) : (
              feedItems.map((entry) => {
                if (entry.kind === 'vital_sign') {
                  return <VitalSignCard key={entry.id} item={entry.data} />;
                }
                return <IncidentCard key={entry.id} item={entry.data} />;
              })
            )}
          </ScrollView>
        )}
      </View>

      {/* Floating Action Button (+) opens NewEntryModal selection sheet */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Nueva entrada en bitácora"
        className="absolute bottom-6 right-6 h-14 w-14 items-center justify-center rounded-full bg-teal-700 shadow-xl shadow-teal-900 active:bg-teal-800"
        onPress={() => setIsNewEntryModalOpen(true)}
      >
        <Plus size={28} color="white" />
      </Pressable>

      {/* Modal: Selector de tipo de entrada (mockup de acceso) */}
      <NewEntryModal
        visible={isNewEntryModalOpen}
        onClose={() => setIsNewEntryModalOpen(false)}
        onSelectVitalSign={() => setIsVitalSignModalOpen(true)}
        onSelectIncident={() => setIsIncidentModalOpen(true)}
        onSelectTurnover={() => {
          setToastMessage('Función de traspaso de turno próximamente');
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
    </SafeAreaView>
  );
}
