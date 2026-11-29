import { useEffect, useId, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { BrandLogo, BrandWordmark, Button, DualRoleGradientSurface } from '@/components/ds';
import { useI18n, type AppLanguage } from '@/i18n';
import { fontFamilies, iconSizes, iconStrokes, palette, radii } from '@/theme';

const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  es: 'ES',
  ca: 'VA',
  en: 'EN',
};

export default function WelcomeScreen() {
  const { t } = useTranslation('auth');
  const { language, supportedLanguages, languages, setLanguage } = useI18n();
  const router = useRouter();

  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgWashId = `welcome-bg-wash-${rawId}`;
  const heroGlowId = `welcome-hero-glow-${rawId}`;

  const [heroAnim] = useState(() => new Animated.Value(0));
  const [ctaAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const entrance = Animated.stagger(110, [
      Animated.timing(heroAnim, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(ctaAnim, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    entrance.start();
    return () => {
      entrance.stop();
    };
  }, [heroAnim, ctaAnim]);

  const makeRevealStyle = (val: Animated.Value) => ({
    opacity: val,
    transform: [
      {
        translateY: val.interpolate({
          inputRange: [0, 1],
          outputRange: [14, 0],
        }),
      },
    ],
  });

  return (
    <View className="relative flex-1 bg-surface">
      {/* Figma `Inicio 1` soft light blue bottom wash */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={bgWashId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={palette.neutral.surface} stopOpacity="1" />
              <Stop offset="62%" stopColor={palette.brandAssets.welcomeWashMid} stopOpacity="1" />
              <Stop
                offset="100%"
                stopColor={palette.brandAssets.welcomeWashAccent}
                stopOpacity="0.22"
              />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${bgWashId})`} />
        </Svg>
      </View>

      <SafeAreaView className="flex-1" edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
        >
          <View className="w-full max-w-lg flex-1 self-center justify-between px-7 pb-8 pt-4">
            {/* Compact language selector */}
            <View className="flex-row items-center justify-end">
              <View
                className="flex-row items-center rounded-pill bg-card-gray p-1"
                style={{ gap: 2 }}
              >
                {supportedLanguages.map((code) => {
                  const selected = code === language;
                  return (
                    <Pressable
                      key={code}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={t('welcome.languageLabel', {
                        language: languages[code].nativeName,
                      })}
                      onPress={() => {
                        if (!selected) {
                          void setLanguage(code);
                        }
                      }}
                      className={[
                        'rounded-pill px-2.5 py-1',
                        selected ? 'bg-surface' : 'bg-transparent active:opacity-70',
                      ].join(' ')}
                    >
                      <Text
                        className={[
                          'text-[11px] leading-[14px]',
                          selected
                            ? 'font-sans-semibold text-brand-dark'
                            : 'font-sans-medium text-ink-muted',
                        ].join(' ')}
                      >
                        {LANGUAGE_LABELS[code]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Centered airy hero */}
            <Animated.View
              style={makeRevealStyle(heroAnim)}
              className="flex-1 items-center justify-center py-12"
            >
              <View className="items-center justify-center" style={{ width: 176, height: 152 }}>
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <Svg width="176" height="152" viewBox="0 0 176 152">
                    <Defs>
                      <RadialGradient id={heroGlowId} cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor={palette.coordinator.soft} stopOpacity="0.95" />
                        <Stop offset="58%" stopColor={palette.caregiver.soft} stopOpacity="0.45" />
                        <Stop offset="100%" stopColor={palette.neutral.surface} stopOpacity="0" />
                      </RadialGradient>
                    </Defs>
                    <Rect x="0" y="0" width="176" height="152" fill={`url(#${heroGlowId})`} />
                  </Svg>
                </View>

                <DualRoleGradientSurface
                  tone="soft"
                  borderRadius={radii.outlined}
                  className="items-center justify-center"
                  style={{
                    width: 96,
                    height: 96,
                    borderWidth: 1.5,
                    borderColor: palette.coordinator.border,
                  }}
                >
                  <View style={{ position: 'relative', zIndex: 1 }}>
                    <BrandLogo size={58} variant="mark" />
                  </View>
                </DualRoleGradientSurface>
              </View>

              <BrandWordmark size={30} className="mt-2" />

              <Text
                accessibilityRole="header"
                className="mt-9 text-center text-[34px] leading-[42px] text-ink"
              >
                <Text style={{ fontFamily: fontFamilies.serifMedium }}>
                  {t('welcome.headlineLead')}
                </Text>
                {'\n'}
                <Text
                  style={{
                    fontFamily: fontFamilies.serifMediumItalic,
                    color: palette.coordinator.dark,
                  }}
                >
                  {t('welcome.headlineAccent')}
                </Text>
              </Text>

              <Text className="mt-4 max-w-[300px] text-center font-sans text-[16px] leading-[24px] text-ink-muted">
                {t('welcome.subtitle')}
              </Text>
            </Animated.View>

            {/* Primary & secondary CTAs */}
            <Animated.View style={makeRevealStyle(ctaAnim)} className="gap-3.5 pt-4">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                label={t('welcome.createAccount')}
                rightIcon={
                  <ArrowRight
                    size={iconSizes.sm}
                    color={palette.coordinator.onPrimary}
                    strokeWidth={iconStrokes.regular}
                  />
                }
                onPress={() => {
                  router.push('/register' as Href);
                }}
              />

              <Button
                variant="outline"
                size="lg"
                fullWidth
                label={t('welcome.signIn')}
                style={{
                  borderRadius: radii.pill,
                  backgroundColor: 'rgba(255, 255, 255, 0.92)',
                }}
                onPress={() => {
                  router.push('/login' as Href);
                }}
              />
            </Animated.View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
