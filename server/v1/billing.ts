import crypto from 'node:crypto';
import type { SubscriptionTier } from '../../packages/domain/src/index.ts';
import type { StoredSubscription, V1Store } from './store.ts';

export interface PromoCodeSpec {
  code: string;
  discountPct: number;
  trialDays: number;
  description: string;
}

export const PROMO_CODES: Record<string, PromoCodeSpec> = {
  HYDRAPREP30: {
    code: 'HYDRAPREP30',
    discountPct: 30,
    trialDays: 7,
    description: '30% off first billing cycle + 7-day trial',
  },
  WELLNESS20: {
    code: 'WELLNESS20',
    discountPct: 20,
    trialDays: 0,
    description: '20% off first billing cycle',
  },
  FOUNDER14: {
    code: 'FOUNDER14',
    discountPct: 0,
    trialDays: 14,
    description: '14-day complimentary trial',
  },
};

export function evaluatePromoCode(code: string | undefined): PromoCodeSpec | null {
  if (!code) return null;
  return PROMO_CODES[code.trim().toUpperCase()] ?? null;
}

/**
 * Verifies Stripe webhook `Stripe-Signature` header (`t=timestamp,v1=hex`) using HMAC-SHA256.
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = Object.fromEntries(
    signatureHeader
      .split(',')
      .map((kv) => kv.split('='))
      .filter((pair) => pair.length === 2)
  );
  const timestamp = parts.t;
  const sigHex = parts.v1;
  if (!timestamp || !sigHex) return false;

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const sigBuf = Buffer.from(sigHex, 'hex');
  const expBuf = Buffer.from(expectedHex, 'hex');
  if (sigBuf.length === 0 || sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export const ALLOWED_ANALYTICS_EVENTS = new Set([
  'registration',
  'onboarding_completed',
  'first_meal_logged',
  'ai_plan_generated',
  'voice_log_used',
  'photo_log_used',
  'upgrade_viewed',
  'checkout_started',
  'subscription_activated',
]);

const SENSITIVE_KEY_PATTERN = /email|phone|lab|biomarker|report|password|token|weight|age|health/i;

export function hasDisallowedAnalyticsKeys(props: Record<string, unknown> | undefined): boolean {
  if (!props) return false;
  return Object.keys(props).some((k) => SENSITIVE_KEY_PATTERN.test(k));
}

export function applyBillingTransition(
  store: V1Store,
  input: {
    eventId: string;
    userId: string;
    provider: StoredSubscription['provider'];
    eventType:
      | 'checkout.completed'
      | 'invoice.paid'
      | 'invoice.payment_failed'
      | 'customer.subscription.deleted'
      | 'charge.refunded'
      | 'mobile.purchase'
      | 'mobile.renewal'
      | 'mobile.billing_issue'
      | 'mobile.cancellation'
      | 'mobile.refund';
    tier?: SubscriptionTier;
    currencyCode?: string;
    amountLabel?: string;
  }
): { duplicate: boolean; subscription: StoredSubscription } {
  if (store.hasProcessedWebhook(input.eventId)) {
    return { duplicate: true, subscription: store.getSubscription(input.userId).subscription };
  }

  let nextTier = input.tier ?? store.getSubscription(input.userId).subscription.tier;
  let nextStatus: StoredSubscription['status'] = 'ACTIVE';
  let billStatus: 'paid' | 'trialing' | 'past_due' | 'refunded' | 'canceled' = 'paid';

  if (input.eventType === 'invoice.payment_failed' || input.eventType === 'mobile.billing_issue') {
    nextStatus = 'PAST_DUE';
    billStatus = 'past_due';
  } else if (
    input.eventType === 'customer.subscription.deleted' ||
    input.eventType === 'mobile.cancellation'
  ) {
    nextTier = 'free';
    nextStatus = 'CANCELED';
    billStatus = 'canceled';
  } else if (input.eventType === 'charge.refunded' || input.eventType === 'mobile.refund') {
    nextTier = 'free';
    nextStatus = 'CANCELED';
    billStatus = 'refunded';
  }

  const updated = store.updateSubscriptionState(input.userId, {
    tier: nextTier,
    status: nextStatus,
    provider: input.provider,
    ...(input.currencyCode ? { currencyCode: input.currencyCode } : {}),
  });

  store.addBillingRecord({
    id: `bill_${crypto.randomUUID()}`,
    userId: input.userId,
    provider: input.provider,
    eventType: input.eventType,
    tier: nextTier,
    amountLabel: input.amountLabel ?? (nextTier === 'free' ? '0' : 'Subscription cycle'),
    status: billStatus,
    createdAt: new Date().toISOString(),
  });

  store.markWebhookProcessed(input.eventId);
  store.appendAuditLog(
    input.userId,
    'BILLING_WEBHOOK_APPLIED',
    `${input.provider}:${input.eventType}->${nextTier}(${nextStatus})`
  );

  return { duplicate: false, subscription: updated };
}
