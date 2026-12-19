'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase';

const STAGE_LABELS: Record<string, string> = {
  incoming: 'Incoming', screening: 'Screening', processing: 'Processing',
  pre_visit: 'Pre-Visit', post_visit: 'Post-Visit', deal_closed: 'Deal Closed',
  general_enquiry: 'General Enquiry', junk: 'Junk',
};
const STAGE_COLORS: Record<string, { bg: string; color: string; bar: string }> = {
  incoming:        { bg: '#EFF6FF', color: '#1D4ED8', bar: '#3B82F6' },
  screening:       { bg: '#F5F3FF', color: '#6D28D9', bar: '#8B5CF6' },
  processing:      { bg: '#ECFEFF', color: '#0E7490', bar: '#06B6D4' },
  pre_visit:       { bg: '#FFFBEB', color: '#92400E', bar: '#F59E0B' },
  post_visit:      { bg: '#FFF7ED', color: '#9A3412', bar: '#F97316' },
  deal_closed:     { bg: '#F0FDF4', color: '#14532D', bar: '#16A34A' },
  general_enquiry: { bg: '#F0FDFA', color: '#134E4A', bar: '#14B8A6' },
  junk:            { bg: '#F5F4F0', color: '#8C8B85', bar: '#A8A7A0' },
};

type TelecallerStat = { id: string; name: string; callsToday: number; callsWeek: number; callsMonth: number; converted: number };
type CampaignStat   = { campaign: string; source: string; total: number; closed: number; rate: string };
type StageStat      = { stage: string; count: number };

function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [loading, setLoading]               = useState(true);
  const [tab, setTab]                       = useState<'telecaller' | 'campaign' | 'pipeline'>('telecaller');
  const [dateRange, setDateRange]           = useState('30');
  const [telecallerStats, setTelecallerStats] = useState<TelecallerStat[]>([]);
  const [campaignStats, setCampaignStats]   = useState<CampaignStat[]>([]);
  const [stageStats, setStageStats]         = useState<StageStat[]>([]);
  const [totalLeads, setTotalLeads]         = useState(0);
  const [callsToday, setCallsToday]         = useState(0);
  const [closedMonth, setClosedMonth]       = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const days = Number(dateRange);
    const since      = new Date(Date.now() - days * 86400000).toISOString();
    const weekAgo    = new Date(Date.now() - 7 * 86400000).toISOString();
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);

    const [
      { count: total },
      { count: todayCalls },
      { count: closed },
      { data: activities },
      { data: profiles },
      { data: leads },
      { data: closedLeads },
    ] = await Promise.all([
      supabase.from('leads').select('id', { count: 'exact', head: true }),
      supabase.from('lead_activities').select('id', { count: 'exact', head: true }).eq('activity_type', 'call_attempt').gte('created_at', todayStart.toISOString()),
      supabase.from('leads').select('id', { count: 'exact', head: true }).eq('stage', 'deal_closed').gte('created_at', monthStart.toISOString()),
      supabase.from('lead_activities').select('actor_id, created_at').eq('activity_type', 'call_attempt').gte('created_at', since),
      supabase.from('profiles').select('id, display_name').eq('is_active', true),
      supabase.from('leads').select('source, campaign_name, stage').gte('created_at', since),
      supabase.from('leads').select('assigned_to').eq('stage', 'deal_closed').gte('created_at', since),
    ]);

    setTotalLeads(total ?? 0);
    setCallsToday(todayCalls ?? 0);
    setClosedMonth(closed ?? 0);

    const stats: Record<string, TelecallerStat> = {};
    (profiles ?? []).forEach((p: { id: string; display_name: string | null }) => {
      stats[p.id] = { id: p.id, name: p.display_name ?? 'Unknown', callsToday: 0, callsWeek: 0, callsMonth: 0, converted: 0 };
    });
    (activities ?? []).forEach((a: { actor_id: string; created_at: string }) => {
      if (!stats[a.actor_id]) stats[a.actor_id] = { id: a.actor_id, name: 'Unknown', callsToday: 0, callsWeek: 0, callsMonth: 0, converted: 0 };
      stats[a.actor_id].callsMonth++;
      if (a.created_at >= weekAgo) stats[a.actor_id].callsWeek++;
      if (a.created_at >= todayStart.toISOString()) stats[a.actor_id].callsToday++;
    });
    (closedLeads ?? []).forEach((l: { assigned_to: string | null }) => {
      if (l.assigned_to && stats[l.assigned_to]) stats[l.assigned_to].converted++;
    });
    setTelecallerStats(Object.values(stats).sort((a, b) => b.callsMonth - a.callsMonth));

    const campMap: Record<string, { total: number; closed: number; source: string }> = {};
    (leads ?? []).forEach((l: { source: string; campaign_name: string | null; stage: string }) => {
      const key = l.campaign_name ?? l.source;
      if (!campMap[key]) campMap[key] = { total: 0, closed: 0, source: l.source };
      campMap[key].total++;
      if (l.stage === 'deal_closed') campMap[key].closed++;
    });
    setCampaignStats(Object.entries(campMap).map(([campaign, v]) => ({
      campaign, source: v.source, total: v.total, closed: v.closed,
      rate: v.total > 0 ? `${((v.closed / v.total) * 100).toFixed(1)}%` : '0.0%',
    })).sort((a, b) => b.total - a.total));

    const stageCounts: Record<string, number> = {};
    (leads ?? []).forEach((l: { stage: string }) => { stageCounts[l.stage] = (stageCounts[l.stage] ?? 0) + 1; });
    setStageStats(Object.entries(stageCounts).map(([stage, count]) => ({ stage, count })).sort((a, b) => b.count - a.count));

    setLoading(false);
  }, [dateRange]);

  useEffect(() => { void load(); }, [load]);

  const Spinner = () => (
    <div style={{ padding: 48, display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: 20, height: 20, borderRadius: '50%', border: '2px solid #111', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} />
    </div>
  );

  return (
    <div style={{ padding: 24, background: 'var(--bg)', minHeight: '100%' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <p style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)', margin: '0 0 2px' }}>Analytics</p>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)', margin: 0 }}>Reports</h1>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {[{ v: '7', l: '7 days' }, { v: '30', l: '30 days' }, { v: '90', l: '90 days' }].map(({ v, l }) => (
            <button key={v} onClick={() => setDateRange(v)}
              style={{ height: 32, padding: '0 14px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: '1px solid', cursor: 'pointer', borderColor: dateRange === v ? '#111111' : 'var(--border)', background: dateRange === v ? '#111111' : 'var(--surface)', color: dateRange === v ? '#fff' : 'var(--muted)' }}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* KPI cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
        {[
          { label: 'Total Leads', value: totalLeads, color: '#2563EB' },
          { label: 'Calls Today', value: callsToday, color: '#EA580C' },
          { label: 'Closed This Month', value: closedMonth, color: '#16A34A' },
          { label: 'Active Telecallers', value: loading ? 0 : telecallerStats.length, color: '#7C3AED' },
        ].map(kpi => (
          <div key={kpi.label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderTop: `3px solid ${kpi.color}`, borderRadius: 10, padding: '16px 18px' }}>
            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{kpi.label}</p>
            <p style={{ fontSize: 30, fontWeight: 800, color: kpi.color, margin: 0, lineHeight: 1 }}>{loading ? '—' : kpi.value.toLocaleString()}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 16, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 9, padding: 4, width: 'fit-content' }}>
        {(['telecaller', 'campaign', 'pipeline'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ height: 30, padding: '0 18px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none', cursor: 'pointer', background: tab === t ? '#111111' : 'transparent', color: tab === t ? '#fff' : 'var(--muted)', transition: 'all 0.15s' }}>
            {t === 'telecaller' ? 'Telecaller Activity' : t === 'campaign' ? 'Campaign Performance' : 'Pipeline'}
          </button>
        ))}
      </div>

      {/* ── Telecaller Tab ── */}
      {tab === 'telecaller' && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderLeft: '3px solid #EA580C' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#EA580C' }}>Telecaller Leaderboard</span>
            <button onClick={() => downloadCSV('telecaller_report.csv', ['Name', 'Calls Today', 'This Week', 'This Month', 'Converted'], telecallerStats.map(t => [t.name, t.callsToday, t.callsWeek, t.callsMonth, t.converted]))}
              style={{ height: 30, padding: '0 12px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Export CSV
            </button>
          </div>
          {loading ? <Spinner /> : (
            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--surface2)' }}>
                  {['#', 'Telecaller', 'Calls Today', 'This Week', 'This Month', 'Converted'].map((h, i) => (
                    <th key={h} style={{ textAlign: i <= 1 ? 'left' : 'center', padding: '8px 16px', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {telecallerStats.length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: 32, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No call activity in this period</td></tr>
                ) : telecallerStats.map((t, i) => (
                  <tr key={t.id} style={{ borderBottom: i < telecallerStats.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <td style={{ padding: '10px 16px', fontSize: 12, fontWeight: 700, color: i < 3 ? '#E8A020' : 'var(--muted)', textAlign: 'center', width: 44 }}>{i + 1}</td>
                    <td style={{ padding: '10px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <div style={{ width: 28, height: 28, borderRadius: 7, background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
                          {t.name.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <span style={{ fontWeight: 600, color: 'var(--text)' }}>{t.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'center', fontWeight: 700, color: t.callsToday > 0 ? '#EA580C' : 'var(--muted)', fontSize: 15 }}>{t.callsToday}</td>
                    <td style={{ padding: '10px 16px', textAlign: 'center', fontWeight: 600, color: 'var(--text)' }}>{t.callsWeek}</td>
                    <td style={{ padding: '10px 16px', textAlign: 'center', fontWeight: 600, color: 'var(--text)' }}>{t.callsMonth}</td>
                    <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: t.converted > 0 ? '#16A34A' : 'var(--muted)' }}>{t.converted}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── Campaign Tab ── */}
      {tab === 'campaign' && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderLeft: '3px solid #2563EB' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#2563EB' }}>Campaign Performance</span>
            <button onClick={() => downloadCSV('campaign_report.csv', ['Campaign', 'Source', 'Total Leads', 'Closed', 'Conversion Rate'], campaignStats.map(c => [`"${c.campaign}"`, c.source, c.total, c.closed, c.rate]))}
              style={{ height: 30, padding: '0 12px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Export CSV
            </button>
          </div>
          {loading ? <Spinner /> : (
            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--surface2)' }}>
                  {['Campaign', 'Source', 'Total Leads', 'Closed', 'Conversion %'].map((h, i) => (
                    <th key={h} style={{ textAlign: i === 0 ? 'left' : 'center', padding: '8px 16px', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {campaignStats.length === 0 ? (
                  <tr><td colSpan={5} style={{ padding: 32, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No campaign data for this period</td></tr>
                ) : campaignStats.map((c, i) => {
                  const rate = parseFloat(c.rate);
                  const rateColor = rate >= 10 ? '#16A34A' : rate >= 5 ? '#CA8A04' : rate > 0 ? '#EA580C' : 'var(--muted)';
                  return (
                    <tr key={c.campaign} style={{ borderBottom: i < campaignStats.length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <td style={{ padding: '10px 16px', maxWidth: 300 }}>
                        <p style={{ fontWeight: 600, color: 'var(--text)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.campaign}</p>
                      </td>
                      <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE' }}>{c.source}</span>
                      </td>
                      <td style={{ padding: '10px 16px', textAlign: 'center', fontWeight: 600, color: 'var(--text)' }}>{c.total}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'center', fontWeight: 700, color: c.closed > 0 ? '#16A34A' : 'var(--muted)' }}>{c.closed}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                        <span style={{ fontSize: 13, fontWeight: 800, color: rateColor }}>{c.rate}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── Pipeline Tab ── */}
      {tab === 'pipeline' && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', borderLeft: '3px solid #16A34A' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#16A34A' }}>Pipeline Overview</span>
          </div>
          {loading ? <Spinner /> : (
            <div style={{ padding: '20px 24px' }}>
              {stageStats.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13, padding: 24 }}>No data for this period</p>
              ) : stageStats.map(s => {
                const sc = STAGE_COLORS[s.stage];
                const pct = totalLeads > 0 ? (s.count / totalLeads) * 100 : 0;
                return (
                  <div key={s.stage} style={{ marginBottom: 18 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, padding: '2px 10px', borderRadius: 20, background: sc?.bg ?? 'var(--surface2)', color: sc?.color ?? 'var(--muted)' }}>
                        {STAGE_LABELS[s.stage] ?? s.stage}
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                        {s.count} <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted)' }}>({pct.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div style={{ height: 10, background: 'var(--surface2)', borderRadius: 5, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${Math.max(pct, 0)}%`, background: sc?.bar ?? '#111111', borderRadius: 5, transition: 'width 0.6s cubic-bezier(0.4,0,0.2,1)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
