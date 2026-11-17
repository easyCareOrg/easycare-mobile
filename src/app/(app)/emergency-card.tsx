import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ReactNode } from 'react';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Clock,
  Download,
  Droplet,
  FileText,
  FlaskConical,
  Phone,
  Pill,
  Syringe,
  TriangleAlert,
  WifiOff,
} from 'lucide-react-native';
import { colors, ui } from '@/constants/theme';
import {
  NOT_PROVIDED,
  type CardText,
  type EmergencyCardNotDownloaded,
  type EmergencyCardReady,
  type EmergencyLogItem,
  type EmergencyMedicationItem,
  type EmergencyPhone,
} from '@/domain/emergencyCard';
import { useEmergencyCard } from '@/hooks/useEmergencyCard';

const CALL_BUTTON_SIZE = 48;

async function call(telUri: string) {
  try {
    await Linking.openURL(telUri);
  } catch {
    Alert.alert('No se pudo abrir el marcador', 'Marca el número manualmente desde el teléfono.');
  }
}

/** "No indicado" is shown in italics so it never reads as real data. */
function Value({
  value,
  className,
  missingClassName = 'text-base italic text-slate-500',
}: {
  value: CardText;
  className: string;
  missingClassName?: string;
}) {
  return <Text className={value.provided ? className : missingClassName}>{value.text}</Text>;
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="text-xs font-bold uppercase tracking-wider text-slate-500"
    >
      {children}
    </Text>
  );
}

function SectionHeader({ title, count }: { title: string; count?: string }) {
  return (
    <View className="flex-row items-center justify-between gap-2">
      <SectionLabel>{title}</SectionLabel>
      {count ? (
        <View className="rounded-full bg-teal-50 px-2.5 py-0.5">
          <Text className="text-xs font-semibold text-teal-800">{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function EmptyBlock({ icon, message }: { icon: ReactNode; message: string }) {
  return (
    <View className="items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-5">
      {icon}
      <Text className="text-center text-base text-slate-600">{message}</Text>
    </View>
  );
}

const MEDICATION_ICON_COLOR = '#6d28d9';

function MedicationIcon({ format }: { format: string | null }) {
  const props = { size: 18, color: MEDICATION_ICON_COLOR };
  const icon =
    format === 'INJECTION' ? (
      <Syringe {...props} />
    ) : format === 'DROPS' ? (
      <Droplet {...props} />
    ) : format === 'LIQUID' ? (
      <FlaskConical {...props} />
    ) : (
      <Pill {...props} />
    );
  return (
    <View className="h-10 w-10 items-center justify-center rounded-xl bg-violet-50">{icon}</View>
  );
}

function MedicationBlock({ items }: { items: EmergencyMedicationItem[] }) {
  return (
    <View className={`${ui.card} gap-1`}>
      <SectionHeader
        title="Medicación actual"
        count={items.length > 0 ? plural(items.length, 'pauta', 'pautas') : undefined}
      />
      {items.length === 0 ? (
        <View className="pt-2">
          <EmptyBlock
            icon={<Pill size={20} color="#64748b" />}
            message="Sin pautas de medicación activas"
          />
        </View>
      ) : (
        items.map((item, index) => (
          <View
            key={item.key}
            accessible
            accessibilityLabel={`${item.name.text}. ${item.detail}`}
            className={`flex-row items-center gap-3 py-2.5 ${index > 0 ? 'border-t border-slate-100' : ''}`}
          >
            <MedicationIcon format={item.format} />
            <View className="flex-1">
              <Value value={item.name} className="text-base font-bold text-slate-900" />
              <Text className="mt-0.5 text-sm text-slate-500">{item.detail}</Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

function LogKindTag({ item }: { item: EmergencyLogItem }) {
  const incident = item.kind === 'INCIDENT';
  return (
    <View className={`self-start rounded-md px-2 py-0.5 ${incident ? 'bg-rose-50' : 'bg-teal-50'}`}>
      <Text
        className={`text-[11px] font-bold tracking-wider ${incident ? 'text-rose-700' : 'text-teal-800'}`}
      >
        {item.kindLabel}
      </Text>
    </View>
  );
}

function Last24hBlock({ items }: { items: EmergencyLogItem[] }) {
  return (
    <View className={`${ui.card} gap-1`}>
      <SectionHeader
        title="Últimas 24 horas"
        count={items.length > 0 ? plural(items.length, 'registro', 'registros') : undefined}
      />
      {items.length === 0 ? (
        <View className="pt-2">
          <EmptyBlock
            icon={<FileText size={20} color="#64748b" />}
            message="Sin registros en las últimas 24 h"
          />
        </View>
      ) : (
        items.map((item, index) => (
          <View
            key={item.key}
            accessible
            accessibilityLabel={`${item.dayLabel} a las ${item.timeLabel}. ${
              item.kind === 'INCIDENT' ? 'Incidencia' : 'Constante'
            }: ${item.text}. Registrado por ${item.author}`}
            className={`flex-row gap-3 py-3 ${index > 0 ? 'border-t border-slate-100' : ''}`}
          >
            <View className="w-12">
              <Text className="text-base font-bold text-slate-900">{item.timeLabel}</Text>
              <Text className="text-xs text-slate-500">{item.dayLabel}</Text>
            </View>
            <View className="flex-1 gap-1">
              <LogKindTag item={item} />
              <Text className="text-base font-bold text-slate-900">{item.text}</Text>
              <Text className="text-sm text-slate-500">{item.author}</Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

function CallButton({ name, phone }: { name: string; phone: EmergencyPhone }) {
  if (!phone.telUri) return null;
  const telUri = phone.telUri;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Llamar a ${name}`}
      accessibilityHint={`Abre el marcador con el número ${phone.text}`}
      onPress={() => void call(telUri)}
      hitSlop={4}
      className="items-center justify-center rounded-full bg-teal-700 active:bg-teal-800"
      style={{ width: CALL_BUTTON_SIZE, height: CALL_BUTTON_SIZE }}
    >
      <Phone size={20} color="#ffffff" />
    </Pressable>
  );
}

function PersonRow({
  name,
  phone,
  detail,
}: {
  name: CardText;
  phone: EmergencyPhone;
  detail?: string;
}) {
  if (!name.provided && !phone.provided) {
    return <Value value={name} className="text-base font-bold text-slate-900" />;
  }
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1">
        <Value value={name} className="text-base font-bold text-slate-900" />
        <Text className="mt-0.5 text-sm text-slate-500">
          {detail ? `${detail} · ` : ''}
          <Text className={phone.provided ? undefined : 'italic'}>{phone.text}</Text>
        </Text>
      </View>
      <CallButton name={name.provided ? name.text : 'este contacto'} phone={phone} />
    </View>
  );
}

function Header({ onBack }: { onBack: () => void }) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="border-b border-slate-200 bg-white">
      <View className="w-full max-w-3xl flex-row items-center gap-1 self-center px-2 py-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={onBack}
          className="h-12 w-12 items-center justify-center rounded-xl active:bg-slate-100"
        >
          <ArrowLeft size={24} color={colors.text} />
        </Pressable>
        <Text accessibilityRole="header" className="text-xl font-bold text-slate-900">
          Ficha de emergencia
        </Text>
      </View>
    </SafeAreaView>
  );
}

function OfflineBanner({
  title,
  titleDetail,
  subtitle,
}: {
  title: string;
  /** Shown after the title in a lighter weight, so the banner stays discreet. */
  titleDetail?: string;
  subtitle: string;
}) {
  return (
    <View
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-3 border-b border-slate-200 bg-slate-100 px-5 py-2.5"
    >
      <WifiOff size={18} color="#475569" />
      <View className="flex-1">
        <Text className="text-sm font-bold text-slate-800">
          {title}
          {titleDetail ? (
            <Text className="font-normal text-slate-600">{` · ${titleDetail}`}</Text>
          ) : null}
        </Text>
        <Text className="text-xs text-slate-600">{subtitle}</Text>
      </View>
    </View>
  );
}

function NotDownloaded({ card }: { card: EmergencyCardNotDownloaded }) {
  const whose = 'la ficha de emergencia';
  return (
    <View className={`${ui.card} mt-6 items-center gap-3 border-0 px-6 py-8`}>
      <View className="h-16 w-16 items-center justify-center rounded-full bg-slate-100">
        <Download size={28} color="#334155" />
      </View>
      <Text accessibilityRole="header" className="text-center text-lg font-bold text-slate-900">
        Aún no hay datos descargados
      </Text>
      <Text className="text-center text-base leading-6 text-slate-600">
        {card.offline
          ? `Conéctate a Internet para sincronizar ${whose}.`
          : `Se descargará ${whose} en cuanto termine la sincronización.`}
      </Text>
    </View>
  );
}

function ReadyCard({ card }: { card: EmergencyCardReady }) {
  return (
    <>
      {!card.offline ? (
        <View
          accessibilityLiveRegion="polite"
          className="flex-row items-center gap-1.5 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5"
        >
          <Clock size={14} color="#047857" />
          <Text className="text-xs font-semibold text-emerald-800">
            {card.lastSyncedLabel
              ? `Datos actualizados ${card.lastSyncedLabel}`
              : 'Hora de sincronización no disponible, espere un momento'}
          </Text>
        </View>
      ) : null}

      <View className={`${ui.card} gap-4`}>
        <View className="flex-row items-center gap-3">
          <View className="h-16 w-16 items-center justify-center rounded-full bg-teal-700">
            <Text className="text-2xl font-bold text-white">{card.initials}</Text>
          </View>
          <View className="flex-1 gap-2">
            <Text className="text-xl font-bold text-slate-900">{card.fullName}</Text>
            <View className="flex-row flex-wrap gap-2">
              <View className="rounded-full bg-slate-100 px-3 py-1">
                <Text
                  className={`text-sm font-semibold text-slate-600 ${card.age.provided ? '' : 'italic'}`}
                >
                  {card.age.provided ? card.age.text : `Edad: ${NOT_PROVIDED}`}
                </Text>
              </View>
              <View className="rounded-full bg-rose-50 px-3 py-1">
                <Text
                  className={`text-sm font-semibold text-rose-700 ${card.bloodType.provided ? '' : 'italic'}`}
                >
                  {card.bloodType.provided
                    ? `Grupo ${card.bloodType.text}`
                    : `Grupo sanguíneo: ${NOT_PROVIDED}`}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View
          accessible
          accessibilityLabel={`Número SIP: ${card.sipNumber.text}`}
          className="flex-row items-center justify-between gap-3 rounded-xl bg-teal-50 px-4 py-3.5"
        >
          <Text className="text-sm font-bold text-teal-800">Nº SIP</Text>
          <Value
            value={card.sipNumber}
            className="text-2xl font-bold tracking-widest text-slate-900"
            missingClassName="text-base italic text-slate-600"
          />
        </View>
      </View>

      <View className="gap-3 rounded-2xl border border-amber-200 bg-amber-100 p-4">
        <View className="flex-row items-center gap-2">
          <TriangleAlert size={18} color="#92400e" />
          <Text
            accessibilityRole="header"
            className="text-sm font-bold uppercase tracking-wider text-amber-800"
          >
            Alergias
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {card.allergies.map((allergy, index) =>
            allergy.provided ? (
              <View
                key={`${allergy.text}-${index}`}
                className="rounded-full border border-amber-200 bg-amber-50 px-4 py-2"
              >
                <Text className="text-base font-bold text-amber-900">{allergy.text}</Text>
              </View>
            ) : (
              <Text key="none" className="text-base italic text-amber-900">
                {allergy.text}
              </Text>
            ),
          )}
        </View>
      </View>

      <View className={`${ui.card} gap-1`}>
        <SectionLabel>Patologías conocidas</SectionLabel>
        {card.pathologies.map((pathology, index) => (
          <View
            key={`${pathology.text}-${index}`}
            className={`py-2.5 ${index > 0 ? 'border-t border-slate-100' : ''}`}
          >
            <Value value={pathology} className="text-base font-semibold text-slate-900" />
          </View>
        ))}
      </View>

      <MedicationBlock items={card.medication} />

      <View className={`${ui.card} gap-3`}>
        <SectionLabel>Médico de cabecera</SectionLabel>
        <PersonRow name={card.doctor.name} phone={card.doctor.phone} />
      </View>

      <View className={`${ui.card} gap-1`}>
        <SectionLabel>Contactos familiares</SectionLabel>
        {card.familyContacts.map((contact, index) => (
          <View
            key={contact.key}
            className={`py-2.5 ${index > 0 ? 'border-t border-slate-100' : ''}`}
          >
            <PersonRow name={contact.name} phone={contact.phone} />
          </View>
        ))}
      </View>

      <Last24hBlock items={card.last24h} />
    </>
  );
}

export default function EmergencyCardScreen() {
  const router = useRouter();
  const { card, allowed, isLoading } = useEmergencyCard();

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  let banner = null;
  if (card?.kind === 'not_downloaded') {
    banner = (
      <OfflineBanner
        title={card.offline ? 'Sin conexión' : 'Sincronizando'}
        subtitle="Todavía no se ha sincronizado este dispositivo"
      />
    );
  } else if (card?.kind === 'ready' && card.offline) {
    banner = (
      <OfflineBanner
        title="Sin conexión"
        titleDetail="Mostrando los datos guardados"
        subtitle={
          card.lastSyncedLabel
            ? `Última sincronización: ${card.lastSyncedLabel}`
            : 'Última sincronización: no disponible. Conéctate a Internet para actualizar'
        }
      />
    );
  }

  return (
    <View className={ui.screen}>
      <Header onBack={goBack} />
      {banner}
      <ScrollView contentContainerClassName="w-full max-w-3xl self-center gap-4 px-4 py-4">
        {isLoading ? (
          <View className="items-center gap-3 py-10">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-base text-slate-500">Cargando ficha de emergencia…</Text>
          </View>
        ) : !allowed ? (
          <View className={`${ui.card} gap-2`}>
            <Text className="text-lg font-bold text-slate-900">Ficha no disponible</Text>
            <Text className="text-base leading-6 text-slate-500">
              Selecciona una persona de la que seas cuidador o coordinador familiar para ver su
              ficha de emergencia.
            </Text>
          </View>
        ) : card?.kind === 'ready' ? (
          <ReadyCard card={card} />
        ) : card ? (
          <NotDownloaded card={card} />
        ) : null}
      </ScrollView>
    </View>
  );
}
