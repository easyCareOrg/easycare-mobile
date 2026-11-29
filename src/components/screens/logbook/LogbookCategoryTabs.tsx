import { SegmentedControl, type SegmentedControlOption } from '@/components/ds';
import type { LogbookCategoryTab } from './types';

interface LogbookCategoryTabsProps {
  activeTab: LogbookCategoryTab;
  onChangeTab: (tab: LogbookCategoryTab) => void;
  dualRole?: boolean;
}

const LOGBOOK_TABS: readonly SegmentedControlOption<LogbookCategoryTab>[] = [
  { key: 'ALL', label: 'Todo' },
  { key: 'VITALS', label: 'Constantes' },
  { key: 'INCIDENTS', label: 'Incidencias' },
  { key: 'TURNOVERS', label: 'Traspaso' },
];

export default function LogbookCategoryTabs({
  activeTab,
  onChangeTab,
  dualRole = false,
}: LogbookCategoryTabsProps) {
  return (
    <SegmentedControl
      options={LOGBOOK_TABS}
      value={activeTab}
      onChange={onChangeTab}
      dualRole={dualRole}
    />
  );
}
