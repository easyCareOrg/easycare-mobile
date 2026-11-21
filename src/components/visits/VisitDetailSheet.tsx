import { Pressable, ScrollView, Text, View } from 'react-native';
import { AlertTriangle, CloudUpload, X } from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { Visit } from '@/database/models';
import {
  ATTENDEE_REVIEW_MESSAGE,
  NOT_INDICATED,
  displayOrNotIndicated,
  formatModality,
  formatVisitLongDate,
  formatVisitTimeRange,
} from '@/domain/visits';

type Props = {
  visit: Visit;
  today: string;
  attendeeLabel: string;
  pendingSync: boolean;
  needsReview: boolean;
  /** Why Edit is disabled (circle members not downloaded yet), or null. */
  editBlockedMessage: string | null;
  /** Coordinators only; caregivers get a strictly read-only sheet (no buttons). */
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
};

function DetailRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View
      className={`flex-row items-start gap-3 px-3 py-3 ${last ? '' : 'border-b border-slate-100'}`}
    >
      <Text className="w-[42%] text-sm text-slate-500">{label}</Text>
      <Text className="flex-1 text-sm font-semibold text-[#08233f]">{value}</Text>
    </View>
  );
}

export function VisitDetailSheet({
  visit,
  today,
  attendeeLabel,
  pendingSync,
  needsReview,
  editBlockedMessage,
  canEdit,
  onEdit,
  onDelete,
  onClose,
}: Props) {
  const notes = displayOrNotIndicated(visit.notes);

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      backdropColor="rgba(0, 0, 0, 0.5)"
      keyboardAvoiding={false}
      sheetStyle={{ paddingTop: 12, backgroundColor: '#ffffff', maxHeight: '92%' }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-slate-300" />

      <View className="mb-4 flex-row items-center justify-between gap-3">
        <Text className="flex-1 text-lg font-bold text-[#08233f]" accessibilityRole="header">
          {visit.title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar detalle"
          className="h-10 w-10 items-center justify-center rounded-lg bg-slate-100"
          onPress={onClose}
        >
          <X color="#475569" size={18} />
        </Pressable>
      </View>

      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerClassName="gap-4 pb-2">
        {needsReview ? (
          <View className="flex-row items-start gap-2 rounded-xl border border-amber-300 bg-amber-100 px-3 py-2">
            <AlertTriangle color="#b45309" size={16} />
            <Text className="flex-1 text-sm text-amber-900">
              {ATTENDEE_REVIEW_MESSAGE}. Edítala y elige otra persona para poder sincronizarla.
            </Text>
          </View>
        ) : pendingSync ? (
          <View className="flex-row items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            <CloudUpload color="#b45309" size={16} />
            <Text className="flex-1 text-sm text-amber-900">Pendiente de sincronizar</Text>
          </View>
        ) : null}

        <View className="overflow-hidden rounded-xl border border-[#dce5ef] bg-white">
          <DetailRow
            label="Profesional o especialidad"
            value={displayOrNotIndicated(visit.professional)}
          />
          <DetailRow label="Modalidad" value={formatModality(visit.modality)} />
          <DetailRow label="Fecha" value={formatVisitLongDate(visit.visitDate, today)} />
          <DetailRow label="Horario" value={formatVisitTimeRange(visit.startTime, visit.endTime)} />
          <DetailRow label="Lugar" value={displayOrNotIndicated(visit.location)} />
          <DetailRow label="Acompaña o recibe" value={attendeeLabel} last />
        </View>

        <View
          accessibilityLabel={`Notas preparatorias: ${notes}`}
          className={`gap-1 rounded-xl border px-4 py-3 ${
            notes === NOT_INDICATED
              ? 'border-slate-200 bg-slate-50'
              : 'border-amber-400 bg-amber-50'
          }`}
        >
          <Text
            className={`text-xs font-bold uppercase ${
              notes === NOT_INDICATED ? 'text-slate-500' : 'text-amber-800'
            }`}
          >
            Notas preparatorias
          </Text>
          <Text
            className={`text-base ${notes === NOT_INDICATED ? 'text-slate-500' : 'text-amber-950'}`}
          >
            {notes}
          </Text>
        </View>
      </ScrollView>

      {canEdit && editBlockedMessage ? (
        <Text className="mt-4 text-sm text-slate-500">{editBlockedMessage}</Text>
      ) : null}
      {canEdit ? (
        <View className={`${editBlockedMessage ? 'mt-2' : 'mt-4'} flex-row gap-3`}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Editar visita"
            accessibilityState={{ disabled: editBlockedMessage !== null }}
            disabled={editBlockedMessage !== null}
            className={`min-h-12 flex-1 items-center justify-center rounded-xl border border-[#dce5ef] bg-slate-100 px-3 ${
              editBlockedMessage ? 'opacity-50' : ''
            }`}
            onPress={onEdit}
          >
            <Text className="text-base font-semibold text-slate-700">Editar</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Eliminar visita"
            className="min-h-12 flex-1 items-center justify-center rounded-xl border border-red-300 bg-red-50 px-3"
            onPress={onDelete}
          >
            <Text className="text-base font-semibold text-red-700">Eliminar</Text>
          </Pressable>
        </View>
      ) : null}
    </BottomSheetModal>
  );
}
