import { useState } from 'react';
import { Cloud, Eye, EyeOff, Loader2, Lock, Luggage, Mail, ShieldCheck, User } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { CURRENCIES } from '../../lib/currencies';
import type { CurrencyCode } from '../../types';

export function AuthScreen() {
  const {
    isSupabaseReady,
    signInWithSupabase,
    signUpWithSupabase,
    signInWithGoogle,
    sendPasswordReset,
    startLocalAccount,
  } = useTripSpend();

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleClick = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (isSupabaseReady) {
        if (mode === 'forgot') {
          await sendPasswordReset(cleanEmail);
          setNotice('Password reset link sent. Check your inbox.');
        } else if (mode === 'signup') {
          if (!name.trim()) {
            setError('Enter your full name.');
            setSubmitting(false);
            return;
          }
          if (password.length < 6) {
            setError('Password must be at least 6 characters.');
            setSubmitting(false);
            return;
          }
          await signUpWithSupabase(name.trim(), cleanEmail, password, currency);
          setNotice('Account created! If email confirmation is enabled, verify your inbox to continue.');
        } else {
          if (!password) {
            setError('Enter your password.');
            setSubmitting(false);
            return;
          }
          await signInWithSupabase(cleanEmail, password);
        }
      } else {
        // Production zero-demo local workspace creation (no fake trips/expenses)
        if (mode === 'signup' && !name.trim()) {
          setError('Enter your full name to create your account.');
          setSubmitting(false);
          return;
        }
        startLocalAccount({
          name: name.trim() || cleanEmail.split('@')[0],
          email: cleanEmail,
          defaultCurrency: currency,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--ts-bg)] text-[var(--ts-text)] flex flex-col lg:flex-row">
      {/* Left Brand Panel (compact on mobile so the Sign-In card sits right above the fold!) */}
      <div
        className="hero-emerald-card lg:w-[46%] px-6 pb-8 sm:px-10 sm:pb-10 lg:p-12 flex flex-col justify-between text-white lg:min-h-[100dvh]"
        style={{ paddingTop: 'calc(1.75rem + env(safe-area-inset-top))' }}
      >
        <div className="hero-bokeh w-24 h-24 right-[10%] top-[14%]" />
        <div className="hero-bokeh-soft w-44 h-44 -right-12 -bottom-12" />
        <div className="hero-bokeh w-12 h-12 left-[18%] bottom-[26%] hidden sm:block" />
        <div className="hero-bokeh-soft w-24 h-24 left-[55%] bottom-[12%] hidden sm:block" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shadow-lg">
            <Luggage className="w-5 h-5 sm:w-6 sm:h-6 text-white" strokeWidth={2.3} />
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-extrabold tracking-tight leading-none">
              TripSpend
            </p>
            <p className="text-[11px] sm:text-xs text-white/85 font-semibold mt-0.5">
              Group Travel Expense Tracker
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-4 lg:my-0 max-w-md">
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight">
            Split every trip cleanly. Settle with zero confusion.
          </h1>
          <p className="hidden sm:block text-sm sm:text-base text-white/90 mt-3 leading-relaxed">
            Create trips, invite friends via link, split bills equally or by custom shares, attach
            receipts, and calculate the fewest possible repayments automatically.
          </p>
        </div>

        <div className="relative z-10 hidden sm:flex flex-wrap items-center gap-3 text-xs font-semibold text-white/90 mt-6 lg:mt-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/15 backdrop-blur-sm">
            <ShieldCheck className="w-4 h-4" /> Row Level Security
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/15 backdrop-blur-sm">
            <Cloud className="w-4 h-4" /> Real-time Sync Ready
          </span>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <main
        className="flex-1 flex items-start lg:items-center justify-center p-4 sm:p-8 lg:p-10 -mt-4 lg:mt-0 relative z-20"
        style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
      >
        <div className="w-full max-w-md bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-[28px] p-5 sm:p-8 shadow-[var(--ts-shadow-card)]">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">
                {mode === 'login'
                  ? 'Sign in'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Reset password'}
              </h2>
              <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
                {isSupabaseReady
                  ? 'Connected to Supabase Cloud Auth & Postgres.'
                  : 'Create your clean workspace on this device (connect Supabase anytime for multi-device sync).'}
              </p>
            </div>
          </div>

          {!isSupabaseReady && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-300 text-[11px] font-medium leading-relaxed">
              <strong>Cloud sync pending env vars:</strong> Add{' '}
              <code className="px-1 py-0.5 rounded bg-black/25">VITE_SUPABASE_URL</code> and{' '}
              <code className="px-1 py-0.5 rounded bg-black/25">VITE_SUPABASE_ANON_KEY</code> in
              Vercel Environment Variables to enable live multi-user auth, Postgres & Storage.
            </div>
          )}

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs font-semibold">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {mode === 'signup' && (
              <div>
                <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--ts-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    required
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--ts-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
                />
              </div>
            </div>

            {mode !== 'forgot' && isSupabaseReady && (
              <div>
                <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--ts-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                    className="w-full pl-10 pr-12 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-[var(--ts-text-muted)] hover:text-[var(--ts-text)] cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
                  Default Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code} {c.symbol})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 w-full py-3 rounded-2xl bg-gradient-to-r from-[#2DB668] to-[#4BD387] hover:brightness-105 disabled:opacity-60 text-white text-sm font-bold shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login'
                ? isSupabaseReady
                  ? 'Sign In'
                  : 'Enter Workspace'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Send Reset Link'}
            </button>
          </form>

          {isSupabaseReady && mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-3 my-4 text-[11px] font-semibold text-[var(--ts-text-muted)]">
                <span className="h-px flex-1 bg-[var(--ts-border)]" />
                <span>or</span>
                <span className="h-px flex-1 bg-[var(--ts-border)]" />
              </div>

              <button
                type="button"
                disabled={googleLoading || submitting}
                onClick={() => void handleGoogleClick()}
                className="w-full py-2.5 rounded-2xl bg-white hover:bg-slate-100 disabled:opacity-70 text-slate-900 text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {googleLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    Redirecting to Google…
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.2-.9 2.3-2 3l3.2 2.5c1.9-1.7 3-4.3 3-7.3 0-.7-.1-1.4-.2-2.1H12z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.9v2.6C4.6 19.8 8 22 12 22z"
                      />
                      <path
                        fill="#4A90E2"
                        d="M6.2 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.6H2.9C2.3 9 2 10.5 2 12s.3 3 .9 4.4l3.3-2.6z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8C16.9 2.9 14.7 2 12 2 8 2 4.6 4.2 2.9 7.6l3.3 2.6c.8-2.5 3.1-4.3 5.8-4.3z"
                      />
                    </svg>
                    Continue with Google
                  </>
                )}
              </button>
            </>
          )}

          <div className="mt-5 flex items-center justify-between text-xs font-semibold">
            {mode === 'login' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode('signup');
                  }}
                  className="text-[#44C47D] hover:underline py-1.5 cursor-pointer"
                >
                  Create new account
                </button>
                {isSupabaseReady && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setMode('forgot');
                    }}
                    className="text-[var(--ts-text-muted)] hover:text-[var(--ts-text)] py-1.5 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setMode('login');
                }}
                className="text-[#44C47D] hover:underline py-1.5 cursor-pointer"
              >
                ← Back to sign in
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
