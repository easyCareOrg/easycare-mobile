import { useEffect, useState, type ComponentProps } from 'react';
import type { Tabs } from 'expo-router';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { radii, useRoleTheme } from '@/theme';

type BaseTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export type FloatingTabBarProps = BaseTabBarProps & {
  /** Tab route names rendered inside the floating pill. Defaults to `(app)` primary tabs. */
  visibleTabNames?: ReadonlySet<string>;
  /** Shows readable text labels below each icon (e.g. senior mode). Defaults to `false`. */
  showLabels?: boolean;
};

const PRIMARY_TAB_NAMES = new Set(['index', 'activities', 'medication', 'logbook', 'profile']);

/** Recommended bottom clearance for ScrollViews so content is never hidden behind FloatingTabBar. */
export const FLOATING_TAB_BAR_CLEARANCE = 96;

/**
 * Floating pill navigation bar from Figma (`Tarjetas 6`, node 664:960 & `nav bar`, 628:3567):
 * - Truly floating (`position: 'absolute'`), 56px height (64px with `showLabels`), 57px border radius, `#F4F4FF` surface.
 * - Active icon uses `theme.brand.dark` (Coordinator blue / Caregiver purple).
 */
export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  visibleTabNames = PRIMARY_TAB_NAMES,
  showLabels = false,
}: FloatingTabBarProps) {
  const theme = useRoleTheme();
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return undefined;
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (keyboardVisible) {
    return null;
  }

  const visibleRoutes = state.routes.filter((route) => {
    if (!visibleTabNames.has(route.name)) {
      return false;
    }
    const options = descriptors[route.key]?.options;
    return Boolean(options?.tabBarIcon);
  });

  const barHeight = showLabels ? 64 : 56;
  const bottomOffset = Math.max(insets.bottom, 12);
  const fadeHeight = bottomOffset + (showLabels ? 92 : 84);

  return (
    <View
      pointerEvents="box-none"
      style={{ height: fadeHeight }}
      className="absolute bottom-0 left-0 right-0 justify-end"
    >
      {/* Subtle bottom fade-out scrim so scrolling content dissolves cleanly behind the floating pill */}
      <View pointerEvents="none" className="absolute inset-0">
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="floatingTabBarFade" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={theme.neutral.surface} stopOpacity="0" />
              <Stop offset="45%" stopColor={theme.neutral.surface} stopOpacity="0.82" />
              <Stop offset="100%" stopColor={theme.neutral.surface} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#floatingTabBarFade)" />
        </Svg>
      </View>

      <View pointerEvents="box-none" style={{ paddingBottom: bottomOffset }} className="px-5">
        <View
          style={{
            height: barHeight,
            borderRadius: radii.navBar,
            backgroundColor: theme.neutral.navSurface,
            ...Platform.select({
              ios: {
                shadowColor: '#000000',
                shadowOpacity: 0.06,
                shadowRadius: 9.4,
                shadowOffset: { width: 0, height: 4 },
              },
              android: {
                elevation: 4,
              },
              default: {
                boxShadow: '0px 4px 9.4px 0px rgba(0, 0, 0, 0.06)',
              },
            }),
          }}
          className={[
            'w-full max-w-[420px] flex-row items-center justify-around self-center',
            showLabels ? 'px-3' : 'px-4',
          ].join(' ')}
        >
          {visibleRoutes.map((route) => {
            const routeIndex = state.routes.findIndex((r) => r.key === route.key);
            const isFocused = state.index === routeIndex;
            const options = descriptors[route.key]?.options;
            const accessibilityLabel =
              typeof options?.tabBarAccessibilityLabel === 'string'
                ? options.tabBarAccessibilityLabel
                : typeof options?.title === 'string'
                  ? options.title
                  : route.name;
            const visibleLabel =
              typeof options?.tabBarLabel === 'string'
                ? options.tabBarLabel
                : typeof options?.title === 'string'
                  ? options.title
                  : route.name;

            const color = isFocused ? theme.brand.dark : theme.neutral.muted;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            };

            const onLongPress = () => {
              navigation.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={accessibilityLabel}
                onPress={onPress}
                onLongPress={onLongPress}
                hitSlop={8}
                className={
                  showLabels
                    ? 'min-h-[52px] flex-1 items-center justify-center gap-1 rounded-pill px-2 py-1.5 active:opacity-70'
                    : 'h-11 w-11 items-center justify-center rounded-full active:opacity-70'
                }
              >
                {options?.tabBarIcon?.({
                  focused: isFocused,
                  color,
                  size: showLabels ? 22 : 24,
                })}
                {showLabels ? (
                  <Text
                    numberOfLines={1}
                    style={{ color }}
                    className="font-sans-semibold text-[12px] leading-[15px]"
                  >
                    {visibleLabel}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
