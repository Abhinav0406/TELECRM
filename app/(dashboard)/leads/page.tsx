'use client';

import { useEffect, useState, useCallback, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { createClient, type Lead, STAGE_LABELS, STAGES } from '@/lib/supabase';
import LeadDetail from '@/components/LeadDetail';

const SOURCE_LABELS: Record<string, string> = {
  meta: 'Meta Ads',
  google_sheets: 'Google Sheets',
  manual: 'Manual',
};

const STAGE_BADGE: Record<string, { border: string; bg: string; color: string }> = {
  incoming:        { border: '#BFDBFE', bg: '#EFF6FF', color: '#1D4ED8' },
  screening:       { border: '#DDD6FE', bg: '#F5F3FF', color: '#6D28D9' },
  processing:      { border: '#A5F3FC', bg: '#ECFEFF', color: '#0E7490' },
  pre_visit:       { border: '#FDE68A', bg: '#FFFBEB', color: '#92400E' },
  post_visit:      { border: '#FDBA74', bg: '#FFF7ED', color: '#9A3412' },
  deal_closed:     { border: '#86EFAC', bg: '#F0FDF4', color: '#14532D' },
  general_enquiry: { border: '#99F6E4', bg: '#F0FDFA', color: '#134E4A' },
  junk:            { border: '#E0DDD6', bg: '#F5F4F0', color: '#8C8B85' },
};

function LeadsPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();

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
  const [vcFilter, setVcFilter] = useState(false);
  const [untouched, setUntouched] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 25;

  // Bulk action state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [telecallers, setTelecallers] = useState<{ id: string; display_name: string }[]>([]);
  const [showBulkAssign, setShowBulkAssign] = useState(false);
  const [showBulkStage, setShowBulkStage] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMsg, setBulkMsg] = useState('');

  const calendarRef = useRef<HTMLDivElement>(null);
  const stageDropRef = useRef<HTMLDivElement>(null);

  // Load telecallers for bulk assign
  useEffect(() => {
    const supabase = createClient();
    supabase.from('profiles').select('id, display_name').eq('is_active', true)
      .then(({ data }) => setTelecallers((data as { id: string; display_name: string }[]) ?? []));
  }, []);

  // Auto-open lead from URL ?open=ID (from global search)
  useEffect(() => {
    const openId = searchParams.get('open');
    if (openId) { setSelectedId(openId); router.replace('/leads'); }
  }, [searchParams, router]);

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

  const loadLeads = useCallback(async () => {
    setLoading(true); setError('');
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setLoading(false); return; }

    const LEAD_COLS = 'id, contact_id, name, phone, source, campaign_name, adset_name, ad_name, stage, created_at, assigned_to, assigned_at, first_response_at, first_response_sla_due_at, first_response_work_minutes, first_response_sla_met';
    let query = supabase.from('leads').select(LEAD_COLS).order('created_at', { ascending: false }).range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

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
      const [{ data: actVC }, { data: actVc2 }, { data: noteVC }, { data: vcDefs }] = await Promise.all([
        supabase.from('lead_activities').select('lead_id').ilike('summary', '%video call%'),
        supabase.from('lead_activities').select('lead_id').ilike('summary', '%vc%'),
        supabase.from('lead_notes').select('lead_id').ilike('body', '%video call%'),
        supabase.from('custom_field_definitions').select('id').ilike('label', '%video call%').eq('is_active', true).limit(5),
      ]);
      const idSet = new Set<string>();
      (actVC ?? []).forEach((r: { lead_id: string }) => idSet.add(r.lead_id));
      (actVc2 ?? []).forEach((r: { lead_id: string }) => idSet.add(r.lead_id));
      (noteVC ?? []).forEach((r: { lead_id: string }) => idSet.add(r.lead_id));
      if (vcDefs && vcDefs.length > 0) {
        const { data: vcVals } = await supabase.from('lead_custom_field_values').select('lead_id').in('field_definition_id', vcDefs.map((d: { id: string }) => d.id)).not('value_json', 'is', null).neq('value_json', '""').neq('value_json', 'null');
        (vcVals ?? []).forEach((r: { lead_id: string }) => idSet.add(r.lead_id));
      }
      const vcLeadIds = [...idSet];
      if (vcLeadIds.length === 0) { setLeads([]); setLoading(false); return; }
      query = query.in('id', vcLeadIds);
    }

    const { data, error: err } = await query;
    if (err) setError(`${err.code}: ${err.message}`);
    setLeads((data as Lead[]) ?? []);
    setLoading(false);

    const { count } = await supabase.from('leads').select('id', { count: 'exact', head: true }).eq('stage', 'incoming').is('first_response_at', null);
    setUntouched(count ?? 0);
  }, [page, stageFilter, search, dateFilter, dateFrom, dateTo, vcFilter]);

  useEffect(() => { void loadLeads(); }, [loadLeads]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel('leads-list-realtime').on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, () => { void loadLeads(); }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [loadLeads]);

  // ── Bulk action helpers ──────────────────────────────────────────────────────
  const allSelected = leads.length > 0 && leads.every(l => selectedIds.has(l.id));

  function toggleAll() {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(leads.map(l => l.id)));
  }

  function toggleOne(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function exportCSV() {
    const rows = leads.filter(l => selectedIds.has(l.id));
    const headers = ['Name', 'Phone', 'Stage', 'Source', 'Campaign', 'Ad Set', 'Ad', 'Created At'];
    const csv = [headers.join(','), ...rows.map(l => [
      `"${l.name}"`, `"${l.phone}"`, l.stage, l.source,
      `"${l.campaign_name ?? ''}"`, `"${l.adset_name ?? ''}"`, `"${l.ad_name ?? ''}"`, l.created_at
    ].join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `leads_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  async function doBulkAssign(telecallerId: string) {
    setBulkBusy(true); setBulkMsg('');
    const supabase = createClient();
    const { error } = await supabase.from('leads').update({ assigned_to: telecallerId, assigned_at: new Date().toISOString() }).in('id', [...selectedIds]);
    if (error) { setBulkMsg(error.message); setBulkBusy(false); return; }
    setShowBulkAssign(false); setSelectedIds(new Set()); void loadLeads();
    setBulkBusy(false);
  }

  async function doBulkStage(stage: string) {
    setBulkBusy(true); setBulkMsg('');
    const supabase = createClient();
    const { error } = await supabase.from('leads').update({ stage }).in('id', [...selectedIds]);
    if (error) { setBulkMsg(error.message); setBulkBusy(false); return; }
    setShowBulkStage(false); setSelectedIds(new Set()); void loadLeads();
    setBulkBusy(false);
  }

  function prettyDate(d: string) {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  // Esc → back to leads list
  useEffect(() => {
    if (!selectedId) return;
    function handler(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelectedId(null);
    }
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [selectedId]);

  if (selectedId) {
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'var(--bg)', overflowY: 'auto' }}>
        <LeadDetail leadId={selectedId} onClose={() => setSelectedId(null)} onRefresh={loadLeads} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg)' }}>

      {/* ── Bulk Assign Modal ── */}
      {showBulkAssign && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowBulkAssign(false)}>
          <div style={{ background: '#fff', borderRadius: 14, padding: 24, minWidth: 340, maxWidth: 440, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>Assign Telecaller</h3>
            <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--muted)' }}>Assign {selectedIds.size} selected lead{selectedIds.size > 1 ? 's' : ''} to:</p>
            {bulkMsg && <p style={{ fontSize: 12, color: '#DC2626', marginBottom: 10 }}>{bulkMsg}</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
              {telecallers.map(t => (
                <button key={t.id} onClick={() => void doBulkAssign(t.id)} disabled={bulkBusy}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer', textAlign: 'left' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface2)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface)'; }}>
                  <div style={{ width: 30, height: 30, borderRadius: 7, background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
                    {(t.display_name ?? 'U').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{t.display_name}</span>
                </button>
              ))}
              {telecallers.length === 0 && <p style={{ fontSize: 13, color: 'var(--muted)', textAlign: 'center', padding: 16 }}>No active telecallers found</p>}
            </div>
            <button onClick={() => setShowBulkAssign(false)} style={{ marginTop: 16, width: '100%', padding: '8px', borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}

      {/* ── Bulk Stage Modal ── */}
      {showBulkStage && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowBulkStage(false)}>
          <div style={{ background: '#fff', borderRadius: 14, padding: 24, minWidth: 340, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>Change Stage</h3>
            <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--muted)' }}>Move {selectedIds.size} selected lead{selectedIds.size > 1 ? 's' : ''} to:</p>
            {bulkMsg && <p style={{ fontSize: 12, color: '#DC2626', marginBottom: 10 }}>{bulkMsg}</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {STAGES.map(s => {
                const badge = STAGE_BADGE[s];
                return (
                  <button key={s} onClick={() => void doBulkStage(s)} disabled={bulkBusy}
                    style={{ padding: '7px 14px', borderRadius: 20, border: `1px solid ${badge?.border ?? 'var(--border)'}`, background: badge?.bg ?? 'var(--surface2)', color: badge?.color ?? 'var(--text)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    {STAGE_LABELS[s]}
                  </button>
                );
              })}
            </div>
            <button onClick={() => setShowBulkStage(false)} style={{ marginTop: 16, width: '100%', padding: '8px', borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}

      {/* ── Page header ── */}
      <div style={{ padding: '16px 24px 0' }}>
        {error && <p style={{ fontSize: 11, marginBottom: 10, padding: '7px 12px', borderRadius: 6, fontFamily: 'monospace', color: '#DC2626', background: '#FEF2F2', border: '1px solid #FECACA' }}>{error}</p>}
        {untouched > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: '7px 12px', borderRadius: 8, fontSize: 12, fontWeight: 500, background: '#FFFBEB', color: '#92400E', border: '1px solid #FDE68A' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            <span><strong>{untouched} leads</strong> in Incoming have never been called — assign or move to Junk</span>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <p style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)', margin: '0 0 2px' }}>All Leads</p>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)', margin: 0, lineHeight: 1 }}>Leads</h1>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {/* Search */}
            <div style={{ position: 'relative' }}>
              <svg style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', pointerEvents: 'none' }} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input type="text" placeholder="Search name or phone..." value={search} onChange={e => { setSearch(e.target.value); setPage(0); }}
                style={{ height: 32, paddingLeft: 30, paddingRight: 12, fontSize: 12, border: '1px solid var(--border)', borderRadius: 7, outline: 'none', background: 'var(--surface)', color: 'var(--text)', width: 210 }}
                onFocus={e => (e.currentTarget.style.borderColor = '#111111')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')} />
            </div>

            {/* Date filter */}
            <div style={{ position: 'relative' }} ref={calendarRef}>
              <button onClick={() => setShowCalendar(c => !c)}
                style={{ height: 32, padding: '0 10px', fontSize: 12, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, minWidth: 118, borderColor: showCalendar ? '#111111' : 'var(--border)' }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--muted)', flexShrink: 0 }}><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <span style={{ flex: 1, textAlign: 'left', fontSize: 13 }}>
                  {dateFilter === 'all' ? 'All time' : dateFilter === '1' ? 'Today' : dateFilter === '7' ? 'Last 7 days' : dateFilter === '30' ? 'Last 30 days' : dateFrom || dateTo ? `${dateFrom || '…'} → ${dateTo || '…'}` : 'Custom'}
                </span>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: showCalendar ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s', flexShrink: 0 }}><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              {showCalendar && (
                <div style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 20, background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: 16, minWidth: 230, boxShadow: '0 8px 24px rgba(0,0,0,0.10)' }}>
                  <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>Quick select</p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 14 }}>
                    {[{ label: 'All time', value: 'all' }, { label: 'Today', value: '1' }, { label: 'Last 7 days', value: '7' }, { label: 'Last 30 days', value: '30' }].map(opt => (
                      <button key={opt.value} onClick={() => { setDateFilter(opt.value); setDateFrom(''); setDateTo(''); setPage(0); setShowCalendar(false); }}
                        style={{ fontSize: 12, fontWeight: 500, padding: '7px 10px', borderRadius: 7, border: '1px solid', textAlign: 'left', cursor: 'pointer', borderColor: dateFilter === opt.value ? '#111111' : 'var(--border)', background: dateFilter === opt.value ? '#111111' : 'var(--surface2)', color: dateFilter === opt.value ? '#fff' : 'var(--text)' }}>
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>Custom range</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {[{ label: 'From', val: dateFrom, set: (v: string) => { setDateFrom(v); setDateFilter('custom'); setPage(0); } }, { label: 'To', val: dateTo, set: (v: string) => { setDateTo(v); setDateFilter('custom'); setPage(0); } }].map(f => (
                      <div key={f.label}>
                        <label style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>{f.label}</label>
                        <input type="date" value={f.val} onChange={e => f.set(e.target.value)}
                          style={{ width: '100%', height: 32, padding: '0 10px', fontSize: 12, border: '1px solid var(--border)', borderRadius: 6, outline: 'none', background: 'var(--surface2)', color: 'var(--text)' }}
                          onFocus={e => (e.currentTarget.style.borderColor = '#111111')}
                          onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')} />
                      </div>
                    ))}
                  </div>
                  {(dateFrom || dateTo) && (
                    <button onClick={() => { setDateFrom(''); setDateTo(''); setDateFilter('all'); setPage(0); }}
                      style={{ marginTop: 10, width: '100%', fontSize: 12, fontWeight: 500, padding: '6px', borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', cursor: 'pointer' }}>
                      Clear range
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Stage filter */}
            <div style={{ position: 'relative' }} ref={stageDropRef}>
              <button onClick={() => setShowStageDrop(o => !o)}
                style={{ height: 32, padding: '0 8px 0 10px', fontSize: 12, border: '1px solid', borderRadius: 7, background: 'var(--surface)', color: stageFilter ? 'var(--text)' : 'var(--muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, minWidth: 118, borderColor: showStageDrop ? '#111111' : 'var(--border)' }}>
                <span style={{ flex: 1, textAlign: 'left', fontSize: 13 }}>{stageFilter ? STAGE_LABELS[stageFilter] : 'All stages'}</span>
                <svg style={{ transform: `rotate(${showStageDrop ? 180 : 0}deg)`, transition: 'transform 0.15s', flexShrink: 0 }} width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              {showStageDrop && (
                <div style={{ position: 'absolute', zIndex: 20, right: 0, top: 'calc(100% + 4px)', background: '#fff', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', minWidth: 160, boxShadow: '0 8px 20px rgba(0,0,0,0.09)' }}>
                  {[{ value: '', label: 'All stages' }, ...STAGES.map(s => ({ value: s, label: STAGE_LABELS[s] }))].map(opt => (
                    <button key={opt.value} onClick={() => { setStageFilter(opt.value); setVcFilter(false); setPage(0); setShowStageDrop(false); }}
                      style={{ width: '100%', padding: '8px 14px', fontSize: 13, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: 'none', background: stageFilter === opt.value ? '#F5F4F0' : 'transparent', color: stageFilter === opt.value ? '#111111' : opt.value ? 'var(--text)' : 'var(--muted)', fontWeight: stageFilter === opt.value ? 600 : 400 }}
                      onMouseEnter={e => { if (stageFilter !== opt.value) (e.currentTarget as HTMLButtonElement).style.background = '#F5F4F0'; }}
                      onMouseLeave={e => { if (stageFilter !== opt.value) (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; }}>
                      {opt.label}
                      {stageFilter === opt.value && opt.value && <svg style={{ marginLeft: 'auto' }} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filter pills */}
        <div style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 12, alignItems: 'center' }}>
          <button onClick={() => { setVcFilter(v => !v); setStageFilter(''); setPage(0); }}
            style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 20, border: '1px solid', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, background: vcFilter ? '#111111' : 'var(--surface)', color: vcFilter ? '#fff' : 'var(--muted)', borderColor: vcFilter ? '#111111' : 'var(--border)', transition: 'all 0.12s' }}>
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
            Video Call
          </button>
          <div style={{ width: 1, height: 16, background: 'var(--border)', flexShrink: 0 }} />
          {STAGES.map(s => {
            const badge = STAGE_BADGE[s];
            const isActive = stageFilter === s;
            return (
              <button key={s} onClick={() => { setStageFilter(stageFilter === s ? '' : s); setVcFilter(false); setPage(0); }}
                style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, padding: '4px 11px', borderRadius: 20, border: '1px solid', cursor: 'pointer', transition: 'all 0.12s', background: isActive ? '#111111' : badge?.bg ?? 'var(--surface)', color: isActive ? '#fff' : badge?.color ?? 'var(--text)', borderColor: isActive ? '#111111' : badge?.border ?? 'var(--border)' }}>
                {STAGE_LABELS[s]}
              </button>
            );
          })}
          {(vcFilter || stageFilter) && (
            <button onClick={() => { setVcFilter(false); setStageFilter(''); setPage(0); }}
              style={{ flexShrink: 0, fontSize: 11, fontWeight: 500, padding: '4px 10px', borderRadius: 20, border: '1px solid var(--border)', cursor: 'pointer', background: 'transparent', color: 'var(--muted)', marginLeft: 2 }}>
              ✕ Clear
            </button>
          )}
        </div>
      </div>

      {/* ── Table ── */}
      <div style={{ flex: 1, overflow: 'auto', padding: '0 24px 8px' }}>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160 }}>
              <div style={{ width: 20, height: 20, borderRadius: '50%', border: '2px solid #111111', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} />
            </div>
          ) : leads.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 160, gap: 8 }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--border)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', margin: 0 }}>No leads found</p>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>Try adjusting your search or filters</p>
            </div>
          ) : (
            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--surface2)' }}>
                  <th style={{ width: 44, padding: '8px 0 8px 16px', borderBottom: '1px solid var(--border)' }}>
                    <input type="checkbox" checked={allSelected} onChange={toggleAll}
                      style={{ width: 15, height: 15, cursor: 'pointer', accentColor: '#111111' }} />
                  </th>
                  {[['Name & Phone', '28%'], ['Stage', '13%'], ['Source', '28%'], ['Date', '13%'], ['', '14%']].map(([h, w]) => (
                    <th key={h} style={{ textAlign: 'left', padding: '8px 16px', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', borderBottom: '1px solid var(--border)', width: w }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, i) => {
                  const badge = STAGE_BADGE[lead.stage];
                  const isChecked = selectedIds.has(lead.id);
                  return (
                    <tr key={lead.id}
                      style={{ background: isChecked ? '#F5F8FF' : 'var(--surface)', borderBottom: i < leads.length - 1 ? '1px solid var(--border)' : 'none', cursor: 'pointer', transition: 'background 0.1s' }}
                      onClick={() => setSelectedId(lead.id)}
                      onMouseEnter={e => { if (!isChecked) (e.currentTarget as HTMLElement).style.background = 'var(--surface2)'; }}
                      onMouseLeave={e => { if (!isChecked) (e.currentTarget as HTMLElement).style.background = 'var(--surface)'; }}>
                      <td style={{ padding: '10px 0 10px 16px' }} onClick={e => toggleOne(lead.id, e)}>
                        <input type="checkbox" checked={isChecked} onChange={() => {}} style={{ width: 15, height: 15, cursor: 'pointer', accentColor: '#111111' }} />
                      </td>
                      <td style={{ padding: '10px 16px' }}>
                        <p style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)', margin: 0 }}>{lead.name}</p>
                        <p style={{ fontSize: 11, color: 'var(--muted)', margin: '1px 0 0' }}>{lead.phone}</p>
                      </td>
                      <td style={{ padding: '10px 16px' }}>
                        <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, border: '1px solid', background: badge?.bg ?? 'var(--surface2)', color: badge?.color ?? 'var(--muted)', borderColor: badge?.border ?? 'var(--border)' }}>
                          {STAGE_LABELS[lead.stage] ?? lead.stage}
                        </span>
                      </td>
                      <td style={{ padding: '10px 16px' }}>
                        <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--text)', margin: 0 }}>{SOURCE_LABELS[lead.source] ?? lead.source}</p>
                        {(lead.campaign_name || lead.adset_name || lead.ad_name) && (
                          <p style={{ fontSize: 11, color: 'var(--muted)', margin: '1px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>
                            {[lead.campaign_name, lead.adset_name, lead.ad_name].filter(Boolean).join(' | ')}
                          </p>
                        )}
                      </td>
                      <td style={{ padding: '10px 16px', fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{prettyDate(lead.created_at)}</td>
                      <td style={{ padding: '10px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {!lead.first_response_at && lead.stage === 'incoming' && (
                            <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#DC2626', flexShrink: 0, boxShadow: '0 0 0 3px rgba(220,38,38,0.2)' }} title="Never contacted" />
                          )}
                          <button onClick={e => { e.stopPropagation(); setSelectedId(lead.id); }}
                            style={{ fontSize: 11, fontWeight: 500, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.1s' }}
                            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = '#111111'; (e.currentTarget as HTMLButtonElement).style.color = '#fff'; (e.currentTarget as HTMLButtonElement).style.borderColor = '#111111'; }}
                            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--text)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)'; }}>
                            View Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Bulk action floating bar ── */}
      {selectedIds.size > 0 && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 40, background: '#111111', color: '#fff', borderRadius: 12, padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 8px 32px rgba(0,0,0,0.28)', minWidth: 420 }}>
          <span style={{ fontSize: 13, fontWeight: 700, marginRight: 4 }}>{selectedIds.size} selected</span>
          <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.2)' }} />
          <button onClick={() => setShowBulkAssign(true)}
            style={{ height: 32, padding: '0 14px', borderRadius: 7, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.18)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            Assign
          </button>
          <button onClick={() => setShowBulkStage(true)}
            style={{ height: 32, padding: '0 14px', borderRadius: 7, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.18)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
            Change Stage
          </button>
          <button onClick={exportCSV}
            style={{ height: 32, padding: '0 14px', borderRadius: 7, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.18)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Export CSV
          </button>
          <div style={{ flex: 1 }} />
          <button onClick={() => setSelectedIds(new Set())}
            style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid rgba(255,255,255,0.2)', background: 'transparent', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      )}

      {/* ── Pagination ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, padding: '8px 24px 12px' }}>
        <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
          style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, fontWeight: 500, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: page === 0 ? 'default' : 'pointer', opacity: page === 0 ? 0.3 : 1 }}>
          ← Prev
        </button>
        <span style={{ fontSize: 12, color: 'var(--muted)', padding: '0 4px' }}>Page {page + 1}</span>
        <button onClick={() => setPage(p => p + 1)} disabled={leads.length < PAGE_SIZE}
          style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: 'none', background: '#111111', color: '#fff', cursor: leads.length < PAGE_SIZE ? 'default' : 'pointer', opacity: leads.length < PAGE_SIZE ? 0.3 : 1 }}>
          Next →
        </button>
      </div>
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}><div style={{ width: 20, height: 20, borderRadius: '50%', border: '2px solid #111', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} /></div>}>
      <LeadsPageInner />
    </Suspense>
  );
}
