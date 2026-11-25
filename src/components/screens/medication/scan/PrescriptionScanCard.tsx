import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import { ScanLine } from 'lucide-react-native';
import { database } from '@/database';
import type { PrescriptionScan } from '@/database/models/PrescriptionScan';
import type { PrescriptionScanItem } from '@/database/models/PrescriptionScanItem';
import { SCAN_STATUS_LABELS } from '@/domain/prescriptionScan';

const STATUS_BADGE: Record<
  PrescriptionScan['processingStatus'],
  { label: string; bgClass: string; textClass: string; dotColor: string }
> = {
  PENDING: {
    label: SCAN_STATUS_LABELS.PENDING,
    bgClass: 'bg-amber-100/90',
    textClass: 'text-amber-800',
    dotColor: '#d97706',
  },
  UPLOADING: {
    label: SCAN_STATUS_LABELS.UPLOADING,
    bgClass: 'bg-sky-100/90',
    textClass: 'text-sky-800',
    dotColor: '#0284c7',
  },
  UPLOADED: {
    label: SCAN_STATUS_LABELS.UPLOADED,
    bgClass: 'bg-indigo-100/90',
    textClass: 'text-indigo-800',
    dotColor: '#4f46e5',
  },
  PROCESSING: {
    label: SCAN_STATUS_LABELS.PROCESSING,
    bgClass: 'bg-purple-100/90',
    textClass: 'text-purple-800',
    dotColor: '#7c3aed',
  },
  EXTRACTING: {
    label: SCAN_STATUS_LABELS.EXTRACTING,
    bgClass: 'bg-violet-100/90',
    textClass: 'text-violet-800',
    dotColor: '#6d28d9',
  },
  COMPLETED: {
    label: SCAN_STATUS_LABELS.COMPLETED,
    bgClass: 'bg-emerald-100/90',
    textClass: 'text-emerald-800',
    dotColor: '#059669',
  },
  ERROR: {
    label: SCAN_STATUS_LABELS.ERROR,
    bgClass: 'bg-rose-100/90',
    textClass: 'text-rose-800',
    dotColor: '#e11d48',
  },
};

type Props = {
  scan: PrescriptionScan;
};

export default function PrescriptionScanCard({ scan }: Props) {
  const router = useRouter();
  const [pendingReviewCount, setPendingReviewCount] = useState(0);

  useEffect(() => {
    const sub = database
      .get<PrescriptionScanItem>('prescription_scan_items')
      .query(
        Q.where('prescription_scan_id', scan.id),
        Q.where('status', Q.oneOf(['PENDING_REVIEW', 'DUPLICATE'])),
      )
      .observeCount(false)
      .subscribe(setPendingReviewCount);
    return () => sub.unsubscribe();
  }, [scan.id]);

  const isUnreadable = scan.processingStatus === 'COMPLETED' && scan.failureCode === 'UNREADABLE';
  const badge = isUnreadable
    ? {
        label: 'No legible',
        bgClass: 'bg-rose-100/90',
        textClass: 'text-rose-800',
        dotColor: '#e11d48',
      }
    : (STATUS_BADGE[scan.processingStatus] ?? STATUS_BADGE.PENDING);

  const timeLabel = scan.scannedAt
    ? scan.scannedAt.toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir detalle del escaneo de receta"
      onPress={() =>
        router.push(`/prescription-scan-detail?id=${encodeURIComponent(scan.id)}` as Href)
      }
      className="mb-3 rounded-2xl border border-teal-200/80 bg-teal-50/40 p-4 active:opacity-95"
    >
      <View className="flex-row items-center justify-between">
        <View className="mr-2 flex-1 flex-row items-center">
          <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-teal-100/90">
            <ScanLine size={20} color="#0f766e" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-slate-800">Escaneo de receta</Text>
            <Text className="mt-0.5 text-xs text-slate-400">{timeLabel}</Text>
          </View>
        </View>
        <View className={`flex-row items-center gap-1.5 rounded-full px-2.5 py-1 ${badge.bgClass}`}>
          <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: badge.dotColor }} />
          <Text className={`text-[11px] font-bold ${badge.textClass}`}>{badge.label}</Text>
        </View>
      </View>

      {pendingReviewCount > 0 ? (
        <View className="mt-3 self-start rounded-full bg-amber-100 px-2.5 py-1">
          <Text className="text-[11px] font-bold text-amber-800">
            {pendingReviewCount} por revisar
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
