'use client';

import { useEffect, useState } from 'react';
import { createClient, type Profile } from '@/lib/supabase';

export default function AssignmentsPage() {
  const [callers, setCallers] = useState<Profile[]>([]);
  const [rotation, setRotation] = useState<{ current_index: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const [{ data: profiles }, { data: rot }] = await Promise.all([
        supabase.from('profiles').select('id,display_name,role,is_active').eq('role', 'telecaller').order('display_name'),
        supabase.from('telecaller_rotation').select('current_index').single(),
      ]);
      setCallers((profiles ?? []) as Profile[]);
      setRotation(rot as { current_index: number } | null);
      setLoading(false);
    }
    void load();
  }, []);

  const activeCallers = callers.filter(c => c.is_active);
  const nextIndex = rotation ? rotation.current_index % Math.max(1, activeCallers.length) : -1;

  return (
    <div className="p-6 max-w-2xl">
      {/* Rotation stats */}
      <div className="flex gap-4 mb-6">
        {[
          { label: 'Active Telecallers', value: activeCallers.length, color: 'var(--primary)', bg: 'var(--primary-muted)' },
          { label: 'Next in Queue', value: rotation ? nextIndex + 1 : '—', color: 'var(--success)', bg: 'var(--success-bg)' },
        ].map(c => (
          <div key={c.label} className="rounded-2xl p-5 border flex items-center gap-4"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
            <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl font-black flex-shrink-0"
              style={{ background: c.bg, color: c.color }}>{c.value}</div>
            <p className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>{c.label}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-32">
          <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--primary)' }} />
        </div>
      ) : (
        <div className="rounded-2xl border overflow-hidden bg-white"
          style={{ borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
          <div className="px-5 py-3.5 border-b" style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
              Round-Robin Queue
            </p>
          </div>
          {activeCallers.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                No active telecallers. Incoming leads will remain unassigned.
              </p>
            </div>
          ) : activeCallers.map((c, i) => {
            const isNext = i === nextIndex;
            return (
              <div key={c.id}
                className="flex items-center gap-4 px-5 py-4 transition-colors"
                style={{
                  borderTop: i > 0 ? '1px solid var(--border)' : undefined,
                  background: isNext ? 'rgba(109,53,232,0.04)' : undefined,
                }}
                onMouseEnter={e => { if (!isNext) (e.currentTarget as HTMLElement).style.background = 'var(--bg)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = isNext ? 'rgba(109,53,232,0.04)' : ''; }}>
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                  style={{ background: 'var(--primary-muted)', color: 'var(--primary)' }}>
                  {i + 1}
                </div>
                <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
                  style={{ background: 'var(--primary)' }}>
                  {(c.display_name ?? 'U').charAt(0).toUpperCase()}
                </div>
                <span className="font-semibold text-sm flex-1" style={{ color: 'var(--text)' }}>
                  {c.display_name ?? '—'}
                </span>
                {isNext && (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full"
                    style={{ background: 'var(--primary-muted)', color: 'var(--primary)' }}>
                    Next up
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
