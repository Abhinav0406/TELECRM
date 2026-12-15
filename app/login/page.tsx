'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const supabase = createClient();
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) {
      setError(err.message);
      setLoading(false);
    } else {
      router.push('/dashboard');
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4"
      style={{ background: '#1A2035' }}>

      {/* Logo + tagline above card */}
      <div className="flex flex-col items-center mb-8">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
          style={{ background: '#F97316', boxShadow: '0 8px 24px rgba(249,115,22,0.35)' }}>
          <span className="text-white text-2xl font-black">T</span>
        </div>
        <p className="text-sm" style={{ color: '#8B9AB2' }}>Lead operations, in your hands.</p>
      </div>

      {/* White card */}
      <div className="w-full max-w-sm rounded-2xl p-7"
        style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.25)' }}>
        <h2 className="font-bold text-xl mb-6" style={{ color: '#1A1F3C' }}>Sign in</h2>

        <form onSubmit={handleLogin}>
          <div className="mb-4">
            <label className="block text-xs font-semibold mb-1.5" style={{ color: '#F97316' }}>
              Work email
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              placeholder="you@company.com"
              className="w-full h-11 rounded-xl px-4 text-sm outline-none border transition-colors"
              style={{ background: '#fff', borderColor: '#E9ECF0', color: '#1A1F3C' }}
              onFocus={e => (e.currentTarget.style.borderColor = '#F97316')}
              onBlur={e => (e.currentTarget.style.borderColor = '#E9ECF0')}
            />
          </div>

          <div className="mb-5">
            <label className="block text-xs font-semibold mb-1.5" style={{ color: '#F97316' }}>
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              className="w-full h-11 rounded-xl px-4 text-sm outline-none border transition-colors"
              style={{ background: '#fff', borderColor: '#E9ECF0', color: '#1A1F3C' }}
              onFocus={e => (e.currentTarget.style.borderColor = '#F97316')}
              onBlur={e => (e.currentTarget.style.borderColor = '#E9ECF0')}
            />
          </div>

          {error && (
            <p className="text-sm mb-4 px-3 py-2.5 rounded-lg" style={{ color: '#EF4444', background: '#FEE2E2' }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl font-semibold text-white text-sm transition-opacity disabled:opacity-50 hover:opacity-90"
            style={{ background: '#F97316', boxShadow: '0 4px 14px rgba(249,115,22,0.4)' }}>
            {loading ? 'Signing in…' : 'Continue'}
          </button>
        </form>

        <p className="text-center text-xs mt-5" style={{ color: '#F97316' }}>
          New to TELECRM? Create an account
        </p>
      </div>

      <p className="text-xs mt-8" style={{ color: '#4A5568' }}>Secure workspace for your team</p>
    </div>
  );
}
