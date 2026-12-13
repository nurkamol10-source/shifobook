"use client";
import { cn } from '@/lib/cn';
import { useState, useEffect } from 'react';
import { Badge, Button, Card, Field, Input } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function ClinicLoginPage() {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { ready, user, login } = useAuth();

  useEffect(() => {
    if (ready && user?.role === 'CLINIC_ADMIN') {
      // Auto-login staff if already authenticated
    }
  }, [ready, user]);

  const handleLogin = async () => {
    setError(null);
    try {
      const result = await api.me();
      // Check if user has clinic admin role
      if (result.user.role === 'CLINIC_ADMIN' || result.user.role === 'SUPER_ADMIN') {
        await login(result.user);
      } else {
        setError('You do not have permission to use this feature.');
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === 'AUTH_TOKEN_MISSING') {
        // No token - show login form, will use OTP
      } else {
        setError('Authorization failed. Please try again.');
      }
    }
  };

  const handleOtpLogin = async (phone: string) => {
    setError(null);
    try {
      // Send OTP
      await api.sendOtp(phone, 'UZ');
      // In a real app, we'd show an OTP input screen
      // For now, auto-verify with dev code
      try {
        await api.verifyOtp({
          phone,
          code: '123456', // In production, this would come from the user
          fullName: 'Staff Member',
          language: 'UZ',
        });
        const result = await api.me();
        if (result.user.role === 'CLINIC_ADMIN' || result.user.role === 'SUPER_ADMIN') {
          await login(result.user);
        } else {
          setError('You are not a clinic admin.');
        }
      } catch (verifyError) {
        setError('Invalid code. Try again.');
      }
    } catch (e) {
      setError('An error occurred. Try again.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas p-8">
      <div className="rounded-2xl bg-canvas p-8 max-w-md w-full shadow-xl border border-line">
        <h1 className="text-2xl font-display font-bold text-ink mb-6 text-center">
          Clinic Portal
        </h1>

        {error && (
          <div className="rounded-2xl bg-danger/10 p-4 text-sm font-medium text-danger mb-4">
            {error}
          </div>
        )}

        {!ready && !error && (
          <div>
            <p className="text-sm text-muted mb-4">
              Phone number will be sent and a code will be sent.
            </p>
            <div className="mb-4">
              <label className="block text-sm font-medium text-muted mb-2">
                Phone number
              </label>
              <Input
                type="tel"
                placeholder="+998901234567"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none"
                required
              />
            </div>
            <Button
              type="button"
              onClick={() => handleOtpLogin(email)}
              className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-brand-foreground hover:bg-brand-hover disabled:opacity-60 transition-colors"
            >
              Send Code
            </Button>
          </div>
        )}

        {ready && (
          <p className="text-sm text-muted mb-4">
            Welcome, {user?.fullName} ({user.role})
          </p>
        )}

        {ready && user?.role !== 'CLINIC_ADMIN' && user?.role !== 'SUPER_ADMIN' && (
          <div>
            <p className="text-sm text-danger mb-4">
              You do not have access to this portal.
            </p>
            <p className="text-xs text-muted">
              Only clinic admins and super admins have access.
            </p>
          </div>
        )}

        {ready && (user?.role === 'CLINIC_ADMIN' || user?.role === 'SUPER_ADMIN') && (
          <p className="text-sm text-success mb-4">
            Welcome, {user?.fullName} ({user.role})
          </p>
        )}

        {(!ready || error) && (
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            void handleLogin();
          }}>
            <div>
              <label className="block text-sm font-medium text-muted mb-2">
                Email / Phone
              </label>
              <Input
                type="email"
                placeholder="staff@clinic.uz"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-muted mb-2">
                Password / Password
              </label>
              <Input
                type="password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none"
                required
              />
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-brand-foreground hover:bg-brand-hover disabled:opacity-60 transition-colors"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}