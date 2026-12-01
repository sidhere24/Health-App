import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../app.ts';

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const { app } = createApp({ storeMode: 'memory' });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

function signStripeTestBody(body: unknown, secret = 'whsec_test_local'): string {
  const ts = Math.floor(Date.now() / 1000);
  const raw = JSON.stringify(body);
  const v1 = crypto.createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex');
  return `t=${ts},v1=${v1}`;
}

test('Billing webhooks enforce signatures, handle idempotent replay, failures, refunds & analytics privacy', async () => {
  await withServer(async (baseUrl) => {
    // Register user
    const reg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'billing@hydraprep.test', password: 'Password#2026' }),
    });
    const regData = await reg.json();
    const userId = regData.data.user.id as string;
    const token = regData.data.accessToken as string;

    // Invalid promo rejected
    const badPromo = await fetch(`${baseUrl}/api/v1/billing/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ tier: 'premium', currencyCode: 'INR', promoCode: 'FAKECODE' }),
    });
    assert.equal(badPromo.status, 400);

    // Valid checkout with HYDRAPREP30
    const goodCheckout = await fetch(`${baseUrl}/api/v1/billing/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        tier: 'premium',
        currencyCode: 'INR',
        promoCode: 'HYDRAPREP30',
        paymentMethod: 'upi',
      }),
    });
    assert.equal(goodCheckout.status, 200);
    const checkoutJson = await goodCheckout.json();
    assert.equal(checkoutJson.data.subscription.tier, 'premium');
    assert.equal(checkoutJson.data.appliedPromo.discountPct, 30);

    // Invalid Stripe webhook signature blocked
    const invalidHook = await fetch(`${baseUrl}/api/v1/billing/webhook/stripe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=deadbeef' },
      body: JSON.stringify({ id: 'evt_bad', type: 'invoice.paid', data: { userId, tier: 'pro' } }),
    });
    assert.equal(invalidHook.status, 401);

    // Valid Stripe upgrade to pro + replay check
    const upgradeBody = { id: 'evt_pro_1', type: 'invoice.paid', data: { userId, tier: 'pro', currencyCode: 'USD' } };
    const sig = signStripeTestBody(upgradeBody);
    const hook1 = await fetch(`${baseUrl}/api/v1/billing/webhook/stripe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': sig },
      body: JSON.stringify(upgradeBody),
    });
    assert.equal(hook1.status, 200);
    const h1Json = await hook1.json();
    assert.equal(h1Json.data.duplicate, false);
    assert.equal(h1Json.data.subscription.tier, 'pro');

    const hookReplay = await fetch(`${baseUrl}/api/v1/billing/webhook/stripe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': sig },
      body: JSON.stringify(upgradeBody),
    });
    const replayJson = await hookReplay.json();
    assert.equal(replayJson.data.duplicate, true);

    // Mobile RevenueCat billing issue -> PAST_DUE, then refund -> free
    const mobileIssue = await fetch(`${baseUrl}/api/v1/billing/webhook/mobile`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer rc_test_local' },
      body: JSON.stringify({ id: 'rc_1', type: 'BILLING_ISSUE', app_user_id: userId }),
    });
    assert.equal((await mobileIssue.json()).data.subscription.status, 'PAST_DUE');

    const mobileRefund = await fetch(`${baseUrl}/api/v1/billing/webhook/mobile`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer rc_test_local' },
      body: JSON.stringify({ id: 'rc_2', type: 'EXPIRATION', app_user_id: userId }),
    });
    assert.equal((await mobileRefund.json()).data.subscription.tier, 'free');

    // Privacy analytics guard rejects PII/health keys, allows safe funnel events
    const badAnalytics = await fetch(`${baseUrl}/api/v1/analytics/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        event: 'first_meal_logged',
        properties: { userEmail: 'leak@test.com', labResult: 'Vitamin D' },
      }),
    });
    assert.equal(badAnalytics.status, 400);

    const goodAnalytics = await fetch(`${baseUrl}/api/v1/analytics/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        event: 'subscription_activated',
        countryCode: 'IN',
        properties: { surface: 'web' },
      }),
    });
    assert.equal(goodAnalytics.status, 202);

    // Business KPI summary returns metrics cleanly
    const summaryRes = await fetch(`${baseUrl}/api/v1/analytics/summary`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(summaryRes.status, 200);
    const summaryJson = await summaryRes.json();
    assert.equal(summaryJson.data.totalUsers, 1);
    assert.equal(summaryJson.data.funnelEventsCount, 1);
  });
});
