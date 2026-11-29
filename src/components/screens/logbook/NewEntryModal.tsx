import { Pressable, Text, View } from 'react-native';
import { Activity, Mic, TriangleAlert } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

interface NewEntryModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectVitalSign: () => void;
  onSelectIncident: () => void;
  onSelectTurnover?: () => void;
}

/**
 * Caregiver entry-type picker sheet matching Figma `Bitácora CUIDADOR DEF`
 * (`AÑADIR OPCION BITACORA`, node 496:5484).
 */
export default function NewEntryModal({
  visible,
  onClose,
  onSelectVitalSign,
  onSelectIncident,
  onSelectTurnover,
}: NewEntryModalProps) {
  const { t } = useTranslation('logbook');
  const theme = useRoleTheme();
  const backdropColor =
    theme.variant === 'caregiver' ? 'rgba(139, 111, 160, 0.72)' : 'rgba(49, 49, 49, 0.45)';

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      backdropColor={backdropColor}
      keyboardAvoiding={false}
      sheetStyle={{
        backgroundColor: theme.neutral.surface,
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        paddingTop: 12,
        paddingHorizontal: 24,
      }}
    >
      {/* Top drag handle */}
      <View className="mb-6 h-[7px] w-[46px] self-center rounded-full bg-check-border/35" />

      <View className="pb-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('newEntry.vitalSign')}
          onPress={() => {
            onClose();
            onSelectVitalSign();
          }}
          className="min-h-[60px] flex-row items-center gap-4 px-3 py-3 active:opacity-70"
        >
          <View className="w-7 items-center justify-center">
            <Activity
              size={iconSizes.md}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          </View>
          <Text className="flex-1 font-sans-medium text-[18px] leading-[24px] text-ink">
            {t('newEntry.vitalSign')}
          </Text>
        </Pressable>

        <View className="my-1 h-px w-[84%] self-center bg-brand-border/60" />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('newEntry.incident')}
          onPress={() => {
            onClose();
            onSelectIncident();
          }}
          className="min-h-[60px] flex-row items-center gap-4 px-3 py-3 active:opacity-70"
        >
          <View className="w-7 items-center justify-center">
            <TriangleAlert
              size={iconSizes.md}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          </View>
          <Text className="flex-1 font-sans-medium text-[18px] leading-[24px] text-ink">
            {t('newEntry.incident')}
          </Text>
        </Pressable>

        <View className="my-1 h-px w-[84%] self-center bg-brand-border/60" />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('newEntry.audio')}
          onPress={() => {
            onClose();
            onSelectTurnover?.();
          }}
          className="min-h-[60px] flex-row items-center gap-4 px-3 py-3 active:opacity-70"
        >
          <View className="w-7 items-center justify-center">
            <Mic size={iconSizes.md} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
          </View>
          <Text className="flex-1 font-sans-medium text-[18px] leading-[24px] text-ink">
            {t('newEntry.audio')}
          </Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}
