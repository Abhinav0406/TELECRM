'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient, type FollowUp } from '@/lib/supabase';

type FollowUpWithLead = FollowUp & { leads: { name: string; phone: string } | null };

type Filter = 'scheduled' | 'completed' | 'all';

export default function FollowUpsPage() {
  const [items, setItems] = useState<FollowUpWithLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('scheduled');

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    let q = supabase.from('follow_ups').select('*,leads(name,phone)').order('due_at');
    if (filter !== 'all') q = q.eq('status', filter);
    const { data } = await q;
    setItems((data ?? []) as FollowUpWithLead[]);
    setLoading(false);
  }, [filter]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('followups-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'follow_ups' }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  function prettyDate(d: string) {
    return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  const isOverdue = (f: FollowUpWithLead) => f.status === 'scheduled' && new Date(f.due_at) < new Date();

  const filters: { key: Filter; label: string }[] = [
    { key: 'scheduled', label: 'Upcoming' },
    { key: 'completed', label: 'Completed' },
    { key: 'all', label: 'All' },
  ];

  const overdueCount = items.filter(isOverdue).length;

  return (
    <div className="p-6 max-w-3xl">
      {/* Stats row */}
      <div className="flex gap-4 mb-6">
        <div className="rounded-xl px-4 py-3 border flex items-center gap-3"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
            style={{ background: 'var(--warning-bg)', color: 'var(--warning)' }}>◷</div>
          <div>
            <p className="text-lg font-black" style={{ color: 'var(--text)' }}>{items.length}</p>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>Total</p>
          </div>
        </div>
        {overdueCount > 0 && (
          <div className="rounded-xl px-4 py-3 border flex items-center gap-3"
            style={{ background: 'var(--danger-bg)', borderColor: '#FEE2E2', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
              style={{ background: '#FEE2E2', color: 'var(--danger)' }}>⚠</div>
            <div>
              <p className="text-lg font-black" style={{ color: 'var(--danger)' }}>{overdueCount}</p>
              <p className="text-xs" style={{ color: 'var(--danger)' }}>Overdue</p>
            </div>
          </div>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 mb-5 p-1 rounded-xl w-fit"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        {filters.map(f => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className="px-4 py-2 rounded-lg text-xs font-semibold capitalize transition-all"
            style={{
              background: filter === f.key ? 'var(--primary)' : 'transparent',
              color: filter === f.key ? '#fff' : 'var(--muted)',
            }}>
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-32">
          <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--primary)' }} />
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 rounded-2xl border bg-white"
          style={{ borderColor: 'var(--border)' }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center text-2xl mx-auto mb-3"
            style={{ background: 'var(--success-bg)' }}>✓</div>
          <p className="font-semibold" style={{ color: 'var(--text)' }}>All caught up!</p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>No follow-ups for this filter.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map(item => {
            const overdue = isOverdue(item);
            return (
              <div key={item.id}
                className="rounded-xl p-4 border flex items-start justify-between gap-4 bg-white transition-shadow hover:shadow-md"
                style={{ borderColor: overdue ? '#FEE2E2' : 'var(--border)', borderLeft: `3px solid ${overdue ? 'var(--danger)' : item.status === 'completed' ? 'var(--success)' : 'var(--primary)'}` }}>
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
                    style={{ background: 'var(--primary)' }}>
                    {(item.leads?.name ?? 'U').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{item.leads?.name ?? '—'}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--primary)' }}>{item.leads?.phone}</p>
                    {item.note && <p className="text-xs mt-1.5" style={{ color: 'var(--muted)' }}>{item.note}</p>}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-xs font-semibold" style={{ color: 'var(--text)' }}>{prettyDate(item.due_at)}</p>
                  <span className={`inline-block mt-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                    item.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                    overdue ? 'bg-red-100 text-red-700' :
                    'bg-orange-100 text-orange-600'}`}>
                    {overdue ? 'Overdue' : item.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
