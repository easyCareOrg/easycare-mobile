import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import type { LogbookCategoryTab } from './types';

interface LogbookCategoryTabsProps {
  activeTab: LogbookCategoryTab;
  onChangeTab: (tab: LogbookCategoryTab) => void;
  counts?: {
    all: number;
    vitals: number;
    incidents: number;
  };
}

export default function LogbookCategoryTabs({
  activeTab,
  onChangeTab,
  counts,
}: LogbookCategoryTabsProps) {
  const tabs: { key: LogbookCategoryTab; label: string; count?: number }[] = [
    { key: 'ALL', label: 'Todo', count: counts?.all },
    { key: 'VITALS', label: 'Constantes', count: counts?.vitals },
    { key: 'INCIDENTS', label: 'Incidencias', count: counts?.incidents },
  ];

  return (
    <View style={styles.container}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChangeTab(tab.key)}
            style={[styles.tab, isActive ? styles.tabActive : null]}
          >
            <Text
              style={[styles.tabText, isActive ? styles.tabTextActive : styles.tabTextInactive]}
            >
              {tab.label}
            </Text>

            {tab.count !== undefined && tab.count > 0 && (
              <View style={[styles.badge, isActive ? styles.badgeActive : styles.badgeInactive]}>
                <Text
                  style={[
                    styles.badgeText,
                    isActive ? styles.badgeTextActive : styles.badgeTextInactive,
                  ]}
                >
                  {tab.count}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
    flexDirection: 'row',
    borderRadius: 16,
    backgroundColor: '#e2e8f0',
    padding: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  tabActive: {
    backgroundColor: '#ffffff',
    elevation: 2,
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
  },
  tabPressed: {
    opacity: 0.7,
  },
  tabText: {
    fontSize: 12,
  },
  tabTextActive: {
    fontWeight: '700',
    color: '#115e59',
  },
  tabTextInactive: {
    fontWeight: '500',
    color: '#64748b',
  },
  badge: {
    marginLeft: 6,
    height: 16,
    minWidth: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingHorizontal: 4,
  },
  badgeActive: {
    backgroundColor: '#ccfbf1',
  },
  badgeInactive: {
    backgroundColor: '#cbd5e1',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  badgeTextActive: {
    color: '#115e59',
  },
  badgeTextInactive: {
    color: '#475569',
  },
});
