import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { QueuedLogMutation } from '../storage/offlineQueue.ts';
import type { MobileColorScheme } from '../theme/mobileTokens.ts';
import { getMobileTheme } from '../theme/mobileTokens.ts';

interface QuickLogScreenProps {
  scheme: MobileColorScheme;
  onCommitLog: (payload: QueuedLogMutation['payload']) => Promise<void>;
}

export function QuickLogScreen({ scheme, onCommitLog }: QuickLogScreenProps) {
  const theme = getMobileTheme(scheme);
  const [mealName, setMealName] = useState('');
  const [slot, setSlot] = useState<'breakfast' | 'lunch' | 'snack' | 'dinner'>('lunch');
  const [calories, setCalories] = useState('520');
  const [proteinG, setProteinG] = useState('38');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [voiceDraft, setVoiceDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleCameraSnap = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setFeedback('Camera permission denied — choose from gallery or type manually.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
      if (!mealName) setMealName('Camera Plate Estimate');
      setFeedback('Photo captured. Confirm dish name and macros before saving.');
    }
  };

  const handleVoiceShortcut = (samplePhrase: string) => {
    setVoiceDraft(samplePhrase);
    setMealName(samplePhrase.replace(/^log\s+/i, ''));
    setFeedback('Voice transcript ready. Review macros before committing.');
  };

  const handleSave = async () => {
    if (!mealName.trim()) {
      setFeedback('Enter or snap a dish name first.');
      return;
    }
    setSaving(true);
    try {
      await onCommitLog({
        day: 'Mon',
        slot,
        mealName: mealName.trim(),
        servings: 1,
        calories: Number(calories) || 0,
        proteinG: Number(proteinG) || 0,
        carbsG: 45,
        fatG: 16,
        source: photoUri ? 'photo' : voiceDraft ? 'voice' : 'manual',
        provenance: photoUri ? 'AI_ESTIMATE' : 'USER_CUSTOM',
      });
      setMealName('');
      setPhotoUri(null);
      setVoiceDraft('');
      setFeedback('Saved to SQLite offline queue — will sync automatically.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.bgCanvas }}
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
        Snap-to-Log &amp; Voice Entry
      </Text>
      <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>
        Works offline via SQLite and confirms before committing to your nutrition history.
      </Text>

      <View style={styles.actionRow}>
        <Pressable
          onPress={() => void handleCameraSnap()}
          style={[styles.modeBtn, { backgroundColor: theme.colors.brandPrimary }]}
        >
          <Text style={styles.modeBtnText}>Snap Meal Photo</Text>
        </Pressable>
        <Pressable
          onPress={() => handleVoiceShortcut('Log Paneer & Spinach Bowl')}
          style={[styles.modeBtn, { backgroundColor: theme.colors.brandSageSoft, borderWidth: 1, borderColor: theme.colors.brandPrimary }]}
        >
          <Text style={[styles.modeBtnText, { color: theme.colors.brandPrimary }]}>
            Dictate Meal
          </Text>
        </Pressable>
      </View>

      {feedback && (
        <View
          style={[
            styles.banner,
            { backgroundColor: theme.colors.bgSurfaceAlt, borderColor: theme.colors.borderStrong },
          ]}
        >
          <Text style={{ color: theme.colors.textPrimary, fontSize: 13 }}>{feedback}</Text>
        </View>
      )}

      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.borderSubtle },
        ]}
      >
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Dish / Meal Name</Text>
        <TextInput
          value={mealName}
          onChangeText={setMealName}
          placeholder="e.g., Wild Salmon & Sweet Potato"
          placeholderTextColor={theme.colors.textMuted}
          style={[
            styles.input,
            { borderColor: theme.colors.borderStrong, color: theme.colors.textPrimary },
          ]}
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Meal Slot</Text>
        <View style={styles.slotGrid}>
          {(['breakfast', 'lunch', 'snack', 'dinner'] as const).map((s) => (
            <Pressable
              key={s}
              onPress={() => setSlot(s)}
              style={[
                styles.slotChip,
                {
                  backgroundColor: slot === s ? theme.colors.brandPrimary : theme.colors.bgSurfaceAlt,
                },
              ]}
            >
              <Text
                style={{
                  color: slot === s ? '#FFFFFF' : theme.colors.textPrimary,
                  fontSize: 12,
                  fontWeight: '600',
                  textTransform: 'capitalize',
                }}
              >
                {s}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.numRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Calories</Text>
            <TextInput
              keyboardType="numeric"
              value={calories}
              onChangeText={setCalories}
              style={[
                styles.input,
                { borderColor: theme.colors.borderStrong, color: theme.colors.textPrimary },
              ]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Protein (g)</Text>
            <TextInput
              keyboardType="numeric"
              value={proteinG}
              onChangeText={setProteinG}
              style={[
                styles.input,
                { borderColor: theme.colors.borderStrong, color: theme.colors.textPrimary },
              ]}
            />
          </View>
        </View>

        <Pressable
          disabled={saving}
          onPress={() => void handleSave()}
          style={[styles.saveBtn, { backgroundColor: theme.colors.brandPrimary }]}
        >
          <Text style={styles.modeBtnText}>{saving ? 'Queuing...' : 'Confirm & Save Food Log'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10 },
  modeBtn: { flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modeBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  banner: { borderWidth: 1, borderRadius: 12, padding: 12 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  label: { fontSize: 12, fontWeight: '600' },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  slotGrid: { flexDirection: 'row', gap: 6 },
  slotChip: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  numRow: { flexDirection: 'row', gap: 10 },
  saveBtn: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});
