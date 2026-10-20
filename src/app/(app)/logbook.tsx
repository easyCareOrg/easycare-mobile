import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, Activity } from 'lucide-react-native';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/auth/AuthContext';
import LogbookHeader from '@/components/screens/logbook/LogbookHeader';
import VitalSignCard from '@/components/screens/logbook/VitalSignCard';
import VitalSignModal from '@/components/screens/logbook/VitalSignModal';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import { database } from '@/database';
import type { VitalSign } from '@/database/models/VitalSign';
import type { Elderly } from '@/database/models/Elderly';
import { runSyncSafe } from '@/services/syncService';
import { setAuthTokenGetter } from '@/api/client';
import {
  VITAL_SIGN_TYPES,
  type VitalSignItem,
  type VitalSignTypeKey,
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

export default function BitacoraScreen() {
  const { user, accessToken } = useAuth();
  const [vitalSigns, setVitalSigns] = useState<VitalSignItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isVitalSignModalOpen, setIsVitalSignModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const authorName = user?.firstName ? user.firstName : 'Cuidador';

  // Helper to map a WatermelonDB VitalSign record into UI VitalSignItem
  const mapRecordToItem = useCallback(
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

  // Subscribe reactively to WatermelonDB vital_signs collection
  useEffect(() => {
    const query = database.get<VitalSign>('vital_signs').query(Q.sortBy('measured_at', Q.desc));
    const subscription = query.observe().subscribe({
      next: (records) => {
        setVitalSigns(records.map(mapRecordToItem));
        setIsLoading(false);
      },
      error: (err) => {
        console.warn('[logbook] Error observing vital signs:', err);
        setIsLoading(false);
      },
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [mapRecordToItem]);

  // Keep Axios auth token getter in sync with the active session
  useEffect(() => {
    if (accessToken) {
      setAuthTokenGetter(() => accessToken);
    }
  }, [accessToken]);

  const handleSaveVitalSign = async (payload: {
    type: VitalSignTypeKey;
    label: string;
    unit: string;
    valueDisplay: string;
    primaryValue: number;
    secondaryValue: number | null;
  }) => {
    // 1. Resolve elderly ID if available in local DB (or fallback to active demo UUID)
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

    // 2. Persist to WatermelonDB locally with a valid UUID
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

      // Show success feedback
      setToastMessage('Constante registrada con éxito');

      // 3. Sync changes to backend via sync API (fire-and-forget, safe)
      if (accessToken) {
        setAuthTokenGetter(() => accessToken);
      }
      void runSyncSafe();
    } catch (err) {
      console.error('[BitacoraScreen] WatermelonDB write failed:', err);
      setToastMessage('Error al guardar la constante');
    }
  };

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
          <Text className="mt-0.5 text-xs text-slate-500">Registro de constantes vitales</Text>
        </View>

        {/* Content */}
        {isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#0d9488" />
            <Text className="mt-3 text-sm text-slate-500">Cargando constantes...</Text>
          </View>
        ) : vitalSigns.length === 0 ? (
          <View className="flex-1 items-center justify-center px-6">
            <View className="mb-4 h-16 w-16 items-center justify-center rounded-2xl bg-teal-50">
              <Activity size={32} color="#0d9488" strokeWidth={2.2} />
            </View>
            <Text className="text-center text-base font-bold text-slate-800">
              No hay constantes registradas
            </Text>
            <Text className="mt-1 text-center text-xs leading-5 text-slate-400">
              Pulsa el botón "+" en la esquina inferior derecha para registrar la primera constante
              vital.
            </Text>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 110 }}
          >
            {vitalSigns.map((item) => (
              <VitalSignCard key={item.id} item={item} />
            ))}
          </ScrollView>
        )}
      </View>

      {/* Floating Action Button (+) opens vital sign registration directly */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Registrar constante vital"
        className="absolute bottom-6 right-6 h-14 w-14 items-center justify-center rounded-full bg-teal-700 shadow-xl shadow-teal-900 active:bg-teal-800"
        onPress={() => setIsVitalSignModalOpen(true)}
      >
        <Plus size={28} color="white" />
      </Pressable>

      {/* Form modal: Constante vital */}
      <VitalSignModal
        visible={isVitalSignModalOpen}
        onClose={() => setIsVitalSignModalOpen(false)}
        onSave={handleSaveVitalSign}
      />
    </SafeAreaView>
  );
}
