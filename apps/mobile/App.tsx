import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import type { CountryCode } from '../../packages/domain/src/index.ts';
import { AccountScreen } from './src/screens/AccountScreen.tsx';
import { DashboardScreen } from './src/screens/DashboardScreen.tsx';
import { PlannerScreen } from './src/screens/PlannerScreen.tsx';
import { QuickLogScreen } from './src/screens/QuickLogScreen.tsx';
import { MobileApiClient } from './src/services/mobileApi.ts';
import {
  createExpoSqliteDriver,
  createMemoryQueueDriver,
  OfflineSyncEngine,
  type QueuedLogMutation,
} from './src/storage/offlineQueue.ts';
import { getMobileTheme, type MobileColorScheme } from './src/theme/mobileTokens.ts';

type MobileTab = 'today' | 'plan' | 'log' | 'account';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';
const TOKEN_KEY = 'hydraprep_access_token';

export default function App() {
  const osScheme = useColorScheme();
  const [schemeOverride, setSchemeOverride] = useState<MobileColorScheme | null>(null);
  const scheme: MobileColorScheme = schemeOverride ?? (osScheme === 'dark' ? 'dark' : 'light');
  const theme = getMobileTheme(scheme);

  const [tab, setTab] = useState<MobileTab>('today');
  const [countryCode, setCountryCode] = useState<CountryCode>('IN');
  const [hydrationGlasses, setHydrationGlasses] = useState(4);
  const [loggedMeals, setLoggedMeals] = useState<QueuedLogMutation['payload'][]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  const syncEngine = useMemo(() => {
    try {
      const db = SQLite.openDatabaseSync('hydraprep_offline.db');
      return new OfflineSyncEngine(createExpoSqliteDriver(db));
    } catch {
      return new OfflineSyncEngine(createMemoryQueueDriver());
    }
  }, []);

  const apiClient = useMemo(
    () =>
      new MobileApiClient(API_BASE_URL, async () => {
        try {
          return await SecureStore.getItemAsync(TOKEN_KEY);
        } catch {
          return null;
        }
      }),
    []
  );

  useEffect(() => {
    syncEngine.pendingCount().then(setPendingSyncCount).catch(() => undefined);
  }, [syncEngine]);

  const flushPending = async () => {
    const res = await syncEngine.flushQueue((payload) => apiClient.postFoodLog(payload).then(() => undefined));
    setPendingSyncCount(res.remaining);
  };

  const handleCommitLog = async (payload: QueuedLogMutation['payload']) => {
    await syncEngine.enqueueLog(payload);
    setLoggedMeals((prev) => [payload, ...prev]);
    setPendingSyncCount(await syncEngine.pendingCount());
    try {
      await flushPending();
    } catch {
      // Offline queue preserves entry safely for reconnect flush
    }
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bgCanvas }}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <View style={{ flex: 1 }}>
          {tab === 'today' && (
            <DashboardScreen
              scheme={scheme}
              countryCode={countryCode}
              pendingSyncCount={pendingSyncCount}
              hydrationGlasses={hydrationGlasses}
              loggedMeals={loggedMeals}
              onAdjustHydration={(delta) =>
                setHydrationGlasses((prev) => Math.max(0, Math.min(20, prev + delta)))
              }
              onSyncNow={() => void flushPending()}
              onOpenQuickLog={() => setTab('log')}
            />
          )}
          {tab === 'plan' && <PlannerScreen scheme={scheme} />}
          {tab === 'log' && (
            <QuickLogScreen scheme={scheme} onCommitLog={handleCommitLog} />
          )}
          {tab === 'account' && (
            <AccountScreen
              scheme={scheme}
              countryCode={countryCode}
              onChangeCountry={setCountryCode}
              onToggleTheme={() => setSchemeOverride(scheme === 'dark' ? 'light' : 'dark')}
              signedInEmail={signedInEmail}
              onRequestOtp={async (email) => (await apiClient.requestOtp(email)).devOtpPreview}
              onVerifyOtp={async (email, code) => {
                const res = await apiClient.verifyOtp(email, code);
                await SecureStore.setItemAsync(TOKEN_KEY, res.accessToken);
                setSignedInEmail(res.user.email);
                await flushPending();
              }}
              onRestorePurchases={async () => {
                try {
                  const res = await apiClient.restorePurchases();
                  return `Entitlement restored: ${res.tier.toUpperCase()}`;
                } catch (err) {
                  return err instanceof Error ? err.message : 'Sign in first to restore purchases.';
                }
              }}
            />
          )}
        </View>

        {/* Platform-Adaptive Bottom Tab Bar (iOS translucent bar / Android Material surface) */}
        <View
          style={[
            styles.tabBar,
            {
              backgroundColor: theme.colors.bgSurface,
              borderTopColor: theme.colors.borderSubtle,
              paddingBottom: Platform.OS === 'ios' ? 6 : 8,
            },
          ]}
        >
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'plan', label: 'Plan' },
              { id: 'log', label: 'Quick Log' },
              { id: 'account', label: 'Account' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setTab(item.id)}
                style={styles.tabItem}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <View
                  style={[
                    styles.tabIndicator,
                    {
                      backgroundColor: active
                        ? Platform.OS === 'android'
                          ? theme.colors.brandSageSoft
                          : 'transparent'
                        : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? theme.colors.brandPrimary : theme.colors.textMuted,
                      fontWeight: active ? '700' : '500',
                      fontSize: 13,
                    }}
                  >
                    {item.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    minHeight: 60,
  },
  tabItem: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIndicator: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
});
