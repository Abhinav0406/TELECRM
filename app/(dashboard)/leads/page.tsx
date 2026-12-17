'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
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
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showCalendar, setShowCalendar] = useState(false);
  const [showStageDrop, setShowStageDrop] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);
  const stageDropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showCalendar) return;
    function handler(e: MouseEvent) {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) setShowCalendar(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showCalendar]);

  useEffect(() => {
    if (!showStageDrop) return;
    function handler(e: MouseEvent) {
      if (stageDropRef.current && !stageDropRef.current.contains(e.target as Node)) setShowStageDrop(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showStageDrop]);
  const [vcFilter, setVcFilter] = useState(false);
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
    if (dateFilter === 'custom') {
      if (dateFrom) query = query.gte('created_at', new Date(dateFrom).toISOString());
      if (dateTo) query = query.lte('created_at', new Date(dateTo + 'T23:59:59').toISOString());
    } else if (dateFilter !== 'all') {
      const days = dateFilter === '1' ? 1 : dateFilter === '7' ? 7 : 30;
      query = query.gte('created_at', new Date(Date.now() - days * 86400000).toISOString());
    }

    if (vcFilter) {
      // Find VC custom field — exact label "Video Call" or "vc" (case-insensitive)
      const { data: vcDefs } = await supabase
        .from('custom_field_definitions')
        .select('id')
        .or('label.ilike.video call,label.eq.vc,label.eq.VC')
        .eq('is_active', true)
        .limit(5);
      if (!vcDefs || vcDefs.length === 0) {
        // No VC field defined — show nothing
        setLeads([]); setLoading(false); return;
      }
      const vcFieldIds = vcDefs.map((d: { id: string }) => d.id);
      const { data: vcVals } = await supabase
        .from('lead_custom_field_values')
        .select('lead_id')
        .in('field_definition_id', vcFieldIds)
        .not('value_json', 'is', null)
        .neq('value_json', '""')
        .neq('value_json', 'null');
      const vcLeadIds = [...new Set((vcVals ?? []).map((v: { lead_id: string }) => v.lead_id))];
      if (vcLeadIds.length === 0) { setLeads([]); setLoading(false); return; }
      query = query.in('id', vcLeadIds);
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
  }, [page, stageFilter, search, dateFilter, dateFrom, dateTo, vcFilter]);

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

  // Full-screen detail view — covers the entire viewport including the sidebar header
  if (selectedId) {
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'var(--bg)', overflowY: 'auto' }}>
        <LeadDetail leadId={selectedId} onClose={() => setSelectedId(null)} onRefresh={loadLeads} />
      </div>
    );
  }

  // Lead list view
  return (
    <div className="flex flex-col h-full" style={{ background: '#F3F4F6' }}>

      {/* ── Controls bar ── */}
      <div className="px-5 pt-4 pb-3 bg-white border-b" style={{ borderColor: '#E5E7EB' }}>
        {error && (
          <p className="text-xs mb-3 px-3 py-2 rounded-lg font-mono" style={{ color: '#DC2626', background: '#FEF2F2' }}>{error}</p>
        )}
        {untouched > 0 && (
          <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg text-xs font-medium"
            style={{ background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A' }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <span><strong>{untouched} leads</strong> in Incoming have never been called — assign or move to Junk</span>
          </div>
        )}

        {/* Search + filters row */}
        <div className="flex gap-2 items-center">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#9CA3AF' }}>
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <input
              type="text"
              placeholder="Search by name or phone..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(0); }}
              className="w-full h-9 pl-9 pr-4 text-sm outline-none border rounded-lg transition-colors"
              style={{ background: '#fff', borderColor: '#E5E7EB', color: '#111827' }}
              onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
              onBlur={e => (e.currentTarget.style.borderColor = '#E5E7EB')}
            />
          </div>
          {/* Date filter with calendar */}
          <div className="relative" ref={calendarRef}>
            <button
              onClick={() => setShowCalendar(c => !c)}
              className="h-9 px-3 text-sm border rounded-lg flex items-center gap-2 transition-colors hover:bg-gray-50"
              style={{ background: showCalendar ? '#EEF2FF' : '#fff', borderColor: showCalendar ? '#6366F1' : '#E5E7EB', color: '#374151', minWidth: 130 }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#6B7280', flexShrink: 0 }}>
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span className="flex-1 text-left">
                {dateFilter === 'all' ? 'All time'
                  : dateFilter === '1' ? 'Today'
                  : dateFilter === '7' ? 'Last 7 days'
                  : dateFilter === '30' ? 'Last 30 days'
                  : dateFrom || dateTo ? `${dateFrom || '…'} → ${dateTo || '…'}`
                  : 'Custom range'}
              </span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                style={{ transform: showCalendar ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s', flexShrink: 0 }}>
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>

            {showCalendar && (
              <div className="absolute right-0 top-10 z-20 bg-white rounded-xl border shadow-lg p-4"
                style={{ borderColor: '#E5E7EB', minWidth: 240, boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>
                {/* Quick presets */}
                <p className="text-xs font-semibold mb-2" style={{ color: '#6B7280' }}>Quick select</p>
                <div className="grid grid-cols-2 gap-1.5 mb-4">
                  {[
                    { label: 'All time', value: 'all' },
                    { label: 'Today', value: '1' },
                    { label: 'Last 7 days', value: '7' },
                    { label: 'Last 30 days', value: '30' },
                  ].map(opt => (
                    <button key={opt.value}
                      onClick={() => { setDateFilter(opt.value); setDateFrom(''); setDateTo(''); setPage(0); setShowCalendar(false); }}
                      className="text-xs font-medium px-3 py-2 rounded-lg border transition-colors text-left"
                      style={{
                        background: dateFilter === opt.value && dateFilter !== 'custom' ? '#EEF2FF' : '#F9FAFB',
                        borderColor: dateFilter === opt.value && dateFilter !== 'custom' ? '#6366F1' : '#E5E7EB',
                        color: dateFilter === opt.value && dateFilter !== 'custom' ? '#4F46E5' : '#374151',
                      }}>
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Custom range */}
                <p className="text-xs font-semibold mb-2" style={{ color: '#6B7280' }}>Custom range</p>
                <div className="space-y-2">
                  <div>
                    <label className="text-xs block mb-1" style={{ color: '#9CA3AF' }}>From</label>
                    <input type="date" value={dateFrom}
                      onChange={e => { setDateFrom(e.target.value); setDateFilter('custom'); setPage(0); }}
                      className="w-full h-8 px-2.5 text-sm border rounded-lg outline-none"
                      style={{ background: '#F9FAFB', borderColor: '#E5E7EB', color: '#374151' }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                      onBlur={e => (e.currentTarget.style.borderColor = '#E5E7EB')} />
                  </div>
                  <div>
                    <label className="text-xs block mb-1" style={{ color: '#9CA3AF' }}>To</label>
                    <input type="date" value={dateTo}
                      onChange={e => { setDateTo(e.target.value); setDateFilter('custom'); setPage(0); }}
                      className="w-full h-8 px-2.5 text-sm border rounded-lg outline-none"
                      style={{ background: '#F9FAFB', borderColor: '#E5E7EB', color: '#374151' }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                      onBlur={e => (e.currentTarget.style.borderColor = '#E5E7EB')} />
                  </div>
                </div>
                {(dateFrom || dateTo) && (
                  <button onClick={() => { setDateFrom(''); setDateTo(''); setDateFilter('all'); setPage(0); }}
                    className="mt-3 w-full text-xs font-medium py-1.5 rounded-lg border"
                    style={{ borderColor: '#E5E7EB', color: '#6B7280' }}>
                    Clear range
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="relative" ref={stageDropRef}>
            <button onClick={() => setShowStageDrop(o => !o)}
              className="h-9 pl-3 pr-8 text-sm border rounded-lg flex items-center gap-2 transition-colors"
              style={{ background: '#fff', borderColor: showStageDrop ? '#6366F1' : '#E5E7EB', color: stageFilter ? '#111827' : '#6B7280', minWidth: 130 }}>
              <span className="flex-1 text-left truncate">{stageFilter ? STAGE_LABELS[stageFilter] : 'All stages'}</span>
              <svg className="flex-shrink-0" style={{ transform: `rotate(${showStageDrop ? 180 : 0}deg)`, transition: 'transform 0.15s' }} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            {showStageDrop && (
              <div className="absolute z-20 mt-1 bg-white border rounded-xl shadow-lg overflow-hidden"
                style={{ borderColor: '#E5E7EB', top: '100%', minWidth: 160 }}>
                {[{ value: '', label: 'All stages' }, ...STAGES.map(s => ({ value: s, label: STAGE_LABELS[s] }))].map(opt => (
                  <button key={opt.value}
                    onClick={() => { setStageFilter(opt.value); setPage(0); setShowStageDrop(false); }}
                    className="w-full px-3 py-2 text-sm text-left flex items-center gap-2 hover:bg-indigo-50 transition-colors"
                    style={{ color: stageFilter === opt.value ? '#4F46E5' : opt.value ? '#111827' : '#6B7280', background: stageFilter === opt.value ? '#EEF2FF' : 'transparent', fontWeight: stageFilter === opt.value ? 600 : 400 }}>
                    {opt.value && <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: stageFilter === opt.value ? '#4F46E5' : '#D1D5DB' }} />}
                    {opt.label}
                    {stageFilter === opt.value && opt.value && <svg className="ml-auto" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Stage pill filters */}
        <div className="flex gap-1.5 mt-2.5 overflow-x-auto">
          <button
            onClick={() => { setVcFilter(v => !v); setPage(0); }}
            className="flex-shrink-0 text-xs font-semibold px-3 py-1 rounded-full transition-all flex items-center gap-1.5"
            style={{ background: vcFilter ? '#4F46E5' : '#F3F4F6', color: vcFilter ? '#fff' : '#6B7280', border: `1px solid ${vcFilter ? '#4F46E5' : '#E5E7EB'}` }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
            Video Call
          </button>
          {STAGES.map(s => (
            <button key={s}
              onClick={() => { setStageFilter(stageFilter === s ? '' : s); setPage(0); }}
              className={`flex-shrink-0 text-xs font-semibold px-3 py-1 rounded-full transition-all ${STAGE_COLORS[s]}`}
              style={{ opacity: stageFilter && stageFilter !== s ? 0.3 : 1 }}>
              {STAGE_LABELS[s]}
            </button>
          ))}
          {stageFilter && (
            <button onClick={() => { setStageFilter(''); setPage(0); }}
              className="flex-shrink-0 text-xs font-medium px-2.5 py-1 rounded-full border"
              style={{ borderColor: '#D1D5DB', color: '#6B7280', background: '#fff' }}>
              ✕ Clear
            </button>
          )}
        </div>
      </div>

      {/* ── Table ── */}
      <div className="flex-1 overflow-auto p-5">
        <div className="rounded-xl overflow-hidden bg-white" style={{ border: '1px solid #E5E7EB', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          {loading ? (
            <div className="flex items-center justify-center h-40">
              <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: '#4F46E5' }} />
            </div>
          ) : leads.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-2">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#D1D5DB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
              </svg>
              <p className="text-sm font-medium" style={{ color: '#374151' }}>No leads found</p>
              <p className="text-xs" style={{ color: '#9CA3AF' }}>Try adjusting your search or filters</p>
            </div>
          ) : (
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr style={{ background: '#F9FAFB' }}>
                  {['Name & Phone', 'Stage', 'Source', 'Date', ''].map(h => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide"
                      style={{ color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map(lead => (
                  <tr key={lead.id}
                    className="cursor-pointer transition-colors"
                    style={{ background: '#fff', borderBottom: '1px solid #F3F4F6' }}
                    onClick={() => setSelectedId(lead.id)}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = '#F5F3FF'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = '#fff'; }}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-sm" style={{ color: '#111827' }}>{lead.name}</p>
                      <p className="text-xs mt-0.5" style={{ color: '#6B7280' }}>{lead.phone}</p>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STAGE_COLORS[lead.stage] ?? ''}`}>
                        {STAGE_LABELS[lead.stage] ?? lead.stage}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-xs font-medium" style={{ color: '#111827' }}>
                        {SOURCE_LABELS[lead.source] ?? lead.source}
                      </p>
                      {(lead.campaign_name || lead.adset_name || lead.ad_name) && (
                        <p className="text-xs truncate max-w-[180px] mt-0.5" style={{ color: '#9CA3AF' }}>
                          {[lead.campaign_name, lead.adset_name, lead.ad_name].filter(Boolean).join(' | ')}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs whitespace-nowrap" style={{ color: '#6B7280' }}>
                      {prettyDate(lead.created_at)}
                    </td>
                    <td className="px-5 py-3">
                      <button
                        onClick={e => { e.stopPropagation(); setSelectedId(lead.id); }}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap"
                        style={{ background: '#EEF2FF', color: '#4F46E5', borderColor: '#C7D2FE' }}
                        onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = '#4F46E5'; (e.currentTarget as HTMLButtonElement).style.color = '#fff'; }}
                        onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = '#EEF2FF'; (e.currentTarget as HTMLButtonElement).style.color = '#4F46E5'; }}>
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

      {/* ── Pagination ── */}
      <div className="flex items-center justify-between px-5 py-3 bg-white border-t" style={{ borderColor: '#E5E7EB' }}>
        <span className="text-xs" style={{ color: '#6B7280' }}>
          {leads.length} leads &nbsp;·&nbsp; Page {page + 1}
        </span>
        <div className="flex gap-2">
          <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
            className="px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-30 border transition-colors"
            style={{ background: '#fff', borderColor: '#E5E7EB', color: '#374151' }}>
            ← Previous
          </button>
          <button onClick={() => setPage(p => p + 1)} disabled={leads.length < PAGE_SIZE}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-30 transition-colors text-white"
            style={{ background: '#4F46E5' }}>
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}
