import { Pressable, Text, View } from 'react-native';
import { radii } from '@/theme';
import { DualRoleGradientSurface } from './DualRoleGradientSurface';

export type SegmentedControlOption<T extends string> = {
  key: T;
  label: string;
  accessibilityLabel?: string;
};

export type SegmentedControlProps<T extends string> = {
  options: readonly SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Uses the provisional dual-role gradient on the active segment pill. */
  dualRole?: boolean;
  className?: string;
};

/**
 * Pill-shaped segmented control from Figma (`Bitácora COORDINADOR 8`, node 496:5298):
 * soft gray track (`bg-card-gray`) with role-colored active pill (`bg-brand-border`).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  dualRole = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <View
      accessibilityRole="tablist"
      className={['flex-row items-center rounded-pill bg-card-gray p-[3px]', className]
        .filter(Boolean)
        .join(' ')}
    >
      {options.map((option) => {
        const isActive = option.key === value;

        const labelNode = (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            className={[
              'text-center text-[12px] leading-[16px]',
              isActive ? 'font-sans-semibold text-ink' : 'font-sans-medium text-ink-muted',
            ].join(' ')}
            style={{ position: 'relative', zIndex: 1 }}
          >
            {option.label}
          </Text>
        );

        return (
          <Pressable
            key={option.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            onPress={() => onChange(option.key)}
            className="min-w-0 flex-1"
          >
            {isActive ? (
              dualRole ? (
                // TODO(dual-role-gradient): provisional, revisar estilo final
                <DualRoleGradientSurface
                  tone="border"
                  borderRadius={radii.pill}
                  className="min-h-[30px] items-center justify-center px-1.5 py-1.5"
                >
                  {labelNode}
                </DualRoleGradientSurface>
              ) : (
                <View className="min-h-[30px] items-center justify-center rounded-pill bg-brand-border px-1.5 py-1.5">
                  {labelNode}
                </View>
              )
            ) : (
              <View className="min-h-[30px] items-center justify-center rounded-pill px-1.5 py-1.5">
                {labelNode}
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
