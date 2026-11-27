import { Pressable, ScrollView, Text, View } from 'react-native';
import { AlertTriangle, CloudUpload, Pencil, Trash2, X } from 'lucide-react-native';
import { AppText, Button, Card, NoticeBanner } from '@/components/ds';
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
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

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

function DetailRow({ label, value }: { label: string; value: string }) {
  const isMissing = value === NOT_INDICATED;
  return (
    <View className="gap-0.5">
      <Text className="font-sans-medium text-[11px] uppercase tracking-wider text-ink-muted">
        {label}
      </Text>
      <Text
        className={
          isMissing
            ? 'font-sans text-[14px] leading-[20px] text-ink-muted'
            : 'font-sans-medium text-[15px] leading-[21px] text-ink'
        }
      >
        {value}
      </Text>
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
  const theme = useRoleTheme();
  const notes = displayOrNotIndicated(visit.notes);
  const hasNotes = notes !== NOT_INDICATED;

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      backdropColor="rgba(0, 0, 0, 0.48)"
      keyboardAvoiding={false}
      sheetStyle={{ paddingTop: 12, maxHeight: '92%' }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />

      <View className="mb-4 flex-row items-center justify-between gap-3">
        <AppText
          variant="subtitle"
          tone="brandDark"
          accessibilityRole="header"
          className="flex-1"
          numberOfLines={2}
        >
          {visit.title}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar detalle"
          className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card-gray active:opacity-75"
          onPress={onClose}
        >
          <X color={theme.neutral.ink} size={18} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerClassName="gap-4 pb-2"
      >
        {needsReview ? (
          <View
            accessibilityRole="alert"
            className="flex-row items-start gap-2.5 rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AlertTriangle
              color={theme.status.danger}
              size={iconSizes.sm}
              strokeWidth={iconStrokes.regular}
              style={{ marginTop: 2 }}
            />
            <Text className="flex-1 font-sans text-[13px] leading-[19px] text-red-700">
              {ATTENDEE_REVIEW_MESSAGE}. Edítala y elige otra persona para poder sincronizarla.
            </Text>
          </View>
        ) : pendingSync ? (
          <NoticeBanner
            message="Pendiente de sincronizar"
            icon={
              <CloudUpload
                color={theme.neutral.ink}
                size={iconSizes.sm}
                strokeWidth={iconStrokes.regular}
              />
            }
          />
        ) : null}

        <Card variant="muted" className="gap-3">
          <DetailRow
            label="Profesional o especialidad"
            value={displayOrNotIndicated(visit.professional)}
          />
          <View className="h-px bg-surface" />
          <DetailRow label="Modalidad" value={formatModality(visit.modality)} />
          <View className="h-px bg-surface" />
          <DetailRow label="Fecha" value={formatVisitLongDate(visit.visitDate, today)} />
          <View className="h-px bg-surface" />
          <DetailRow label="Horario" value={formatVisitTimeRange(visit.startTime, visit.endTime)} />
          <View className="h-px bg-surface" />
          <DetailRow label="Lugar" value={displayOrNotIndicated(visit.location)} />
          <View className="h-px bg-surface" />
          <DetailRow label="Acompaña o recibe" value={attendeeLabel} />
        </Card>

        <View
          accessibilityLabel={`Notas preparatorias: ${notes}`}
          className={
            hasNotes
              ? 'gap-1.5 rounded-card border border-accent-yellow bg-accent-yellow-soft px-4 py-3.5'
              : 'gap-1 rounded-card bg-card-gray px-4 py-3.5'
          }
        >
          <Text
            className={`font-sans-semibold text-[11px] uppercase tracking-wider ${
              hasNotes ? 'text-ink' : 'text-ink-muted'
            }`}
          >
            Notas preparatorias
          </Text>
          <Text
            className={
              hasNotes
                ? 'font-sans text-[14px] leading-[20px] text-ink'
                : 'font-sans text-[14px] leading-[20px] text-ink-muted'
            }
          >
            {notes}
          </Text>
        </View>
      </ScrollView>

      {canEdit && editBlockedMessage ? (
        <Text className="mt-3 font-sans text-[13px] leading-[18px] text-ink-muted">
          {editBlockedMessage}
        </Text>
      ) : null}

      {canEdit ? (
        <View className={`${editBlockedMessage ? 'mt-2.5' : 'mt-4'} flex-row gap-3`}>
          <Button
            label="Editar"
            accessibilityLabel="Editar visita"
            variant="outline"
            size="md"
            disabled={editBlockedMessage !== null}
            leftIcon={
              <Pencil size={15} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
            }
            onPress={onEdit}
            className="flex-1"
          />
          <Button
            label="Eliminar"
            accessibilityLabel="Eliminar visita"
            variant="danger"
            size="md"
            leftIcon={
              <Trash2 size={15} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            }
            onPress={onDelete}
            className="flex-1"
          />
        </View>
      ) : null}
    </BottomSheetModal>
  );
}
