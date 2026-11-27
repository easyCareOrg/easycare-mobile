import { useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { radii } from '@/theme';
import { DUAL_ROLE_GRADIENT_STOPS, type DualRoleGradientTone } from './variants';

export { DUAL_ROLE_GRADIENT_STOPS, type DualRoleGradientTone };

export type DualRoleGradientSurfaceProps = {
  tone?: DualRoleGradientTone;
  borderRadius?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/**
 * Provisional subtle gradient between Coordinator blue and Caregiver purple
 * for combined-role (`canCoordinate && canCaregive`) and shared/empty elements.
 */
// TODO(dual-role-gradient): provisional, revisar estilo final
export function DualRoleGradientSurface({
  tone = 'soft',
  borderRadius = radii.card,
  className,
  style,
  children,
}: DualRoleGradientSurfaceProps) {
  const rawId = useId();
  const gradientId = `dual-role-${tone}-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [startColor, endColor] = DUAL_ROLE_GRADIENT_STOPS[tone];

  return (
    <View
      collapsable={false}
      style={[{ borderRadius, overflow: 'hidden', position: 'relative' }, style]}
      className={className}
    >
      <View
        pointerEvents="none"
        collapsable={false}
        style={[StyleSheet.absoluteFill, { zIndex: 0 }]}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={startColor} />
              <Stop offset="100%" stopColor={endColor} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradientId})`} />
        </Svg>
      </View>
      {children}
    </View>
  );
}
