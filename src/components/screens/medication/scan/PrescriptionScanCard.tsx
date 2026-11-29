import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, type Href } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import { ScanLine } from 'lucide-react-native';
import { Badge, IconBadge, type BadgeTone } from '@/components/ds';
import { database } from '@/database';
import type { PrescriptionScan } from '@/database/models/PrescriptionScan';
import type { PrescriptionScanItem } from '@/database/models/PrescriptionScanItem';
import { SCAN_STATUS_LABELS } from '@/domain/prescriptionScan';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconStrokes, useRoleTheme } from '@/theme';

function badgeToneForScan(
  status: PrescriptionScan['processingStatus'],
  isUnreadable: boolean,
): BadgeTone {
  if (isUnreadable || status === 'ERROR') {
    return 'danger';
  }
  if (status === 'PENDING') {
    return 'warning';
  }
  return 'brand';
}

type Props = {
  scan: PrescriptionScan;
};

export default function PrescriptionScanCard({ scan }: Props) {
  const { t } = useTranslation('medication');
  const router = useRouter();
  const theme = useRoleTheme();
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
  const statusLabel = isUnreadable
    ? t('scan.unreadable')
    : (SCAN_STATUS_LABELS[scan.processingStatus] ?? SCAN_STATUS_LABELS.PENDING);
  const badgeTone = badgeToneForScan(scan.processingStatus, isUnreadable);

  const timeLabel = scan.scannedAt
    ? scan.scannedAt.toLocaleString(getDateBcp47Tag(), {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('scan.card.openA11y')}
      onPress={() =>
        router.push(`/prescription-scan-detail?id=${encodeURIComponent(scan.id)}` as Href)
      }
      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
      className="rounded-compact border border-brand-border/80 bg-brand-soft/45 p-3.5"
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          <IconBadge
            tone="brand"
            size={36}
            icon={<ScanLine size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
          />
          <View className="min-w-0 flex-1">
            <Text
              numberOfLines={1}
              className="font-sans-medium text-[14px] leading-[19px] text-ink"
            >
              {t('scan.card.title')}
            </Text>
            {timeLabel ? (
              <Text className="mt-0.5 font-sans text-[11px] leading-[15px] text-ink-muted">
                {timeLabel}
              </Text>
            ) : null}
          </View>
        </View>
        <Badge
          label={statusLabel}
          tone={badgeTone}
          className="px-2.5 py-0.5"
          textClassName="text-[11px]"
        />
      </View>

      {pendingReviewCount > 0 ? (
        <View className="mt-2.5">
          <Badge
            label={t('history.pendingReview', { count: pendingReviewCount })}
            tone="warning"
            className="px-2.5 py-0.5"
            textClassName="text-[11px]"
          />
        </View>
      ) : null}
    </Pressable>
  );
}
