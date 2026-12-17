'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient, STAGE_LABELS, STAGES, type Profile } from '@/lib/supabase';
import Link from 'next/link';

type KPI = { total: number; today: number; followups_due: number; sla_breached: number; calls_today: number };
type StageCount = Record<string, number>;
type FollowUpItem = { id: string; due_at: string; note: string | null; leads: { name: string; phone: string } | null };

const STAGE_BAR_COLORS: Record<string, string> = {
  incoming: '#2563EB', screening: '#7C3AED', processing: '#6366F1',
  pre_visit: '#F59E0B', post_visit: '#F97316', deal_closed: '#16A34A',
  general_enquiry: '#0891B2', junk: '#9CA3AF',
};

export default function DashboardPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [kpi, setKpi] = useState<KPI | null>(null);
  const [stageCounts, setStageCounts] = useState<StageCount>({});
  const [upcoming, setUpcoming] = useState<FollowUpItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: prof } = await (supabase as any)
      .from('profiles').select('id,display_name,role,is_active').eq('id', session.user.id).single();
    setProfile(prof as Profile);

    const today = new Date().toISOString().slice(0, 10);
    const todayEnd = new Date().toISOString().slice(0, 10) + 'T23:59:59Z';

    const [
      { data: leads },
      { count: callsToday },
      { data: followupsDue },
    ] = await Promise.all([
      supabase.from('leads').select('stage, first_response_sla_met, created_at'),
      supabase.from('lead_activities').select('*', { count: 'exact', head: true })
        .eq('kind', 'call_attempt').gte('created_at', today),
      supabase.from('follow_ups').select('id,due_at,note,leads(name,phone)')
        .eq('status', 'scheduled').lte('due_at', todayEnd).order('due_at').limit(5),
    ]);

    if (leads) {
      const counts: StageCount = {};
      let breached = 0;
      let todayCount = 0;
      for (const l of leads) {
        counts[l.stage] = (counts[l.stage] ?? 0) + 1;
        if (l.first_response_sla_met === false) breached++;
        if (l.created_at?.slice(0, 10) === today) todayCount++;
      }
      setStageCounts(counts);
      setKpi({ total: leads.length, today: todayCount, followups_due: followupsDue?.length ?? 0, sla_breached: breached, calls_today: callsToday ?? 0 });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setUpcoming((followupsDue ?? []) as any as FollowUpItem[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'follow_ups' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lead_activities' }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  function prettyTime(d: string) {
    return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  const isAdmin = profile?.role === 'admin';
  const totalLeads = kpi?.total ?? 0;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const kpiCards = [
    { label: 'Total', value: kpi?.total ?? 0, featured: true, note: 'All leads', href: '/leads' },
    { label: 'New Today', value: kpi?.today ?? 0, featured: false, note: 'Added today', href: '/leads' },
    { label: 'Follow-ups Due', value: kpi?.followups_due ?? 0, featured: false, note: 'Due today', href: '/followups' },
    { label: 'SLA Breaches', value: kpi?.sla_breached ?? 0, featured: false, note: 'Unresolved', href: '/leads' },
    { label: 'Calls Today', value: kpi?.calls_today ?? 0, featured: false, note: 'Logged calls', href: '/leads' },
  ];

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 240 }}>
        <div style={{ width: 20, height: 20, borderRadius: '50%', border: '2px solid var(--primary)', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} />
      </div>
    );
  }

  return (
    <div style={{ padding: '28px 32px', maxWidth: 1100 }}>

      {/* Welcome row */}
      <div style={{ marginBottom: 28 }}>
        <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)', margin: '0 0 6px' }}>
          Live Overview
        </p>
        <h2 style={{ fontSize: 28, fontWeight: 700, color: 'var(--text)', margin: 0, lineHeight: 1.1 }}>
          {greeting}, {profile?.display_name ?? 'there'}
        </h2>
      </div>

      {/* KPI strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 28 }}>
        {kpiCards.map(card => (
          <Link key={card.label} href={card.href} style={{
            display: 'block',
            textDecoration: 'none',
            background: card.featured ? '#111111' : 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '18px 18px 16px',
            cursor: 'pointer',
            transition: 'box-shadow 0.15s, transform 0.1s',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 14px rgba(0,0,0,0.12)'; (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = 'none'; (e.currentTarget as HTMLElement).style.transform = 'none'; }}>
            <p style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: card.featured ? 'rgba(255,255,255,0.5)' : 'var(--muted)', margin: '0 0 8px' }}>
              {card.label}
            </p>
            <p style={{ fontSize: 32, fontWeight: 700, color: card.featured ? '#ffffff' : 'var(--text)', margin: 0, lineHeight: 1 }}>
              {card.value}
            </p>
            <p style={{ fontSize: 11, color: card.featured ? 'rgba(255,255,255,0.4)' : 'var(--muted)', margin: '6px 0 0' }}>{card.note}</p>
          </Link>
        ))}
      </div>

      {/* Bottom grid */}
      <div style={{ display: 'grid', gridTemplateColumns: isAdmin ? '1fr 1fr' : '1fr', gap: 20 }}>

        {/* Stage breakdown */}
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: '22px 24px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', margin: 0, letterSpacing: '-0.02em' }}>Pipeline by Stage</p>
            <Link href="/leads" style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)', textDecoration: 'none', letterSpacing: '-0.01em' }}>
              View all →
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {STAGES.map(s => {
              const count = stageCounts[s] ?? 0;
              const pct = totalLeads ? Math.round((count / totalLeads) * 100) : 0;
              return (
                <div key={s}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                    <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted)', letterSpacing: '-0.01em' }}>{STAGE_LABELS[s]}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, color: 'var(--muted)' }}>{pct}%</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', minWidth: 24, textAlign: 'right' }}>{count}</span>
                    </div>
                  </div>
                  <div style={{ height: 4, borderRadius: 2, background: 'var(--border)' }}>
                    <div style={{ height: 4, borderRadius: 2, width: `${pct}%`, background: STAGE_BAR_COLORS[s] ?? '#2563EB', transition: 'width 0.5s ease' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Today's follow-ups */}
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: '22px 24px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', margin: 0, letterSpacing: '-0.02em' }}>Today&apos;s Follow-ups</p>
            <Link href="/followups" style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)', textDecoration: 'none', letterSpacing: '-0.01em' }}>
              View all →
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 0', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--success-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>✓</div>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', margin: 0 }}>All caught up!</p>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>No follow-ups due today.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {upcoming.map(f => {
                const overdue = new Date(f.due_at) < new Date();
                return (
                  <div key={f.id} style={{
                    display: 'flex', alignItems: 'flex-start', gap: 12,
                    padding: '11px 14px',
                    borderRadius: 8,
                    border: `1px solid ${overdue ? '#FEE2E2' : 'var(--border)'}`,
                    background: overdue ? '#FFF5F5' : 'var(--bg)',
                  }}>
                    <div style={{
                      width: 6, height: 6, borderRadius: '50%',
                      marginTop: 5, flexShrink: 0,
                      background: overdue ? 'var(--danger)' : 'var(--success)',
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {f.leads?.name ?? '—'}
                      </p>
                      {f.note && (
                        <p style={{ fontSize: 11, color: 'var(--muted)', margin: '2px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {f.note}
                        </p>
                      )}
                    </div>
                    <span style={{ fontSize: 11, flexShrink: 0, fontWeight: 500, color: overdue ? 'var(--danger)' : 'var(--muted)' }}>
                      {prettyTime(f.due_at)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
