import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, KeyRound, Mail, User } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';

export function AuthPage() {
  const { signIn, signUp, resetPassword, enterDemoMode } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [status, setStatus] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signIn(email, password);
        navigate('/dashboard');
      } else if (mode === 'signup') {
        await signUp(email, password, displayName || email.split('@')[0]);
        setStatus({
          type: 'success',
          text: isSupabaseConfigured
            ? 'Account created! Check your inbox if email verification is enabled, or sign in now.'
            : 'Demo session created! Redirecting to dashboard...',
        });
        if (!isSupabaseConfigured) navigate('/dashboard');
      } else {
        await resetPassword(email);
        setStatus({
          type: 'success',
          text: 'Password reset link sent to your email address.',
        });
      }
    } catch (err: any) {
      setStatus({ type: 'error', text: err?.message ?? 'Authentication failed' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-10">
        <Card className="p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white mb-3">
              <Compass className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {mode === 'signin'
                ? 'Sign in to TripSplit'
                : mode === 'signup'
                ? 'Create your account'
                : 'Reset password'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Every journey. Every rupee. Fairly split.
            </p>
            {!isSupabaseConfigured && (
              <Badge variant="amber" className="mt-2">
                Supabase env not set — Interactive Demo Mode active
              </Badge>
            )}
          </div>

          {status && (
            <div
              className={`mb-4 rounded-xl p-3 text-xs ${
                status.type === 'error'
                  ? 'bg-rose-500/10 text-rose-500 border border-rose-500/25'
                  : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/25'
              }`}
            >
              {status.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Display Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    required
                    className="pl-9"
                    placeholder="Aman Sharma"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  required
                  type="email"
                  className="pl-9"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    required
                    minLength={6}
                    type="password"
                    className="pl-9"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading
                ? 'Please wait...'
                : mode === 'signin'
                ? 'Sign In'
                : mode === 'signup'
                ? 'Create Account'
                : 'Send Reset Link'}
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            {mode === 'signin' ? (
              <>
                <button onClick={() => setMode('signup')} className="hover:text-indigo-400">
                  Need an account? Sign up
                </button>
                <button onClick={() => setMode('reset')} className="hover:text-indigo-400">
                  Forgot password?
                </button>
              </>
            ) : (
              <button onClick={() => setMode('signin')} className="hover:text-indigo-400">
                Back to Sign In
              </button>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <Button
              variant="amber"
              className="w-full"
              onClick={() => {
                enterDemoMode();
                navigate('/dashboard');
              }}
            >
              Launch Instant Demo (No Sign-Up Needed)
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
