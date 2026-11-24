import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  Check,
  KeyRound,
  MessageCircle,
  Plus,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react-native';
import type { Role } from '@/api/types';
import { colors } from '@/constants/theme';
import { CareMembership, type Elderly } from '@/database/models';
import { BottomSheetModal } from './BottomSheetModal';

type Props = {
  visible: boolean;
  elderlies: Elderly[];
  activeElderlyId: string | null;
  rolesByElderlyId: ReadonlyMap<string, Role[]>;
  canManageActiveCircle: boolean;
  canOpenFamilyChat: boolean;
  onSelectElderly: (elderlyId: string) => void;
  onOpenCareCircle: () => void;
  onOpenFamilyChat: () => void;
  onAddElderly: () => void;
  onJoinCircle: () => void;
  onClose: () => void;
};

function initialsOf(elderly: Elderly): string {
  const first = elderly.firstName.trim().charAt(0);
  const last = elderly.lastName.trim().charAt(0);
  return `${first}${last}`.toUpperCase() || '?';
}

function fullNameOf(elderly: Elderly): string {
  return `${elderly.firstName} ${elderly.lastName}`.trim();
}

export function ElderlyContextSwitcherSheet({
  visible,
  elderlies,
  activeElderlyId,
  rolesByElderlyId,
  canManageActiveCircle,
  canOpenFamilyChat,
  onSelectElderly,
  onOpenCareCircle,
  onOpenFamilyChat,
  onAddElderly,
  onJoinCircle,
  onClose,
}: Props) {
  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      dismissLabel="Cerrar selector de adulto mayor"
      backdropColor="rgba(0, 0, 0, 0.4)"
      maxHeight="82%"
      keyboardAvoiding={false}
      sheetStyle={{ paddingTop: 20 }}
    >
      <View className="mb-1 self-center h-1.5 w-12 rounded-full bg-slate-200" />

      <View className="mt-2 flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Text accessibilityRole="header" className="text-xl font-bold text-slate-900">
            Cambiar persona mayor
          </Text>
          <Text className="mt-0.5 text-sm text-slate-500">
            Selecciona el círculo de cuidado activo en la aplicación
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          className="h-10 w-10 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
        >
          <X size={20} color="#475569" />
        </Pressable>
      </View>

      <ScrollView className="mt-4" contentContainerClassName="gap-3 pb-2">
        {elderlies.length === 0 ? (
          <View className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <Text className="text-center text-sm text-slate-600">
              Todavía no tienes ninguna persona mayor vinculada. Crea un círculo nuevo o únete con
              un código de invitación.
            </Text>
          </View>
        ) : (
          elderlies.map((elderly) => {
            const isSelected = elderly.id === activeElderlyId;
            const elderlyRoles = rolesByElderlyId.get(elderly.id) ?? [];
            const hasCoord = elderlyRoles.includes('FAMILY_COORDINATOR');
            const hasCare = elderlyRoles.includes('CAREGIVER');

            return (
              <Pressable
                key={elderly.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${fullNameOf(elderly)}, ${CareMembership.formatRolesLabel(elderlyRoles)}`}
                onPress={() => {
                  onSelectElderly(elderly.id);
                  onClose();
                }}
                className={`flex-row items-center gap-3.5 rounded-2xl border p-4 ${
                  isSelected
                    ? 'border-teal-700 bg-teal-50/70'
                    : 'border-slate-200 bg-white active:bg-slate-50'
                }`}
              >
                <View
                  className={`h-12 w-12 items-center justify-center rounded-full ${
                    isSelected ? 'bg-teal-700' : 'bg-slate-200'
                  }`}
                >
                  <Text
                    className={`text-base font-bold ${
                      isSelected ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    {initialsOf(elderly)}
                  </Text>
                </View>

                <View className="flex-1">
                  <Text className="text-base font-bold text-slate-900">{fullNameOf(elderly)}</Text>
                  <Text className="mt-0.5 text-xs font-medium text-slate-500">
                    {CareMembership.formatRolesLabel(elderlyRoles)}
                  </Text>

                  <View className="mt-2 flex-row flex-wrap gap-1.5">
                    {hasCoord ? (
                      <View className="flex-row items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5">
                        <ShieldCheck size={12} color="#7e22ce" />
                        <Text className="text-[11px] font-bold text-purple-800">Coordinador</Text>
                      </View>
                    ) : null}
                    {hasCare ? (
                      <View className="flex-row items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5">
                        <Stethoscope size={12} color="#0f766e" />
                        <Text className="text-[11px] font-bold text-teal-800">Cuidador</Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {isSelected ? (
                  <View className="h-7 w-7 items-center justify-center rounded-full bg-teal-700">
                    <Check size={16} color="#ffffff" strokeWidth={2.5} />
                  </View>
                ) : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <View className="mt-4 gap-2.5">
        {canOpenFamilyChat ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir chat familiar del círculo activo"
            onPress={() => {
              onClose();
              onOpenFamilyChat();
            }}
            style={{ borderColor: colors.primary }}
            className="min-h-11 flex-row items-center justify-center gap-2 rounded-xl border bg-teal-50 px-4 active:bg-teal-100"
          >
            <MessageCircle size={17} color={colors.primary} />
            <Text className="text-sm font-bold text-teal-800">Chat familiar</Text>
          </Pressable>
        ) : null}

        {canManageActiveCircle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gestionar miembros y permisos del círculo actual"
            onPress={() => {
              onClose();
              onOpenCareCircle();
            }}
            style={{ borderColor: colors.primary }}
            className="min-h-11 flex-row items-center justify-center gap-2 rounded-xl border bg-teal-50 px-4 active:bg-teal-100"
          >
            <Users size={17} color={colors.primary} />
            <Text className="text-sm font-bold text-teal-800">
              Gestionar miembros del círculo activo
            </Text>
          </Pressable>
        ) : null}

        <View className="flex-row gap-2.5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Añadir nueva persona mayor"
            onPress={() => {
              onClose();
              onAddElderly();
            }}
            className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 active:bg-teal-800"
          >
            <Plus size={16} color="#ffffff" />
            <Text className="text-xs font-bold text-white">Añadir persona</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Unirme a otro círculo con código o QR"
            onPress={() => {
              onClose();
              onJoinCircle();
            }}
            className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 active:bg-slate-100"
          >
            <KeyRound size={16} color="#0f766e" />
            <Text className="text-xs font-bold text-slate-800">Unirme (QR / Código)</Text>
          </Pressable>
        </View>
      </View>
    </BottomSheetModal>
  );
}
