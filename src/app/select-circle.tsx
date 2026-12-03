import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Users } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  BrandLogo,
  CaregiverHandIcon,
  DualRoleGradientSurface,
} from '@/components/ds';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { CareMembership, type Elderly } from '@/database/models';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useActiveOpenTimeEntry } from '@/hooks/useTimeEntries';
import { OPERATIONAL_HOME_HREF } from '@/navigation/routes';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';

function initialsOf(elderly: Elderly): string {
  const first = elderly.firstName.trim().charAt(0);
  const last = elderly.lastName.trim().charAt(0);
  return `${first}${last}`.toUpperCase() || '?';
}

function fullNameOf(elderly: Elderly): string {
  return `${elderly.firstName} ${elderly.lastName}`.trim();
}

export default function SelectCircleScreen() {
  const router = useRouter();
  const theme = useRoleTheme();
  const { user } = useAuth();
  const { t } = useTranslation(['timeEntries', 'home']);
  const { confirmCircleSelection } = useCurrentElderlyPermissions();
  const { elderlies, rolesByElderlyId } = useAvailableElderlies();
  const { openEntry } = useActiveOpenTimeEntry(user?.userId ?? null);

  function handleSelect(elderlyId: string) {
    confirmCircleSelection(elderlyId);
    router.replace(OPERATIONAL_HOME_HREF);
  }

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} className="flex-1 bg-surface">
      <ScrollView
        className="flex-1"
        contentContainerClassName="w-full max-w-lg flex-grow self-center justify-center gap-6 px-5 py-6"
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center gap-3">
          <BrandLogo size={42} variant="mark" />
          <View className="items-center gap-1.5">
            <AppText
              variant="title"
              tone="brandDark"
              accessibilityRole="header"
              className="text-center"
            >
              {t('timeEntries:selectCircle.title')}
            </AppText>
            <AppText variant="body2" tone="muted" className="text-center">
              {t('timeEntries:selectCircle.subtitle')}
            </AppText>
          </View>
        </View>

        <View className="gap-3">
          {elderlies.map((elderly) => {
            const elderlyRoles = rolesByElderlyId.get(elderly.id) ?? [];
            const hasCoord = elderlyRoles.includes('FAMILY_COORDINATOR');
            const hasCare = elderlyRoles.includes('CAREGIVER');
            const isDual = hasCoord && hasCare;
            const hasOpenShift = openEntry?.elderlyId === elderly.id;

            const cardContent = (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('timeEntries:selectCircle.chooseA11y', {
                  name: fullNameOf(elderly),
                  roles: CareMembership.formatRolesLabel(elderlyRoles),
                })}
                onPress={() => handleSelect(elderly.id)}
                style={({ pressed }) => [
                  { position: 'relative', zIndex: 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
                ]}
                className="flex-row items-center gap-3.5 p-4"
              >
                <View
                  style={{ width: 46, height: 46, borderRadius: 23 }}
                  className="items-center justify-center bg-brand-soft"
                >
                  <Text className="font-serif-semibold text-[16px] text-brand-dark">
                    {initialsOf(elderly)}
                  </Text>
                </View>

                <View className="min-w-0 flex-1">
                  <Text
                    numberOfLines={1}
                    className="font-sans-semibold text-[16px] leading-[22px] text-ink"
                  >
                    {fullNameOf(elderly)}
                  </Text>

                  <View className="mt-1.5 flex-row flex-wrap items-center gap-1.5">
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
                          {t('home:shell.switcher.coordinatorChip')}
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
                          {t('home:shell.switcher.caregiverChip')}
                        </Text>
                      </View>
                    ) : null}

                    {hasOpenShift ? (
                      <Badge label={t('timeEntries:badges.inProgress')} tone="warning" />
                    ) : null}
                  </View>
                </View>

                <View className="h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft">
                  <ArrowRight
                    size={iconSizes.sm}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                </View>
              </Pressable>
            );

            if (isDual) {
              return (
                <DualRoleGradientSurface
                  key={elderly.id}
                  tone="soft"
                  borderRadius={radii.card}
                  style={{ borderWidth: 1, borderColor: palette.coordinator.border }}
                >
                  {cardContent}
                </DualRoleGradientSurface>
              );
            }

            return (
              <View
                key={elderly.id}
                className="rounded-card border border-brand-border bg-surface shadow-sm"
              >
                {cardContent}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
