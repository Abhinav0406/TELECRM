'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';

type Notification = {
  id: string;
  kind: string;
  title: string | null;
  body: string | null;
  delivered: boolean;
  created_at: string;
};

const KIND_CONFIG: Record<string, { label: string; cls: string }> = {
  new_lead_assigned: { label: 'New Lead',      cls: 'bg-orange-100 text-orange-600' },
  follow_up_due:     { label: 'Follow-up',     cls: 'bg-amber-100 text-amber-700' },
  sla_warning:       { label: 'SLA Warning',   cls: 'bg-orange-100 text-orange-700' },
  sla_breach:        { label: 'SLA Breach',    cls: 'bg-red-100 text-red-700' },
  lead_reassigned:   { label: 'Reassigned',    cls: 'bg-blue-100 text-blue-700' },
  daily_digest:      { label: 'Daily Digest',  cls: 'bg-indigo-100 text-indigo-700' },
  daily_visits:      { label: 'Visits',        cls: 'bg-sky-100 text-sky-700' },
};

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString();
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('profile_id', session.user.id)
        .gte('created_at', twoDaysAgo)
        .order('created_at', { ascending: false })
        .limit(50);
      setItems((data ?? []) as Notification[]);
      setLoading(false);
    }
    void load();
  }, []);

  function prettyDate(d: string) {
    return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  const unread = items.filter(n => !n.delivered).length;

  return (
    <div className="p-6 max-w-2xl">
      {/* Header stats */}
      {!loading && items.length > 0 && (
        <div className="flex gap-4 mb-6">
          <div className="rounded-xl px-4 py-3 border flex items-center gap-3"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
            <div className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: 'var(--primary-muted)', color: 'var(--primary)' }}>◎</div>
            <div>
              <p className="text-lg font-black" style={{ color: 'var(--text)' }}>{items.length}</p>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>Total</p>
            </div>
          </div>
          {unread > 0 && (
            <div className="rounded-xl px-4 py-3 border flex items-center gap-3"
              style={{ background: 'var(--warning-bg)', borderColor: '#FEF3C7', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: '#FEF3C7', color: 'var(--warning)' }}>!</div>
              <div>
                <p className="text-lg font-black" style={{ color: 'var(--warning)' }}>{unread}</p>
                <p className="text-xs" style={{ color: 'var(--warning)' }}>Unread</p>
              </div>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-32">
          <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--primary)' }} />
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 rounded-2xl border bg-white" style={{ borderColor: 'var(--border)' }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center text-2xl mx-auto mb-3"
            style={{ background: 'var(--primary-muted)' }}>◎</div>
          <p className="font-semibold" style={{ color: 'var(--text)' }}>No notifications</p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>Follow-up reminders and lead alerts will appear here.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map(n => {
            const cfg = KIND_CONFIG[n.kind] ?? { label: n.kind.replace(/_/g, ' '), cls: 'bg-gray-100 text-gray-500' };
            return (
              <div key={n.id}
                className="rounded-xl p-4 border flex items-start gap-3 bg-white transition-shadow hover:shadow-sm"
                style={{ borderColor: 'var(--border)', borderLeft: `3px solid ${!n.delivered ? 'var(--primary)' : 'var(--border)'}` }}>
                <span className={`flex-shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full mt-0.5 ${cfg.cls}`}>
                  {cfg.label}
                </span>
                <div className="flex-1 min-w-0">
                  {n.title && <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{n.title}</p>}
                  {n.body && <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--muted)' }}>{n.body}</p>}
                </div>
                <div className="flex-shrink-0 text-right">
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>{prettyDate(n.created_at)}</p>
                  <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full ${n.delivered ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-700'}`}>
                    {n.delivered ? 'Sent' : 'Pending'}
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
