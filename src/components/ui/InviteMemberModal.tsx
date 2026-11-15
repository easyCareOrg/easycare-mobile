import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertCircle,
  Check,
  Clock3,
  HeartHandshake,
  Mail,
  QrCode,
  Send,
  Share2,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react-native';
import { createInvitation, isApiError } from '@/api';
import type { InvitationResponse, Role } from '@/api/types';
import { CareMembership } from '@/database/models';
import { buildInvitationQrPayload } from '@/domain/invitationQr';
import { QrCodeSvg } from './QrCodeSvg';

type InviteTab = 'qr' | 'email';

type InvitePreset = {
  id: string;
  label: string;
  description: string;
  roles: Role[];
  badge: string;
  icon: typeof HeartHandshake;
};

const PRESETS: InvitePreset[] = [
  {
    id: 'caregiver',
    label: 'Cuidador/a',
    description: 'Acceso operativo a tareas diarias, tomas de medicación y bitácora.',
    roles: ['CAREGIVER'],
    badge: 'Turnos y salud',
    icon: HeartHandshake,
  },
  {
    id: 'coordinator',
    label: 'Familiar coordinador',
    description: 'Acceso completo para gestionar el equipo, pautas médicas y rutinas.',
    roles: ['FAMILY_COORDINATOR'],
    badge: 'Gestión completa',
    icon: ShieldCheck,
  },
  {
    id: 'both',
    label: 'Familiar que también cuida',
    description: 'Combina la coordinación familiar con herramientas operativas de cuidado.',
    roles: ['CAREGIVER', 'FAMILY_COORDINATOR'],
    badge: 'Doble rol',
    icon: UserCheck,
  },
];

function formatExpirationLabel(expiresAt: string): string {
  const parsed = new Date(expiresAt.endsWith('Z') ? expiresAt : `${expiresAt}Z`);
  if (Number.isNaN(parsed.getTime())) {
    return 'Válida durante 7 días · 1 solo uso';
  }
  const formatted = parsed.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `Caduca el ${formatted} · 1 solo uso`;
}

type Props = {
  visible: boolean;
  elderlyId: string;
  elderlyName: string;
  /** When provided, opens directly showing the QR and 6-char code of an existing pending invitation. */
  initialInvitation?: InvitationResponse | null;
  onInvitationCreated?: (invitation: InvitationResponse) => void;
  onClose: () => void;
};

type ContentProps = Omit<Props, 'visible'>;

function InviteMemberModalContent({
  elderlyId,
  elderlyName,
  initialInvitation = null,
  onInvitationCreated,
  onClose,
}: ContentProps) {
  const [inviteTab, setInviteTab] = useState<InviteTab>('qr');
  const [activeInvitation, setActiveInvitation] = useState<InvitationResponse | null>(
    initialInvitation,
  );
  const [busyPresetId, setBusyPresetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isViewingExisting = Boolean(initialInvitation);

  async function handleGenerate(preset: InvitePreset) {
    setError(null);
    setBusyPresetId(preset.id);
    try {
      const created = await createInvitation(elderlyId, { roles: preset.roles });
      setActiveInvitation(created);
      onInvitationCreated?.(created);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'No se pudo generar la invitación. Inténtalo de nuevo.',
      );
    } finally {
      setBusyPresetId(null);
    }
  }

  async function handleShare(invitation: InvitationResponse) {
    try {
      await Share.share({
        message: `Únete al círculo de cuidado de ${elderlyName} en easyCare con el código ${invitation.code}`,
      }).catch(() => {});
    } catch {
      // Ignored if share sheet is dismissed
    }
  }

  const headerSubtitle = activeInvitation
    ? `Escanea el QR o introduce el código temporal para ${elderlyName}`
    : inviteTab === 'email'
      ? `Invitación directa por correo para ${elderlyName}`
      : `Elige los permisos con los que se unirá a ${elderlyName}`;

  return (
    <View className="flex-1 justify-end bg-black/50">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cerrar ventana de invitación"
        disabled={busyPresetId !== null}
        className="flex-1"
        onPress={onClose}
      />

      <View className="max-h-[88%] rounded-t-3xl bg-white px-5 pb-8 pt-5">
        <View className="mb-1 self-center h-1.5 w-12 rounded-full bg-slate-200" />

        <View className="mt-2 flex-row items-center justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-teal-50">
              {activeInvitation ? (
                <QrCode size={22} color="#0f766e" />
              ) : inviteTab === 'email' ? (
                <Mail size={22} color="#0f766e" />
              ) : (
                <UserPlus size={22} color="#0f766e" />
              )}
            </View>
            <View className="flex-1">
              <Text accessibilityRole="header" className="text-xl font-bold text-slate-900">
                {activeInvitation ? 'Invitación lista' : 'Invitar al círculo'}
              </Text>
              <Text className="mt-0.5 text-xs text-slate-500" numberOfLines={2}>
                {headerSubtitle}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            disabled={busyPresetId !== null}
            onPress={onClose}
            className="h-10 w-10 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
          >
            <X size={20} color="#475569" />
          </Pressable>
        </View>

        {!activeInvitation ? (
          <View className="mt-4 flex-row rounded-2xl bg-slate-100 p-1">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: inviteTab === 'qr' }}
              disabled={busyPresetId !== null}
              onPress={() => {
                setInviteTab('qr');
                setError(null);
              }}
              className={`min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 ${
                inviteTab === 'qr' ? 'bg-white shadow-xs' : ''
              }`}
            >
              <QrCode size={15} color={inviteTab === 'qr' ? '#0f766e' : '#64748b'} />
              <Text
                className={`text-xs font-bold ${
                  inviteTab === 'qr' ? 'text-teal-800' : 'text-slate-600'
                }`}
              >
                QR / Código
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: inviteTab === 'email' }}
              disabled={busyPresetId !== null}
              onPress={() => {
                setInviteTab('email');
                setError(null);
              }}
              className={`min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 ${
                inviteTab === 'email' ? 'bg-white shadow-xs' : ''
              }`}
            >
              <Mail size={15} color={inviteTab === 'email' ? '#0f766e' : '#64748b'} />
              <Text
                className={`text-xs font-bold ${
                  inviteTab === 'email' ? 'text-teal-800' : 'text-slate-600'
                }`}
              >
                Por correo
              </Text>
              <View className="rounded-full bg-amber-100 px-1.5 py-0.5">
                <Text className="text-[9px] font-bold uppercase text-amber-800">Próx.</Text>
              </View>
            </Pressable>
          </View>
        ) : null}

        <ScrollView
          className="mt-4"
          contentContainerClassName="gap-3.5 pb-2"
          showsVerticalScrollIndicator={false}
        >
          {activeInvitation ? (
            <>
              <View className="items-center rounded-3xl border border-teal-200 bg-teal-50/50 p-5">
                <View className="flex-row items-center gap-1.5 rounded-full bg-teal-700 px-3 py-1">
                  <Check size={13} color="#ffffff" strokeWidth={2.5} />
                  <Text className="text-xs font-bold text-white">
                    {CareMembership.formatRolesLabel(activeInvitation.roles)}
                  </Text>
                </View>

                <View className="mt-4 items-center justify-center rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                  <QrCodeSvg value={buildInvitationQrPayload(activeInvitation.code)} size={184} />
                </View>

                <Text className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Código manual temporal
                </Text>

                <View className="mt-1.5 w-full items-center justify-center rounded-2xl border border-teal-200 bg-white px-4 py-3">
                  <Text
                    selectable
                    className="text-center font-mono text-3xl font-extrabold tracking-[0.25em] text-teal-950"
                  >
                    {activeInvitation.code}
                  </Text>
                </View>

                <View className="mt-3 flex-row items-center gap-1.5">
                  <Clock3 size={14} color="#0f766e" />
                  <Text className="text-xs font-medium text-teal-900">
                    {formatExpirationLabel(activeInvitation.expiresAt)}
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Compartir código de invitación"
                onPress={() => {
                  void handleShare(activeInvitation);
                }}
                className="min-h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-3.5 active:bg-teal-800"
              >
                <Share2 size={18} color="#ffffff" />
                <Text className="text-base font-bold text-white">Compartir código</Text>
              </Pressable>

              {!isViewingExisting ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Generar otra invitación distinta"
                  onPress={() => {
                    setActiveInvitation(null);
                    setError(null);
                  }}
                  className="min-h-11 flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 active:bg-slate-100"
                >
                  <Text className="text-sm font-semibold text-slate-700">
                    Generar otra invitación
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : inviteTab === 'qr' ? (
            <>
              {PRESETS.map((preset) => {
                const Icon = preset.icon;
                const isBusy = busyPresetId === preset.id;
                const isDisabled = busyPresetId !== null;

                return (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Generar invitación para ${preset.label}`}
                    disabled={isDisabled}
                    onPress={() => {
                      void handleGenerate(preset);
                    }}
                    className="rounded-2xl border border-slate-200 bg-white p-4 active:bg-slate-50 disabled:opacity-60"
                  >
                    <View className="flex-row items-start justify-between gap-3">
                      <View className="flex-1 flex-row items-start gap-3">
                        <View className="h-11 w-11 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50">
                          <Icon size={20} color="#0f766e" />
                        </View>
                        <View className="flex-1">
                          <View className="flex-row flex-wrap items-center gap-2">
                            <Text className="text-base font-bold text-slate-900">
                              {preset.label}
                            </Text>
                            <View className="rounded-full bg-teal-50 px-2 py-0.5">
                              <Text className="text-[10px] font-bold uppercase tracking-wide text-teal-800">
                                {preset.badge}
                              </Text>
                            </View>
                          </View>
                          <Text className="mt-1 text-xs leading-5 text-slate-500">
                            {preset.description}
                          </Text>
                        </View>
                      </View>

                      <View className="min-w-[78px] items-center justify-center rounded-xl border border-teal-200 bg-teal-50 px-3 py-2">
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#0f766e" />
                        ) : (
                          <Text className="text-xs font-bold text-teal-800">Generar</Text>
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
              })}

              {error ? (
                <View className="flex-row items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
                  <AlertCircle size={18} color="#e11d48" />
                  <Text className="flex-1 text-sm font-medium text-rose-700">{error}</Text>
                </View>
              ) : null}
            </>
          ) : (
            <View className="gap-4 rounded-3xl border border-dashed border-slate-300 bg-slate-50/80 p-5">
              <View className="items-center gap-2">
                <View className="h-12 w-12 items-center justify-center rounded-2xl bg-amber-100">
                  <Mail size={22} color="#b45309" />
                </View>
                <View className="rounded-full bg-amber-100 px-2.5 py-0.5">
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Próximamente
                  </Text>
                </View>
                <Text className="text-center text-base font-bold text-slate-900">
                  Invitación directa de usuarios
                </Text>
                <Text className="text-center text-xs leading-5 text-slate-500">
                  Desde aquí podrás enviar invitaciones directamente a familiares y cuidadores sin
                  necesidad de compartir un código manual.
                </Text>
              </View>

              <View className="gap-2 opacity-60">
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Correo electrónico
                </Text>
                <View className="flex-row items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <Mail size={16} color="#94a3b8" />
                  <TextInput
                    editable={false}
                    placeholder="nombre@ejemplo.com"
                    placeholderTextColor="#94a3b8"
                    className="flex-1 py-0.5 text-sm text-slate-400"
                  />
                </View>
              </View>

              <Pressable
                disabled
                accessibilityRole="button"
                accessibilityState={{ disabled: true }}
                className="min-h-11 flex-row items-center justify-center gap-2 rounded-2xl bg-slate-200 px-4 py-3"
              >
                <Send size={16} color="#94a3b8" />
                <Text className="text-sm font-bold text-slate-500">Enviar invitación</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

export function InviteMemberModal({ visible, ...rest }: Props) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={rest.onClose}>
      {visible ? (
        <InviteMemberModalContent
          key={`${rest.elderlyId}-${rest.initialInvitation?.id ?? 'create'}`}
          {...rest}
        />
      ) : null}
    </Modal>
  );
}
