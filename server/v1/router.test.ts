import assert from 'node:assert/strict';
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

test('API v1 full lifecycle: OTP login, token rotation, guest migration, CRUD, consent, DPDP export & hard delete', async () => {
  await withServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.data.version, '2.0.0');

    // Unauthenticated access blocked
    const unauthRes = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert.equal(unauthRes.status, 401);

    // OTP sign-up flow
    const otpReq = await fetch(`${baseUrl}/api/v1/auth/request-otp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'aria@hydraprep.test' }),
    });
    assert.equal(otpReq.status, 200);
    const otpBody = await otpReq.json();
    assert.equal(otpBody.ok, true);
    assert.match(otpBody.data.devOtpPreview, /^\d{6}$/);

    const verifyRes = await fetch(`${baseUrl}/api/v1/auth/verify-otp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'aria@hydraprep.test',
        code: otpBody.data.devOtpPreview,
        displayName: 'Aria Wellness',
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.equal(verifyBody.data.isNewUser, true);
    assert.equal(verifyBody.data.user.email, 'aria@hydraprep.test');
    const accessToken = verifyBody.data.accessToken as string;
    const refreshToken = verifyBody.data.refreshToken as string;
    assert(accessToken.length > 20);
    assert(refreshToken.length > 20);

    // Guest migration
    const migrateRes = await fetch(`${baseUrl}/api/v1/migrate-guest`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        profile: { age: 29, weightKg: 62, countryCode: 'IN' },
        aiConsentGranted: true,
        textSize: 'large',
        pantryChecked: { oats: true },
      }),
    });
    assert.equal(migrateRes.status, 200);
    const migrateJson = await migrateRes.json();
    assert.equal(migrateJson.data.migrated, true);
    assert.equal(migrateJson.data.consents.ai_nutrition_processing, true);

    // Update explicit consent
    const consentPut = await fetch(`${baseUrl}/api/v1/consent`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        consentType: 'ai_lab_processing',
        granted: true,
        policyVersion: '2026-12-01',
      }),
    });
    assert.equal(consentPut.status, 200);
    const consentJson = await consentPut.json();
    assert.equal(consentJson.data.consents.ai_lab_processing, true);

    // Add and read food log
    const logPost = await fetch(`${baseUrl}/api/v1/logs`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        day: 'Tue',
        slot: 'lunch',
        mealName: 'Ragi & Paneer Bowl',
        servings: 1,
        calories: 560,
        proteinG: 34,
        carbsG: 52,
        fatG: 20,
        source: 'voice',
        provenance: 'VERIFIED_CATALOG',
      }),
    });
    assert.equal(logPost.status, 201);
    const logCreated = await logPost.json();
    const logId = logCreated.data.log.id as string;

    const logsGet = await fetch(`${baseUrl}/api/v1/logs`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    const logsList = await logsGet.json();
    assert.equal(logsList.data.logs.length, 1);
    assert.equal(logsList.data.logs[0].id, logId);

    // Refresh token rotation + reuse detection
    const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    assert.equal(refreshRes.status, 200);
    const rotated = await refreshRes.json();
    assert.notEqual(rotated.data.refreshToken, refreshToken);

    // Reusing old refresh token must fail
    const staleRefresh = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    assert.equal(staleRefresh.status, 401);

    // Re-login with password after registration for export + hard delete test
    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'rohan@hydraprep.test',
        password: 'StrongPassword#2026',
        displayName: 'Rohan',
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    const rohanToken = regBody.data.accessToken as string;

    const exportRes = await fetch(`${baseUrl}/api/v1/account/export`, {
      headers: { authorization: `Bearer ${rohanToken}` },
    });
    assert.equal(exportRes.status, 200);
    const archive = await exportRes.json();
    assert.equal(archive.data.schemaVersion, 'hydraprep-export-v2');
    assert.equal(archive.data.user.email, 'rohan@hydraprep.test');

    // Hard delete without confirmation rejected
    const badDel = await fetch(`${baseUrl}/api/v1/account`, {
      method: 'DELETE',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${rohanToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(badDel.status, 400);

    // Hard delete with confirmation succeeds and blocks subsequent login
    const goodDel = await fetch(`${baseUrl}/api/v1/account`, {
      method: 'DELETE',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${rohanToken}`,
      },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    assert.equal(goodDel.status, 200);

    const loginAfterDel = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'rohan@hydraprep.test',
        password: 'StrongPassword#2026',
      }),
    });
    assert.equal(loginAfterDel.status, 401);
  });
});
