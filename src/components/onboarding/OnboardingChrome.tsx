import type { ComponentType, ReactNode } from 'react';
import { type DimensionValue, View } from 'react-native';
import type { LucideProps } from 'lucide-react-native';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { OnboardingHeader } from './OnboardingHeader';

export type OnboardingChromeProps = {
  step?: number;
  totalSteps?: number;
  badge?: string;
  progress?: number | DimensionValue;
  showBack?: boolean;
  backDisabled?: boolean;
  onBack?: (() => void) | null;
  icon?: ComponentType<LucideProps>;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
};

export function OnboardingChrome({
  step,
  totalSteps = 4,
  badge,
  progress,
  showBack = true,
  backDisabled = false,
  onBack,
  icon,
  title,
  subtitle,
  children,
}: OnboardingChromeProps) {
  return (
    <View className="flex-1 bg-slate-50 px-5 py-4">
      <View className="w-full max-w-lg flex-1 self-center justify-between">
        <OnboardingHeader
          step={step}
          totalSteps={totalSteps}
          badge={badge}
          progress={progress}
          showBack={showBack}
          backDisabled={backDisabled}
          onBack={onBack}
          icon={icon}
          title={title}
          subtitle={subtitle}
        />
        <View className="flex-1">
          <ColdStartNotice activeAction className="mb-3" />
          {children}
        </View>
      </View>
    </View>
  );
}
