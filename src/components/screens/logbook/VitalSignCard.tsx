import { Activity, Droplet, HeartPulse, Thermometer, Wind } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { InfoEntryCard } from '@/components/ds';
import {
  formatLogbookEntryMeta,
  formatVitalValueWithUnit,
  getVitalSignDisplayLabel,
} from '@/domain/logbook';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import type { VitalSignItem, VitalSignTypeKey } from './types';

interface VitalSignCardProps {
  item: VitalSignItem;
}

function VitalSignIcon({ type, color }: { type: VitalSignTypeKey; color: string }) {
  const size = iconSizes.md;
  const strokeWidth = iconStrokes.regular;

  switch (type) {
    case 'TEMPERATURE':
      return <Thermometer size={size} color={color} strokeWidth={strokeWidth} />;
    case 'HEART_RATE':
      return <HeartPulse size={size} color={color} strokeWidth={strokeWidth} />;
    case 'BLOOD_PRESSURE':
      return <Activity size={size} color={color} strokeWidth={strokeWidth} />;
    case 'OXYGEN_SATURATION':
      return <Wind size={size} color={color} strokeWidth={strokeWidth} />;
    case 'GLUCOSE':
      return <Droplet size={size} color={color} strokeWidth={strokeWidth} />;
  }
}

export default function VitalSignCard({ item }: VitalSignCardProps) {
  useTranslation('logbook');
  const theme = useRoleTheme();
  const title = getVitalSignDisplayLabel(item.type, item.label);
  const trailingValue = formatVitalValueWithUnit(item.valueDisplay, item.unit);
  const meta = formatLogbookEntryMeta(item.userName, item.time);

  return (
    <InfoEntryCard
      title={title}
      meta={meta}
      trailingValue={trailingValue}
      leadingIcon={<VitalSignIcon type={item.type} color={theme.brand.dark} />}
      className="rounded-card"
    />
  );
}
