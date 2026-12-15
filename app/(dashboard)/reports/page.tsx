'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient, STAGE_LABELS, STAGES } from '@/lib/supabase';

type Stats = {
  total: number;
  by_stage: Record<string, number>;
  sla_met: number;
  sla_breached: number;
  calls_today: number;
  new_today: number;
};

const STAGE_BAR_COLORS: Record<string, string> = {
  incoming: '#F97316', screening: '#3B82F6', processing: '#6366F1',
  pre_visit: '#F59E0B', post_visit: '#F97316', deal_closed: '#10B981',
  general_enquiry: '#0EA5E9', junk: '#9CA3AF',
};

export default function ReportsPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: leads } = await supabase.from('leads').select('stage, first_response_sla_met, created_at');
    if (!leads) return;

    const by_stage: Record<string, number> = {};
    let sla_met = 0, sla_breached = 0, new_today = 0;
    const today = new Date().toISOString().slice(0, 10);
    for (const l of leads) {
      by_stage[l.stage] = (by_stage[l.stage] ?? 0) + 1;
      if (l.first_response_sla_met === true) sla_met++;
      if (l.first_response_sla_met === false) sla_breached++;
      if (l.created_at?.slice(0, 10) === today) new_today++;
    }

    const { count: calls_today } = await supabase
      .from('lead_activities').select('*', { count: 'exact', head: true })
      .eq('kind', 'call_attempt').gte('created_at', today);

    setStats({ total: leads.length, by_stage, sla_met, sla_breached, calls_today: calls_today ?? 0, new_today });
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('reports-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lead_activities' }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  const kpiCards = [
    { label: 'Total Leads',   value: stats?.total ?? 0,         color: '#F97316', bg: '#FFF3E8' },
    { label: 'New Today',     value: stats?.new_today ?? 0,     color: '#3B82F6', bg: '#DBEAFE' },
    { label: 'Calls Today',   value: stats?.calls_today ?? 0,   color: '#10B981', bg: '#D1FAE5' },
    { label: 'SLA Met',       value: stats?.sla_met ?? 0,       color: '#16A34A', bg: '#DCFCE7' },
    { label: 'SLA Breached',  value: stats?.sla_breached ?? 0,  color: '#EF4444', bg: '#FEE2E2' },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--primary)' }} />
      </div>
    );
  }

  const total = stats?.total ?? 0;
  const slaTotal = (stats?.sla_met ?? 0) + (stats?.sla_breached ?? 0);
  const slaPct = slaTotal > 0 ? Math.round(((stats?.sla_met ?? 0) / slaTotal) * 100) : 0;

  return (
    <div className="p-6 max-w-5xl">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        {kpiCards.map(card => (
          <div key={card.label} className="rounded-2xl p-5 border"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3 font-bold text-sm"
              style={{ background: card.bg, color: card.color }}>
              {card.value > 999 ? '1k+' : card.value}
            </div>
            <p className="text-2xl font-black" style={{ color: card.color }}>{card.value}</p>
            <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--muted)' }}>{card.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Stage breakdown */}
        <div className="rounded-2xl p-5 border bg-white"
          style={{ borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
          <p className="font-bold text-sm mb-5" style={{ color: 'var(--text)' }}>Leads by Stage</p>
          <div className="space-y-3.5">
            {STAGES.map(s => {
              const count = stats?.by_stage[s] ?? 0;
              const pct = total ? Math.round((count / total) * 100) : 0;
              return (
                <div key={s}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>{STAGE_LABELS[s]}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs" style={{ color: 'var(--muted)' }}>{pct}%</span>
                      <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>{count}</span>
                    </div>
                  </div>
                  <div className="h-2 rounded-full" style={{ background: 'var(--border)' }}>
                    <div className="h-2 rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, background: STAGE_BAR_COLORS[s] ?? '#F97316' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* SLA summary */}
        <div className="rounded-2xl p-5 border bg-white"
          style={{ borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
          <p className="font-bold text-sm mb-5" style={{ color: 'var(--text)' }}>SLA Performance</p>
          <div className="flex items-center justify-center mb-6">
            <div className="relative w-32 h-32">
              <svg viewBox="0 0 36 36" className="w-32 h-32 -rotate-90">
                <circle cx="18" cy="18" r="15.9155" fill="none" stroke="var(--border)" strokeWidth="3"/>
                <circle cx="18" cy="18" r="15.9155" fill="none" stroke="#16A34A" strokeWidth="3"
                  strokeDasharray={`${slaPct} ${100 - slaPct}`} strokeLinecap="round"/>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-black" style={{ color: '#16A34A' }}>{slaPct}%</span>
                <span className="text-xs" style={{ color: 'var(--muted)' }}>SLA Met</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl p-3 text-center" style={{ background: 'var(--success-bg)' }}>
              <p className="text-xl font-black" style={{ color: 'var(--success)' }}>{stats?.sla_met ?? 0}</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--success)' }}>Met</p>
            </div>
            <div className="rounded-xl p-3 text-center" style={{ background: 'var(--danger-bg)' }}>
              <p className="text-xl font-black" style={{ color: 'var(--danger)' }}>{stats?.sla_breached ?? 0}</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--danger)' }}>Breached</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
