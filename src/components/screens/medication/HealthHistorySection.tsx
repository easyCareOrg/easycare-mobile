import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import { ArrowUpRight, Download, Plus, ScanLine } from 'lucide-react-native';
import { AccordionCard, AppText, Badge, Button, SectionHeader } from '@/components/ds';
import { database } from '@/database';
import type { PrescriptionScan } from '@/database/models/PrescriptionScan';
import type { PrescriptionScanItem } from '@/database/models/PrescriptionScanItem';
import { observeScansForElderly } from '@/database/repositories/prescriptionScans';
import { formatRangeLabel } from '@/domain/weeklyReport';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { exportWeeklyReportPdf } from '@/services/weeklyReportPdf';
import { listWeeklyReports, type StoredWeeklyReport } from '@/services/weeklyReports';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import PrescriptionScanCard from './scan/PrescriptionScanCard';

type Props = {
  elderlyId: string;
  canCoordinate: boolean;
  isDualRole: boolean;
  allergiesCount: number;
  isScanning: boolean;
  onOpenHistoryActions: () => void;
  onScanPrescription: () => void;
  onOpenEmergencyCard: () => void;
  onOpenWeeklyReports: (autoGenerate?: boolean) => void;
  onToast: (message: string) => void;
};

type DocumentLinkRowProps = {
  title: string;
  subtitle?: string | null;
  chipLabel: string;
  accessibilityLabel: string;
  onPress: () => void;
};

function DocumentLinkRow({
  title,
  subtitle,
  chipLabel,
  accessibilityLabel,
  onPress,
}: DocumentLinkRowProps) {
  const theme = useRoleTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className="min-h-[36px] flex-row items-center justify-between gap-3 py-1 active:opacity-70"
    >
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="font-sans text-[13px] leading-[18px] text-ink">
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            className="mt-0.5 font-sans text-[11px] leading-[15px] text-ink-muted"
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View className="shrink-0 flex-row items-center gap-2">
        <ArrowUpRight
          size={iconSizes.sm}
          color={theme.brand.dark}
          strokeWidth={iconStrokes.regular}
        />
        <View className="min-w-[55px] items-center justify-center rounded-compact bg-brand-soft px-2.5 py-0.5">
          <Text className="font-sans text-[12px] leading-[16px] text-brand-dark">{chipLabel}</Text>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Sección «Historial médico» de Salud (Figma `Salud COORDINADOR 7` & `salud CUIDADOR 11`):
 * - Ambos roles: acordeón «Documentación» conectado a la ficha de emergencia (`/emergency-card`).
 * - Coordinador (y rol combinado): botón de menú «Gestionar documentación +», acordeón «Recetas médicas»
 *   conectado al escáner de recetas y acordeón «Informes médicos» conectado a los informes semanales en PDF.
 */
export function HealthHistorySection({
  elderlyId,
  canCoordinate,
  isDualRole,
  allergiesCount,
  isScanning,
  onOpenHistoryActions,
  onScanPrescription,
  onOpenEmergencyCard,
  onOpenWeeklyReports,
  onToast,
}: Props) {
  const { t } = useTranslation('medication');
  const theme = useRoleTheme();

  const [loadedScans, setLoadedScans] = useState<{
    elderlyId: string;
    records: PrescriptionScan[];
  } | null>(null);
  const [loadedPendingCount, setLoadedPendingCount] = useState<{
    elderlyId: string;
    count: number;
  } | null>(null);
  const [loadedReports, setLoadedReports] = useState<{
    elderlyId: string;
    records: StoredWeeklyReport[];
  } | null>(null);
  const [exportingReportId, setExportingReportId] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportingRef = useRef(false);

  useEffect(() => {
    if (!canCoordinate) {
      return undefined;
    }

    const scansSub = observeScansForElderly(elderlyId).subscribe({
      next: (records) => setLoadedScans({ elderlyId, records: [...records] }),
      error: (err) => {
        console.warn('[HealthHistorySection] Could not observe prescription scans', err);
        setLoadedScans({ elderlyId, records: [] });
      },
    });

    const pendingSub = database
      .get<PrescriptionScanItem>('prescription_scan_items')
      .query(
        Q.where('elderly_id', elderlyId),
        Q.where('status', Q.oneOf(['PENDING_REVIEW', 'DUPLICATE'])),
      )
      .observeCount(false)
      .subscribe({
        next: (count) => setLoadedPendingCount({ elderlyId, count }),
        error: () => setLoadedPendingCount({ elderlyId, count: 0 }),
      });

    return () => {
      scansSub.unsubscribe();
      pendingSub.unsubscribe();
    };
  }, [canCoordinate, elderlyId]);

  useFocusEffect(
    useCallback(() => {
      if (!canCoordinate) {
        return undefined;
      }
      let cancelled = false;
      listWeeklyReports(elderlyId).then(
        (records) => {
          if (!cancelled) {
            setLoadedReports({ elderlyId, records });
          }
        },
        () => {
          if (!cancelled) {
            setLoadedReports({ elderlyId, records: [] });
          }
        },
      );
      return () => {
        cancelled = true;
      };
    }, [canCoordinate, elderlyId]),
  );

  const scans = loadedScans?.elderlyId === elderlyId ? loadedScans.records : [];
  const pendingScanItemsCount =
    loadedPendingCount?.elderlyId === elderlyId ? loadedPendingCount.count : 0;
  const reports = loadedReports?.elderlyId === elderlyId ? loadedReports.records : null;

  const handleExportPdf = useCallback(
    async (record: StoredWeeklyReport) => {
      if (exportingRef.current) {
        return;
      }
      if (!record.report.hasData) {
        onToast(t('history.reportNoData'));
        return;
      }
      exportingRef.current = true;
      setExportingReportId(record.id);
      setExportError(null);
      try {
        await exportWeeklyReportPdf(record);
      } catch (err) {
        console.warn('[HealthHistorySection] Could not export weekly report PDF', err);
        setExportError(t('history.pdfFailed'));
      } finally {
        exportingRef.current = false;
        setExportingReportId(null);
      }
    },
    [onToast, t],
  );

  const allergiesSubtitle =
    allergiesCount > 0 ? t('history.allergiesCount', { count: allergiesCount }) : null;

  return (
    <View className="gap-4">
      <SectionHeader title={t('history.title')} />

      {canCoordinate ? (
        <Button
          label={t('history.manageDocs')}
          variant="brand"
          size="sm"
          rightIcon={<Plus size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
          onPress={onOpenHistoryActions}
        />
      ) : null}

      <View className="gap-3">
        <AccordionCard title={t('history.documentation')} defaultExpanded dualRole={isDualRole}>
          <View className="gap-2">
            <DocumentLinkRow
              title={t('history.idCard')}
              chipLabel={t('history.view')}
              accessibilityLabel={t('history.idCardA11y')}
              onPress={onOpenEmergencyCard}
            />
            <DocumentLinkRow
              title={t('history.allergyCard')}
              subtitle={allergiesSubtitle}
              chipLabel={t('history.view')}
              accessibilityLabel={
                allergiesSubtitle
                  ? t('history.allergyCardWithCountA11y', { summary: allergiesSubtitle })
                  : t('history.allergyCardA11y')
              }
              onPress={onOpenEmergencyCard}
            />
          </View>
        </AccordionCard>

        {canCoordinate ? (
          <>
            <AccordionCard
              title={t('history.prescriptions')}
              defaultExpanded={false}
              trailingAction={
                pendingScanItemsCount > 0 ? (
                  <Badge
                    label={t('history.pendingReview', { count: pendingScanItemsCount })}
                    tone="warning"
                    className="px-2.5 py-0.5"
                    textClassName="text-[11px]"
                  />
                ) : undefined
              }
            >
              <Button
                label={isScanning ? t('history.scanning') : t('historyActions.scan')}
                accessibilityLabel={t('historyActions.scan')}
                variant="brand"
                size="sm"
                disabled={isScanning}
                leftIcon={
                  <ScanLine size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                }
                onPress={onScanPrescription}
              />

              {scans.length === 0 ? (
                <Text className="font-sans text-[12px] leading-[18px] text-ink-muted">
                  {t('history.noScans')}
                </Text>
              ) : (
                <View className="gap-2.5">
                  {scans.map((scan) => (
                    <PrescriptionScanCard key={scan.id} scan={scan} />
                  ))}
                </View>
              )}
            </AccordionCard>

            <AccordionCard
              title={t('history.reports')}
              defaultExpanded={false}
              trailingAction={
                reports && reports.length > 0 ? (
                  <Badge
                    label={String(reports.length)}
                    tone="brand"
                    className="px-2 py-0.5"
                    textClassName="text-[11px]"
                  />
                ) : undefined
              }
            >
              {reports === null ? (
                <View className="items-center py-3">
                  <ActivityIndicator size="small" color={theme.brand.primary} />
                </View>
              ) : reports.length === 0 ? (
                <Text className="font-sans text-[12px] leading-[18px] text-ink-muted">
                  {t('history.noReports')}
                </Text>
              ) : (
                <View className="gap-2.5">
                  {reports.map((record) => {
                    const rangeLabel = formatRangeLabel(record.report.range, getDateBcp47Tag());
                    const isExportingThis = exportingReportId === record.id;

                    return (
                      <View
                        key={record.id}
                        className="min-h-[38px] flex-row items-center justify-between gap-3 py-0.5"
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('history.openReportA11y', { range: rangeLabel })}
                          onPress={() => onOpenWeeklyReports(false)}
                          className="min-w-0 flex-1 active:opacity-70"
                        >
                          <Text
                            numberOfLines={1}
                            className="font-sans text-[13px] leading-[18px] text-ink"
                          >
                            {rangeLabel}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="mt-0.5 font-sans text-[11px] leading-[15px] text-ink-muted"
                          >
                            {t('history.reportSummary', {
                              medsDone: record.report.medication.administered,
                              medsTotal: record.report.medication.scheduled,
                              tasksDone: record.report.tasks.completed,
                              tasksTotal: record.report.tasks.scheduled,
                            })}
                          </Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('history.exportReportA11y', { range: rangeLabel })}
                          disabled={exportingReportId !== null}
                          onPress={() => void handleExportPdf(record)}
                          className="shrink-0 flex-row items-center gap-2 py-1 active:opacity-70 disabled:opacity-50"
                        >
                          {isExportingThis ? (
                            <ActivityIndicator size="small" color={theme.brand.dark} />
                          ) : (
                            <Download
                              size={iconSizes.sm}
                              color={theme.brand.dark}
                              strokeWidth={iconStrokes.regular}
                            />
                          )}
                          <View className="min-w-[55px] items-center justify-center rounded-compact bg-brand-soft px-2.5 py-0.5">
                            <Text className="font-sans text-[12px] leading-[16px] text-brand-dark">
                              PDF
                            </Text>
                          </View>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}

              {exportError ? (
                <View
                  accessibilityRole="alert"
                  className="rounded-compact border border-red-200 bg-red-50 px-3 py-2"
                >
                  <AppText variant="body2" tone="danger">
                    {exportError}
                  </AppText>
                </View>
              ) : null}

              <View className="flex-row flex-wrap items-center gap-2 pt-1">
                <Button
                  label={t('history.generateReport')}
                  variant="brand"
                  size="sm"
                  leftIcon={
                    <Plus size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                  }
                  onPress={() => onOpenWeeklyReports(true)}
                />
                {reports && reports.length > 0 ? (
                  <Button
                    label={t('history.viewAll')}
                    variant="ghost"
                    size="sm"
                    onPress={() => onOpenWeeklyReports(false)}
                  />
                ) : null}
              </View>
            </AccordionCard>
          </>
        ) : null}
      </View>
    </View>
  );
}
