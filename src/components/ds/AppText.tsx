import { Text, type TextProps } from 'react-native';
import { getTextClassName, type TextTone, type TextVariant } from './variants';

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  tone?: TextTone;
  italic?: boolean;
  className?: string;
};

export function AppText({
  variant = 'body1',
  tone = 'ink',
  italic = false,
  className,
  ...rest
}: AppTextProps) {
  return <Text className={getTextClassName(variant, tone, italic, className)} {...rest} />;
}
