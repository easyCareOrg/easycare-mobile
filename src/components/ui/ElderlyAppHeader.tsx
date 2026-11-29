import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthContext';
import { BrandLogo } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { fontFamilies } from '@/theme';

/** Compact header for the adult-mayor shell: brand, name and sync only. */
export function ElderlyAppHeader() {
  const { user } = useAuth();
  const { t } = useTranslation('elderly');

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="bg-surface">
      <View className="w-full max-w-3xl self-center px-5 py-3">
        <View className="flex-row items-center gap-3">
          <BrandLogo size={28} variant="mark" />
          <View className="flex-1">
            <Text className="text-[20px] leading-[24px] text-ink">
              <Text style={{ fontFamily: fontFamilies.serifMediumItalic }}>easy</Text>
              <Text style={{ fontFamily: fontFamilies.sansMedium }}>Care</Text>
            </Text>
            <Text
              className="font-sans-medium text-[13px] leading-[18px] text-ink-muted"
              numberOfLines={1}
            >
              {user?.firstName
                ? t('header.roleWithName', { name: user.firstName })
                : t('header.role')}
            </Text>
          </View>
          <SyncStatusBadge />
        </View>
      </View>
    </SafeAreaView>
  );
}
