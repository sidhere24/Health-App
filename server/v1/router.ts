import crypto from 'node:crypto';
import express, { type Response, type Router } from 'express';
import { z } from 'zod';
import {
  COUNTRY_MARKET_CONFIGS,
  ConsentUpdateSchema,
  ProfileInputSchema,
  SubscriptionTierSchema,
} from '../../packages/domain/src/index.ts';
import {
  type AuthenticatedRequest,
  generateOpaqueToken,
  generateOtpCode,
  hashPassword,
  hashToken,
  parseCookieHeader,
  requireAuth,
  signAccessToken,
  verifyPassword,
} from './auth.ts';
import {
  ALLOWED_ANALYTICS_EVENTS,
  applyBillingTransition,
  evaluatePromoCode,
  hasDisallowedAnalyticsKeys,
  verifyStripeWebhookSignature,
} from './billing.ts';
import { createRateLimiter } from './rateLimit.ts';
import type { StoredUser, V1Store } from './store.ts';

const OTP_TTL_MS = 10 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ACCESS_TTL_SEC = 60 * 60;

const RegisterSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(80).optional(),
});

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

const RequestOtpSchema = z.object({
  email: z.string().trim().email(),
});

const VerifyOtpSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().regex(/^\d{6}$/, 'OTP code must be 6 digits'),
  displayName: z.string().trim().min(1).max(80).optional(),
});

const FoodLogCreateSchema = z.object({
  loggedDate: z.string().trim().min(8).max(32).optional(),
  day: z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']).default('Mon'),
  slot: z.enum(['breakfast', 'lunch', 'snack', 'dinner']),
  mealId: z.string().trim().max(120).nullable().optional(),
  mealName: z.string().trim().min(1).max(160),
  servings: z.number().min(0.25).max(20).default(1),
  calories: z.number().min(0).max(10000),
  proteinG: z.number().min(0).max(1000),
  carbsG: z.number().min(0).max(1000),
  fatG: z.number().min(0).max(1000),
  source: z.enum(['manual', 'plan', 'voice', 'photo']).default('manual'),
  provenance: z.enum(['VERIFIED_CATALOG', 'USER_CUSTOM', 'AI_ESTIMATE']).default('VERIFIED_CATALOG'),
});

const GuestMigrateSchema = z.object({
  profile: z.record(z.string(), z.unknown()).optional(),
  weekPlan: z.record(z.string(), z.unknown()).optional(),
  nextWeekPlan: z.record(z.string(), z.unknown()).optional(),
  multipliers: z.record(z.string(), z.unknown()).optional(),
  consumed: z.record(z.string(), z.unknown()).optional(),
  hydration: z.record(z.string(), z.unknown()).optional(),
  pantryChecked: z.record(z.string(), z.boolean()).optional(),
  customFoods: z.array(z.unknown()).max(200).optional(),
  customMeals: z.array(z.unknown()).max(200).optional(),
  labHistory: z.array(z.unknown()).max(100).optional(),
  affiliateConfig: z.record(z.string(), z.unknown()).optional(),
  aiConsentGranted: z.boolean().optional(),
  textSize: z.enum(['standard', 'large']).optional(),
});

const DeleteAccountSchema = z.object({
  confirm: z.literal('DELETE'),
});

const PreviewSubscriptionSchema = z.object({
  tier: SubscriptionTierSchema,
  currencyCode: z.enum(['INR', 'USD', 'GBP', 'EUR', 'AUD', 'CAD', 'SGD']).optional(),
});

function sanitizeUser(user: StoredUser) {
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

function issueAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  const isProd = process.env.NODE_ENV === 'production';
  const secureFlag = isProd ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `hp_access=${encodeURIComponent(accessToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ACCESS_TTL_SEC}${secureFlag}`,
    `hp_refresh=${encodeURIComponent(refreshToken)}; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
      REFRESH_TTL_MS / 1000
    )}${secureFlag}`,
  ]);
}

function clearAuthCookies(res: Response) {
  res.setHeader('Set-Cookie', [
    'hp_access=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
    'hp_refresh=; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=0',
  ]);
}

function createSessionTokens(store: V1Store, user: StoredUser) {
  const sessionId = `sess_${crypto.randomUUID()}`;
  const refreshToken = generateOpaqueToken();
  const refreshTokenHash = hashToken(refreshToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + REFRESH_TTL_MS).toISOString();

  store.createSession({
    id: sessionId,
    userId: user.id,
    refreshTokenHash,
    expiresAt,
    revokedAt: null,
    createdAt: now.toISOString(),
  });

  const accessToken = signAccessToken(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      sid: sessionId,
    },
    ACCESS_TTL_SEC
  );

  return { sessionId, accessToken, refreshToken };
}

export function createV1Router(store: V1Store): Router {
  const router = express.Router();
  const authRateLimit = createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'v1_auth' });
  const writeRateLimit = createRateLimiter({ windowMs: 60_000, max: 120, keyPrefix: 'v1_write' });

  router.get('/health', (_req, res) => {
    const geminiConfigured =
      Boolean(process.env.GEMINI_API_KEY?.trim()) && process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY';
    const spoonacularConfigured = Boolean(process.env.SPOONACULAR_API_KEY?.trim());
    const postgresConfigured = Boolean(process.env.DATABASE_URL?.trim());
    res.json({
      ok: true,
      data: {
        status: 'ok',
        version: '2.0.0',
        storageMode: store.mode,
        postgresConfigured,
        aiConfigured: geminiConfigured,
        spoonacularConfigured,
        markets: Object.keys(COUNTRY_MARKET_CONFIGS),
        timestamp: new Date().toISOString(),
      },
    });
  });

  router.post('/auth/register', authRateLimit, (req, res) => {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid input' },
      });
    }

    const { email, password, displayName } = parsed.data;
    if (store.findUserByEmail(email)) {
      return res.status(409).json({
        ok: false,
        error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists.' },
      });
    }

    const user = store.createUser({
      id: `usr_${crypto.randomUUID()}`,
      email,
      displayName: displayName ?? email.split('@')[0] ?? 'Member',
      passwordHash: hashPassword(password),
    });

    store.appendAuditLog(user.id, 'AUTH_REGISTERED', `Registered via email/password (${user.email})`);
    const tokens = createSessionTokens(store, user);
    issueAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return res.status(201).json({
      ok: true,
      data: {
        user: sanitizeUser(user),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  });

  router.post('/auth/login', authRateLimit, (req, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid credentials' },
      });
    }

    const user = store.findUserByEmail(parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return res.status(401).json({
        ok: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
      });
    }

    store.appendAuditLog(user.id, 'AUTH_LOGIN', 'Signed in via password');
    const tokens = createSessionTokens(store, user);
    issueAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return res.json({
      ok: true,
      data: {
        user: sanitizeUser(user),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  });

  router.post('/auth/request-otp', authRateLimit, (req, res) => {
    const parsed = RequestOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Please enter a valid email address.' },
      });
    }

    const email = parsed.data.email.toLowerCase();
    const code = generateOtpCode();
    const now = new Date();

    store.createOtpChallenge({
      id: `otp_${crypto.randomUUID()}`,
      email,
      codeHash: hashToken(`${email}:${code}`),
      expiresAt: new Date(now.getTime() + OTP_TTL_MS).toISOString(),
      consumedAt: null,
      attempts: 0,
      createdAt: now.toISOString(),
    });

    const isProd = process.env.NODE_ENV === 'production';
    const hasEmailProvider = Boolean(process.env.SMTP_HOST?.trim() || process.env.RESEND_API_KEY?.trim());

    return res.json({
      ok: true,
      data: {
        sent: true,
        expiresInSec: Math.floor(OTP_TTL_MS / 1000),
        ...(!isProd || !hasEmailProvider ? { devOtpPreview: code } : {}),
      },
    });
  });

  router.post('/auth/verify-otp', authRateLimit, (req, res) => {
    const parsed = VerifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid OTP format' },
      });
    }

    const email = parsed.data.email.toLowerCase();
    const challenge = store.findLatestOtpForEmail(email);
    if (!challenge) {
      return res.status(401).json({
        ok: false,
        error: { code: 'OTP_INVALID', message: 'No active verification code found. Please request a new code.' },
      });
    }

    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      return res.status(401).json({
        ok: false,
        error: { code: 'OTP_EXPIRED', message: 'Verification code expired. Please request a new code.' },
      });
    }

    if (challenge.attempts >= 5) {
      return res.status(429).json({
        ok: false,
        error: { code: 'OTP_LOCKED', message: 'Too many failed attempts. Request a fresh verification code.' },
      });
    }

    const expectedHash = hashToken(`${email}:${parsed.data.code}`);
    if (challenge.codeHash !== expectedHash) {
      store.updateOtpChallenge(challenge.id, { attempts: challenge.attempts + 1 });
      return res.status(401).json({
        ok: false,
        error: { code: 'OTP_INVALID', message: 'Verification code did not match.' },
      });
    }

    store.updateOtpChallenge(challenge.id, { consumedAt: new Date().toISOString() });

    let user = store.findUserByEmail(email);
    const isNew = !user;
    if (!user) {
      user = store.createUser({
        id: `usr_${crypto.randomUUID()}`,
        email,
        displayName: parsed.data.displayName ?? email.split('@')[0] ?? 'Member',
        passwordHash: null,
      });
    }

    store.appendAuditLog(user.id, isNew ? 'AUTH_OTP_SIGNUP' : 'AUTH_OTP_LOGIN', `Verified OTP for ${email}`);
    const tokens = createSessionTokens(store, user);
    issueAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return res.json({
      ok: true,
      data: {
        isNewUser: isNew,
        user: sanitizeUser(user),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  });

  router.post('/auth/refresh', authRateLimit, (req, res) => {
    const bodyToken =
      typeof req.body === 'object' && req.body !== null && 'refreshToken' in req.body
        ? String((req.body as { refreshToken?: unknown }).refreshToken ?? '')
        : '';
    const cookies = parseCookieHeader(req.headers.cookie);
    const refreshToken = bodyToken || cookies.hp_refresh;

    if (!refreshToken) {
      return res.status(401).json({
        ok: false,
        error: { code: 'REFRESH_MISSING', message: 'Refresh token missing.' },
      });
    }

    const session = store.findSessionByRefreshHash(hashToken(refreshToken));
    if (!session) {
      return res.status(401).json({
        ok: false,
        error: { code: 'REFRESH_INVALID', message: 'Session is no longer valid.' },
      });
    }

    if (session.revokedAt || new Date(session.expiresAt).getTime() <= Date.now()) {
      store.revokeAllUserSessions(session.userId);
      return res.status(401).json({
        ok: false,
        error: { code: 'REFRESH_REVOKED', message: 'Session expired or revoked. Please sign in again.' },
      });
    }

    const user = store.findUserById(session.userId);
    if (!user) {
      return res.status(401).json({
        ok: false,
        error: { code: 'USER_NOT_FOUND', message: 'Account no longer exists.' },
      });
    }

    const nextRefresh = generateOpaqueToken();
    const nextExpiry = new Date(Date.now() + REFRESH_TTL_MS).toISOString();
    store.rotateSessionRefreshHash(session.id, hashToken(nextRefresh), nextExpiry);
    const nextAccess = signAccessToken(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        sid: session.id,
      },
      ACCESS_TTL_SEC
    );

    issueAuthCookies(res, nextAccess, nextRefresh);
    return res.json({
      ok: true,
      data: {
        accessToken: nextAccess,
        refreshToken: nextRefresh,
      },
    });
  });

  router.post('/auth/logout', (req, res) => {
    const bodyToken =
      typeof req.body === 'object' && req.body !== null && 'refreshToken' in req.body
        ? String((req.body as { refreshToken?: unknown }).refreshToken ?? '')
        : '';
    const cookies = parseCookieHeader(req.headers.cookie);
    const refreshToken = bodyToken || cookies.hp_refresh;

    if (refreshToken) {
      const session = store.findSessionByRefreshHash(hashToken(refreshToken));
      if (session) store.revokeSession(session.id);
    }

    clearAuthCookies(res);
    return res.json({ ok: true, data: { signedOut: true } });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.sub;
    const user = store.findUserById(userId);
    if (!user) {
      return res.status(404).json({
        ok: false,
        error: { code: 'USER_NOT_FOUND', message: 'Account not found.' },
      });
    }
    const workspace = store.getWorkspace(userId);
    const consents = store.getLatestConsentMap(userId);
    const subscription = store.getSubscription(userId);
    const unreadNotifications = store.getNotifications(userId).filter((n) => !n.read).length;

    return res.json({
      ok: true,
      data: {
        user: sanitizeUser(user),
        profile: workspace.profile,
        consents,
        subscription: subscription.subscription,
        entitlements: subscription.entitlements,
        unreadNotifications,
      },
    });
  });

  router.post('/migrate-guest', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    const parsed = GuestMigrateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid migration payload' },
      });
    }

    const userId = req.auth!.sub;
    const payload = parsed.data;

    const updatedWorkspace = store.updateWorkspace(userId, {
      ...(payload.profile ? { profile: payload.profile } : {}),
      ...(payload.weekPlan || payload.consumed || payload.hydration || payload.multipliers
        ? {
            plan: {
              weekPlan: payload.weekPlan ?? null,
              nextWeekPlan: payload.nextWeekPlan ?? null,
              multipliers: payload.multipliers ?? null,
              consumed: payload.consumed ?? null,
              hydration: payload.hydration ?? null,
            },
          }
        : {}),
      ...(payload.pantryChecked ? { groceries: { pantryChecked: payload.pantryChecked } } : {}),
      ...(payload.customFoods ? { customFoods: payload.customFoods } : {}),
      ...(payload.customMeals ? { customMeals: payload.customMeals } : {}),
      ...(payload.labHistory ? { labHistory: payload.labHistory } : {}),
      ...(payload.affiliateConfig ? { affiliateConfig: payload.affiliateConfig } : {}),
      ...(payload.textSize ? { textSize: payload.textSize } : {}),
    });

    if (typeof payload.aiConsentGranted === 'boolean') {
      store.recordConsent(userId, {
        id: `cns_${crypto.randomUUID()}`,
        userId,
        consentType: 'ai_nutrition_processing',
        granted: payload.aiConsentGranted,
        policyVersion: '2026-12-01',
        createdAt: new Date().toISOString(),
      });
    }

    store.appendAuditLog(userId, 'GUEST_STATE_MIGRATED', 'Migrated guest browser state to user account');
    return res.json({
      ok: true,
      data: {
        migrated: true,
        workspace: updatedWorkspace,
        consents: store.getLatestConsentMap(userId),
      },
    });
  });

  router.get('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspace = store.getWorkspace(req.auth!.sub);
    return res.json({ ok: true, data: { profile: workspace.profile } });
  });

  router.put('/profile', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    const raw = typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const countryCode =
      (raw.countryCode as 'IN' | 'US' | 'GB' | undefined) ??
      (raw.locationId === 'usa' ? 'US' : raw.locationId === 'uk' ? 'GB' : 'IN');
    const market = COUNTRY_MARKET_CONFIGS[countryCode] ?? COUNTRY_MARKET_CONFIGS.IN;
    const domainCandidate = {
      displayName: typeof raw.displayName === 'string' ? raw.displayName : undefined,
      sex: raw.sex ?? 'neutral',
      age: Number(raw.age ?? 30),
      weightKg: Number(raw.weightKg ?? 70),
      heightCm: Number(raw.heightCm ?? 170),
      activityLevel: raw.activityLevel ?? raw.activity ?? 'moderate',
      goalMode: raw.goalMode ?? raw.goal ?? 'maintain',
      dietType: raw.dietType ?? raw.diet ?? 'non-veg',
      excludedAllergens: Array.isArray(raw.excludedAllergens) ? raw.excludedAllergens : [],
      householdServings: Number(raw.householdServings ?? 1),
      countryCode,
      timezone: typeof raw.timezone === 'string' ? raw.timezone : market.defaultTimezone,
      currencyCode: typeof raw.currencyCode === 'string' ? raw.currencyCode : market.currencyCode,
      unitSystem: raw.unitSystem ?? raw.measurementSystem ?? market.unitSystem,
      dailyBudgetAmount: Number(raw.dailyBudgetAmount ?? raw.dailyBudget ?? market.defaultDailyBudget),
      activeHealthModules: Array.isArray(raw.activeHealthModules)
        ? raw.activeHealthModules
        : ['general_nutrition'],
    };

    const validated = ProfileInputSchema.safeParse(domainCandidate);
    if (!validated.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: validated.error.issues[0]?.message ?? 'Invalid profile' },
      });
    }

    const merged = { ...raw, ...validated.data };
    const updated = store.updateWorkspace(req.auth!.sub, { profile: merged });
    return res.json({ ok: true, data: { profile: updated.profile } });
  });

  router.get('/plans/current', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspace = store.getWorkspace(req.auth!.sub);
    return res.json({ ok: true, data: { plan: workspace.plan } });
  });

  router.put('/plans/current', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Plan payload object required.' },
      });
    }
    const updated = store.updateWorkspace(req.auth!.sub, { plan: req.body as Record<string, unknown> });
    return res.json({ ok: true, data: { plan: updated.plan } });
  });

  router.get('/logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const logs = store.getFoodLogs(req.auth!.sub);
    return res.json({ ok: true, data: { logs } });
  });

  router.post('/logs', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    const parsed = FoodLogCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid food log entry' },
      });
    }

    const now = new Date().toISOString();
    const created = store.addFoodLog(req.auth!.sub, {
      id: `log_${crypto.randomUUID()}`,
      userId: req.auth!.sub,
      loggedDate: parsed.data.loggedDate ?? now.slice(0, 10),
      day: parsed.data.day,
      slot: parsed.data.slot,
      mealId: parsed.data.mealId ?? null,
      mealName: parsed.data.mealName,
      servings: parsed.data.servings,
      calories: parsed.data.calories,
      proteinG: parsed.data.proteinG,
      carbsG: parsed.data.carbsG,
      fatG: parsed.data.fatG,
      source: parsed.data.source,
      provenance: parsed.data.provenance,
      createdAt: now,
    });

    return res.status(201).json({ ok: true, data: { log: created } });
  });

  router.delete('/logs/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const deleted = store.deleteFoodLog(req.auth!.sub, String(req.params.id));
    if (!deleted) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: 'Food log entry not found.' },
      });
    }
    return res.json({ ok: true, data: { deleted: true } });
  });

  router.get('/groceries/current', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspace = store.getWorkspace(req.auth!.sub);
    return res.json({ ok: true, data: { groceries: workspace.groceries } });
  });

  router.put('/groceries/current', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Grocery payload required.' },
      });
    }
    const updated = store.updateWorkspace(req.auth!.sub, { groceries: req.body as Record<string, unknown> });
    return res.json({ ok: true, data: { groceries: updated.groceries } });
  });

  router.get('/consent', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.sub;
    return res.json({
      ok: true,
      data: {
        consents: store.getLatestConsentMap(userId),
        history: store.getConsents(userId),
      },
    });
  });

  router.put('/consent', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    const parsed = ConsentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid consent request' },
      });
    }

    const userId = req.auth!.sub;
    const record = store.recordConsent(userId, {
      id: `cns_${crypto.randomUUID()}`,
      userId,
      consentType: parsed.data.consentType,
      granted: parsed.data.granted,
      policyVersion: parsed.data.policyVersion,
      createdAt: new Date().toISOString(),
    });

    store.appendAuditLog(
      userId,
      'CONSENT_UPDATED',
      `${parsed.data.consentType}=${String(parsed.data.granted)} (${parsed.data.policyVersion})`
    );

    return res.json({
      ok: true,
      data: {
        record,
        consents: store.getLatestConsentMap(userId),
      },
    });
  });

  router.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const notifications = store.getNotifications(req.auth!.sub);
    return res.json({ ok: true, data: { notifications } });
  });

  router.patch('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const updated = store.markNotificationRead(req.auth!.sub, String(req.params.id));
    if (!updated) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: 'Notification not found.' },
      });
    }
    return res.json({ ok: true, data: { notification: updated } });
  });

  router.post('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const count = store.markAllNotificationsRead(req.auth!.sub);
    return res.json({ ok: true, data: { markedCount: count } });
  });

  const NotificationPrefSchema = z.object({
    hydrationNudges: z.boolean(),
    prepReminders: z.boolean(),
    mealLogWindow: z.boolean(),
    quietHoursEnabled: z.boolean(),
    reminderHour: z.number().int().min(5).max(22),
  });

  router.get('/notifications/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspace = store.getWorkspace(req.auth!.sub);
    const prefs = workspace.notificationPreferences ?? {
      hydrationNudges: true,
      prepReminders: true,
      mealLogWindow: true,
      quietHoursEnabled: true,
      reminderHour: 9,
    };
    return res.json({ ok: true, data: { preferences: prefs } });
  });

  router.put('/notifications/preferences', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    const parsed = NotificationPrefSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid notification preferences.' },
      });
    }
    const updated = store.updateWorkspace(req.auth!.sub, {
      notificationPreferences: parsed.data,
    });
    return res.json({ ok: true, data: { preferences: updated.notificationPreferences } });
  });

  router.get('/subscription', requireAuth, (req: AuthenticatedRequest, res) => {
    const current = store.getSubscription(req.auth!.sub);
    return res.json({
      ok: true,
      data: {
        ...current,
        pricing: {
          IN: { currency: 'INR', premiumMonthly: 399, proMonthly: 799, familyMonthly: 1199 },
          US: { currency: 'USD', premiumMonthly: 9.99, proMonthly: 19.99, familyMonthly: 29.99 },
          GB: { currency: 'GBP', premiumMonthly: 7.99, proMonthly: 15.99, familyMonthly: 23.99 },
        },
      },
    });
  });

  router.post('/subscription/preview-plan', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = PreviewSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid tier selection.' },
      });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(402).json({
        ok: false,
        error: {
          code: 'CHECKOUT_REQUIRED',
          message: 'Live billing checkout will be enabled in Phase 6 payment integration.',
        },
      });
    }
    const updated = store.updateSubscriptionTier(req.auth!.sub, parsed.data.tier, parsed.data.currencyCode);
    const { entitlements } = store.getSubscription(req.auth!.sub);
    return res.json({ ok: true, data: { subscription: updated, entitlements } });
  });

  const CheckoutRequestSchema = z.object({
    tier: SubscriptionTierSchema,
    currencyCode: z.enum(['INR', 'USD', 'GBP', 'EUR', 'AUD', 'CAD', 'SGD']).default('INR'),
    promoCode: z.string().trim().max(32).optional(),
    paymentMethod: z.enum(['card', 'upi', 'apple_iap', 'google_play']).default('card'),
  });

  router.post('/billing/checkout', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    const parsed = CheckoutRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid checkout request.' },
      });
    }

    const promo = parsed.data.promoCode ? evaluatePromoCode(parsed.data.promoCode) : null;
    if (parsed.data.promoCode && !promo) {
      return res.status(400).json({
        ok: false,
        error: { code: 'INVALID_PROMO', message: 'Promo code is invalid or expired.' },
      });
    }

    const userId = req.auth!.sub;
    const provider = parsed.data.currencyCode === 'INR' || parsed.data.paymentMethod === 'card' || parsed.data.paymentMethod === 'upi'
      ? 'STRIPE'
      : 'REVENUECAT';

    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    if (process.env.NODE_ENV === 'production' && !stripeConfigured) {
      return res.status(503).json({
        ok: false,
        error: {
          code: 'BILLING_NOT_CONFIGURED',
          message: 'Live billing provider credentials are not configured on this server.',
        },
      });
    }

    const eventId = `chk_${crypto.randomUUID()}`;
    const transition = applyBillingTransition(store, {
      eventId,
      userId,
      provider,
      eventType: 'checkout.completed',
      tier: parsed.data.tier,
      currencyCode: parsed.data.currencyCode,
      amountLabel: `${parsed.data.currencyCode} · ${parsed.data.tier}${promo ? ` (${promo.code})` : ''}`,
    });
    const { entitlements } = store.getSubscription(userId);

    return res.json({
      ok: true,
      data: {
        mode: stripeConfigured ? 'live_provider' : 'sandbox_checkout',
        subscription: transition.subscription,
        entitlements,
        appliedPromo: promo,
      },
    });
  });

  router.post('/billing/cancel', requireAuth, writeRateLimit, (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.sub;
    const transition = applyBillingTransition(store, {
      eventId: `can_${crypto.randomUUID()}`,
      userId,
      provider: store.getSubscription(userId).subscription.provider,
      eventType: 'customer.subscription.deleted',
      tier: 'free',
    });
    const { entitlements } = store.getSubscription(userId);
    return res.json({ ok: true, data: { subscription: transition.subscription, entitlements } });
  });

  router.post('/billing/restore', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.sub;
    const current = store.getSubscription(userId);
    store.appendAuditLog(userId, 'BILLING_RESTORE_CHECK', `tier=${current.subscription.tier}`);
    return res.json({
      ok: true,
      data: {
        restored: true,
        tier: current.subscription.tier,
        subscription: current.subscription,
        entitlements: current.entitlements,
      },
    });
  });

  router.get('/billing/history', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({
      ok: true,
      data: { history: store.getBillingHistory(req.auth!.sub) },
    });
  });

  router.post('/billing/webhook/stripe', (req, res) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || 'whsec_test_local';
    const sig = req.headers['stripe-signature'];
    const rawBody = JSON.stringify(req.body ?? {});

    if (
      !verifyStripeWebhookSignature(
        rawBody,
        typeof sig === 'string' ? sig : undefined,
        webhookSecret
      )
    ) {
      return res.status(401).json({
        ok: false,
        error: { code: 'INVALID_SIGNATURE', message: 'Invalid Stripe webhook signature.' },
      });
    }

    const body = req.body as {
      id?: string;
      type?:
        | 'checkout.completed'
        | 'invoice.paid'
        | 'invoice.payment_failed'
        | 'customer.subscription.deleted'
        | 'charge.refunded';
      data?: { userId?: string; tier?: 'free' | 'premium' | 'pro' | 'family'; currencyCode?: string };
    };
    const eventId = body.id?.trim();
    const userId = body.data?.userId?.trim();
    const eventType = body.type;

    if (!eventId || !userId || !eventType) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Webhook event id, type, and data.userId required.' },
      });
    }

    const result = applyBillingTransition(store, {
      eventId,
      userId,
      provider: 'STRIPE',
      eventType,
      tier: body.data?.tier,
      currencyCode: body.data?.currencyCode,
    });
    return res.json({ ok: true, data: result });
  });

  router.post('/billing/webhook/mobile', (req, res) => {
    const secret = process.env.REVENUECAT_WEBHOOK_SECRET?.trim() || 'rc_test_local';
    const authHeader = req.headers.authorization;
    if (authHeader !== `Bearer ${secret}`) {
      return res.status(401).json({
        ok: false,
        error: { code: 'INVALID_SIGNATURE', message: 'Invalid mobile webhook authorization.' },
      });
    }

    const body = req.body as {
      id?: string;
      type?:
        | 'INITIAL_PURCHASE'
        | 'RENEWAL'
        | 'BILLING_ISSUE'
        | 'CANCELLATION'
        | 'EXPIRATION';
      app_user_id?: string;
      tier?: 'free' | 'premium' | 'pro' | 'family';
      currency?: string;
    };
    const eventId = body.id?.trim();
    const userId = body.app_user_id?.trim();
    if (!eventId || !userId || !body.type) {
      return res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mobile webhook payload missing required fields.' },
      });
    }

    const eventMap = {
      INITIAL_PURCHASE: 'mobile.purchase',
      RENEWAL: 'mobile.renewal',
      BILLING_ISSUE: 'mobile.billing_issue',
      CANCELLATION: 'mobile.cancellation',
      EXPIRATION: 'mobile.refund',
    } as const;

    const result = applyBillingTransition(store, {
      eventId,
      userId,
      provider: 'REVENUECAT',
      eventType: eventMap[body.type],
      tier: body.tier,
      currencyCode: body.currency,
    });
    return res.json({ ok: true, data: result });
  });

  router.post('/analytics/event', writeRateLimit, (req, res) => {
    const body = typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const eventName = typeof body.event === 'string' ? body.event.trim() : '';
    const countryCode = typeof body.countryCode === 'string' ? body.countryCode.trim().slice(0, 4) : 'IN';
    const properties =
      typeof body.properties === 'object' && body.properties !== null
        ? (body.properties as Record<string, unknown>)
        : undefined;

    if (!ALLOWED_ANALYTICS_EVENTS.has(eventName)) {
      return res.status(400).json({
        ok: false,
        error: { code: 'INVALID_EVENT', message: 'Event name is not in the privacy allowlist.' },
      });
    }
    if (hasDisallowedAnalyticsKeys(properties)) {
      return res.status(400).json({
        ok: false,
        error: { code: 'PRIVACY_VIOLATION', message: 'Sensitive health or PII keys cannot be sent to analytics.' },
      });
    }

    store.addAnalyticsEvent({
      id: `evt_${crypto.randomUUID()}`,
      userId: null,
      event: eventName,
      countryCode,
      tier: 'free',
      createdAt: new Date().toISOString(),
    });
    return res.status(202).json({ ok: true, data: { recorded: true } });
  });

  router.get('/analytics/summary', requireAuth, (_req: AuthenticatedRequest, res) => {
    return res.json({
      ok: true,
      data: store.getBusinessMetricsSummary(),
    });
  });

  router.get('/account/export', requireAuth, (req: AuthenticatedRequest, res) => {
    const archive = store.exportUserArchive(req.auth!.sub);
    if (!archive) {
      return res.status(404).json({
        ok: false,
        error: { code: 'USER_NOT_FOUND', message: 'Account not found.' },
      });
    }
    store.appendAuditLog(req.auth!.sub, 'ACCOUNT_DATA_EXPORTED', 'User exported full DPDP/GDPR archive');
    return res.json({ ok: true, data: archive });
  });

  router.delete('/account', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = DeleteAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'CONFIRMATION_REQUIRED',
          message: 'Send { "confirm": "DELETE" } to permanently delete your account.',
        },
      });
    }

    const deleted = store.deleteUserCompletely(req.auth!.sub);
    clearAuthCookies(res);
    if (!deleted) {
      return res.status(404).json({
        ok: false,
        error: { code: 'USER_NOT_FOUND', message: 'Account not found.' },
      });
    }

    return res.json({ ok: true, data: { deleted: true } });
  });

  return router;
}
