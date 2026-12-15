'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient, type Lead, STAGE_LABELS, STAGE_COLORS, STAGES } from '@/lib/supabase';
import LeadDetail from '@/components/LeadDetail';

const SOURCE_LABELS: Record<string, string> = {
  meta: 'Meta Ads',
  google_sheets: 'Google Sheets',
  manual: 'Manual',
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('all');
  const [untouched, setUntouched] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 25;

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    const supabase = createClient();

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setLoading(false); return; }

    const LEAD_COLS = 'id, contact_id, name, phone, source, campaign_name, adset_name, ad_name, stage, created_at, assigned_to, assigned_at, first_response_at, first_response_sla_due_at, first_response_work_minutes, first_response_sla_met';
    let query = supabase
      .from('leads')
      .select(LEAD_COLS)
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (stageFilter) query = query.eq('stage', stageFilter);
    if (search.trim()) query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%`);
    if (dateFilter !== 'all') {
      const days = dateFilter === '1' ? 1 : dateFilter === '7' ? 7 : 30;
      const from = new Date(Date.now() - days * 86400000).toISOString();
      query = query.gte('created_at', from);
    }

    const { data, error: err } = await query;
    if (err) setError(`${err.code}: ${err.message}`);
    setLeads((data as Lead[]) ?? []);
    setLoading(false);

    // Count untouched leads (incoming stage, never called)
    const { count } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('stage', 'incoming')
      .is('first_response_at', null);
    setUntouched(count ?? 0);
  }, [page, stageFilter, search, dateFilter]);

  useEffect(() => { void loadLeads(); }, [loadLeads]);

  // Real-time: re-fetch when any lead row changes
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('leads-list-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, () => {
        void loadLeads();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [loadLeads]);

  function prettyDate(d: string) {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  // Full-page detail view when a lead is selected
  if (selectedId) {
    return (
      <div className="h-full overflow-y-auto" style={{ background: 'var(--bg)' }}>
        <LeadDetail leadId={selectedId} onClose={() => setSelectedId(null)} onRefresh={loadLeads} />
      </div>
    );
  }

  // Lead list view
  return (
    <div className="flex flex-col h-full">
      {/* Header: search + stage filters */}
      <div className="p-5 border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        {error && (
          <p className="text-xs mb-3 px-3 py-2 rounded-lg font-mono"
            style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
            {error}
          </p>
        )}
        {untouched > 0 && (
          <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg text-xs font-medium"
            style={{ background: '#FFF3E8', color: '#F97316', border: '1px solid #FDBA74' }}>
            <span>⚠</span>
            <span><strong>{untouched} leads</strong> in Incoming have never been called — assign or move to Junk</span>
          </div>
        )}
        <div className="flex gap-3">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ color: 'var(--muted)' }}>
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <input
              type="text"
              placeholder="Search by name or phone…"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(0); }}
              className="w-full h-10 rounded-xl pl-9 pr-4 text-sm outline-none border transition-colors"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
          <select
            value={dateFilter}
            onChange={e => { setDateFilter(e.target.value); setPage(0); }}
            className="h-10 rounded-xl px-3 text-sm outline-none border"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            <option value="all">All time</option>
            <option value="1">Today</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
          <select
            value={stageFilter}
            onChange={e => { setStageFilter(e.target.value); setPage(0); }}
            className="h-10 rounded-xl px-3 text-sm outline-none border"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            <option value="">All stages</option>
            {STAGES.map(s => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
        </div>
        <div className="flex gap-1.5 mt-3 overflow-x-auto pb-0.5">
          {STAGES.map(s => (
            <button key={s}
              onClick={() => { setStageFilter(stageFilter === s ? '' : s); setPage(0); }}
              className={`flex-shrink-0 text-xs font-semibold px-3 py-1.5 rounded-full transition-all ${STAGE_COLORS[s]}`}
              style={{ opacity: stageFilter && stageFilter !== s ? 0.35 : 1 }}>
              {STAGE_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto px-5 py-4" style={{ background: 'var(--bg)' }}>
      <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)', background: 'var(--surface)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin"
              style={{ borderColor: 'var(--primary)' }} />
          </div>
        ) : leads.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2">
            <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>No leads found</p>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>Try a different search or filter</p>
          </div>
        ) : (
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr style={{ background: 'var(--bg)' }}>
                {['Name & Phone', 'Stage', 'Source', 'Date', ''].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--muted)', borderBottom: '2px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id}
                  className="cursor-pointer transition-colors"
                  style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
                  onClick={() => setSelectedId(lead.id)}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = '#FFF8F3'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--surface)'; }}>
                  <td className="px-5 py-4" style={{ borderLeft: '3px solid transparent' }}>
                    <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{lead.name}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>{lead.phone}</p>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STAGE_COLORS[lead.stage] ?? ''}`}>
                      {STAGE_LABELS[lead.stage] ?? lead.stage}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-xs font-medium" style={{ color: 'var(--text)' }}>
                      {SOURCE_LABELS[lead.source] ?? lead.source}
                    </p>
                    {lead.campaign_name && (
                      <p className="text-xs truncate max-w-[160px] mt-0.5" style={{ color: 'var(--muted)' }}>
                        {lead.campaign_name}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-4 text-xs" style={{ color: 'var(--muted)' }}>
                    {prettyDate(lead.created_at)}
                  </td>
                  <td className="px-5 py-4">
                    <button
                      onClick={e => { e.stopPropagation(); setSelectedId(lead.id); }}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors"
                      style={{ background: 'var(--primary-muted)', color: 'var(--primary)', borderColor: 'var(--primary)' }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--primary)'; (e.currentTarget as HTMLElement).style.color = '#fff'; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--primary-muted)'; (e.currentTarget as HTMLElement).style.color = 'var(--primary)'; }}>
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between px-5 py-3 border-t"
        style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <span className="text-xs" style={{ color: 'var(--muted)' }}>
          {leads.length} leads &nbsp;&middot;&nbsp; Page {page + 1}
        </span>
        <div className="flex gap-2">
          <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-30 transition-colors border"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            Previous
          </button>
          <button onClick={() => setPage(p => p + 1)} disabled={leads.length < PAGE_SIZE}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-30 transition-colors"
            style={{ background: 'var(--primary)', color: '#fff' }}>
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
