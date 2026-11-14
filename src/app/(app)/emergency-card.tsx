import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Clock, Download, Phone, TriangleAlert, WifiOff } from 'lucide-react-native';
import { colors, ui } from '@/constants/theme';
import {
  NOT_PROVIDED,
  type CardText,
  type EmergencyCardNotDownloaded,
  type EmergencyCardReady,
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

function OfflineBanner({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-3 border-b border-slate-200 bg-slate-100 px-5 py-2.5"
    >
      <WifiOff size={18} color="#475569" />
      <View className="flex-1">
        <Text className="text-sm font-bold text-slate-800">{title}</Text>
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
        title="Sin conexión · Mostrando los datos guardados"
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
