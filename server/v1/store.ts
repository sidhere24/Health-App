import fs from 'node:fs';
import path from 'node:path';
import { ENTITLEMENT_MATRIX, type SubscriptionTier, type TierEntitlements } from '../../packages/domain/src/index.ts';

export interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string | null;
  role: 'USER' | 'COACH' | 'ADMIN';
  createdAt: string;
  updatedAt: string;
}

export interface StoredSession {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface StoredOtpChallenge {
  id: string;
  email: string;
  codeHash: string;
  expiresAt: string;
  consumedAt: string | null;
  attempts: number;
  createdAt: string;
}

export type ConsentType =
  | 'ai_nutrition_processing'
  | 'ai_lab_processing'
  | 'product_analytics'
  | 'terms_privacy_v1';

export interface StoredConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentType;
  granted: boolean;
  policyVersion: string;
  createdAt: string;
}

export interface StoredFoodLog {
  id: string;
  userId: string;
  loggedDate: string;
  day: string;
  slot: 'breakfast' | 'lunch' | 'snack' | 'dinner';
  mealId: string | null;
  mealName: string;
  servings: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: 'manual' | 'plan' | 'voice' | 'photo';
  provenance: 'VERIFIED_CATALOG' | 'USER_CUSTOM' | 'AI_ESTIMATE';
  createdAt: string;
}

export interface StoredNotification {
  id: string;
  userId: string;
  kind: 'wellness' | 'prep' | 'trial' | 'system';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface StoredSubscription {
  userId: string;
  tier: SubscriptionTier;
  status: 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED';
  provider: 'NONE' | 'STRIPE' | 'APPLE_IAP' | 'GOOGLE_PLAY' | 'REVENUECAT';
  currencyCode: string;
  aiPlansUsed: number;
  aiVoiceUsed: number;
  aiLabUsed: number;
  updatedAt: string;
}

export interface StoredAuditLog {
  id: string;
  userId: string | null;
  action: string;
  detail: string;
  createdAt: string;
}

export interface StoredNotificationPreferences {
  hydrationNudges: boolean;
  prepReminders: boolean;
  mealLogWindow: boolean;
  quietHoursEnabled: boolean;
  reminderHour: number;
}

export interface UserWorkspaceSnapshot {
  profile: Record<string, unknown> | null;
  plan: Record<string, unknown> | null;
  groceries: Record<string, unknown> | null;
  notificationPreferences?: StoredNotificationPreferences;
  labHistory: unknown[];
  customFoods: unknown[];
  customMeals: unknown[];
  affiliateConfig: Record<string, unknown> | null;
  textSize: 'standard' | 'large';
}

export interface StoredBillingRecord {
  id: string;
  userId: string;
  provider: StoredSubscription['provider'];
  eventType: string;
  tier: SubscriptionTier;
  amountLabel: string;
  status: 'paid' | 'trialing' | 'past_due' | 'refunded' | 'canceled';
  createdAt: string;
}

export interface StoredAnalyticsEvent {
  id: string;
  userId: string | null;
  event: string;
  countryCode: string;
  tier: SubscriptionTier;
  createdAt: string;
}

export interface DatabaseSnapshot {
  users: Record<string, StoredUser>;
  usersByEmail: Record<string, string>;
  sessions: Record<string, StoredSession>;
  otps: Record<string, StoredOtpChallenge>;
  workspaces: Record<string, UserWorkspaceSnapshot>;
  foodLogs: Record<string, StoredFoodLog[]>;
  consents: Record<string, StoredConsentRecord[]>;
  notifications: Record<string, StoredNotification[]>;
  subscriptions: Record<string, StoredSubscription>;
  billingHistory: Record<string, StoredBillingRecord[]>;
  processedWebhookEvents: string[];
  analyticsEvents: StoredAnalyticsEvent[];
  auditLogs: StoredAuditLog[];
}

export type StoreMode = 'memory' | 'file';

export interface StoreOptions {
  mode?: StoreMode;
  filePath?: string;
}

function emptyDb(): DatabaseSnapshot {
  return {
    users: {},
    usersByEmail: {},
    sessions: {},
    otps: {},
    workspaces: {},
    foodLogs: {},
    consents: {},
    notifications: {},
    subscriptions: {},
    billingHistory: {},
    processedWebhookEvents: [],
    analyticsEvents: [],
    auditLogs: [],
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class V1Store {
  readonly mode: StoreMode;
  private readonly filePath: string | null;
  private db: DatabaseSnapshot;

  constructor(options: StoreOptions = {}) {
    this.mode = options.mode ?? 'file';
    this.filePath =
      this.mode === 'file'
        ? options.filePath ?? path.resolve(process.cwd(), '.data', 'hydraprep-v1.json')
        : null;
    this.db = this.load();
  }

  private load(): DatabaseSnapshot {
    if (!this.filePath) return emptyDb();
    try {
      if (!fs.existsSync(this.filePath)) return emptyDb();
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSnapshot>;
      return {
        ...emptyDb(),
        ...parsed,
      };
    } catch {
      return emptyDb();
    }
  }

  private persist(): void {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  private ensureWorkspace(userId: string): UserWorkspaceSnapshot {
    if (!this.db.workspaces[userId]) {
      this.db.workspaces[userId] = {
        profile: null,
        plan: null,
        groceries: null,
        labHistory: [],
        customFoods: [],
        customMeals: [],
        affiliateConfig: null,
        textSize: 'standard',
      };
    }
    return this.db.workspaces[userId];
  }

  findUserByEmail(email: string): StoredUser | null {
    const normalized = email.trim().toLowerCase();
    const id = this.db.usersByEmail[normalized];
    if (!id) return null;
    return this.db.users[id] ? clone(this.db.users[id]) : null;
  }

  findUserById(userId: string): StoredUser | null {
    const user = this.db.users[userId];
    return user ? clone(user) : null;
  }

  createUser(input: {
    id: string;
    email: string;
    displayName: string;
    passwordHash: string | null;
    role?: StoredUser['role'];
  }): StoredUser {
    const normalized = input.email.trim().toLowerCase();
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: input.id,
      email: normalized,
      displayName: input.displayName.trim() || normalized.split('@')[0] || 'Member',
      passwordHash: input.passwordHash,
      role: input.role ?? 'USER',
      createdAt: now,
      updatedAt: now,
    };
    this.db.users[user.id] = user;
    this.db.usersByEmail[normalized] = user.id;
    this.ensureWorkspace(user.id);
    this.db.subscriptions[user.id] = {
      userId: user.id,
      tier: 'free',
      status: 'ACTIVE',
      provider: 'NONE',
      currencyCode: 'INR',
      aiPlansUsed: 0,
      aiVoiceUsed: 0,
      aiLabUsed: 0,
      updatedAt: now,
    };
    this.db.notifications[user.id] = [
      {
        id: `notif_${user.id}_welcome`,
        userId: user.id,
        kind: 'wellness',
        title: 'Welcome to HydraPrep 2.0',
        body: 'Your nutrition workspace and consent preferences are now protected and portable across devices.',
        read: false,
        createdAt: now,
      },
    ];
    this.persist();
    return clone(user);
  }

  createOtpChallenge(challenge: StoredOtpChallenge): StoredOtpChallenge {
    this.db.otps[challenge.id] = clone(challenge);
    this.persist();
    return clone(challenge);
  }

  findLatestOtpForEmail(email: string): StoredOtpChallenge | null {
    const normalized = email.trim().toLowerCase();
    const matches = Object.values(this.db.otps)
      .filter((entry) => entry.email === normalized && !entry.consumedAt)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return matches[0] ? clone(matches[0]) : null;
  }

  updateOtpChallenge(id: string, patch: Partial<StoredOtpChallenge>): void {
    const existing = this.db.otps[id];
    if (!existing) return;
    this.db.otps[id] = { ...existing, ...patch };
    this.persist();
  }

  createSession(session: StoredSession): StoredSession {
    this.db.sessions[session.id] = clone(session);
    this.persist();
    return clone(session);
  }

  findSessionById(id: string): StoredSession | null {
    return this.db.sessions[id] ? clone(this.db.sessions[id]) : null;
  }

  findSessionByRefreshHash(hash: string): StoredSession | null {
    const found = Object.values(this.db.sessions).find((s) => s.refreshTokenHash === hash);
    return found ? clone(found) : null;
  }

  rotateSessionRefreshHash(sessionId: string, nextHash: string, nextExpiry: string): void {
    const session = this.db.sessions[sessionId];
    if (!session) return;
    session.refreshTokenHash = nextHash;
    session.expiresAt = nextExpiry;
    this.persist();
  }

  revokeSession(sessionId: string): void {
    const session = this.db.sessions[sessionId];
    if (!session) return;
    session.revokedAt = new Date().toISOString();
    this.persist();
  }

  revokeAllUserSessions(userId: string): void {
    const now = new Date().toISOString();
    for (const session of Object.values(this.db.sessions)) {
      if (session.userId === userId && !session.revokedAt) {
        session.revokedAt = now;
      }
    }
    this.persist();
  }

  getWorkspace(userId: string): UserWorkspaceSnapshot {
    return clone(this.ensureWorkspace(userId));
  }

  updateWorkspace(userId: string, patch: Partial<UserWorkspaceSnapshot>): UserWorkspaceSnapshot {
    const current = this.ensureWorkspace(userId);
    const updated: UserWorkspaceSnapshot = {
      ...current,
      ...patch,
    };
    this.db.workspaces[userId] = updated;
    this.persist();
    return clone(updated);
  }

  getFoodLogs(userId: string): StoredFoodLog[] {
    return clone(this.db.foodLogs[userId] ?? []);
  }

  addFoodLog(userId: string, log: StoredFoodLog): StoredFoodLog {
    const list = this.db.foodLogs[userId] ?? [];
    list.unshift(clone(log));
    this.db.foodLogs[userId] = list.slice(0, 500);
    this.persist();
    return clone(log);
  }

  deleteFoodLog(userId: string, logId: string): boolean {
    const list = this.db.foodLogs[userId] ?? [];
    const next = list.filter((entry) => entry.id !== logId);
    if (next.length === list.length) return false;
    this.db.foodLogs[userId] = next;
    this.persist();
    return true;
  }

  getConsents(userId: string): StoredConsentRecord[] {
    return clone(this.db.consents[userId] ?? []);
  }

  getLatestConsentMap(userId: string): Record<ConsentType, boolean> {
    const list = this.db.consents[userId] ?? [];
    const map: Record<ConsentType, boolean> = {
      ai_nutrition_processing: false,
      ai_lab_processing: false,
      product_analytics: false,
      terms_privacy_v1: false,
    };
    for (const item of list) {
      map[item.consentType] = item.granted;
    }
    return map;
  }

  recordConsent(userId: string, record: StoredConsentRecord): StoredConsentRecord {
    const list = this.db.consents[userId] ?? [];
    list.push(clone(record));
    this.db.consents[userId] = list;
    this.persist();
    return clone(record);
  }

  getNotifications(userId: string): StoredNotification[] {
    return clone(this.db.notifications[userId] ?? []);
  }

  markNotificationRead(userId: string, notificationId: string): StoredNotification | null {
    const list = this.db.notifications[userId] ?? [];
    const target = list.find((n) => n.id === notificationId);
    if (!target) return null;
    target.read = true;
    this.persist();
    return clone(target);
  }

  markAllNotificationsRead(userId: string): number {
    const list = this.db.notifications[userId] ?? [];
    let count = 0;
    for (const item of list) {
      if (!item.read) {
        item.read = true;
        count += 1;
      }
    }
    if (count > 0) this.persist();
    return count;
  }

  getSubscription(userId: string): {
    subscription: StoredSubscription;
    entitlements: TierEntitlements;
  } {
    const existing = this.db.subscriptions[userId] ?? {
      userId,
      tier: 'free' as SubscriptionTier,
      status: 'ACTIVE' as const,
      provider: 'NONE' as const,
      currencyCode: 'INR',
      aiPlansUsed: 0,
      aiVoiceUsed: 0,
      aiLabUsed: 0,
      updatedAt: new Date().toISOString(),
    };
    return {
      subscription: clone(existing),
      entitlements: ENTITLEMENT_MATRIX[existing.tier],
    };
  }

  updateSubscriptionTier(userId: string, tier: SubscriptionTier, currencyCode?: string): StoredSubscription {
    const current = this.getSubscription(userId).subscription;
    const next: StoredSubscription = {
      ...current,
      tier,
      currencyCode: currencyCode ?? current.currencyCode,
      updatedAt: new Date().toISOString(),
    };
    this.db.subscriptions[userId] = next;
    this.persist();
    return clone(next);
  }

  incrementAiUsage(
    userId: string,
    kind: 'plan' | 'voice' | 'photo' | 'lab'
  ): StoredSubscription {
    const current = this.getSubscription(userId).subscription;
    const next: StoredSubscription = {
      ...current,
      aiPlansUsed: current.aiPlansUsed + (kind === 'plan' ? 1 : 0),
      aiVoiceUsed: current.aiVoiceUsed + (kind === 'voice' || kind === 'photo' ? 1 : 0),
      aiLabUsed: current.aiLabUsed + (kind === 'lab' ? 1 : 0),
      updatedAt: new Date().toISOString(),
    };
    this.db.subscriptions[userId] = next;
    this.persist();
    return clone(next);
  }

  updateSubscriptionState(
    userId: string,
    patch: Partial<Omit<StoredSubscription, 'userId'>>
  ): StoredSubscription {
    const current = this.getSubscription(userId).subscription;
    const next: StoredSubscription = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.db.subscriptions[userId] = next;
    this.persist();
    return clone(next);
  }

  hasProcessedWebhook(eventId: string): boolean {
    return this.db.processedWebhookEvents.includes(eventId);
  }

  markWebhookProcessed(eventId: string): void {
    if (!this.db.processedWebhookEvents.includes(eventId)) {
      this.db.processedWebhookEvents.push(eventId);
      if (this.db.processedWebhookEvents.length > 2000) {
        this.db.processedWebhookEvents = this.db.processedWebhookEvents.slice(-2000);
      }
      this.persist();
    }
  }

  addBillingRecord(record: StoredBillingRecord): void {
    const list = this.db.billingHistory[record.userId] ?? [];
    list.unshift(clone(record));
    this.db.billingHistory[record.userId] = list.slice(0, 100);
    this.persist();
  }

  getBillingHistory(userId: string): StoredBillingRecord[] {
    return clone(this.db.billingHistory[userId] ?? []);
  }

  addAnalyticsEvent(event: StoredAnalyticsEvent): void {
    this.db.analyticsEvents.push(clone(event));
    if (this.db.analyticsEvents.length > 5000) {
      this.db.analyticsEvents = this.db.analyticsEvents.slice(-5000);
    }
    this.persist();
  }

  getBusinessMetricsSummary() {
    const users = Object.values(this.db.users);
    const subs = Object.values(this.db.subscriptions);
    const paidSubs = subs.filter((s) => s.tier !== 'free' && s.status !== 'CANCELED');
    const totalAiCalls = subs.reduce(
      (sum, s) => sum + s.aiPlansUsed + s.aiVoiceUsed + s.aiLabUsed,
      0
    );
    const totalLogs = Object.values(this.db.foodLogs).reduce((sum, l) => sum + l.length, 0);
    const tierMonthlyUsd: Record<SubscriptionTier, number> = {
      free: 0,
      premium: 9.99,
      pro: 19.99,
      family: 29.99,
    };
    const mrrUsd = Math.round(
      paidSubs.reduce((sum, s) => sum + tierMonthlyUsd[s.tier], 0) * 100
    ) / 100;
    const estAiCostUsd = Math.round(totalAiCalls * 0.008 * 1000) / 1000;

    return {
      totalUsers: users.length,
      paidSubscribers: paidSubs.length,
      conversionPct: users.length > 0 ? Math.round((paidSubs.length / users.length) * 1000) / 10 : 0,
      mrrUsd,
      totalFoodLogs: totalLogs,
      totalAiCalls,
      estimatedAiCostUsd: estAiCostUsd,
      avgAiCostPerUserUsd:
        users.length > 0 ? Math.round((estAiCostUsd / users.length) * 1000) / 1000 : 0,
      funnelEventsCount: this.db.analyticsEvents.length,
    };
  }

  appendAuditLog(userId: string | null, action: string, detail: string): void {
    this.db.auditLogs.push({
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      action,
      detail,
      createdAt: new Date().toISOString(),
    });
    if (this.db.auditLogs.length > 2000) {
      this.db.auditLogs = this.db.auditLogs.slice(-2000);
    }
    this.persist();
  }

  exportUserArchive(userId: string): Record<string, unknown> | null {
    const user = this.findUserById(userId);
    if (!user) return null;
    const { passwordHash: _redacted, ...safeUser } = user;
    return {
      schemaVersion: 'hydraprep-export-v2',
      exportedAt: new Date().toISOString(),
      user: safeUser,
      workspace: this.getWorkspace(userId),
      foodLogs: this.getFoodLogs(userId),
      consents: this.getConsents(userId),
      notifications: this.getNotifications(userId),
      subscription: this.getSubscription(userId),
    };
  }

  deleteUserCompletely(userId: string): boolean {
    const user = this.db.users[userId];
    if (!user) return false;
    delete this.db.usersByEmail[user.email];
    delete this.db.users[userId];
    delete this.db.workspaces[userId];
    delete this.db.foodLogs[userId];
    delete this.db.consents[userId];
    delete this.db.notifications[userId];
    delete this.db.subscriptions[userId];
    delete this.db.billingHistory[userId];
    for (const [sid, session] of Object.entries(this.db.sessions)) {
      if (session.userId === userId) {
        delete this.db.sessions[sid];
      }
    }
    for (const [oid, otp] of Object.entries(this.db.otps)) {
      if (otp.email === user.email) {
        delete this.db.otps[oid];
      }
    }
    this.db.auditLogs.push({
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId: null,
      action: 'ACCOUNT_HARD_DELETED',
      detail: `Hard-deleted user record ${userId}`,
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return true;
  }
}
