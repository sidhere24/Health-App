import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { CountryCode } from '../../../../packages/domain/src/index.ts';
import type { MobileColorScheme } from '../theme/mobileTokens.ts';
import { getMobileTheme } from '../theme/mobileTokens.ts';

interface AccountScreenProps {
  scheme: MobileColorScheme;
  countryCode: CountryCode;
  onChangeCountry: (cc: CountryCode) => void;
  onToggleTheme: () => void;
  onRequestOtp: (email: string) => Promise<string | undefined>;
  onVerifyOtp: (email: string, code: string) => Promise<void>;
  onRestorePurchases: () => Promise<string>;
  signedInEmail: string | null;
}

export function AccountScreen({
  scheme,
  countryCode,
  onChangeCountry,
  onToggleTheme,
  onRequestOtp,
  onVerifyOtp,
  onRestorePurchases,
  signedInEmail,
}: AccountScreenProps) {
  const theme = getMobileTheme(scheme);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.bgCanvas }}
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
        Profile, Markets &amp; Plans
      </Text>

      {/* Market Selector */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.borderSubtle },
        ]}
      >
        <Text style={[styles.cardTitle, { color: theme.colors.textPrimary }]}>
          Global Market &amp; RDI Reference
        </Text>
        <View style={styles.row}>
          {(['IN', 'US', 'GB'] as CountryCode[]).map((cc) => (
            <Pressable
              key={cc}
              onPress={() => onChangeCountry(cc)}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    countryCode === cc ? theme.colors.brandPrimary : theme.colors.bgSurfaceAlt,
                },
              ]}
            >
              <Text
                style={{
                  color: countryCode === cc ? '#FFFFFF' : theme.colors.textPrimary,
                  fontWeight: '700',
                }}
              >
                {cc}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={onToggleTheme}
          style={[styles.outlineBtn, { borderColor: theme.colors.borderStrong }]}
        >
          <Text style={{ color: theme.colors.textPrimary, fontWeight: '600' }}>
            Switch Theme (Current: {scheme})
          </Text>
        </Pressable>
      </View>

      {/* Sign In with OTP */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.borderSubtle },
        ]}
      >
        <Text style={[styles.cardTitle, { color: theme.colors.textPrimary }]}>
          {signedInEmail ? `Signed in: ${signedInEmail}` : 'Cloud Sync Sign In (Email OTP)'}
        </Text>
        {!signedInEmail && (
          <>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[
                styles.input,
                { borderColor: theme.colors.borderStrong, color: theme.colors.textPrimary },
              ]}
            />
            <View style={styles.row}>
              <Pressable
                onPress={async () => {
                  const preview = await onRequestOtp(email);
                  setStatusMsg(preview ? `Code ready: ${preview}` : 'Code sent.');
                }}
                style={[styles.btn, { backgroundColor: theme.colors.brandSageSoft, flex: 1 }]}
              >
                <Text style={{ color: theme.colors.brandPrimary, fontWeight: '700' }}>
                  Send OTP
                </Text>
              </Pressable>
              <TextInput
                value={otp}
                onChangeText={setOtp}
                placeholder="6 digits"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="numeric"
                style={[
                  styles.input,
                  { borderColor: theme.colors.borderStrong, color: theme.colors.textPrimary, flex: 1 },
                ]}
              />
            </View>
            <Pressable
              onPress={async () => {
                await onVerifyOtp(email, otp);
                setStatusMsg('Account verified cleanly.');
              }}
              style={[styles.btn, { backgroundColor: theme.colors.brandPrimary }]}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Verify &amp; Sync</Text>
            </Pressable>
          </>
        )}
      </View>

      {/* StoreKit 2 / Google Play Restore Purchases */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.borderSubtle },
        ]}
      >
        <Text style={[styles.cardTitle, { color: theme.colors.textPrimary }]}>
          Subscription &amp; Billing
        </Text>
        <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>
          Restore App Store or Google Play entitlements tied to your account.
        </Text>
        <Pressable
          onPress={async () => setStatusMsg(await onRestorePurchases())}
          style={[styles.outlineBtn, { borderColor: theme.colors.brandPrimary }]}
        >
          <Text style={{ color: theme.colors.brandPrimary, fontWeight: '700' }}>
            Restore Purchases
          </Text>
        </Pressable>
      </View>

      {statusMsg && (
        <Text style={{ color: theme.colors.brandPrimary, fontSize: 13, fontWeight: '600' }}>
          {statusMsg}
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  btn: { minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  outlineBtn: { minHeight: 44, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
