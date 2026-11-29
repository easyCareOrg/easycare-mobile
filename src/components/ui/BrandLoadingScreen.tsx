import { useEffect, useId, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { BrandLogo, BrandWordmark } from '@/components/ds';
import { palette } from '@/theme';

export type BrandLoadingScreenProps = {
  visible: boolean;
  fontsReady?: boolean;
};

const DOT_COLORS = [palette.coordinator.primary, '#7D6FD8', palette.caregiver.primary] as const;

/**
 * Branded light loading overlay that bridges the native splash screen into the app
 * with the Figma `Inicio 1` soft wash, breathing brand emblem, and smooth fade-out.
 */
export function BrandLoadingScreen({ visible, fontsReady = true }: BrandLoadingScreenProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const washId = `loading-wash-${rawId}`;
  const haloId = `loading-halo-${rawId}`;

  const [isDismissed, setIsDismissed] = useState(!visible);
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setIsDismissed(false);
    }
  }
  const rendered = visible || !isDismissed;

  const [overlayOpacity] = useState(() => new Animated.Value(visible ? 1 : 0));
  const [breathe] = useState(() => new Animated.Value(0));
  const [dot0] = useState(() => new Animated.Value(0));
  const [dot1] = useState(() => new Animated.Value(0));
  const [dot2] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      overlayOpacity.stopAnimation();
      overlayOpacity.setValue(1);
      return;
    }

    const fade = Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    fade.start(({ finished }) => {
      if (finished) {
        setIsDismissed(true);
      }
    });

    return () => {
      fade.stop();
    };
  }, [visible, overlayOpacity]);

  useEffect(() => {
    if (!rendered) {
      return;
    }

    const logoLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    const makeDotLoop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 380,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 380,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.delay(440 - delay),
        ]),
      );

    const d0 = makeDotLoop(dot0, 0);
    const d1 = makeDotLoop(dot1, 150);
    const d2 = makeDotLoop(dot2, 300);

    logoLoop.start();
    d0.start();
    d1.start();
    d2.start();

    return () => {
      logoLoop.stop();
      d0.stop();
      d1.stop();
      d2.stop();
    };
  }, [rendered, breathe, dot0, dot1, dot2]);

  if (!rendered) {
    return null;
  }

  const logoScale = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.045],
  });
  const logoOpacity = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1],
  });

  const dotValues = [dot0, dot1, dot2];

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityRole="progressbar"
      accessibilityLabel="easyCare"
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 50,
          opacity: overlayOpacity,
          backgroundColor: palette.neutral.surface,
        },
      ]}
      className="items-center justify-center"
    >
      {/* Signature Figma `Inicio 1` soft light blue wash */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={washId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={palette.neutral.surface} stopOpacity="1" />
              <Stop offset="68%" stopColor={palette.brandAssets.welcomeWashMid} stopOpacity="1" />
              <Stop
                offset="100%"
                stopColor={palette.brandAssets.welcomeWashAccent}
                stopOpacity="0.16"
              />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${washId})`} />
        </Svg>
      </View>

      <View className="items-center justify-center px-8">
        {/* Soft ambient halo behind the mark */}
        <View className="items-center justify-center" style={{ width: 164, height: 164 }}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width="164" height="164" viewBox="0 0 164 164">
              <Defs>
                <RadialGradient id={haloId} cx="50%" cy="50%" r="50%">
                  <Stop offset="0%" stopColor={palette.coordinator.soft} stopOpacity="0.95" />
                  <Stop offset="55%" stopColor={palette.caregiver.soft} stopOpacity="0.45" />
                  <Stop offset="100%" stopColor={palette.neutral.surface} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="164" height="164" fill={`url(#${haloId})`} />
            </Svg>
          </View>

          <Animated.View
            style={{
              transform: [{ scale: logoScale }],
              opacity: logoOpacity,
            }}
          >
            <BrandLogo size={96} variant="mark" />
          </Animated.View>
        </View>

        <View className="mt-2 h-10 items-center justify-center">
          {fontsReady ? <BrandWordmark size={30} /> : null}
        </View>

        {/* Minimal 3-dot dual-role loading pulse */}
        <View className="mt-6 flex-row items-center gap-2">
          {dotValues.map((val, idx) => (
            <Animated.View
              key={DOT_COLORS[idx]}
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: DOT_COLORS[idx],
                opacity: val.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.3, 1],
                }),
                transform: [
                  {
                    scale: val.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.85, 1.2],
                    }),
                  },
                ],
              }}
            />
          ))}
        </View>
      </View>
    </Animated.View>
  );
}
