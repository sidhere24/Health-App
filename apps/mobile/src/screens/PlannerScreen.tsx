import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { MobileColorScheme } from '../theme/mobileTokens.ts';
import { getMobileTheme } from '../theme/mobileTokens.ts';

interface PlannerScreenProps {
  scheme: MobileColorScheme;
}

const SAMPLE_WEEK_MEALS = [
  {
    id: 'bf',
    slot: 'Breakfast · 10 min',
    name: 'Oats, Chia & Warm Berry Bowl',
    macros: '485 kcal · 28g Protein · Magnesium-rich',
    steps: [
      'Soak 60g rolled oats with chia seeds in milk or yogurt for 8 minutes.',
      'Top with diced fruit and toasted walnuts before serving.',
    ],
  },
  {
    id: 'ln',
    slot: 'Lunch · 20 min',
    name: 'Spiced Chicken & Spinach Herb Bowl',
    macros: '610 kcal · 48g Protein · High Nitrates',
    steps: [
      'Sear marinated chicken breast 5 min per side until cooked through (74°C).',
      'Toss baby spinach gently in pan drippings with garlic and lemon juice.',
      'Serve alongside warm complex carbs or lentils.',
    ],
  },
  {
    id: 'dn',
    slot: 'Dinner · 15 min',
    name: 'Wild Salmon, Roasted Beetroot & Greens',
    macros: '560 kcal · 38g Protein · Selenium + Omega-3',
    steps: [
      'Bake seasoned salmon fillet at 200°C for 12 minutes.',
      'Plate with pre-roasted beetroot wedges and pumpkin seeds.',
    ],
  },
];

export function PlannerScreen({ scheme }: PlannerScreenProps) {
  const theme = getMobileTheme(scheme);
  const [cookMeal, setCookMeal] = useState<(typeof SAMPLE_WEEK_MEALS)[number] | null>(null);

  const openCookMode = async (meal: (typeof SAMPLE_WEEK_MEALS)[number]) => {
    setCookMeal(meal);
    try {
      await activateKeepAwakeAsync('hydraprep-cook-mode');
    } catch {
      // Safe no-op on simulators without wake-lock permission
    }
  };

  const closeCookMode = () => {
    setCookMeal(null);
    try {
      deactivateKeepAwake('hydraprep-cook-mode');
    } catch {
      // Safe no-op
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.bgCanvas }}
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.title, { color: theme.colors.textPrimary }]}>Weekly Meal Plan</Text>
      <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>
        Tap Cook Mode on any meal to keep your screen awake hands-free in the kitchen.
      </Text>

      {SAMPLE_WEEK_MEALS.map((meal) => (
        <View
          key={meal.id}
          style={[
            styles.card,
            { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.borderSubtle },
          ]}
        >
          <Text style={[styles.slotLabel, { color: theme.colors.brandPrimary }]}>{meal.slot}</Text>
          <Text style={[styles.mealTitle, { color: theme.colors.textPrimary }]}>{meal.name}</Text>
          <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{meal.macros}</Text>
          <Pressable
            onPress={() => void openCookMode(meal)}
            style={[styles.cookBtn, { backgroundColor: theme.colors.brandSageSoft }]}
          >
            <Text style={{ color: theme.colors.brandPrimary, fontWeight: '700', fontSize: 13 }}>
              Start Wake-Locked Cook Mode
            </Text>
          </Pressable>
        </View>
      ))}

      <Modal visible={Boolean(cookMeal)} animationType="slide" presentationStyle="pageSheet">
        {cookMeal && (
          <View style={[styles.modalBody, { backgroundColor: theme.colors.bgCanvas }]}>
            <Text style={[styles.eyebrow, { color: theme.colors.brandPrimary }]}>
              SCREEN WAKE-LOCK ACTIVE
            </Text>
            <Text style={[styles.title, { color: theme.colors.textPrimary }]}>{cookMeal.name}</Text>
            <View style={{ gap: 12, marginTop: 12 }}>
              {cookMeal.steps.map((step, i) => (
                <View
                  key={step}
                  style={[
                    styles.card,
                    { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.borderSubtle },
                  ]}
                >
                  <Text style={{ fontWeight: '700', color: theme.colors.brandPrimary }}>
                    Step {i + 1}
                  </Text>
                  <Text style={{ color: theme.colors.textPrimary, fontSize: 16, lineHeight: 22 }}>
                    {step}
                  </Text>
                </View>
              ))}
            </View>
            <Pressable
              onPress={closeCookMode}
              style={[styles.closeBtn, { backgroundColor: theme.colors.brandPrimary }]}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                Finish Cooking
              </Text>
            </Pressable>
          </View>
        )}
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700' },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 6 },
  slotLabel: { fontSize: 12, fontWeight: '700' },
  mealTitle: { fontSize: 16, fontWeight: '700' },
  cookBtn: { minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  modalBody: { flex: 1, padding: 20, justifyContent: 'space-between' },
  closeBtn: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
