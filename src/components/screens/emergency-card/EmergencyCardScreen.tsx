import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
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
  ShieldAlert,
  Stethoscope,
  Syringe,
  TriangleAlert,
  Users,
  WifiOff,
} from 'lucide-react-native';
import {
  AppText,
  Badge,
  Button,
  Card,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  SectionHeader,
} from '@/components/ds';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import {
  notProvided,
  type CardText,
  type EmergencyCardNotDownloaded,
  type EmergencyCardReady,
  type EmergencyLogItem,
  type EmergencyMedicationItem,
  type EmergencyPhone,
} from '@/domain/emergencyCard';
import { useEmergencyCard } from '@/hooks/useEmergencyCard';
import { t as translate } from '@/i18n/core';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';

async function call(telUri: string) {
  try {
    await Linking.openURL(telUri);
  } catch {
    Alert.alert(
      translate('emergencyCard:dialerError.title'),
      translate('emergencyCard:dialerError.message'),
    );
  }
}

/** "No indicado" is shown in muted regular weight so it never reads as real data. */
function Value({
  value,
  className,
  missingClassName = 'font-sans text-[15px] leading-[21px] text-ink-muted',
  selectable = false,
  style,
}: {
  value: CardText;
  className: string;
  missingClassName?: string;
  selectable?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      selectable={selectable && value.provided}
      style={value.provided ? style : undefined}
      className={value.provided ? className : missingClassName}
    >
      {value.text}
    </Text>
  );
}

function EmptyBlock({ icon, message }: { icon: ReactNode; message: string }) {
  return (
    <Card variant="muted" className="items-center gap-2.5 px-5 py-6">
      <IconBadge size={44} tone="neutral" className="bg-surface" icon={icon} />
      <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
        {message}
      </Text>
    </Card>
  );
}

function MedicationIcon({ format }: { format: string | null }) {
  const theme = useRoleTheme();
  const iconProps = {
    size: 18,
    color: theme.brand.dark,
    strokeWidth: iconStrokes.regular,
  };
  const icon =
    format === 'INJECTION' ? (
      <Syringe {...iconProps} />
    ) : format === 'DROPS' ? (
      <Droplet {...iconProps} />
    ) : format === 'LIQUID' ? (
      <FlaskConical {...iconProps} />
    ) : (
      <Pill {...iconProps} />
    );

  return <IconBadge size={40} tone="brand" icon={icon} className="shrink-0" />;
}

function MedicationBlock({ items }: { items: EmergencyMedicationItem[] }) {
  const theme = useRoleTheme();
  const { t } = useTranslation('emergencyCard');

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <SectionHeader title={t('medication.title')} className="min-w-0 flex-1" />
        {items.length > 0 ? (
          <Badge label={t('medication.count', { count: items.length })} tone="brand" />
        ) : null}
      </View>

      {items.length === 0 ? (
        <EmptyBlock
          icon={<Pill size={20} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />}
          message={t('medication.empty')}
        />
      ) : (
        <Card variant="outlined" className="py-1.5">
          {items.map((item, index) => (
            <View
              key={item.key}
              accessible
              accessibilityLabel={`${item.name.text}. ${item.detail}`}
              className={[
                'flex-row items-center gap-3 py-3',
                index > 0 ? 'border-t border-brand-border/40' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <MedicationIcon format={item.format} />
              <View className="min-w-0 flex-1 gap-0.5">
                <Value
                  value={item.name}
                  className="font-sans-semibold text-[15px] leading-[21px] text-ink"
                />
                <Text className="font-sans text-[13px] leading-[19px] text-ink-muted">
                  {item.detail}
                </Text>
              </View>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

function Last24hBlock({ items }: { items: EmergencyLogItem[] }) {
  const theme = useRoleTheme();
  const { t } = useTranslation('emergencyCard');

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <SectionHeader title={t('last24h.title')} className="min-w-0 flex-1" />
        {items.length > 0 ? (
          <Badge label={t('last24h.count', { count: items.length })} tone="brand" />
        ) : null}
      </View>

      {items.length === 0 ? (
        <EmptyBlock
          icon={
            <FileText size={20} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
          }
          message={t('last24h.empty')}
        />
      ) : (
        <View className="gap-2.5">
          {items.map((item) => {
            const isIncident = item.kind === 'INCIDENT';
            return (
              <View
                key={item.key}
                accessible
                accessibilityLabel={t('last24h.itemA11y', {
                  day: item.dayLabel,
                  time: item.timeLabel,
                  kind: isIncident ? t('last24h.kindIncident') : t('last24h.kindVitalSign'),
                  text: item.text,
                  author: item.author,
                })}
              >
                <Card variant="outlined" className="gap-2 rounded-card">
                  <View className="flex-row flex-wrap items-center justify-between gap-2">
                    <Badge
                      label={item.kindLabel}
                      tone={isIncident ? 'danger' : 'brand'}
                      className="px-2.5 py-0.5"
                      textClassName="font-sans-semibold text-[11px] leading-[15px] tracking-wider"
                    />
                    <Text
                      style={{ fontVariant: ['tabular-nums'] }}
                      className="font-sans-semibold text-[13px] leading-[18px] text-ink-muted"
                    >
                      {`${item.dayLabel} · ${item.timeLabel}`}
                    </Text>
                  </View>

                  <Text className="font-sans-semibold text-[15px] leading-[22px] text-ink">
                    {item.text}
                  </Text>

                  <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
                    {item.author}
                  </Text>
                </Card>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function CallButton({ name, phone }: { name: string; phone: EmergencyPhone }) {
  const theme = useRoleTheme();
  const { t } = useTranslation('emergencyCard');
  if (!phone.telUri) {
    return null;
  }
  const telUri = phone.telUri;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('contacts.callA11y', { name })}
      accessibilityHint={t('contacts.callHint', { phone: phone.text })}
      onPress={() => void call(telUri)}
      hitSlop={4}
      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      className="h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-dark active:opacity-90"
    >
      <Phone size={20} color={theme.brand.onPrimary} strokeWidth={iconStrokes.regular} />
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
  const { t } = useTranslation('emergencyCard');
  if (!name.provided && !phone.provided) {
    return (
      <Value value={name} className="font-sans-semibold text-[15px] leading-[21px] text-ink" />
    );
  }
  return (
    <View className="flex-row items-center gap-3">
      <View className="min-w-0 flex-1 gap-0.5">
        <Value value={name} className="font-sans-semibold text-[15px] leading-[21px] text-ink" />
        <Text
          selectable={phone.provided}
          className="font-sans-medium text-[14px] leading-[20px] text-ink-muted"
        >
          {detail ? `${detail} · ` : ''}
          <Text className={phone.provided ? undefined : 'font-sans'}>{phone.text}</Text>
        </Text>
      </View>
      <CallButton name={name.provided ? name.text : t('contacts.thisContact')} phone={phone} />
    </View>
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
  const theme = useRoleTheme();

  return (
    <View
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      className="border-b border-accent-yellow bg-accent-yellow-soft px-5 py-2.5"
    >
      <View className="w-full max-w-3xl flex-row items-center gap-3 self-center">
        <IconBadge
          size={32}
          tone="neutral"
          className="shrink-0 bg-surface/85"
          icon={
            <WifiOff
              size={iconSizes.sm}
              color={theme.neutral.ink}
              strokeWidth={iconStrokes.regular}
            />
          }
        />
        <View className="min-w-0 flex-1">
          <Text className="font-sans-semibold text-[13px] leading-[18px] text-ink">
            {title}
            {titleDetail ? (
              <Text className="font-sans text-ink-muted">{` · ${titleDetail}`}</Text>
            ) : null}
          </Text>
          <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
            {subtitle}
          </Text>
        </View>
      </View>
    </View>
  );
}

function NotDownloaded({
  card,
  isDualRole,
}: {
  card: EmergencyCardNotDownloaded;
  isDualRole: boolean;
}) {
  const theme = useRoleTheme();
  const { t } = useTranslation('emergencyCard');
  const downloadIcon = (
    <Download
      size={iconSizes.md}
      color={card.offline ? theme.neutral.ink : theme.brand.dark}
      strokeWidth={iconStrokes.regular}
    />
  );

  return (
    <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
      {isDualRole && !card.offline ? (
        // TODO(dual-role-gradient): provisional, revisar estilo final
        <DualRoleGradientSurface
          tone="soft"
          borderRadius={radii.full}
          className="items-center justify-center"
          style={{ width: 52, height: 52 }}
        >
          <View style={{ position: 'relative', zIndex: 1 }}>{downloadIcon}</View>
        </DualRoleGradientSurface>
      ) : (
        <IconBadge size={52} tone={card.offline ? 'warning' : 'brand'} icon={downloadIcon} />
      )}
      <AppText
        variant="subtitle"
        tone="brandDark"
        accessibilityRole="header"
        className="text-center"
      >
        {t('notDownloaded.title')}
      </AppText>
      <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
        {card.offline ? t('notDownloaded.offline') : t('notDownloaded.pending')}
      </Text>
    </Card>
  );
}

function ReadyCard({ card, isDualRole }: { card: EmergencyCardReady; isDualRole: boolean }) {
  const theme = useRoleTheme();
  const { t } = useTranslation('emergencyCard');

  const heroContent = (
    <View className="gap-4" style={{ position: 'relative', zIndex: 1 }}>
      <View className="flex-row items-center gap-3.5">
        <View className="h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-dark">
          <Text className="font-serif-semibold text-[24px] leading-[30px] text-white">
            {card.initials}
          </Text>
        </View>

        <View className="min-w-0 flex-1 gap-2">
          <Text className="font-serif-semibold text-[22px] leading-[28px] text-ink">
            {card.fullName}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            <Badge
              label={
                card.age.provided ? card.age.text : t('hero.ageMissing', { value: notProvided() })
              }
              tone="neutral"
              className="bg-surface px-3 py-1"
              textClassName={
                card.age.provided
                  ? 'font-sans-semibold text-[13px] leading-[17px] text-ink'
                  : 'font-sans text-[13px] leading-[17px] text-ink-muted'
              }
            />
            <Badge
              label={
                card.bloodType.provided
                  ? t('hero.bloodType', { value: card.bloodType.text })
                  : t('hero.bloodTypeMissing', { value: notProvided() })
              }
              tone={card.bloodType.provided ? 'danger' : 'neutral'}
              className={
                card.bloodType.provided ? 'border border-red-200 px-3 py-1' : 'bg-surface px-3 py-1'
              }
              textClassName={
                card.bloodType.provided
                  ? 'font-sans-semibold text-[13px] leading-[17px] text-red-700'
                  : 'font-sans text-[13px] leading-[17px] text-ink-muted'
              }
            />
          </View>
        </View>
      </View>

      <View
        accessible
        accessibilityLabel={t('hero.sipA11y', { value: card.sipNumber.text })}
        className="flex-row flex-wrap items-center justify-between gap-2 rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-3.5"
      >
        <Text className="font-sans-semibold text-[13px] uppercase tracking-wider text-brand-dark">
          {t('hero.sipLabel')}
        </Text>
        <Value
          value={card.sipNumber}
          selectable
          style={{ fontVariant: ['tabular-nums'] }}
          className="font-sans-bold text-[22px] leading-[28px] tracking-widest text-ink"
          missingClassName="font-sans text-[15px] leading-[21px] text-ink-muted"
        />
      </View>
    </View>
  );

  return (
    <>
      {!card.offline ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            backgroundColor: card.lastSyncedLabel
              ? palette.status.successSoft
              : palette.neutral.cardGray,
          }}
          className="flex-row items-center gap-2 self-start rounded-pill px-3.5 py-1.5"
        >
          <Clock
            size={14}
            color={card.lastSyncedLabel ? palette.status.success : theme.neutral.muted}
            strokeWidth={iconStrokes.regular}
          />
          <Text
            style={{
              color: card.lastSyncedLabel ? palette.status.success : theme.neutral.muted,
            }}
            className="shrink font-sans-medium text-[12px] leading-[16px]"
          >
            {card.lastSyncedLabel
              ? t('syncPill.updated', { when: card.lastSyncedLabel })
              : t('syncPill.unavailable')}
          </Text>
        </View>
      ) : null}

      {/* Hero de identidad y Nº SIP */}
      {isDualRole ? (
        // TODO(dual-role-gradient): provisional, revisar estilo final
        <DualRoleGradientSurface tone="soft" borderRadius={radii.card} className="p-4">
          {heroContent}
        </DualRoleGradientSurface>
      ) : (
        <Card variant="soft" className="p-4">
          {heroContent}
        </Card>
      )}

      {/* Bloque destacado de Alergias (paleta de aviso del DS) */}
      <View className="gap-3 rounded-card border-[1.5px] border-accent-yellow bg-accent-yellow-soft p-4">
        <View className="flex-row items-center gap-2.5">
          <IconBadge
            size={34}
            tone="neutral"
            className="shrink-0 bg-surface"
            icon={
              <TriangleAlert
                size={18}
                color={theme.neutral.ink}
                strokeWidth={iconStrokes.regular}
              />
            }
          />
          <AppText variant="subtitle" tone="ink" accessibilityRole="header" className="flex-1">
            {t('allergies')}
          </AppText>
        </View>

        <View className="flex-row flex-wrap gap-2">
          {card.allergies.map((allergy, index) =>
            allergy.provided ? (
              <View
                key={`${allergy.text}-${index}`}
                className="rounded-pill border border-accent-yellow bg-surface px-3.5 py-1.5"
              >
                <Text className="font-sans-semibold text-[15px] leading-[20px] text-ink">
                  {allergy.text}
                </Text>
              </View>
            ) : (
              <Text key="none" className="font-sans text-[15px] leading-[21px] text-ink-muted">
                {allergy.text}
              </Text>
            ),
          )}
        </View>
      </View>

      {/* Patologías conocidas */}
      <View className="gap-3">
        <SectionHeader title={t('pathologies')} />
        <Card variant="outlined" className="py-1.5">
          {card.pathologies.map((pathology, index) => (
            <View
              key={`${pathology.text}-${index}`}
              className={[
                'flex-row items-start gap-2.5 py-3',
                index > 0 ? 'border-t border-brand-border/40' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {pathology.provided ? (
                <View className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-dark" />
              ) : null}
              <Value
                value={pathology}
                className="flex-1 font-sans-medium text-[15px] leading-[22px] text-ink"
              />
            </View>
          ))}
        </Card>
      </View>

      {/* Medicación actual */}
      <MedicationBlock items={card.medication} />

      {/* Contactos de emergencia (Médico de cabecera + Contactos familiares) */}
      <View className="gap-3">
        <SectionHeader title={t('contacts.title')} />
        <Card variant="outlined" className="gap-4">
          <View className="gap-2.5">
            <View className="flex-row items-center gap-2">
              <Stethoscope size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              <Text
                accessibilityRole="header"
                className="font-sans-semibold text-[12px] uppercase tracking-wider text-brand-dark"
              >
                {t('contacts.doctor')}
              </Text>
            </View>
            <PersonRow name={card.doctor.name} phone={card.doctor.phone} />
          </View>

          <View className="h-[1px] bg-brand-border/50" />

          <View className="gap-3">
            <View className="flex-row items-center gap-2">
              <Users size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              <Text
                accessibilityRole="header"
                className="font-sans-semibold text-[12px] uppercase tracking-wider text-brand-dark"
              >
                {t('contacts.family')}
              </Text>
            </View>
            <View className="gap-3">
              {card.familyContacts.map((contact, index) => (
                <View
                  key={contact.key}
                  className={index > 0 ? 'border-t border-brand-border/35 pt-3' : undefined}
                >
                  <PersonRow name={contact.name} phone={contact.phone} />
                </View>
              ))}
            </View>
          </View>
        </Card>
      </View>

      {/* Últimas 24 horas */}
      <Last24hBlock items={card.last24h} />
    </>
  );
}

export default function EmergencyCardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const { canCoordinate, canCaregive } = useCurrentElderlyPermissions();
  const { card, allowed, isLoading } = useEmergencyCard();
  const { t } = useTranslation(['emergencyCard', 'common']);

  const isDualRole = canCoordinate && canCaregive;
  const showDualUnavailableIcon = isDualRole || (!canCoordinate && !canCaregive);

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  let banner: ReactNode = null;
  if (card?.kind === 'not_downloaded') {
    banner = (
      <OfflineBanner
        title={card.offline ? t('banner.offline') : t('banner.syncing')}
        subtitle={t('banner.notSynced')}
      />
    );
  } else if (card?.kind === 'ready' && card.offline) {
    banner = (
      <OfflineBanner
        title={t('banner.offline')}
        titleDetail={t('banner.showingSaved')}
        subtitle={
          card.lastSyncedLabel
            ? t('banner.lastSync', { when: card.lastSyncedLabel })
            : t('banner.lastSyncUnavailable')
        }
      />
    );
  }

  const unavailableIcon = (
    <ShieldAlert size={iconSizes.md} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
  );

  return (
    <View className="flex-1 bg-surface">
      {banner}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-5 px-5 pt-3"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <View className="gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.back')}
            hitSlop={8}
            onPress={goBack}
            className="flex-row items-center gap-1.5 self-start rounded-pill py-1 pr-3 active:opacity-70"
          >
            <ArrowLeft size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="font-sans-semibold text-[14px] leading-[18px] text-brand-dark">
              {t('common:actions.back')}
            </Text>
          </Pressable>

          <View className="gap-1">
            <AppText variant="title" tone="brandDark" accessibilityRole="header">
              {t('header.title')}
            </AppText>
            <Text className="font-sans-medium text-[13px] leading-[18px] text-ink-muted">
              {t('header.subtitle')}
            </Text>
          </View>
        </View>

        {isLoading ? (
          <View className="items-center gap-3 py-12">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="font-sans text-[14px] text-ink-muted">{t('header.loading')}</Text>
          </View>
        ) : !allowed ? (
          <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
            {showDualUnavailableIcon ? (
              // TODO(dual-role-gradient): provisional, revisar estilo final
              <DualRoleGradientSurface
                tone="soft"
                borderRadius={radii.full}
                className="items-center justify-center"
                style={{ width: 52, height: 52 }}
              >
                <View style={{ position: 'relative', zIndex: 1 }}>{unavailableIcon}</View>
              </DualRoleGradientSurface>
            ) : (
              <IconBadge size={52} tone="brand" icon={unavailableIcon} />
            )}
            <AppText
              variant="subtitle"
              tone="brandDark"
              accessibilityRole="header"
              className="text-center"
            >
              {t('unavailable.title')}
            </AppText>
            <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
              {t('unavailable.message')}
            </Text>
            <Button
              label={t('unavailable.backHome')}
              variant="brand"
              size="md"
              className="mt-1 self-center"
              onPress={() => router.replace('/')}
            />
          </Card>
        ) : card?.kind === 'ready' ? (
          <ReadyCard card={card} isDualRole={isDualRole} />
        ) : card ? (
          <NotDownloaded card={card} isDualRole={isDualRole} />
        ) : null}
      </ScrollView>
    </View>
  );
}
