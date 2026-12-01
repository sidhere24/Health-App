import { useCallback, useEffect, useState } from 'react';
import type { SubscriptionTier } from '../../packages/domain/src/index';
import {
  type AuthSessionState,
  loadStoredAuthSession,
  saveStoredAuthSession,
  type ServerConsentMap,
  type ServerNotification,
  type ServerSubscription,
  v1Api,
} from '../services/apiClient';

export function useAuthSync(onNotify: (message: string) => void) {
  const [auth, setAuth] = useState<AuthSessionState>(loadStoredAuthSession);
  const [consents, setConsents] = useState<ServerConsentMap | null>(null);
  const [notifications, setNotifications] = useState<ServerNotification[]>([]);
  const [subscription, setSubscription] = useState<ServerSubscription | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const refreshAccountContext = useCallback(async (token: string) => {
    try {
      const [meRes, notifRes] = await Promise.all([
        v1Api.getMe(token),
        v1Api.getNotifications(token),
      ]);
      setConsents(meRes.consents);
      setSubscription(meRes.subscription);
      setNotifications(notifRes.notifications);
    } catch {
      // Session may have expired or offline; keep graceful offline state
    }
  }, []);

  useEffect(() => {
    if (auth.accessToken) {
      void refreshAccountContext(auth.accessToken);
    }
  }, [auth.accessToken, refreshAccountContext]);

  const handleAuthenticated = useCallback(
    async (
      session: AuthSessionState,
      isNewUser: boolean,
      guestSnapshot: Record<string, unknown>
    ) => {
      saveStoredAuthSession(session);
      setAuth(session);
      if (session.accessToken) {
        try {
          await v1Api.migrateGuest(session.accessToken, guestSnapshot);
        } catch {
          // Non-fatal; user still authenticated
        }
        await refreshAccountContext(session.accessToken);
      }
      onNotify(
        isNewUser
          ? `Welcome ${session.user?.displayName ?? ''}! Your nutrition workspace is synced.`
          : `Signed in as ${session.user?.email ?? ''}. Workspace synced.`
      );
    },
    [onNotify, refreshAccountContext]
  );

  const handleSignOut = useCallback(async () => {
    try {
      await v1Api.logout(auth.refreshToken);
    } catch {
      // Clear local session regardless
    }
    const cleared = { user: null, accessToken: null, refreshToken: null };
    saveStoredAuthSession(cleared);
    setAuth(cleared);
    setConsents(null);
    setNotifications([]);
    setSubscription(null);
    onNotify('Signed out cleanly.');
  }, [auth.refreshToken, onNotify]);

  const syncConsentToCloud = useCallback(
    async (consentType: keyof ServerConsentMap, granted: boolean) => {
      if (!auth.accessToken) return;
      try {
        const res = await v1Api.updateConsent(auth.accessToken, consentType, granted);
        setConsents(res.consents);
      } catch {
        // Best-effort sync while keeping local state working offline
      }
    },
    [auth.accessToken]
  );

  const handleMarkNotificationRead = useCallback(
    async (id: string) => {
      if (!auth.accessToken) return;
      await v1Api.markNotificationRead(auth.accessToken, id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    },
    [auth.accessToken]
  );

  const handleMarkAllNotificationsRead = useCallback(async () => {
    if (!auth.accessToken) return;
    await v1Api.markAllNotificationsRead(auth.accessToken);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [auth.accessToken]);

  const handleSelectPreviewTier = useCallback(
    async (tier: SubscriptionTier, currencyCode: string, promoCode?: string) => {
      if (!auth.accessToken) return;
      try {
        const res = await v1Api.checkoutSubscription(auth.accessToken, {
          tier,
          currencyCode,
          promoCode: promoCode?.trim() || undefined,
          paymentMethod: currencyCode === 'INR' ? 'upi' : 'card',
        });
        setSubscription(res.subscription);
        onNotify(
          res.appliedPromo
            ? `Activated ${tier.toUpperCase()} (${res.appliedPromo.code}: ${res.appliedPromo.description})`
            : `Activated ${tier.toUpperCase()} plan cleanly.`
        );
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Checkout update failed.');
      }
    },
    [auth.accessToken, onNotify]
  );

  const handleCancelSubscription = useCallback(async () => {
    if (!auth.accessToken) return;
    const res = await v1Api.cancelSubscription(auth.accessToken);
    setSubscription(res.subscription);
    onNotify('Subscription canceled — reverted to Free plan cleanly.');
  }, [auth.accessToken, onNotify]);

  const handleRestorePurchases = useCallback(async () => {
    if (!auth.accessToken) return;
    const res = await v1Api.restorePurchases(auth.accessToken);
    setSubscription(res.subscription);
    onNotify(`Purchases restored cleanly (Plan: ${res.tier.toUpperCase()}).`);
  }, [auth.accessToken, onNotify]);

  const handleExportCloudArchive = useCallback(async () => {
    if (!auth.accessToken) return;
    const archive = await v1Api.exportAccount(auth.accessToken);
    const json = JSON.stringify(archive, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hydraprep-dpdp-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Downloaded full DPDP / GDPR JSON archive.');
  }, [auth.accessToken, onNotify]);

  const handleDeleteCloudAccount = useCallback(async () => {
    if (!auth.accessToken) return;
    await v1Api.deleteAccount(auth.accessToken);
    const cleared = { user: null, accessToken: null, refreshToken: null };
    saveStoredAuthSession(cleared);
    setAuth(cleared);
    setConsents(null);
    setNotifications([]);
    setSubscription(null);
    onNotify('Cloud account permanently deleted.');
  }, [auth.accessToken, onNotify]);

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  return {
    auth,
    consents,
    notifications,
    unreadNotificationsCount,
    subscription,
    authModalOpen,
    setAuthModalOpen,
    handleAuthenticated,
    handleSignOut,
    syncConsentToCloud,
    handleMarkNotificationRead,
    handleMarkAllNotificationsRead,
    handleSelectPreviewTier,
    handleCancelSubscription,
    handleRestorePurchases,
    handleExportCloudArchive,
    handleDeleteCloudAccount,
  };
}
