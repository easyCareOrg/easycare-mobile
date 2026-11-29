import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fontFamilies, palette } from '@/theme';

export type BrandLogoVariant = 'mark' | 'primary' | 'light' | 'dark';

export type BrandLogoProps = {
  /** Size of the rendered logo box (or SVG mark when variant="mark"). */
  size?: number;
  variant?: BrandLogoVariant;
  className?: string;
};

const COORDINATOR_PATH_1 =
  'M101.929 54.5515C101.929 72.7545 92.6202 88.7344 78.6009 97.7749L68.4759 78.4731C75.8184 73.1786 80.6109 64.4337 80.6109 54.5515C80.6109 38.3916 67.8101 25.2967 52.0133 25.2967C48.3515 25.2967 44.8467 26.0035 41.6245 27.2886C38.0757 28.7022 34.8158 30.7776 32.6615 34.0609C31.9957 35.0761 31.556 36.297 31.1791 37.4407C30.8714 38.3595 30.595 39.2848 30.3123 40.21C29.7596 42.0284 29.2697 43.2621 28.4846 45.4146C27.7937 47.3165 26.8515 48.6465 26.0664 48.5694C24.3768 48.4024 23.8492 41.887 23.8492 41.887C23.8492 41.887 13.8435 55.2518 11.6326 52.6817C10.2696 50.9404 15.6775 42.2212 15.8283 41.9834C15.6461 42.1698 7.36145 50.7412 5.53995 49.7324C3.69333 48.7172 10.7092 38.8607 10.7092 38.8607C10.7092 38.8607 3.20341 45.1576 1.59546 43.6283C-0.0124806 42.0991 9.52213 31.9663 9.52213 31.9663C9.52213 31.9663 1.06158 38.533 0.100578 36.9909C-0.766205 35.6095 4.50358 29.7367 5.20706 28.8757C8.51716 24.7956 13.2405 19.2762 21.6759 13.5511C24.27 11.7906 27.555 9.85656 31.5937 7.80687L31.6502 7.90967C37.8684 5.06323 44.7587 3.47616 52.0133 3.47616C79.5871 3.47616 101.935 26.3376 101.935 54.545L101.929 54.5515Z';

const CAREGIVER_PATH =
  'M1.85945 54.8726C1.85945 36.6696 11.1679 20.6896 25.1872 11.6491L35.3122 30.951C27.9697 36.2455 23.1773 44.9904 23.1773 54.8726C23.1773 71.0324 35.978 84.1274 51.7748 84.1274C55.4367 84.1274 58.9415 83.4206 62.1636 82.1355C65.7124 80.7219 68.9723 78.6465 71.1267 75.3631C71.7925 74.3479 72.2321 73.1271 72.609 71.9834C72.9168 71.0646 73.1931 70.1393 73.4758 69.2141C74.0285 67.3957 74.5184 66.162 75.3036 64.0095C75.9945 62.1076 76.9366 60.7776 77.7218 60.8547C79.4114 61.0217 79.939 67.537 79.939 67.537C79.939 67.537 89.9447 54.1723 92.1556 56.7424C93.5186 58.4837 88.1106 67.2029 87.9598 67.4407C88.142 67.2543 96.4267 58.6829 98.2482 59.6917C100.095 60.7069 93.0789 70.5634 93.0789 70.5634C93.0789 70.5634 100.585 64.2665 102.193 65.7958C103.801 67.325 94.266 77.4578 94.266 77.4578C94.266 77.4578 102.727 70.8911 103.688 72.4332C104.554 73.8146 99.2845 79.6874 98.5811 80.5484C95.271 84.6285 90.5476 90.1479 82.1122 95.8729C79.5181 97.6335 76.2332 99.5675 72.1945 101.617L72.1379 101.514C65.9197 104.361 59.0294 105.948 51.7748 105.948C24.2011 105.948 1.85317 83.0865 1.85317 54.8791L1.85945 54.8726Z';

const COORDINATOR_PATH_2 =
  'M41.6933 27.3913C38.1131 28.8113 34.8282 30.8867 32.6549 34.1957C31.9891 35.2109 31.5495 36.4253 31.1726 37.5755C30.8711 38.4943 30.5947 39.4196 30.3121 40.3448C29.7594 42.1632 29.2694 43.3969 28.4843 45.5494C27.7934 47.4513 26.8512 48.7813 26.0661 48.7042C24.3765 48.5372 23.8489 42.0218 23.8489 42.0218C23.8489 42.0218 13.8432 55.3866 11.6323 52.8165C10.2505 51.0495 15.8343 42.1118 15.8343 42.1118C15.8343 42.1118 7.38633 50.8889 5.54598 49.8672C3.69936 48.852 10.7153 38.9955 10.7153 38.9955C10.7153 38.9955 3.20944 45.2924 1.6015 43.7631C-0.00644893 42.2339 9.52816 32.1011 9.52816 32.1011C9.52816 32.1011 1.07389 38.6678 0.10661 37.1257C-0.760173 35.7378 4.51589 29.8715 5.21309 29.0105C8.52319 24.9303 13.2528 19.4109 21.6882 13.6795C24.276 11.919 27.5673 9.98493 31.606 7.93523';

/**
 * Official easyCare brand logo extracted from Figma (`icono`, node 664:324, `assets/icons/brand/`).
 */
export function BrandLogo({ size = 48, variant = 'mark', className }: BrandLogoProps) {
  const markSize = variant === 'mark' ? size : Math.round(size * 0.8);
  const markWidth = Math.round(markSize * (103.788 / 105.935));

  const svg = (
    <Svg width={markWidth} height={markSize} viewBox="0 0 103.788 105.935" fill="none">
      <Path d={COORDINATOR_PATH_1} fill={palette.coordinator.primary} />
      <Path d={CAREGIVER_PATH} fill={palette.caregiver.primary} />
      <Path d={COORDINATOR_PATH_2} fill={palette.coordinator.primary} />
    </Svg>
  );

  if (variant === 'mark') {
    return svg;
  }

  const containerBg =
    variant === 'dark'
      ? palette.brandAssets.darkAppIconBg
      : variant === 'light'
        ? palette.coordinator.soft
        : palette.neutral.surface;
  const radius = Math.round(size * 0.228);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: containerBg,
      }}
      className={['items-center justify-center', className].filter(Boolean).join(' ')}
    >
      {svg}
    </View>
  );
}

export type BrandWordmarkProps = {
  size?: number;
  lineHeight?: number;
  color?: string;
  className?: string;
};

/**
 * Official Figma easyCare wordmark: italic Source Serif 4 `easy` + medium Inter `Care`.
 */
export function BrandWordmark({
  size = 24,
  lineHeight,
  color = palette.neutral.ink,
  className,
}: BrandWordmarkProps) {
  const resolvedLineHeight = lineHeight ?? Math.round(size * 1.25);

  return (
    <Text
      style={{ fontSize: size, lineHeight: resolvedLineHeight, color }}
      className={className}
      accessibilityRole="text"
    >
      <Text style={{ fontFamily: fontFamilies.serifMediumItalic }}>easy</Text>
      <Text style={{ fontFamily: fontFamilies.sansMedium }}>Care</Text>
    </Text>
  );
}
