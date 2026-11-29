import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { User, X } from 'lucide-react-native';
import {
  AppText,
  Badge,
  Button,
  Card,
  DualRoleGradientSurface,
  NoticeBanner,
} from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { CareMembership } from '@/database/models';
import { getMemberStatusMeta, hasDualCareRole } from '@/domain/careCircle';
import type { CareCircleMemberItem } from '@/hooks/useCareMemberships';
import { iconStrokes, palette, radii, useRoleTheme } from '@/theme';

type MemberProfileSheetProps = {
  member: CareCircleMemberItem | null;
  elderlyName: string;
  onClose: () => void;
};

type DetailRowProps = {
  label: string;
  value: string;
  selectable?: boolean;
};

function DetailRow({ label, value, selectable = false }: DetailRowProps) {
  return (
    <View className="gap-0.5">
      <Text className="font-sans-medium text-[11px] uppercase tracking-wider text-ink-muted">
        {label}
      </Text>
      <Text
        selectable={selectable}
        className="font-sans-medium text-[15px] leading-[21px] text-ink"
      >
        {value}
      </Text>
    </View>
  );
}

/**
 * Read-only placeholder modal triggered by the edit pencil on a Care Circle member card,
 * matching `MyProfileSheet` from the Profile tab until profile editing endpoints exist.
 */
export function MemberProfileSheet({ member, elderlyName, onClose }: MemberProfileSheetProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['careCircle', 'common']);

  if (!member) {
    return null;
  }

  const isDualRoleMember = member.status === 'ACTIVE' && hasDualCareRole(member.roles);
  const rolesLabel = CareMembership.formatRolesLabel(member.roles);
  const statusMeta = getMemberStatusMeta(member.status);

  const avatarInner = <User size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />;

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissLabel={t('profileSheet.closeA11y', { name: member.fullName })}
      keyboardAvoiding={false}
      maxHeight="85%"
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {member.isCurrentUser ? t('profileSheet.myProfile') : t('profileSheet.memberProfile')}
          </AppText>
          <Badge label={t('profileSheet.comingSoon')} tone="warning" />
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
        contentContainerClassName="gap-4 pb-1"
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row items-center gap-3.5">
          {isDualRoleMember ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.full}
              className="items-center justify-center"
              style={{
                width: 48,
                height: 48,
                borderWidth: 1.5,
                borderColor: palette.coordinator.border,
              }}
            >
              <View style={{ position: 'relative', zIndex: 1 }}>{avatarInner}</View>
            </DualRoleGradientSurface>
          ) : (
            <View
              style={{ width: 48, height: 48, borderRadius: 24 }}
              className="items-center justify-center border-[1.5px] border-brand-border bg-brand-soft"
            >
              {avatarInner}
            </View>
          )}
          <View className="min-w-0 flex-1">
            <View className="flex-row flex-wrap items-center gap-2">
              <Text numberOfLines={1} className="font-sans-medium text-[16px] text-ink">
                {member.fullName}
              </Text>
              {member.isCurrentUser ? (
                <Badge
                  label={t('member.you')}
                  tone="brand"
                  className="px-2 py-0.5"
                  textClassName="text-[11px]"
                />
              ) : null}
            </View>
            <Text numberOfLines={1} className="mt-0.5 font-sans text-[12px] text-ink-muted">
              {rolesLabel}
            </Text>
          </View>
        </View>

        <Card variant="muted" className="gap-3.5">
          <DetailRow label={t('profileSheet.fullName')} value={member.fullName} />
          {member.email ? (
            <>
              <View className="h-px bg-surface" />
              <DetailRow label={t('profileSheet.email')} value={member.email} selectable />
            </>
          ) : null}
          <View className="h-px bg-surface" />
          <DetailRow label={t('profileSheet.roleInCircle')} value={rolesLabel} />
          <View className="h-px bg-surface" />
          <DetailRow label={t('profileSheet.status')} value={statusMeta.sentenceLabel} />
          <View className="h-px bg-surface" />
          <DetailRow label={t('profileSheet.activeCircle')} value={elderlyName} />
        </Card>

        <NoticeBanner
          message={
            member.isCurrentUser
              ? t('profileSheet.comingSoonSelf')
              : t('profileSheet.comingSoonOther')
          }
        />

        <Button
          label={t('common:actions.understood')}
          variant="brand"
          size="md"
          fullWidth
          onPress={onClose}
        />
      </ScrollView>
    </BottomSheetModal>
  );
}
