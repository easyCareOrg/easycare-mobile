import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  AlertCircle,
  ClipboardCheck,
  ClipboardList,
  Droplet,
  Gauge,
  HeartPulse,
  Pill,
  Scale,
  Stethoscope,
  Thermometer,
  Wind,
} from 'lucide-react-native';
import {
  AccordionCard,
  AppText,
  Badge,
  Card,
  IconBadge,
  MetricCard,
  NoticeBanner,
  SectionHeader,
  type BadgeTone,
  type IconBadgeTone,
} from '@/components/ds';
import { SEVERITY_CONFIG } from '@/components/screens/logbook/IncidentCard';
import { INCIDENT_TYPES, VITAL_SIGN_TYPES } from '@/components/screens/logbook/types';
import { DOSE_STATUS_LABELS } from '@/domain/emar';
import { formatVitalUnit } from '@/domain/logbook';
import {
  buildWeeklySummaryLines,
  type DoseRecord,
  type IncidentRecord,
  type VitalAverage,
  type WeeklyReport,
} from '@/domain/weeklyReport';
import { t as translate } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { buildWeeklyLabels } from '@/services/weeklyReports';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

const TIME_ZONE = 'Europe/Madrid';

function formatDay(epochMs: number): string {
  return new Intl.DateTimeFormat(getDateBcp47Tag(), {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(epochMs));
}

function formatTime(epochMs: number): string {
  return new Intl.DateTimeFormat(getDateBcp47Tag(), {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(epochMs));
}

function typeLabel(type: string): string {
  return INCIDENT_TYPES.find((item) => item.key === type)?.label ?? type;
}

// El peso se registra desde el backend y no tiene tipo en el formulario de constantes del móvil.
function extraVitalLabel(type: string): string | undefined {
  return type === 'WEIGHT' ? translate('weeklyReport:shared.weight') : undefined;
}

function vitalLabel(average: VitalAverage): string {
  if (average.type === 'CUSTOM' && average.customName) {
    return average.customName;
  }
  return (
    VITAL_SIGN_TYPES.find((item) => item.key === average.type)?.label ??
    extraVitalLabel(average.type) ??
    average.type
  );
}

function vitalValue(average: VitalAverage): string {
  return average.secondary === null
    ? `${average.primary}`
    : `${average.primary}/${average.secondary}`;
}

function formatVitalCount(count: number): string {
  return translate('weeklyReport:shared.vitalCount', { count });
}

function VitalSignIcon({ type, color }: { type: string; color: string }) {
  const size = iconSizes.md;
  const strokeWidth = iconStrokes.regular;

  switch (type) {
    case 'TEMPERATURE':
      return <Thermometer size={size} color={color} strokeWidth={strokeWidth} />;
    case 'HEART_RATE':
      return <HeartPulse size={size} color={color} strokeWidth={strokeWidth} />;
    case 'BLOOD_PRESSURE':
      return <Activity size={size} color={color} strokeWidth={strokeWidth} />;
    case 'OXYGEN_SATURATION':
      return <Wind size={size} color={color} strokeWidth={strokeWidth} />;
    case 'GLUCOSE':
      return <Droplet size={size} color={color} strokeWidth={strokeWidth} />;
    case 'WEIGHT':
      return <Scale size={size} color={color} strokeWidth={strokeWidth} />;
    case 'CUSTOM':
      return <Gauge size={size} color={color} strokeWidth={strokeWidth} />;
    default:
      return <Activity size={size} color={color} strokeWidth={strokeWidth} />;
  }
}

function ReportProgressTrack({
  percent,
  accessibilityLabel,
}: {
  percent: number | null;
  accessibilityLabel: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent ?? 0)));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: clamped }}
      className="h-2.5 w-full overflow-hidden rounded-chip bg-brand-soft"
    >
      {clamped > 0 ? (
        <View className="h-full rounded-chip bg-brand-dark" style={{ width: `${clamped}%` }} />
      ) : null}
    </View>
  );
}

function dosePresentation(dose: DoseRecord): {
  label: string;
  badgeTone: BadgeTone;
  iconTone: IconBadgeTone;
} {
  if (dose.outcome === 'PENDING') {
    return {
      label: translate('weeklyReport:shared.doseUnrecorded'),
      badgeTone: 'neutral',
      iconTone: 'neutral',
    };
  }
  if (dose.outcome === 'REFUSED') {
    return {
      label: DOSE_STATUS_LABELS[dose.outcome],
      badgeTone: 'danger',
      iconTone: 'danger',
    };
  }
  return {
    label: DOSE_STATUS_LABELS[dose.outcome],
    badgeTone: 'warning',
    iconTone: 'warning',
  };
}

export default function WeeklyReportView({
  report,
  elderlyName,
}: {
  report: WeeklyReport;
  elderlyName: string;
}) {
  const theme = useRoleTheme();
  const { t } = useTranslation('weeklyReport');
  const { tasks, medication } = report;
  const firstName = elderlyName.split(' ')[0];

  if (!report.hasData) {
    return (
      <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
        <IconBadge
          size={52}
          tone="brand"
          icon={
            <ClipboardList
              size={iconSizes.md}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          }
        />
        <AppText
          variant="subtitle"
          tone="brandDark"
          accessibilityRole="header"
          className="text-center"
        >
          {t('view.emptyTitle')}
        </AppText>
        <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
          {t('view.emptyMessage', { name: firstName })}
        </Text>
      </Card>
    );
  }

  const vitalRows: VitalAverage[][] = [];
  for (let index = 0; index < report.vitals.length; index += 2) {
    vitalRows.push(report.vitals.slice(index, index + 2));
  }

  const hasUrgentIncident = report.incidents.some(
    (incident) => incident.severity === 'CRITICAL' || incident.requiresMedicalAttention,
  );

  const tasksExtras = [
    tasks.skipped > 0 ? t('shared.skipped', { total: tasks.skipped }) : null,
    tasks.unrecorded > 0 ? t('shared.unrecorded', { total: tasks.unrecorded }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const summaryLines = buildWeeklySummaryLines(report, buildWeeklyLabels());

  return (
    <View className="gap-5">
      {/* Resumen de la semana */}
      <Card variant="soft" className="gap-3">
        <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
          {t('shared.summaryTitle')}
        </AppText>
        <View className="gap-2">
          {summaryLines.map((line, index) => (
            <View key={`${index}-${line}`} className="flex-row items-start gap-2.5">
              <View className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-dark" />
              <Text className="flex-1 font-sans text-[14px] leading-[20px] text-ink">{line}</Text>
            </View>
          ))}
        </View>
      </Card>

      {/* Cumplimiento: Tareas y Medicación */}
      <View className="flex-row gap-3">
        <Card variant="outlined" className="min-w-0 flex-1 gap-2.5 rounded-card p-4">
          <View className="flex-row items-center gap-2">
            <ClipboardCheck size={17} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text
              numberOfLines={1}
              className="flex-1 font-serif-medium text-[16px] leading-[21px] text-brand-dark"
            >
              {t('shared.tasks')}
            </Text>
          </View>

          {tasks.scheduled === 0 ? (
            <Text className="font-sans text-[13px] leading-[19px] text-ink-muted">
              {t('shared.noTasks')}
            </Text>
          ) : (
            <View className="gap-2">
              <View className="flex-row items-baseline justify-between gap-2">
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="shrink font-sans-bold text-[24px] leading-[30px] text-ink"
                >
                  {tasks.completed}/{tasks.scheduled}
                </Text>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="shrink-0 font-sans-semibold text-[13px] leading-[18px] text-brand-dark"
                >
                  {tasks.percent}%
                </Text>
              </View>

              <ReportProgressTrack
                percent={tasks.percent}
                accessibilityLabel={t('view.tasksProgressA11y', { percent: tasks.percent ?? 0 })}
              />

              {tasksExtras ? (
                <Text className="font-sans text-[12px] leading-[17px] text-ink-muted">
                  {tasksExtras}
                </Text>
              ) : null}
            </View>
          )}
        </Card>

        <Card variant="outlined" className="min-w-0 flex-1 gap-2.5 rounded-card p-4">
          <View className="flex-row items-center gap-2">
            <Pill size={17} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text
              numberOfLines={1}
              className="flex-1 font-serif-medium text-[16px] leading-[21px] text-brand-dark"
            >
              {t('shared.medication')}
            </Text>
          </View>

          {medication.scheduled === 0 ? (
            <Text className="font-sans text-[13px] leading-[19px] text-ink-muted">
              {t('shared.noDoses')}
            </Text>
          ) : (
            <View className="gap-2">
              <View className="flex-row items-baseline justify-between gap-2">
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="shrink font-sans-bold text-[24px] leading-[30px] text-ink"
                >
                  {medication.administered}/{medication.scheduled}
                </Text>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="shrink-0 font-sans-semibold text-[13px] leading-[18px] text-brand-dark"
                >
                  {medication.percent}%
                </Text>
              </View>

              <ReportProgressTrack
                percent={medication.percent}
                accessibilityLabel={t('view.medicationProgressA11y', {
                  percent: medication.percent ?? 0,
                })}
              />

              {medication.notAdministered.length > 0 ? (
                <Text className="font-sans text-[12px] leading-[17px] text-ink-muted">
                  {t('view.notAdministered', { total: medication.notAdministered.length })}
                </Text>
              ) : null}
            </View>
          )}
        </Card>
      </View>

      {/* Constantes vitales · media en cuadrícula de 2 columnas */}
      {report.vitals.length > 0 ? (
        <View className="gap-3">
          <SectionHeader title={t('view.vitalsTitle')} subtitle={t('view.vitalsSubtitle')} />
          <View className="gap-3">
            {vitalRows.map((row, rowIndex) => (
              <View key={`vitals-row-${rowIndex}`} className="flex-row gap-3">
                {row.map((average) => {
                  const label = vitalLabel(average);
                  const displayUnit = formatVitalUnit(average.unit);
                  const formattedValue = displayUnit
                    ? `${vitalValue(average)} ${displayUnit}`
                    : vitalValue(average);
                  const countMeta = formatVitalCount(average.count);

                  return (
                    <MetricCard
                      key={`${average.type}|${average.customVitalTypeId ?? average.customName ?? ''}|${average.unit}`}
                      icon={<VitalSignIcon type={average.type} color={theme.brand.dark} />}
                      label={label}
                      value={formattedValue}
                      meta={countMeta}
                      accessibilityLabel={`${label}: ${formattedValue}, ${countMeta}`}
                      className="min-w-0 flex-1 px-3 py-4"
                    />
                  );
                })}
                {row.length === 1 && report.vitals.length > 1 ? <View className="flex-1" /> : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* Incidencias en acordeón */}
      {report.incidents.length > 0 ? (
        <AccordionCard
          title={t('view.incidents')}
          defaultExpanded
          leading={
            <AlertCircle
              size={20}
              color={hasUrgentIncident ? theme.status.danger : theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          }
          trailingAction={
            <Badge
              label={String(report.incidents.length)}
              tone={hasUrgentIncident ? 'danger' : 'warning'}
              className="px-2.5 py-0.5"
              textClassName="text-[11px] leading-[15px]"
            />
          }
        >
          <View className="gap-0">
            {report.incidents.map((incident, index) => (
              <IncidentRow key={incident.id} incident={incident} showDivider={index > 0} />
            ))}
          </View>
        </AccordionCard>
      ) : null}

      {/* Dosis omitidas en acordeón */}
      {medication.notAdministered.length > 0 ? (
        <AccordionCard
          title={t('view.omittedDoses')}
          defaultExpanded
          leading={<Pill size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
          trailingAction={
            <Badge
              label={String(medication.notAdministered.length)}
              tone="warning"
              className="px-2.5 py-0.5"
              textClassName="text-[11px] leading-[15px]"
            />
          }
        >
          <View className="gap-0">
            {medication.notAdministered.map((dose, index) => (
              <OmittedDoseRow
                key={`${dose.scheduledTime}-${dose.medicationName}-${dose.doseLabel}-${index}`}
                dose={dose}
                showDivider={index > 0}
              />
            ))}
          </View>
        </AccordionCard>
      ) : null}
    </View>
  );
}

function IncidentRow({
  incident,
  showDivider,
}: {
  incident: IncidentRecord;
  showDivider: boolean;
}) {
  const theme = useRoleTheme();
  const { t } = useTranslation('weeklyReport');
  const config = SEVERITY_CONFIG[incident.severity] ?? SEVERITY_CONFIG.LOW;
  const isCritical = incident.severity === 'CRITICAL';

  return (
    <View
      className={['gap-1.5 py-2.5', showDivider ? 'border-t border-brand-border/40 pt-3.5' : 'pt-1']
        .filter(Boolean)
        .join(' ')}
    >
      <View className="flex-row flex-wrap items-center gap-2">
        <AlertCircle
          size={17}
          color={isCritical ? theme.status.danger : theme.brand.dark}
          strokeWidth={iconStrokes.regular}
        />
        <Text className="shrink font-sans-semibold text-[15px] leading-[21px] text-ink">
          {typeLabel(incident.type)}
        </Text>
        <Badge
          label={config.label}
          tone={config.dsTone}
          className="px-2.5 py-0.5"
          textClassName="text-[11px] leading-[15px]"
        />
      </View>

      {incident.requiresMedicalAttention ? (
        <View className="mt-0.5 flex-row items-center gap-1 self-start rounded-pill bg-red-50 px-2.5 py-0.5">
          <Stethoscope size={11} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
          <Text className="font-sans-medium text-[11px] leading-[15px] text-red-700">
            {t('shared.medicalAttention')}
          </Text>
        </View>
      ) : null}

      <Text className="font-sans text-[13px] leading-[19px] text-ink">{incident.description}</Text>

      <Text className="font-sans-medium text-[12px] leading-[16px] text-ink-muted">
        {formatDay(incident.occurredAt)} · {formatTime(incident.occurredAt)}
      </Text>
    </View>
  );
}

function OmittedDoseRow({ dose, showDivider }: { dose: DoseRecord; showDivider: boolean }) {
  const theme = useRoleTheme();
  const status = dosePresentation(dose);
  const iconColor =
    status.iconTone === 'danger'
      ? theme.status.danger
      : status.iconTone === 'neutral'
        ? theme.neutral.muted
        : theme.neutral.ink;

  return (
    <View
      className={['gap-2.5 py-2.5', showDivider ? 'border-t border-brand-border/40 pt-3.5' : 'pt-1']
        .filter(Boolean)
        .join(' ')}
    >
      <View className="flex-row items-start gap-3">
        <IconBadge
          size={34}
          tone={status.iconTone}
          className="mt-0.5 shrink-0"
          icon={<Pill size={16} color={iconColor} strokeWidth={iconStrokes.regular} />}
        />

        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="font-sans-semibold text-[14px] leading-[20px] text-ink">
            {dose.medicationName} {dose.doseLabel}
          </Text>
          <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
            {formatDay(dose.scheduledTime)} · {formatTime(dose.scheduledTime)}
          </Text>
        </View>

        <Badge
          label={status.label}
          tone={status.badgeTone}
          className="shrink-0 px-2.5 py-0.5"
          textClassName="text-[11px] leading-[15px]"
        />
      </View>

      {dose.reason ? <NoticeBanner message={`“${dose.reason}”`} /> : null}
    </View>
  );
}
