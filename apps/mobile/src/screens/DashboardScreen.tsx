import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { CountryCode } from '../../../../packages/domain/src/index.ts';
import { computeDeterministicTargets } from '../../../../packages/nutrition-engine/src/index.ts';
import type { QueuedLogMutation } from '../storage/offlineQueue.ts';
import type { MobileColorScheme } from '../theme/mobileTokens.ts';
import { getMobileTheme } from '../theme/mobileTokens.ts';

interface DashboardScreenProps {
  scheme: MobileColorScheme;
  countryCode: CountryCode;
  pendingSyncCount: number;
  hydrationGlasses: number;
  loggedMeals: QueuedLogMutation['payload'][];
  onAdjustHydration: (delta: number) => void;
  onSyncNow: () => void;
  onOpenQuickLog: () => void;
}

export function DashboardScreen({
  scheme,
  countryCode,
  pendingSyncCount,
  hydrationGlasses,
  loggedMeals,
  onAdjustHydration,
  onSyncNow,
  onOpenQuickLog,
}: DashboardScreenProps) {
  const theme = getMobileTheme(scheme);
  const targets = computeDeterministicTargets({
    sex: 'neutral',
    age: 30,
    weightKg: 74,
    heightCm: 174,
    activityLevel: 'active',
    goalMode: 'recomp',
    countryCode,
  });

  const consumedCalories = loggedMeals.reduce((acc, m) => acc + m.calories, 0);
  const consumedProtein = loggedMeals.reduce((acc, m) => acc + m.proteinG, 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.bgCanvas }}
      contentContainerStyle={styles.container}
    >
      {/* Platform Greeting Header */}
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.eyebrow, { color: theme.colors.brandPrimary }]}>
            {Platform.OS === 'ios' ? 'TODAY · APPLE HEALTH READY' : 'TODAY · HYDRAPREP WELLNESS'}
          </Text>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
            Daily Nutrition &amp; Vitality
          </Text>
        </View>
        {pendingSyncCount > 0 && (
          <Pressable
            onPress={onSyncNow}
            style={[
              styles.syncPill,
              {
                backgroundColor: theme.colors.accentTerracottaSoft,
                borderColor: theme.colors.accentTerracotta,
              },
            ]}
          >
            <Text style={{ color: theme.colors.accentTerracottaText, fontSize: 12, fontWeight: '600' }}>
              Sync {pendingSyncCount}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Hero Target Summary Card */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.bgSurface,
            borderColor: theme.colors.borderSubtle,
          },
        ]}
      >
        <Text style={[styles.cardLabel, { color: theme.colors.textMuted }]}>
          Calories Logged ({countryCode} · {targets.micros.standard})
        </Text>
        <Text style={[styles.heroNumber, { color: theme.colors.textPrimary }]}>
          {Math.round(consumedCalories)} / {targets.calories} kcal
        </Text>

        <View style={styles.macroRow}>
          <View style={styles.macroCell}>
            <Text style={[styles.macroTitle, { color: theme.colors.textMuted }]}>Protein</Text>
            <Text style={[styles.macroVal, { color: theme.colors.brandPrimary }]}>
              {Math.round(consumedProtein)}g / {targets.proteinG}g
            </Text>
          </View>
          <View style={styles.macroCell}>
            <Text style={[styles.macroTitle, { color: theme.colors.textMuted }]}>Zinc Floor</Text>
            <Text style={[styles.macroVal, { color: theme.colors.textPrimary }]}>
              {targets.micros.zincMg} mg
            </Text>
          </View>
          <View style={styles.macroCell}>
            <Text style={[styles.macroTitle, { color: theme.colors.textMuted }]}>Magnesium</Text>
            <Text style={[styles.macroVal, { color: theme.colors.textPrimary }]}>
              {targets.micros.magnesiumMg} mg
            </Text>
          </View>
        </View>
      </View>

      {/* Hydration Stepper */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.bgSurface,
            borderColor: theme.colors.borderSubtle,
          },
        ]}
      >
        <View style={styles.hydrationRow}>
          <View>
            <Text style={[styles.cardTitle, { color: theme.colors.textPrimary }]}>
              Hydration Counter
            </Text>
            <Text style={{ color: theme.colors.semanticHydration, fontWeight: '600', fontSize: 13 }}>
              {hydrationGlasses} / 12 glasses (250ml)
            </Text>
          </View>
          <View style={styles.stepperRow}>
            <Pressable
              accessibilityLabel="Decrease water glass"
              onPress={() => onAdjustHydration(-1)}
              style={[styles.stepBtn, { borderColor: theme.colors.borderStrong }]}
            >
              <Text style={[styles.stepText, { color: theme.colors.textPrimary }]}>−</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Add water glass"
              onPress={() => onAdjustHydration(1)}
              style={[styles.stepBtn, { backgroundColor: theme.colors.brandPrimary, borderColor: theme.colors.brandPrimary }]}
            >
              <Text style={[styles.stepText, { color: '#FFFFFF' }]}>+</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Logged Meals Feed */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
          Recent Food Logs ({loggedMeals.length})
        </Text>
        <Pressable onPress={onOpenQuickLog}>
          <Text style={{ color: theme.colors.brandPrimary, fontWeight: '600', fontSize: 14 }}>
            + Snap / Voice Log
          </Text>
        </Pressable>
      </View>

      {loggedMeals.length === 0 ? (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.colors.bgSurfaceAlt, borderColor: theme.colors.borderSubtle },
          ]}
        >
          <Text style={{ color: theme.colors.textSecondary, fontSize: 14 }}>
            No meals logged yet today. Tap the Quick Log button below to snap a photo or dictate your meal offline.
          </Text>
        </View>
      ) : (
        loggedMeals.map((item, idx) => (
          <View
            key={`${item.mealName}-${idx}`}
            style={[
              styles.card,
              { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.borderSubtle },
            ]}
          >
            <View style={styles.logRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: theme.colors.textPrimary }]}>
                  {item.mealName}
                </Text>
                <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 2 }}>
                  {item.slot.toUpperCase()} · {item.provenance === 'AI_ESTIMATE' ? 'AI Estimate' : 'Verified Catalog'}
                </Text>
              </View>
              <Text style={{ color: theme.colors.brandPrimary, fontWeight: '700', fontSize: 14 }}>
                {item.calories} kcal · {item.proteinG}g P
              </Text>
            </View>
          </View>
        ))
      )}

      {/* Android Material 3 Style Quick Log CTA / iOS Promoted Action */}
      <Pressable
        onPress={onOpenQuickLog}
        style={[
          styles.primaryCta,
          {
            backgroundColor: theme.colors.brandPrimary,
            borderRadius: Platform.OS === 'android' ? 16 : 12,
          },
        ]}
      >
        <Text style={styles.primaryCtaText}>Quick Log via Camera or Voice</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  title: { fontSize: 22, fontWeight: '700', marginTop: 2 },
  syncPill: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  cardLabel: { fontSize: 12, fontWeight: '600' },
  heroNumber: { fontSize: 26, fontWeight: '700' },
  cardTitle: { fontSize: 15, fontWeight: '600' },
  macroRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.06)' },
  macroCell: { flex: 1 },
  macroTitle: { fontSize: 11 },
  macroVal: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  hydrationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperRow: { flexDirection: 'row', gap: 10 },
  stepBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 20, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  logRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  primaryCta: { minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  primaryCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
