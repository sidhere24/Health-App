import { type FormEvent, useState } from 'react';
import { ArrowRight, CheckCircle2, Cloud, KeyRound, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { ModalShell } from '../../components/ui/ModalShell';
import { type AuthSessionState, v1Api } from '../../services/apiClient';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (session: AuthSessionState, isNewUser: boolean) => Promise<void>;
}

type AuthMode = 'otp' | 'login' | 'register';

export function AuthModal({ isOpen, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('otp');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetMessages = () => {
    setError(null);
  };

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await v1Api.requestOtp(email);
      setOtpSent(true);
      setDevPreviewCode(res.devOtpPreview ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await v1Api.verifyOtp(email, otpCode, displayName || undefined);
      await onAuthenticated(
        {
          user: res.user,
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
        },
        res.isNewUser
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordAuth = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await v1Api.register(email, password, displayName || undefined);
        await onAuthenticated(
          { user: res.user, accessToken: res.accessToken, refreshToken: res.refreshToken },
          true
        );
      } else {
        const res = await v1Api.login(email, password);
        await onAuthenticated(
          { user: res.user, accessToken: res.accessToken, refreshToken: res.refreshToken },
          false
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Sync & Protect Your Health Profile"
      subtitle="Account Authentication"
      titleId="auth-modal-title"
      icon={<Cloud className="w-4 h-4 text-[var(--hp-brand-primary)]" />}
      maxWidthClass="sm:max-w-md"
    >
      <div className="p-5 space-y-5">
        <div role="tablist" className="tabs tabs-box bg-base-300 p-1 rounded-xl">
          <button
            type="button"
            role="tab"
            onClick={() => {
              setMode('otp');
              resetMessages();
            }}
            className={`tab flex-1 min-h-[40px] rounded-lg text-xs font-medium ${
              mode === 'otp' ? 'tab-active bg-base-200 text-base-content shadow-xs' : ''
            }`}
          >
            Email Code
          </button>
          <button
            type="button"
            role="tab"
            onClick={() => {
              setMode('login');
              resetMessages();
            }}
            className={`tab flex-1 min-h-[40px] rounded-lg text-xs font-medium ${
              mode === 'login' ? 'tab-active bg-base-200 text-base-content shadow-xs' : ''
            }`}
          >
            Password
          </button>
          <button
            type="button"
            role="tab"
            onClick={() => {
              setMode('register');
              resetMessages();
            }}
            className={`tab flex-1 min-h-[40px] rounded-lg text-xs font-medium ${
              mode === 'register' ? 'tab-active bg-base-200 text-base-content shadow-xs' : ''
            }`}
          >
            Create Account
          </button>
        </div>

        <div className="alert alert-soft bg-base-300/70 border border-base-content/10 text-xs leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
          <span>
            Signing in automatically migrates your current local profile, weekly plan, grocery checklist, and consent preferences without losing any data.
          </span>
        </div>

        {error && (
          <div role="alert" className="alert alert-error alert-soft text-xs font-medium">
            <span>{error}</span>
          </div>
        )}

        {mode === 'otp' && !otpSent && (
          <form onSubmit={handleRequestOtp} className="space-y-3.5">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-base-content/80">Email address</span>
              <div className="relative">
                <Mail className="w-4 h-4 text-base-content/40 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="hp-input pl-9"
                />
              </div>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-base-content/80">
                Your name (optional, for new accounts)
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Arjun or Maya"
                className="hp-input"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary w-full min-h-[44px]"
            >
              <span>{loading ? 'Sending code...' : 'Send 6-Digit Sign-In Code'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {mode === 'otp' && otpSent && (
          <form onSubmit={handleVerifyOtp} className="space-y-3.5">
            <div className="text-xs text-base-content/75 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
              <span>Code sent for <strong>{email}</strong></span>
            </div>

            {devPreviewCode && (
              <div className="rounded-xl border border-primary/25 bg-primary/10 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  Local preview OTP: <code className="font-mono font-bold">{devPreviewCode}</code>
                </span>
                <button
                  type="button"
                  onClick={() => setOtpCode(devPreviewCode)}
                  className="btn btn-xs btn-primary"
                >
                  Auto-fill
                </button>
              </div>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-medium text-base-content/80">6-digit code</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="hp-input font-mono tracking-[0.35em] text-center text-base"
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode('');
                }}
                className="btn btn-ghost min-h-[44px] text-xs"
              >
                Change email
              </button>
              <button
                type="submit"
                disabled={loading || otpCode.length !== 6}
                className="btn btn-primary flex-1 min-h-[44px]"
              >
                <span>{loading ? 'Verifying...' : 'Verify & Sync Workspace'}</span>
              </button>
            </div>
          </form>
        )}

        {(mode === 'login' || mode === 'register') && (
          <form onSubmit={handlePasswordAuth} className="space-y-3.5">
            {mode === 'register' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-base-content/80">Full or first name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How we should greet you"
                  className="hp-input"
                />
              </label>
            )}
            <label className="block space-y-1">
              <span className="text-xs font-medium text-base-content/80">Email address</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="hp-input"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-base-content/80">
                Password {mode === 'register' ? '(min 8 characters)' : ''}
              </span>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-base-content/40 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="hp-input pl-9"
                />
              </div>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary w-full min-h-[44px]"
            >
              <span>
                {loading
                  ? 'Authenticating...'
                  : mode === 'register'
                    ? 'Create Account & Sync Data'
                    : 'Sign In & Sync Data'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </ModalShell>
  );
}
