export interface AuthUserSummary {
  id: string;
  email: string;
  displayName: string;
  role: 'USER' | 'COACH' | 'ADMIN';
  createdAt: string;
}

export interface ServerConsentMap {
  ai_nutrition_processing: boolean;
  ai_lab_processing: boolean;
  product_analytics: boolean;
  terms_privacy_v1: boolean;
}

export interface ServerNotification {
  id: string;
  userId: string;
  kind: 'wellness' | 'prep' | 'trial' | 'system';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface ServerSubscription {
  userId: string;
  tier: 'free' | 'premium' | 'pro' | 'family';
  status: 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED';
  provider: string;
  currencyCode: string;
  aiPlansUsed: number;
  aiVoiceUsed: number;
  aiLabUsed: number;
  updatedAt: string;
}

export interface ServerEntitlements {
  aiPlansPerMonth: number;
  aiPhotoLogsPerDay: number;
  aiVoiceLogsPerDay: number;
  labAnalysesPerMonth: number;
  analyticsHistoryDays: number;
  maxHouseholdProfiles: number;
  fullMicronutrientAnalytics: boolean;
  dataExportEnabled: boolean;
}

export interface AuthSessionState {
  user: AuthUserSummary | null;
  accessToken: string | null;
  refreshToken: string | null;
}

const AUTH_STORAGE_KEY = 'hydraprep_auth_v1';

export function loadStoredAuthSession(): AuthSessionState {
  if (typeof window === 'undefined') {
    return { user: null, accessToken: null, refreshToken: null };
  }
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { user: null, accessToken: null, refreshToken: null };
    const parsed = JSON.parse(raw) as Partial<AuthSessionState>;
    return {
      user: parsed.user ?? null,
      accessToken: typeof parsed.accessToken === 'string' ? parsed.accessToken : null,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : null,
    };
  } catch {
    return { user: null, accessToken: null, refreshToken: null };
  }
}

export function saveStoredAuthSession(session: AuthSessionState): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session.user || !session.accessToken) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota issues
  }
}

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('content-type') && options.body) {
    headers.set('content-type', 'application/json');
  }
  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok || !payload?.ok) {
    throw new Error(payload?.error?.message ?? `Request failed (${res.status})`);
  }
  return payload.data as T;
}

export const v1Api = {
  requestOtp(email: string) {
    return apiRequest<{ sent: boolean; expiresInSec: number; devOtpPreview?: string }>(
      '/api/v1/auth/request-otp',
      { method: 'POST', body: JSON.stringify({ email }) }
    );
  },

  verifyOtp(email: string, code: string, displayName?: string) {
    return apiRequest<{
      isNewUser: boolean;
      user: AuthUserSummary;
      accessToken: string;
      refreshToken: string;
    }>('/api/v1/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, code, displayName }),
    });
  },

  register(email: string, password: string, displayName?: string) {
    return apiRequest<{
      user: AuthUserSummary;
      accessToken: string;
      refreshToken: string;
    }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    });
  },

  login(email: string, password: string) {
    return apiRequest<{
      user: AuthUserSummary;
      accessToken: string;
      refreshToken: string;
    }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  logout(refreshToken?: string | null) {
    return apiRequest<{ signedOut: boolean }>('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: refreshToken ?? undefined }),
    });
  },

  getMe(token: string) {
    return apiRequest<{
      user: AuthUserSummary;
      consents: ServerConsentMap;
      subscription: ServerSubscription;
      entitlements: ServerEntitlements;
      unreadNotifications: number;
    }>('/api/v1/auth/me', {}, token);
  },

  migrateGuest(token: string, snapshot: Record<string, unknown>) {
    return apiRequest<{ migrated: boolean; consents: ServerConsentMap }>(
      '/api/v1/migrate-guest',
      { method: 'POST', body: JSON.stringify(snapshot) },
      token
    );
  },

  updateConsent(
    token: string,
    consentType: keyof ServerConsentMap,
    granted: boolean
  ) {
    return apiRequest<{ consents: ServerConsentMap }>(
      '/api/v1/consent',
      {
        method: 'PUT',
        body: JSON.stringify({ consentType, granted, policyVersion: '2026-12-01' }),
      },
      token
    );
  },

  getNotifications(token: string) {
    return apiRequest<{ notifications: ServerNotification[] }>('/api/v1/notifications', {}, token);
  },

  markNotificationRead(token: string, id: string) {
    return apiRequest<{ notification: ServerNotification }>(
      `/api/v1/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' },
      token
    );
  },

  markAllNotificationsRead(token: string) {
    return apiRequest<{ markedCount: number }>(
      '/api/v1/notifications/read-all',
      { method: 'POST' },
      token
    );
  },

  getNotificationPreferences(token: string) {
    return apiRequest<{
      preferences: {
        hydrationNudges: boolean;
        prepReminders: boolean;
        mealLogWindow: boolean;
        quietHoursEnabled: boolean;
        reminderHour: number;
      };
    }>('/api/v1/notifications/preferences', {}, token);
  },

  updateNotificationPreferences(
    token: string,
    preferences: {
      hydrationNudges: boolean;
      prepReminders: boolean;
      mealLogWindow: boolean;
      quietHoursEnabled: boolean;
      reminderHour: number;
    }
  ) {
    return apiRequest<{ preferences: typeof preferences }>(
      '/api/v1/notifications/preferences',
      { method: 'PUT', body: JSON.stringify(preferences) },
      token
    );
  },

  getSubscription(token: string) {
    return apiRequest<{
      subscription: ServerSubscription;
      entitlements: ServerEntitlements;
      pricing: Record<string, { currency: string; premiumMonthly: number; proMonthly: number; familyMonthly: number }>;
    }>('/api/v1/subscription', {}, token);
  },

  previewPlan(token: string, tier: 'free' | 'premium' | 'pro' | 'family', currencyCode?: string) {
    return apiRequest<{
      subscription: ServerSubscription;
      entitlements: ServerEntitlements;
    }>(
      '/api/v1/subscription/preview-plan',
      { method: 'POST', body: JSON.stringify({ tier, currencyCode }) },
      token
    );
  },

  checkoutSubscription(
    token: string,
    payload: {
      tier: 'free' | 'premium' | 'pro' | 'family';
      currencyCode: string;
      promoCode?: string;
      paymentMethod?: 'card' | 'upi';
    }
  ) {
    return apiRequest<{
      mode: string;
      subscription: ServerSubscription;
      entitlements: ServerEntitlements;
      appliedPromo: { code: string; description: string } | null;
    }>('/api/v1/billing/checkout', { method: 'POST', body: JSON.stringify(payload) }, token);
  },

  cancelSubscription(token: string) {
    return apiRequest<{ subscription: ServerSubscription }>('/api/v1/billing/cancel', { method: 'POST' }, token);
  },

  restorePurchases(token: string) {
    return apiRequest<{ restored: boolean; tier: string; subscription: ServerSubscription }>(
      '/api/v1/billing/restore',
      { method: 'POST' },
      token
    );
  },

  getBillingHistory(token: string) {
    return apiRequest<{
      history: Array<{
        id: string;
        provider: string;
        eventType: string;
        tier: string;
        amountLabel: string;
        status: string;
        createdAt: string;
      }>;
    }>('/api/v1/billing/history', {}, token);
  },

  getBusinessMetricsSummary(token: string) {
    return apiRequest<{
      totalUsers: number;
      paidSubscribers: number;
      conversionPct: number;
      mrrUsd: number;
      totalFoodLogs: number;
      totalAiCalls: number;
      estimatedAiCostUsd: number;
      avgAiCostPerUserUsd: number;
      funnelEventsCount: number;
    }>('/api/v1/analytics/summary', {}, token);
  },

  exportAccount(token: string) {
    return apiRequest<Record<string, unknown>>('/api/v1/account/export', {}, token);
  },

  deleteAccount(token: string) {
    return apiRequest<{ deleted: boolean }>(
      '/api/v1/account',
      { method: 'DELETE', body: JSON.stringify({ confirm: 'DELETE' }) },
      token
    );
  },
};
