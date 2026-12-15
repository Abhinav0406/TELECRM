'use client';

import { useEffect, useState } from 'react';
import { createClient, type Profile } from '@/lib/supabase';

export default function TeamPage() {
  const [callers, setCallers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    const supabase = createClient();
    const { data } = await supabase.from('profiles').select('id,display_name,role,is_active').order('display_name');
    setCallers((data ?? []) as Profile[]);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function toggleActive(caller: Profile) {
    setBusy(caller.id); setMsg('');
    const supabase = createClient();
    const { error } = await supabase.from('profiles').update({ is_active: !caller.is_active }).eq('id', caller.id);
    if (error) setMsg(error.message);
    else await load();
    setBusy('');
  }

  const active = callers.filter(c => c.is_active).length;

  return (
    <div className="p-6">
      {/* Stats */}
      <div className="flex gap-4 mb-6">
        {[
          { label: 'Total Members', value: callers.length, color: 'var(--primary)', bg: 'var(--primary-muted)' },
          { label: 'Active', value: active, color: 'var(--success)', bg: 'var(--success-bg)' },
          { label: 'Inactive', value: callers.length - active, color: 'var(--muted)', bg: 'var(--surface2)' },
        ].map(c => (
          <div key={c.label} className="rounded-xl px-4 py-3 border flex items-center gap-3"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
            <div className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm"
              style={{ background: c.bg, color: c.color }}>{c.value}</div>
            <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>{c.label}</p>
          </div>
        ))}
      </div>

      {msg && (
        <p className="text-xs mb-4 px-3 py-2 rounded-lg" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
          {msg}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-32">
          <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--primary)' }} />
        </div>
      ) : (
        <div className="rounded-2xl border overflow-hidden bg-white"
          style={{ borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                {['Member', 'Role', 'Status', 'Action'].map(h => (
                  <th key={h} className="text-left px-5 py-3.5 text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--muted)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {callers.map((c, i) => (
                <tr key={c.id} style={{ borderTop: i > 0 ? '1px solid var(--border)' : undefined }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg)')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                        style={{ background: c.is_active ? 'var(--primary)' : '#CBD5E1' }}>
                        {(c.display_name ?? 'U').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{c.display_name ?? '—'}</p>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>ID: {c.id.slice(0, 8)}…</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold capitalize px-2.5 py-1 rounded-full ${c.role === 'admin' ? 'bg-orange-100 text-orange-600' : 'bg-sky-100 text-sky-700'}`}>
                      {c.role}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${c.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                      {c.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    {c.role !== 'admin' && (
                      <button onClick={() => void toggleActive(c)} disabled={busy === c.id}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg transition-opacity disabled:opacity-40 border"
                        style={{
                          background: c.is_active ? 'var(--danger-bg)' : 'var(--success-bg)',
                          color: c.is_active ? 'var(--danger)' : 'var(--success)',
                          borderColor: c.is_active ? '#FEE2E2' : '#DCFCE7',
                        }}>
                        {busy === c.id ? '…' : c.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
