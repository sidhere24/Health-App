import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../app.ts';
import { validateBase64UploadMagicBytes } from './security.ts';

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

test('validateBase64UploadMagicBytes blocks spoofed executable/SVG disguised as PNG or PDF', () => {
  const svgScriptB64 = Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');
  const spoofedPng = validateBase64UploadMagicBytes('image/png', svgScriptB64);
  assert.equal(spoofedPng.ok, false);

  const realPngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString('base64');
  const validPng = validateBase64UploadMagicBytes('image/png', realPngHeader);
  assert.equal(validPng.ok, true);

  const realPdfHeader = Buffer.from('%PDF-1.7\n1 0 obj').toString('base64');
  const validPdf = validateBase64UploadMagicBytes('application/pdf', realPdfHeader);
  assert.equal(validPdf.ok, true);
});

test('Security headers and upload/OTP protections hold across HTTP requests', async () => {
  await withServer(async (baseUrl) => {
    const health = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(health.headers.get('x-powered-by'), null);
    assert.ok(health.headers.get('content-security-policy')?.includes("default-src 'self'"));

    // Spoofed upload claiming image/png rejected cleanly with 400
    const spoofedLab = await fetch(`${baseUrl}/api/ai/lab-insights`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'analyze_results',
        profile: {
          sex: 'neutral',
          age: 30,
          weightKg: 70,
          heightCm: 170,
          diet: 'non-veg',
          goal: 'recomp',
          locationLabel: 'Hyderabad',
          excludedAllergens: [],
        },
        fileAttachment: {
          fileName: 'evil.png',
          mimeType: 'image/png',
          dataBase64: Buffer.from('MZ\x90\x00PE_EXE_PAYLOAD').toString('base64'),
        },
      }),
    });
    assert.equal(spoofedLab.status, 400);

    // OTP locks after 5 wrong guesses
    await fetch(`${baseUrl}/api/v1/auth/request-otp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'locktest@hydraprep.test' }),
    });
    for (let i = 0; i < 5; i++) {
      const attempt = await fetch(`${baseUrl}/api/v1/auth/verify-otp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'locktest@hydraprep.test', code: '000000' }),
      });
      assert.equal(attempt.status, 401);
    }
    const locked = await fetch(`${baseUrl}/api/v1/auth/verify-otp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'locktest@hydraprep.test', code: '000000' }),
    });
    assert.equal(locked.status, 429);
  });
});
