import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check, KeyRound, MessageCircle, Plus, Users, X } from 'lucide-react-native';
import type { Role } from '@/api/types';
import {
  ActionRowCard,
  AppText,
  Button,
  Card,
  CareCircleIcon,
  CaregiverHandIcon,
  DualRoleGradientSurface,
  IconBadge,
} from '@/components/ds';
import { CareMembership, type Elderly } from '@/database/models';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';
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
  const theme = useRoleTheme();
  const { t } = useTranslation(['home', 'common']);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      dismissLabel={t('shell.switcher.dismiss')}
      maxHeight="84%"
      keyboardAvoiding={false}
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <IconBadge
            size={44}
            tone="brand"
            icon={<CareCircleIcon size={22} color={theme.brand.dark} />}
          />
          <View className="min-w-0 flex-1">
            <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
              {t('shell.switcher.title')}
            </AppText>
            <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
              {t('shell.switcher.subtitle')}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common:actions.close')}
          onPress={onClose}
          className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75"
        >
          <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <ScrollView
        className="mt-4"
        contentContainerClassName="gap-3 pb-2"
        showsVerticalScrollIndicator={false}
      >
        {elderlies.length === 0 ? (
          <Card variant="muted" className="p-4">
            <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
              {t('shell.switcher.empty')}
            </Text>
          </Card>
        ) : (
          elderlies.map((elderly) => {
            const isSelected = elderly.id === activeElderlyId;
            const elderlyRoles = rolesByElderlyId.get(elderly.id) ?? [];
            const hasCoord = elderlyRoles.includes('FAMILY_COORDINATOR');
            const hasCare = elderlyRoles.includes('CAREGIVER');
            const isDual = hasCoord && hasCare;

            const innerRow = (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${fullNameOf(elderly)}, ${CareMembership.formatRolesLabel(elderlyRoles)}`}
                onPress={() => {
                  onSelectElderly(elderly.id);
                  onClose();
                }}
                style={{ position: 'relative', zIndex: 1 }}
                className="flex-row items-center gap-3.5 p-3.5"
              >
                <View
                  style={{ width: 44, height: 44, borderRadius: 22 }}
                  className={`items-center justify-center ${
                    isSelected ? 'bg-brand-dark' : 'bg-brand-soft'
                  }`}
                >
                  <Text
                    className={`font-serif-semibold text-[16px] ${
                      isSelected ? 'text-white' : 'text-brand-dark'
                    }`}
                  >
                    {initialsOf(elderly)}
                  </Text>
                </View>

                <View className="min-w-0 flex-1">
                  <Text
                    numberOfLines={1}
                    className="font-sans-medium text-[16px] leading-[22px] text-ink"
                  >
                    {fullNameOf(elderly)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted"
                  >
                    {CareMembership.formatRolesLabel(elderlyRoles)}
                  </Text>

                  {hasCoord || hasCare ? (
                    <View className="mt-2 flex-row flex-wrap gap-1.5">
                      {hasCoord ? (
                        <View
                          style={{ backgroundColor: palette.coordinator.soft }}
                          className="flex-row items-center gap-1 rounded-pill px-2.5 py-0.5"
                        >
                          <Users
                            size={12}
                            color={palette.coordinator.dark}
                            strokeWidth={iconStrokes.regular}
                          />
                          <Text
                            style={{ color: palette.coordinator.dark }}
                            className="font-sans-semibold text-[11px]"
                          >
                            {t('shell.switcher.coordinatorChip')}
                          </Text>
                        </View>
                      ) : null}
                      {hasCare ? (
                        <View
                          style={{ backgroundColor: palette.caregiver.soft }}
                          className="flex-row items-center gap-1 rounded-pill px-2.5 py-0.5"
                        >
                          <CaregiverHandIcon size={12} color={palette.caregiver.dark} />
                          <Text
                            style={{ color: palette.caregiver.dark }}
                            className="font-sans-semibold text-[11px]"
                          >
                            {t('shell.switcher.caregiverChip')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>

                {isSelected ? (
                  <View className="h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-dark">
                    <Check size={15} color={theme.brand.onPrimary} strokeWidth={2.5} />
                  </View>
                ) : null}
              </Pressable>
            );

            if (isSelected && isDual) {
              return (
                // TODO(dual-role-gradient): provisional, revisar estilo final
                <DualRoleGradientSurface
                  key={elderly.id}
                  tone="soft"
                  borderRadius={radii.outlined}
                  style={{
                    borderWidth: 1.5,
                    borderColor: palette.coordinator.border,
                  }}
                >
                  {innerRow}
                </DualRoleGradientSurface>
              );
            }

            return (
              <View
                key={elderly.id}
                className={
                  isSelected
                    ? 'rounded-outlined border-[1.5px] border-brand-dark bg-brand-soft'
                    : 'rounded-outlined border border-brand-border bg-surface'
                }
              >
                {innerRow}
              </View>
            );
          })
        )}
      </ScrollView>

      <View className="mt-4 gap-2.5">
        {canOpenFamilyChat ? (
          <ActionRowCard
            label={t('shell.switcher.familyChat')}
            accessibilityLabel={t('shell.switcher.familyChatA11y')}
            leadingIcon={
              <MessageCircle
                size={iconSizes.sm}
                color={theme.brand.dark}
                strokeWidth={iconStrokes.regular}
              />
            }
            onPress={() => {
              onClose();
              onOpenFamilyChat();
            }}
          />
        ) : null}

        {canManageActiveCircle ? (
          <ActionRowCard
            label={t('shell.switcher.manageMembers')}
            accessibilityLabel={t('shell.switcher.manageMembersA11y')}
            leadingIcon={<CareCircleIcon size={iconSizes.sm} color={theme.brand.dark} />}
            onPress={() => {
              onClose();
              onOpenCareCircle();
            }}
          />
        ) : null}

        <View className="flex-row gap-2.5 pt-0.5">
          <View className="flex-1">
            <Button
              label={t('shell.switcher.addPerson')}
              accessibilityLabel={t('shell.switcher.addPersonA11y')}
              variant="primary"
              size="md"
              fullWidth
              leftIcon={
                <Plus size={15} color={theme.brand.onPrimary} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => {
                onClose();
                onAddElderly();
              }}
              textClassName="text-[13px]"
            />
          </View>

          <View className="flex-1">
            <Button
              label={t('shell.switcher.join')}
              accessibilityLabel={t('shell.switcher.joinA11y')}
              variant="brand"
              size="md"
              fullWidth
              leftIcon={
                <KeyRound size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => {
                onClose();
                onJoinCircle();
              }}
              textClassName="text-[13px]"
            />
          </View>
        </View>
      </View>
    </BottomSheetModal>
  );
}
