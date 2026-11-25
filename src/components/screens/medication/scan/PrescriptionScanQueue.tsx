import { Text, View } from 'react-native';
import withObservables from '@nozbe/with-observables';
import type { PrescriptionScan } from '@/database/models/PrescriptionScan';
import { observeScansForElderly } from '@/database/repositories/prescriptionScans';
import { ui } from '@/constants/theme';
import PrescriptionScanCard from './PrescriptionScanCard';

type Props = {
  elderlyId: string;
  scans: PrescriptionScan[];
};

function PrescriptionScanQueue({ scans }: Props) {
  if (scans.length === 0) {
    return null;
  }

  return (
    <View className="mb-4 mt-6">
      <Text className={`mb-3 ${ui.sectionTitle}`}>Escaneos de receta</Text>
      {scans.map((scan) => (
        <PrescriptionScanCard key={scan.id} scan={scan} />
      ))}
    </View>
  );
}

const enhance = withObservables(['elderlyId'], ({ elderlyId }: { elderlyId: string }) => ({
  scans: observeScansForElderly(elderlyId),
}));

export default enhance(PrescriptionScanQueue);
