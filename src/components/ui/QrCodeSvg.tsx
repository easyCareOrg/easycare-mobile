import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Path, Rect } from 'react-native-svg';
import { palette } from '@/theme';

type Props = {
  value: string;
  size?: number;
  color?: string;
  backgroundColor?: string;
  quietZoneModules?: number;
};

/**
 * Pure SVG QR Code renderer compatible with Android, iOS, and Web without extra native binaries.
 */
export function QrCodeSvg({
  value,
  size = 188,
  color = palette.neutral.ink,
  backgroundColor = palette.neutral.surface,
  quietZoneModules = 2,
}: Props) {
  const { t } = useTranslation('careCircle');
  const { totalModules, pathData } = useMemo(() => {
    const qr = QRCode.create(value || ' ', { errorCorrectionLevel: 'M' });
    const moduleCount = qr.modules.size;
    const data = qr.modules.data;
    const total = moduleCount + quietZoneModules * 2;

    const segments: string[] = [];
    for (let row = 0; row < moduleCount; row += 1) {
      let col = 0;
      while (col < moduleCount) {
        if (data[row * moduleCount + col]) {
          let run = 1;
          while (col + run < moduleCount && data[row * moduleCount + col + run]) {
            run += 1;
          }
          const x = col + quietZoneModules;
          const y = row + quietZoneModules;
          segments.push(`M${x} ${y}h${run}v1H${x}z`);
          col += run;
        } else {
          col += 1;
        }
      }
    }

    return {
      totalModules: total,
      pathData: segments.join(''),
    };
  }, [value, quietZoneModules]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('invite.qrA11y')}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${totalModules} ${totalModules}`}>
        <Rect x={0} y={0} width={totalModules} height={totalModules} fill={backgroundColor} />
        {pathData ? <Path d={pathData} fill={color} /> : null}
      </Svg>
    </View>
  );
}
