import { useTranslation } from 'react-i18next';
import { SegmentedControl, type SegmentedControlOption } from '@/components/ds';
import type { LogbookCategoryTab } from './types';

interface LogbookCategoryTabsProps {
  activeTab: LogbookCategoryTab;
  onChangeTab: (tab: LogbookCategoryTab) => void;
  dualRole?: boolean;
}

export default function LogbookCategoryTabs({
  activeTab,
  onChangeTab,
  dualRole = false,
}: LogbookCategoryTabsProps) {
  const { t } = useTranslation('logbook');
  const tabs: readonly SegmentedControlOption<LogbookCategoryTab>[] = [
    { key: 'ALL', label: t('tabs.all') },
    { key: 'VITALS', label: t('tabs.vitals') },
    { key: 'INCIDENTS', label: t('tabs.incidents') },
    { key: 'TURNOVERS', label: t('tabs.turnovers') },
  ];

  return (
    <SegmentedControl options={tabs} value={activeTab} onChange={onChangeTab} dualRole={dualRole} />
  );
}
