import { Text, View } from 'react-native';
import { AlertTriangle, Stethoscope } from 'lucide-react-native';
import { colors, ui } from '@/constants/theme';
import { SEVERITY_CONFIG } from '@/components/screens/logbook/IncidentCard';
import { INCIDENT_TYPES, VITAL_SIGN_TYPES } from '@/components/screens/logbook/types';
import { DOSE_STATUS_LABELS } from '@/domain/emar';
import type { IncidentRecord, VitalAverage, WeeklyReport } from '@/domain/weeklyReport';

const TIME_ZONE = 'Europe/Madrid';

function formatDay(epochMs: number): string {
  return new Intl.DateTimeFormat('es-ES', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(epochMs));
}

function formatTime(epochMs: number): string {
  return new Intl.DateTimeFormat('es-ES', {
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
const EXTRA_VITAL_LABELS: Record<string, string> = { WEIGHT: 'Peso' };

function vitalLabel(type: string): string {
  return (
    VITAL_SIGN_TYPES.find((item) => item.key === type)?.label ?? EXTRA_VITAL_LABELS[type] ?? type
  );
}

function vitalValue(average: VitalAverage): string {
  return average.secondary === null
    ? `${average.primary}`
    : `${average.primary}/${average.secondary}`;
}

function ProgressBar({ percent }: { percent: number | null }) {
  return (
    <View className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
      <View
        className="h-1.5 rounded-full"
        style={{
          width: `${percent ?? 0}%`,
          backgroundColor: colors.primary,
        }}
      />
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <Text className="text-sm font-semibold text-slate-500">{children}</Text>;
}

export default function WeeklyReportView({
  report,
  elderlyName,
}: {
  report: WeeklyReport;
  elderlyName: string;
}) {
  const { tasks, medication } = report;
  const firstName = elderlyName.split(' ')[0];

  if (!report.hasData) {
    return (
      <View className="items-center px-6 py-12">
        <Text className="text-center text-base font-bold text-slate-800">
          Sin registros esta semana
        </Text>
        <Text className="mt-1.5 text-center text-xs leading-5 text-slate-400">
          Cuando se registre actividad de {firstName} podrás ver su informe.
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-4">
      <View className={ui.card}>
        <SectionTitle>Resumen de la semana</SectionTitle>
        <View className="mt-2 gap-1.5">
          {report.summary.map((line) => (
            <Text key={line} className="text-sm leading-5 text-slate-700">
              {line}
            </Text>
          ))}
        </View>
      </View>

      <View className="flex-row gap-3">
        <View className={`${ui.card} flex-1`}>
          <SectionTitle>Tareas</SectionTitle>
          {tasks.scheduled === 0 ? (
            <Text className="mt-1 text-sm text-slate-500">Sin tareas programadas</Text>
          ) : (
            <>
              <Text className="mt-1 text-2xl font-bold text-slate-900">
                {tasks.completed}/{tasks.scheduled}
              </Text>
              <ProgressBar percent={tasks.percent} />
              <Text className="mt-1.5 text-xs text-slate-500">{tasks.percent}%</Text>
              {(tasks.skipped > 0 || tasks.unrecorded > 0) && (
                <Text className="mt-1 text-xs text-slate-500">
                  {[
                    tasks.skipped > 0 ? `${tasks.skipped} saltadas` : null,
                    tasks.unrecorded > 0 ? `${tasks.unrecorded} sin registrar` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              )}
            </>
          )}
        </View>

        <View className={`${ui.card} flex-1`}>
          <SectionTitle>Medicación</SectionTitle>
          {medication.scheduled === 0 ? (
            <Text className="mt-1 text-sm text-slate-500">Sin dosis programadas</Text>
          ) : (
            <>
              <Text className="mt-1 text-2xl font-bold text-slate-900">
                {medication.administered}/{medication.scheduled}
              </Text>
              <ProgressBar percent={medication.percent} />
              <Text className="mt-1.5 text-xs text-slate-500">{medication.percent}%</Text>
            </>
          )}
        </View>
      </View>

      {report.vitals.length > 0 && (
        <View className={ui.card}>
          <SectionTitle>Constantes vitales · media</SectionTitle>
          <View className="mt-2 gap-2.5">
            {report.vitals.map((average) => (
              <View
                key={`${average.type}|${average.unit}`}
                className="flex-row items-center justify-between"
              >
                <Text className="text-sm text-slate-600">{vitalLabel(average.type)}</Text>
                <Text className="text-base font-bold text-slate-900">
                  {vitalValue(average)} {average.unit}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {report.incidents.length > 0 && (
        <View className="gap-2">
          <Text className={ui.sectionTitle}>Incidencias ({report.incidents.length})</Text>
          {report.incidents.map((incident) => (
            <IncidentRow key={incident.id} incident={incident} />
          ))}
        </View>
      )}

      {medication.notAdministered.length > 0 && (
        <View className="gap-2">
          <Text className={ui.sectionTitle}>
            Dosis omitidas ({medication.notAdministered.length})
          </Text>
          {medication.notAdministered.map((dose) => (
            <View
              key={`${dose.scheduledTime}-${dose.medicationName}`}
              className={`${ui.card} gap-1`}
            >
              <Text className="text-sm font-bold text-slate-800">
                {dose.medicationName} {dose.doseLabel}
              </Text>
              <Text className="text-xs text-slate-500">
                {formatDay(dose.scheduledTime)} · {formatTime(dose.scheduledTime)}
              </Text>
              <Text className="text-xs font-semibold text-slate-700">
                {dose.outcome === 'PENDING'
                  ? 'Sin registrar'
                  : `${DOSE_STATUS_LABELS[dose.outcome]}${dose.reason ? ` · “${dose.reason}”` : ''}`}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function IncidentRow({ incident }: { incident: IncidentRecord }) {
  const config = SEVERITY_CONFIG[incident.severity] ?? SEVERITY_CONFIG.LOW;

  return (
    <View className={ui.card}>
      <View className="flex-row flex-wrap items-center gap-2">
        <View className={`rounded-full px-2.5 py-0.5 ${config.badgeBg}`}>
          <Text className={`text-[11px] font-bold ${config.badgeText}`}>{config.label}</Text>
        </View>
        {incident.requiresMedicalAttention && (
          <View className="flex-row items-center rounded-full border border-red-100 bg-red-50 px-2 py-0.5">
            <Stethoscope size={10} color="#dc2626" />
            <Text className="ml-1 text-[10px] font-semibold text-red-600">Atención médica</Text>
          </View>
        )}
      </View>
      <View className="mt-2 flex-row items-center gap-2">
        <AlertTriangle size={16} color={config.iconColor} />
        <Text className="text-sm font-bold text-slate-800">{typeLabel(incident.type)}</Text>
        <Text className="text-xs text-slate-400">
          · {formatDay(incident.occurredAt)} · {formatTime(incident.occurredAt)}
        </Text>
      </View>
      <Text className="mt-1.5 text-xs leading-5 text-slate-600">{incident.description}</Text>
    </View>
  );
}
