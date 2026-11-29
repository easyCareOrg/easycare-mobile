import React, { createContext, useContext, useMemo } from 'react';
import { View } from 'react-native';
import { vars } from 'nativewind';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import {
  DEFAULT_THEME_VARIANT,
  getRoleTheme,
  getRoleThemeByVariant,
  type RoleTheme,
  type ThemeVariant,
} from './roleTheme';

const RoleThemeContext = createContext<RoleTheme>(getRoleThemeByVariant(DEFAULT_THEME_VARIANT));

type RoleThemeProviderProps = {
  children: React.ReactNode;
  /**
   * Optional explicit variant override (used e.g. in onboarding flows where the user
   * has not completed circle membership yet).
   */
  overrideVariant?: ThemeVariant;
};

export function RoleThemeProvider({ children, overrideVariant }: RoleThemeProviderProps) {
  const activeElderly = useOptionalActiveElderly();
  const effectiveRole = activeElderly?.effectiveRole ?? null;

  const theme = useMemo<RoleTheme>(
    () => (overrideVariant ? getRoleThemeByVariant(overrideVariant) : getRoleTheme(effectiveRole)),
    [overrideVariant, effectiveRole],
  );

  const cssVarsStyle = useMemo(() => vars(theme.cssVariables), [theme]);

  return (
    <RoleThemeContext.Provider value={theme}>
      <View className="flex-1" style={cssVarsStyle}>
        {children}
      </View>
    </RoleThemeContext.Provider>
  );
}

export function useRoleTheme(): RoleTheme {
  return useContext(RoleThemeContext);
}
