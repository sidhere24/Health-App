import type { SubscriptionTier } from '../../../../packages/domain/src/index.ts';
import type { QueuedLogMutation } from '../storage/offlineQueue.ts';

export class MobileApiClient {
  constructor(
    private readonly baseUrl: string,
    private getToken: () => Promise<string | null>
  ) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.getToken();
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (token) headers.authorization = `Bearer ${token}`;

    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    const data = (await res.json()) as { ok?: boolean; data?: T; error?: { message?: string } };
    if (!res.ok || data.ok === false) {
      throw new Error(data.error?.message ?? `Request failed (${res.status})`);
    }
    return (data.data ?? data) as T;
  }

  requestOtp(email: string) {
    return this.request<{ sent: boolean; devOtpPreview?: string }>('/api/v1/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  verifyOtp(email: string, code: string) {
    return this.request<{
      user: { id: string; email: string; displayName: string };
      accessToken: string;
      refreshToken: string;
    }>('/api/v1/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
  }

  postFoodLog(payload: QueuedLogMutation['payload']) {
    return this.request<{ log: { id: string } }>('/api/v1/logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getSubscription() {
    return this.request<{ subscription: { tier: SubscriptionTier } }>('/api/v1/subscription');
  }

  restorePurchases() {
    return this.request<{ restored: boolean; tier: SubscriptionTier }>('/api/v1/billing/restore', {
      method: 'POST',
      body: JSON.stringify({ platform: 'mobile' }),
    });
  }
}
