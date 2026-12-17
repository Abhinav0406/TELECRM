'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createClient, STAGE_LABELS, STAGES, type FollowUp, type StoreVisit } from '@/lib/supabase';


interface Props {
  leadId: string;
  onClose: () => void;
  onRefresh: () => void;
}

type LeadFull = {
  id: string; name: string; phone: string; stage: string; source: string;
  campaign_name: string | null; adset_name: string | null; ad_name: string | null;
  created_at: string; assigned_to: string | null; assigned_at: string | null;
  first_response_at: string | null; first_response_sla_due_at?: string | null;
  first_response_sla_met?: boolean | null; contact_id: string | null;
  profiles?: { display_name: string | null };
};

type FieldDef = {
  id: string; label: string; field_key: string; field_type: string;
  options: string[]; is_required: boolean; display_order: number;
};

type FieldValue = {
  field_definition_id: string;
  value_json: unknown;
};

type Activity = {
  id: string; kind: 'activity' | 'note';
  activity_type?: string; summary?: string;
  body?: string;
  created_at: string;
  profiles?: { display_name: string | null };
};



export default function LeadDetail({ leadId, onClose, onRefresh }: Props) {
  const [lead, setLead] = useState<LeadFull | null>(null);
  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, unknown>>({});
  const [timeline, setTimeline] = useState<Activity[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [visits, setVisits] = useState<StoreVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [newStage, setNewStage] = useState('');
  const [reason, setReason] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [callNote, setCallNote] = useState('');
  const [noteText, setNoteText] = useState('');
  const [msg, setMsg] = useState('');

  // Custom fields: all editable at once
  const [fieldEdits, setFieldEdits] = useState<Record<string, unknown>>({});
  const [fieldsSaved, setFieldsSaved] = useState(false);

  // Search state
  const [fieldSearch, setFieldSearch] = useState('');
  const [activitySearch] = useState('');
  const [showFieldSearch, setShowFieldSearch] = useState(false);

  // Collapsible cards
  const [moveStageOpen, setMoveStageOpen] = useState(false);

  // Custom dropdown open states
  const [stageDropOpen, setStageDropOpen] = useState(false);
  const [openFieldDrop, setOpenFieldDrop] = useState<string | null>(null);
  const stageDropRef = useRef<HTMLDivElement>(null);
  const fieldDropRef = useRef<HTMLDivElement>(null);

  // Follow-up CRUD state
  const [fuShowCreate, setFuShowCreate] = useState(false);
  const [fuDueAt, setFuDueAt] = useState('');
  const [fuNote, setFuNote] = useState('');
  const [fuEditId, setFuEditId] = useState<string | null>(null);
  const [fuEditDueAt, setFuEditDueAt] = useState('');
  const [fuEditNote, setFuEditNote] = useState('');
  const [fuBusy, setFuBusy] = useState(false);
  const [fuMsg, setFuMsg] = useState('');

  async function load() {
    setLoading(true);
    const supabase = createClient();
    const LEAD_COLS = 'id, contact_id, name, phone, source, campaign_name, adset_name, ad_name, stage, created_at, assigned_to, assigned_at, first_response_at, first_response_sla_due_at, first_response_sla_met';
    const [{ data: l }, { data: acts }, { data: notes }, { data: f }, { data: v }, { data: defs }, { data: vals }] = await Promise.all([
      supabase.from('leads').select(`${LEAD_COLS},profiles:assigned_to(display_name)`).eq('id', leadId).single(),
      supabase.from('lead_activities').select('id, activity_type, summary, created_at, profiles:actor_id(display_name)').eq('lead_id', leadId),
      supabase.from('lead_notes').select('id, body, created_at, profiles:author_id(display_name)').eq('lead_id', leadId),
      supabase.from('follow_ups').select('id, lead_id, due_at, note, status, responsible_user_id').eq('lead_id', leadId).order('due_at'),
      supabase.from('store_visits').select('id, lead_id, visit_at, location, status, outcome, notes').eq('lead_id', leadId).order('visit_at'),
      supabase.from('custom_field_definitions').select('id, label, field_key, field_type, options, is_required, display_order').eq('is_active', true).order('display_order'),
      supabase.from('lead_custom_field_values').select('field_definition_id, value_json').eq('lead_id', leadId),
    ]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setLead(l as any as LeadFull);
    setFieldDefs((defs ?? []) as FieldDef[]);
    const valMap: Record<string, unknown> = {};
    for (const v of (vals ?? []) as FieldValue[]) valMap[v.field_definition_id] = v.value_json;
    setFieldValues(valMap);
    setFieldEdits(valMap);
    const actItems: Activity[] = (acts ?? []).map((a: Record<string, unknown>) => ({
      id: a.id as string, kind: 'activity',
      activity_type: a.activity_type as string,
      summary: a.summary as string,
      created_at: a.created_at as string,
      profiles: a.profiles as { display_name: string | null } | undefined,
    }));
    const noteItems: Activity[] = (notes ?? []).map((n: Record<string, unknown>) => ({
      id: n.id as string, kind: 'note',
      body: n.body as string,
      created_at: n.created_at as string,
      profiles: n.profiles as { display_name: string | null } | undefined,
    }));
    setTimeline([...actItems, ...noteItems].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    setFollowUps((f ?? []) as FollowUp[]);
    setVisits((v ?? []) as StoreVisit[]);
    setLoading(false);
  }

  useEffect(() => { void load(); }, [leadId]);

  // Real-time: re-load detail whenever any related row changes for this lead
  useEffect(() => {
    const supabase = createClient();
    const tables = ['leads', 'lead_notes', 'lead_activities', 'follow_ups', 'store_visits', 'lead_custom_field_values'];
    const channels = tables.map((table, i) =>
      supabase
        .channel(`lead-detail-${table}-${i}`)
        .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
          // Only reload if the change is for this lead
          const row = payload.new as Record<string, unknown> ?? payload.old as Record<string, unknown>;
          const rowLeadId = row?.lead_id ?? row?.id;
          if (!rowLeadId || rowLeadId === leadId) void load();
        })
        .subscribe()
    );
    return () => { channels.forEach(ch => void supabase.removeChannel(ch)); };
  }, [leadId]);

  // Close custom dropdowns on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (stageDropRef.current && !stageDropRef.current.contains(e.target as Node)) setStageDropOpen(false);
      if (fieldDropRef.current && !fieldDropRef.current.contains(e.target as Node)) setOpenFieldDrop(null);
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  async function changeStage() {
    if (!newStage || !reason.trim()) return;
    setBusy(true); setMsg('');
    const supabase = createClient();
    const body: Record<string, unknown> = { p_lead_id: leadId, p_new_stage: newStage, p_reason: reason.trim() };
    if (newStage === 'pre_visit') body.p_visit_at = new Date(visitDate).toISOString();
    const { error } = await supabase.rpc('change_lead_stage', body);
    if (error) setMsg(error.message);
    else { setNewStage(''); setReason(''); setVisitDate(''); await load(); onRefresh(); }
    setBusy(false);
  }

  async function logCall() {
    if (!callNote.trim()) return;
    setBusy(true); setMsg('');
    const supabase = createClient();
    const { error } = await supabase.rpc('record_call_attempt', { p_lead_id: leadId, p_summary: callNote.trim() });
    if (error) setMsg(error.message);
    else { setCallNote(''); await load(); }
    setBusy(false);
  }

  async function addNote() {
    if (!noteText.trim()) return;
    setBusy(true); setMsg('');
    const supabase = createClient();
    const { data: session } = await supabase.auth.getSession();
    const { error } = await supabase.from('lead_notes').insert({ lead_id: leadId, author_id: session.session?.user.id, body: noteText.trim() });
    if (error) setMsg(error.message);
    else { setNoteText(''); await load(); }
    setBusy(false);
  }

  async function createFollowUp() {
    if (!fuDueAt) return;
    setFuBusy(true); setFuMsg('');
    const supabase = createClient();
    const { error } = await supabase.rpc('create_follow_up', {
      p_lead_id: leadId,
      p_due_at: new Date(fuDueAt).toISOString(),
      p_note: fuNote.trim() || null,
    });
    if (error) setFuMsg(error.message);
    else { setFuShowCreate(false); setFuDueAt(''); setFuNote(''); await load(); }
    setFuBusy(false);
  }

  async function saveFollowUpEdit() {
    if (!fuEditId || !fuEditDueAt) return;
    setFuBusy(true); setFuMsg('');
    const supabase = createClient();
    const { error } = await supabase.rpc('manage_follow_up', {
      p_follow_up_id: fuEditId,
      p_action: 'reschedule',
      p_new_due_at: new Date(fuEditDueAt).toISOString(),
      p_note: fuEditNote.trim() || null,
    });
    if (error) setFuMsg(error.message);
    else { setFuEditId(null); setFuEditDueAt(''); setFuEditNote(''); await load(); }
    setFuBusy(false);
  }

  async function completeFollowUp(id: string) {
    setFuBusy(true); setFuMsg('');
    const supabase = createClient();
    const { error } = await supabase.rpc('manage_follow_up', {
      p_follow_up_id: id,
      p_action: 'complete',
      p_new_due_at: null,
      p_note: null,
    });
    if (error) setFuMsg(error.message);
    else await load();
    setFuBusy(false);
  }

  function startEditFollowUp(f: FollowUp) {
    // Convert ISO to local datetime-local value
    const local = new Date(f.due_at);
    const pad = (n: number) => String(n).padStart(2, '0');
    const localStr = `${local.getFullYear()}-${pad(local.getMonth()+1)}-${pad(local.getDate())}T${pad(local.getHours())}:${pad(local.getMinutes())}`;
    setFuEditId(f.id);
    setFuEditDueAt(localStr);
    setFuEditNote(f.note ?? '');
  }

  async function saveAllFields() {
    setBusy(true); setMsg(''); setFieldsSaved(false);
    const supabase = createClient();
    for (const field of fieldDefs) {
      const raw = fieldEdits[field.id];
      // Skip unset fields — empty string, null, undefined, or empty array
      if (raw == null || raw === '' || (Array.isArray(raw) && raw.length === 0)) continue;
      let valueJson: unknown;
      if (field.field_type === 'number') valueJson = Number(raw);
      else if (field.field_type === 'boolean') valueJson = raw === 'true';
      else valueJson = raw;
      const { error } = await supabase.rpc('set_lead_custom_field_value', {
        p_lead_id: leadId, p_field_definition_id: field.id, p_value: valueJson,
      });
      if (error) { setMsg(error.message); setBusy(false); return; }
    }
    setBusy(false); setFieldsSaved(true);
    setTimeout(() => setFieldsSaved(false), 2500);
    await load();
  }

  function prettyDate(d: string) {
    return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: '#4F46E5' }} />
      </div>
    );
  }
  if (!lead) return (
    <div className="flex items-center justify-center h-64">
      <p className="text-sm" style={{ color: '#9CA3AF' }}>Lead not found.</p>
    </div>
  );

  const allowedNext = STAGES.filter(s => s !== lead.stage);

  const filteredFields = fieldDefs.filter(f =>
    !fieldSearch.trim() || f.label.toLowerCase().includes(fieldSearch.toLowerCase())
  );
  const filteredTimeline = timeline.filter(e => {
    if (!activitySearch.trim()) return true;
    const q = activitySearch.toLowerCase();
    return (e.summary ?? '').toLowerCase().includes(q)
      || (e.body ?? '').toLowerCase().includes(q)
      || (e.activity_type ?? '').toLowerCase().includes(q)
      || (e.profiles?.display_name ?? '').toLowerCase().includes(q);
  });

  // ── Reusable card header ──────────────────────────────────────────────────
  const CardHeader = ({ icon, title, action }: { icon: React.ReactNode; title: string; action?: React.ReactNode }) => (
    <div className="px-5 py-3.5 flex items-center justify-between border-b" style={{ borderColor: '#E5E7EB' }}>
      <div className="flex items-center gap-2">
        <span style={{ color: '#4F46E5', display: 'flex' }}>{icon}</span>
        <span className="font-semibold text-sm" style={{ color: '#111827' }}>{title}</span>
      </div>
      {action}
    </div>
  );

  return (
    <div className="min-h-full" style={{ background: '#F3F4F6' }}>

      {/* ── Follow Up Modal ── */}
      {fuShowCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }}
          onClick={e => { if (e.target === e.currentTarget) { setFuShowCreate(false); setFuDueAt(''); setFuNote(''); setFuMsg(''); } }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: '#E5E7EB' }}>
              <div className="flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <span className="font-bold text-base" style={{ color: '#111827' }}>Schedule Follow Up</span>
              </div>
              <button onClick={() => { setFuShowCreate(false); setFuDueAt(''); setFuNote(''); setFuMsg(''); }}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 transition-colors"
                style={{ color: '#6B7280' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="p-6 space-y-4">
              {fuMsg && <div className="px-3 py-2 rounded-lg text-xs font-medium" style={{ background: '#FEF2F2', color: '#DC2626' }}>{fuMsg}</div>}
              <div>
                <label className="text-xs font-semibold block mb-1.5" style={{ color: '#374151' }}>Due Date &amp; Time <span style={{ color: '#EF4444' }}>*</span></label>
                <input type="datetime-local" value={fuDueAt} onChange={e => setFuDueAt(e.target.value)}
                  className="w-full h-10 rounded-xl px-3 text-sm border outline-none"
                  style={{ background: '#F9FAFB', borderColor: '#D1D5DB', color: '#374151' }}
                  onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                  onBlur={e => (e.currentTarget.style.borderColor = '#D1D5DB')} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1.5" style={{ color: '#374151' }}>Note <span style={{ color: '#9CA3AF' }}>(optional)</span></label>
                <textarea value={fuNote} onChange={e => setFuNote(e.target.value)} rows={3}
                  placeholder="e.g. Call back to discuss pricing…"
                  className="w-full rounded-xl px-3 py-2.5 text-sm border outline-none resize-none"
                  style={{ background: '#F9FAFB', borderColor: '#D1D5DB', color: '#374151' }}
                  onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                  onBlur={e => (e.currentTarget.style.borderColor = '#D1D5DB')} />
              </div>
              <div className="flex gap-2 pt-1">
                <button onClick={() => void createFollowUp()} disabled={fuBusy || !fuDueAt}
                  className="flex-1 h-10 text-sm font-semibold text-white rounded-xl disabled:opacity-40 transition-opacity hover:opacity-90"
                  style={{ background: '#4F46E5' }}>
                  {fuBusy ? 'Saving…' : 'Schedule Follow Up'}
                </button>
                <button onClick={() => { setFuShowCreate(false); setFuDueAt(''); setFuNote(''); setFuMsg(''); }}
                  className="h-10 px-4 text-sm font-medium border rounded-xl"
                  style={{ background: '#fff', borderColor: '#D1D5DB', color: '#6B7280' }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Top bar ── */}
      <div className="sticky top-0 z-10 bg-white border-b flex items-center gap-4 px-6 h-14" style={{ borderColor: '#E5E7EB' }}>
        <button onClick={onClose}
          className="flex items-center gap-1.5 text-sm font-semibold hover:opacity-70 transition-opacity"
          style={{ color: '#4F46E5' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          Back to Leads
        </button>
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-base flex-shrink-0"
            style={{ background: '#7C3AED' }}>
            {lead.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-base leading-tight truncate" style={{ color: '#111827' }}>{lead.name}</h1>
            <p className="text-sm" style={{ color: '#6B7280' }}>{lead.phone}</p>
          </div>
          <span className="text-xs font-semibold px-3 py-1 rounded-full flex-shrink-0"
            style={{ background: '#EDE9FE', color: '#5B21B6' }}>
            {STAGE_LABELS[lead.stage] ?? lead.stage}
          </span>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <a href={`tel:${lead.phone}`}
            className="h-9 px-4 rounded-lg flex items-center text-sm font-medium gap-2 border transition-colors hover:bg-gray-50"
            style={{ borderColor: '#D1D5DB', color: '#374151' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.63a19.79 19.79 0 01-3.07-8.67A2 2 0 012 .84h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.09 8.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/></svg>
            Call
          </a>
          <a href={`https://web.whatsapp.com/send/?phone=${lead.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"
            className="h-9 px-4 rounded-lg flex items-center text-sm font-medium gap-2 border transition-colors hover:bg-gray-50"
            style={{ borderColor: '#D1D5DB', color: '#374151' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.374 0 0 5.373 0 12c0 2.136.555 4.14 1.527 5.882L0 24l6.302-1.504A11.953 11.953 0 0012 24c6.626 0 12-5.373 12-12S18.626 0 12 0zm0 21.818a9.818 9.818 0 01-5.034-1.386l-.361-.214-3.741.98.998-3.648-.235-.374A9.817 9.817 0 012.182 12C2.182 6.578 6.578 2.182 12 2.182S21.818 6.578 21.818 12 17.422 21.818 12 21.818z"/></svg>
            WhatsApp
          </a>
          <div className="w-px self-stretch" style={{ background: '#E5E7EB' }} />
          <button
            onClick={() => { setFuShowCreate(true); setFuMsg(''); }}
            className="h-9 px-4 rounded-lg flex items-center text-sm font-semibold gap-2 text-white transition-opacity hover:opacity-90"
            style={{ background: '#4F46E5' }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Follow Up
          </button>
        </div>
      </div>

      {/* ── Info strip ── */}
      <div className="bg-white border-b px-6 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1" style={{ borderColor: '#E5E7EB' }}>
        {[
          { show: !!lead.source, icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>, label: 'Source', value: lead.source },
          { show: !!lead.campaign_name, icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2L11 13M22 2L15 22l-4-9-9-4 19-7z"/></svg>, label: 'Campaign', value: lead.campaign_name },
          { show: !!lead.adset_name, icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>, label: 'Ad Set', value: lead.adset_name },
          { show: !!lead.ad_name, icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>, label: 'Ad', value: lead.ad_name },
          { show: true, icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>, label: 'Received', value: prettyDate(lead.created_at) },
          { show: !!lead.first_response_at, icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>, label: 'First Response', value: lead.first_response_at ? prettyDate(lead.first_response_at) : '' },
          { show: !!lead.profiles?.display_name, icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>, label: 'Assignee', value: lead.profiles?.display_name },
        ].filter(i => i.show).map(item => (
          <span key={item.label} className="flex items-center gap-1.5 text-xs" style={{ color: '#6B7280' }}>
            <span style={{ color: '#9CA3AF', display: 'flex' }}>{item.icon}</span>
            {item.label}: <strong style={{ color: '#111827' }} className="ml-0.5">{item.value}</strong>
          </span>
        ))}
      </div>

      {/* ── Body ── */}
      <div className="p-5 grid lg:grid-cols-[1fr_320px] gap-5 items-start">

        {/* LEFT */}
        <div className="space-y-4">

          {msg && (
            <div className="px-4 py-3 rounded-xl text-sm font-medium" style={{ background: '#FEF2F2', color: '#DC2626' }}>{msg}</div>
          )}

          {/* LEAD DETAILS */}
          <div className="bg-white rounded-xl border overflow-hidden" style={{ borderColor: '#E5E7EB' }}>
            <CardHeader
              icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>}
              title="Lead Details (Edit)"
              action={
                <button onClick={() => { setShowFieldSearch(s => !s); setFieldSearch(''); }}
                  className="flex items-center gap-1.5 h-8 px-3 text-xs font-medium border rounded-lg hover:bg-gray-50 transition-colors"
                  style={{ borderColor: '#D1D5DB', color: '#374151' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
                  Filter Fields
                </button>
              }
            />
            {showFieldSearch && (
              <div className="px-5 pt-3">
                <input type="text" value={fieldSearch} onChange={e => setFieldSearch(e.target.value)}
                  placeholder="Search fields…" autoFocus
                  className="h-9 rounded-lg px-3 text-sm border outline-none w-full"
                  style={{ background: '#F9FAFB', borderColor: '#D1D5DB', color: '#374151' }}
                  onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                  onBlur={e => (e.currentTarget.style.borderColor = '#D1D5DB')} />
              </div>
            )}
            <div className="p-5">
              {fieldDefs.length === 0 ? (
                <p className="text-sm text-center py-6" style={{ color: '#9CA3AF' }}>No custom fields defined.</p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-x-3 gap-y-2.5">
                    {filteredFields.map(field => {
                      const val = fieldEdits[field.id];
                      const strVal = val != null ? String(val) : '';
                      const multiVal: string[] = Array.isArray(val) ? val as string[] : [];
                      const isWide = field.field_type === 'multi_select';
                      return (
                        <div key={field.id} className={isWide ? 'col-span-3' : ''}>
                          <div className="flex items-center gap-1.5 mb-1.5">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              {field.field_type === 'single_select' || field.field_type === 'boolean'
                                ? <><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></>
                                : field.field_type === 'number'
                                ? <><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></>
                                : field.field_type === 'date'
                                ? <><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>
                                : <><line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/></>
                              }
                            </svg>
                            <label className="text-xs font-medium truncate" title={field.label} style={{ color: '#6B7280' }}>
                              {field.label}{field.is_required && <span style={{ color: '#EF4444' }} className="ml-0.5">*</span>}
                            </label>
                          </div>
                          {(field.field_type === 'text' || field.field_type === 'number' || field.field_type === 'date' || field.field_type === 'textarea') && (
                            <input
                              type={field.field_type === 'date' ? 'date' : 'text'}
                              inputMode={field.field_type === 'number' ? 'numeric' : undefined}
                              value={strVal}
                              onChange={e => setFieldEdits(prev => ({ ...prev, [field.id]: e.target.value }))}
                              placeholder={`e.g. ${field.label}`}
                              className="w-full h-9 rounded-lg px-3 text-sm border outline-none"
                              style={{ background: '#F9FAFB', borderColor: '#E5E7EB', color: '#111827' }}
                              onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                              onBlur={e => (e.currentTarget.style.borderColor = '#E5E7EB')}
                            />
                          )}
                          {field.field_type === 'single_select' && (() => {
                            const opts = [{ value: '', label: '— Select —' }, ...field.options.map(o => ({ value: o, label: o }))];
                            const isOpen = openFieldDrop === field.id;
                            return (
                              <div className="relative" ref={isOpen ? fieldDropRef : undefined}>
                                <button onClick={() => setOpenFieldDrop(isOpen ? null : field.id)}
                                  className="w-full h-9 pl-3 pr-8 text-sm border rounded-lg flex items-center text-left transition-colors"
                                  style={{ background: '#F9FAFB', borderColor: isOpen ? '#6366F1' : '#E5E7EB', color: strVal ? '#111827' : '#9CA3AF' }}>
                                  <span className="flex-1 truncate">{strVal || '— Select —'}</span>
                                  <svg className="pointer-events-none flex-shrink-0" style={{ position: 'absolute', right: 10, top: '50%', transform: `translateY(-50%) rotate(${isOpen ? 180 : 0}deg)`, transition: 'transform 0.15s' }} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                                </button>
                                {isOpen && (
                                  <div className="absolute z-30 w-full mt-1 bg-white border rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto"
                                    style={{ borderColor: '#E5E7EB', top: '100%' }}>
                                    {opts.map(o => (
                                      <button key={o.value}
                                        onClick={() => { setFieldEdits(prev => ({ ...prev, [field.id]: o.value })); setOpenFieldDrop(null); }}
                                        className="w-full px-3 py-2 text-sm text-left flex items-center gap-2 hover:bg-indigo-50 transition-colors"
                                        style={{ color: strVal === o.value ? '#4F46E5' : o.value ? '#111827' : '#9CA3AF', background: strVal === o.value ? '#EEF2FF' : 'transparent', fontWeight: strVal === o.value ? 600 : 400 }}>
                                        {o.label}
                                        {strVal === o.value && o.value && <svg className="ml-auto" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                          {field.field_type === 'boolean' && (() => {
                            const boolId = field.id + '__bool';
                            const isOpen = openFieldDrop === boolId;
                            const boolOpts = [{ value: '', label: '— not set —' }, { value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }];
                            const displayLabel = boolOpts.find(o => o.value === strVal)?.label ?? '— not set —';
                            return (
                              <div className="relative" ref={isOpen ? fieldDropRef : undefined}>
                                <button onClick={() => setOpenFieldDrop(isOpen ? null : boolId)}
                                  className="w-full h-9 pl-3 pr-8 text-sm border rounded-lg flex items-center text-left transition-colors"
                                  style={{ background: '#F9FAFB', borderColor: isOpen ? '#6366F1' : '#E5E7EB', color: strVal ? '#111827' : '#9CA3AF' }}>
                                  <span className="flex-1 truncate">{displayLabel}</span>
                                  <svg className="pointer-events-none flex-shrink-0" style={{ position: 'absolute', right: 10, top: '50%', transform: `translateY(-50%) rotate(${isOpen ? 180 : 0}deg)`, transition: 'transform 0.15s' }} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                                </button>
                                {isOpen && (
                                  <div className="absolute z-30 w-full mt-1 bg-white border rounded-xl shadow-lg overflow-hidden"
                                    style={{ borderColor: '#E5E7EB', top: '100%' }}>
                                    {boolOpts.map(o => (
                                      <button key={o.value}
                                        onClick={() => { setFieldEdits(prev => ({ ...prev, [field.id]: o.value })); setOpenFieldDrop(null); }}
                                        className="w-full px-3 py-2 text-sm text-left flex items-center gap-2 hover:bg-indigo-50 transition-colors"
                                        style={{ color: strVal === o.value ? '#4F46E5' : o.value ? '#111827' : '#9CA3AF', background: strVal === o.value ? '#EEF2FF' : 'transparent', fontWeight: strVal === o.value ? 600 : 400 }}>
                                        {o.label}
                                        {strVal === o.value && o.value && <svg className="ml-auto" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                          {field.field_type === 'multi_select' && (
                            <div className="flex flex-wrap gap-2">
                              {field.options.map(o => {
                                const sel = multiVal.includes(o);
                                return (
                                  <button key={o} type="button"
                                    onClick={() => setFieldEdits(prev => ({ ...prev, [field.id]: sel ? multiVal.filter(x => x !== o) : [...multiVal, o] }))}
                                    className="text-xs font-medium px-3 py-1 rounded-full border transition-colors"
                                    style={{ background: sel ? '#4F46E5' : '#F9FAFB', color: sel ? '#fff' : '#374151', borderColor: sel ? '#4F46E5' : '#E5E7EB' }}>
                                    {o}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-5 pt-4 border-t flex items-center gap-3" style={{ borderColor: '#E5E7EB' }}>
                    <button onClick={() => void saveAllFields()} disabled={busy}
                      className="flex items-center gap-2 h-10 px-6 text-sm font-semibold text-white rounded-lg disabled:opacity-40"
                      style={{ background: '#1E1B4B' }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                      {busy ? 'Saving…' : 'Save Fields'}
                    </button>
                    {fieldsSaved && <span className="text-sm font-medium" style={{ color: '#16A34A' }}>✓ Saved</span>}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* ACTIVITY */}
          <div className="bg-white rounded-xl border overflow-hidden" style={{ borderColor: '#E5E7EB' }}>
            <CardHeader
              icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>}
              title={`Activity${timeline.length > 0 ? ` (${timeline.length})` : ''}`}
            />
            <div className="px-4 pt-4 pb-2 max-h-[420px] overflow-y-auto">
              {filteredTimeline.length === 0 ? (
                <p className="text-sm text-center py-6" style={{ color: '#9CA3AF' }}>No activity yet.</p>
              ) : filteredTimeline.map((e, idx) => {
                const isLast = idx === filteredTimeline.length - 1;
                let dotColor = '#9CA3AF', badgeBg = '#F3F4F6', badgeColor = '#374151';
                let badgeLabel = e.kind === 'note' ? 'Internal Note' : (e.activity_type ?? '').replace(/_/g, ' ');
                if (e.kind === 'note') { dotColor = '#F59E0B'; badgeBg = '#FFFBEB'; badgeColor = '#92400E'; }
                else if ((e.activity_type ?? '').includes('stage')) { dotColor = '#6366F1'; badgeBg = '#EEF2FF'; badgeColor = '#3730A3'; badgeLabel = 'Lead Stage Updated'; }
                else if (e.activity_type === 'call_attempt') { dotColor = '#3B82F6'; badgeBg = '#EFF6FF'; badgeColor = '#1D4ED8'; badgeLabel = 'Call Attempt'; }
                else if ((e.activity_type ?? '').includes('lead_received') || (e.activity_type ?? '').includes('created')) { badgeLabel = 'Lead Received'; }
                return (
                  <div key={e.id} className="relative flex gap-3">
                    {!isLast && <div className="absolute left-[6px] top-5 bottom-0 w-px" style={{ background: '#E5E7EB' }} />}
                    <div className="flex-shrink-0 mt-1 w-3 h-3 rounded-full" style={{ background: dotColor }} />
                    <div className="flex-1 pb-4 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-0.5">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                          style={{ background: badgeBg, color: badgeColor }}>
                          {badgeLabel.replace(/\b\w/g, l => l.toUpperCase())}
                        </span>
                        <span className="text-xs flex-shrink-0" style={{ color: '#9CA3AF' }}>{prettyDate(e.created_at)}</span>
                      </div>
                      <p className="text-sm" style={{ color: '#374151' }}>{e.kind === 'note' ? e.body : e.summary}</p>
                      {e.profiles?.display_name && <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>by {e.profiles.display_name}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT */}
        <div className="space-y-4">

          {/* MOVE STAGE — top of right column */}
          <div className="bg-white rounded-xl border" style={{ borderColor: '#E5E7EB' }}>
            <button
              onClick={() => setMoveStageOpen(o => !o)}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-gray-50 transition-colors"
              style={{ borderBottom: moveStageOpen ? '1px solid #E5E7EB' : 'none' }}>
              <div className="flex items-center gap-2">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
                <span className="font-semibold text-sm" style={{ color: '#111827' }}>Move Stage</span>
                {!moveStageOpen && (
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#EEF2FF', color: '#4F46E5' }}>
                    {STAGE_LABELS[lead.stage] ?? lead.stage}
                  </span>
                )}
              </div>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                style={{ transform: moveStageOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>
            {moveStageOpen && (
              <div className="p-3 space-y-2.5">
                <div className="relative" ref={stageDropRef}>
                  <button
                    onClick={() => setStageDropOpen(o => !o)}
                    className="w-full h-9 pl-3 pr-8 text-sm border rounded-lg flex items-center text-left transition-colors"
                    style={{ background: '#F9FAFB', borderColor: stageDropOpen ? '#6366F1' : '#D1D5DB', color: newStage ? '#111827' : '#9CA3AF' }}>
                    <span className="flex-1 truncate">{newStage ? STAGE_LABELS[newStage] : 'Select a new stage'}</span>
                    <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none flex-shrink-0" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                      style={{ transform: `translateY(-50%) rotate(${stageDropOpen ? 180 : 0}deg)`, transition: 'transform 0.15s', top: '50%', right: '10px', position: 'absolute' }}>
                      <polyline points="6 9 12 15 18 9"/>
                    </svg>
                  </button>
                  {stageDropOpen && (
                    <div className="absolute z-20 w-full mt-1 bg-white border rounded-xl shadow-lg overflow-hidden"
                      style={{ borderColor: '#E5E7EB', top: '100%' }}>
                      {allowedNext.map(s => (
                        <button key={s}
                          onClick={() => { setNewStage(s); setReason(''); setVisitDate(''); setStageDropOpen(false); }}
                          className="w-full px-3 py-2 text-sm text-left flex items-center gap-2 hover:bg-indigo-50 transition-colors"
                          style={{ color: newStage === s ? '#4F46E5' : '#111827', background: newStage === s ? '#EEF2FF' : 'transparent', fontWeight: newStage === s ? 600 : 400 }}>
                          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: newStage === s ? '#4F46E5' : '#D1D5DB' }} />
                          {STAGE_LABELS[s]}
                          {newStage === s && <svg className="ml-auto" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {newStage === 'pre_visit' && (
                  <input type="datetime-local" value={visitDate} onChange={e => setVisitDate(e.target.value)}
                    className="w-full h-9 px-3 text-sm border outline-none rounded-lg"
                    style={{ background: '#F9FAFB', borderColor: '#D1D5DB', color: '#374151' }} />
                )}
                {newStage && (
                  <>
                    <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2}
                      placeholder="Reason for stage change…"
                      className="w-full px-3 py-2 text-sm border outline-none resize-none rounded-lg"
                      style={{ background: '#F9FAFB', borderColor: '#D1D5DB', color: '#374151' }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                      onBlur={e => (e.currentTarget.style.borderColor = '#D1D5DB')} />
                    <button onClick={() => void changeStage()} disabled={busy || !reason.trim()}
                      className="w-full h-9 text-sm font-semibold text-white rounded-lg disabled:opacity-40"
                      style={{ background: '#1E1B4B' }}>
                      {busy ? '…' : 'Move Stage'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* LOG CALL ATTEMPT — always open */}
          <div className="bg-white rounded-xl border overflow-hidden" style={{ borderColor: '#E5E7EB' }}>
            <CardHeader
              icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.63a19.79 19.79 0 01-3.07-8.67A2 2 0 012 .84h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.09 8.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/></svg>}
              title="Log Call Attempt"
            />
            <div className="p-3">
              <textarea value={callNote} onChange={e => setCallNote(e.target.value)} rows={3}
                placeholder="Write notes about the call (e.g. No answer, Interested, Callback etc.)"
                className="w-full px-3 py-2 text-sm border outline-none resize-none rounded-lg mb-2.5"
                style={{ background: '#F9FAFB', borderColor: '#D1D5DB', color: '#374151' }}
                onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                onBlur={e => (e.currentTarget.style.borderColor = '#D1D5DB')} />
              <button onClick={() => void logCall()} disabled={busy || !callNote.trim()}
                className="h-9 px-6 text-sm font-semibold text-white rounded-lg disabled:opacity-40"
                style={{ background: '#1E1B4B' }}>
                {busy ? 'Saving…' : 'Save Call'}
              </button>
            </div>
          </div>

          {/* FOLLOW UPS */}
          <div className="bg-white rounded-xl border overflow-hidden" style={{ borderColor: '#E5E7EB' }}>
            <CardHeader
              icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>}
              title={`Follow Ups${followUps.length > 0 ? ` (${followUps.length})` : ''}`}
              action={
                <button onClick={() => { setFuShowCreate(true); setFuMsg(''); }}
                  className="flex items-center gap-1 h-8 px-3 text-xs font-semibold text-white rounded-lg"
                  style={{ background: '#4F46E5' }}>
                  + Add
                </button>
              }
            />
            <div className="p-4">
              {fuMsg && <div className="px-3 py-2 rounded-lg text-xs font-medium mb-3" style={{ background: '#FEF2F2', color: '#DC2626' }}>{fuMsg}</div>}
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {followUps.length === 0 ? (
                  <p className="text-sm text-center py-4" style={{ color: '#9CA3AF' }}>No follow-ups yet.</p>
                ) : followUps.map(f => {
                  const overdue = f.status === 'scheduled' && new Date(f.due_at) < new Date();
                  const isEditing = fuEditId === f.id;
                  return (
                    <div key={f.id} className="rounded-xl border overflow-hidden"
                      style={{ borderColor: overdue ? '#FEE2E2' : '#E5E7EB' }}>
                      {isEditing ? (
                        <div className="p-3 space-y-2 bg-gray-50">
                          <input type="datetime-local" value={fuEditDueAt} onChange={e => setFuEditDueAt(e.target.value)}
                            className="w-full h-9 rounded-lg px-3 text-sm border outline-none"
                            style={{ background: '#fff', borderColor: '#D1D5DB', color: '#374151' }} />
                          <textarea value={fuEditNote} onChange={e => setFuEditNote(e.target.value)} rows={2}
                            placeholder="Note…"
                            className="w-full rounded-lg px-3 py-2 text-sm border outline-none resize-none"
                            style={{ background: '#fff', borderColor: '#D1D5DB', color: '#374151' }} />
                          <div className="flex gap-2">
                            <button onClick={() => void saveFollowUpEdit()} disabled={fuBusy || !fuEditDueAt}
                              className="h-8 px-4 rounded-lg text-xs font-semibold text-white disabled:opacity-40"
                              style={{ background: '#4F46E5' }}>
                              {fuBusy ? '…' : 'Save'}
                            </button>
                            <button onClick={() => { setFuEditId(null); setFuMsg(''); }}
                              className="h-8 px-3 rounded-lg text-xs font-medium border"
                              style={{ background: '#fff', borderColor: '#D1D5DB', color: '#6B7280' }}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 flex items-start justify-between gap-2"
                          style={{ background: overdue ? '#FFF5F5' : '#fff' }}>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold" style={{ color: '#111827' }}>{prettyDate(f.due_at)}</p>
                            {f.note && <p className="text-xs mt-0.5 truncate" style={{ color: '#6B7280' }}>{f.note}</p>}
                            <span className={`inline-block mt-1 text-xs font-medium px-2 py-0.5 rounded-full ${f.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : overdue ? 'bg-red-100 text-red-700' : 'bg-indigo-100 text-indigo-700'}`}>
                              {overdue ? 'Overdue' : f.status}
                            </span>
                          </div>
                          {f.status === 'scheduled' && (
                            <div className="flex gap-1.5 flex-shrink-0">
                              <button onClick={() => startEditFollowUp(f)}
                                className="h-7 px-2.5 rounded-lg text-xs font-medium border"
                                style={{ background: '#fff', borderColor: '#D1D5DB', color: '#6B7280' }}>
                                Edit
                              </button>
                              <button onClick={() => void completeFollowUp(f.id)} disabled={fuBusy}
                                className="h-7 px-2.5 rounded-lg text-xs font-semibold text-white disabled:opacity-40"
                                style={{ background: '#16A34A' }}>
                                Done
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* INTERNAL NOTE */}
          <div className="bg-white rounded-xl border overflow-hidden" style={{ borderColor: '#E5E7EB' }}>
            <CardHeader
              icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>}
              title="Internal Note"
            />
            <div className="p-4 space-y-2.5">
              <textarea value={noteText} onChange={e => setNoteText(e.target.value)} rows={3}
                placeholder="Add a private note visible only to your team…"
                className="w-full px-3 py-2 text-sm border outline-none resize-none rounded-lg"
                style={{ background: '#F9FAFB', borderColor: '#D1D5DB', color: '#374151' }}
                onFocus={e => (e.currentTarget.style.borderColor = '#6366F1')}
                onBlur={e => (e.currentTarget.style.borderColor = '#D1D5DB')} />
              <button onClick={() => void addNote()} disabled={busy || !noteText.trim()}
                className="h-9 px-6 text-sm font-semibold text-white rounded-lg disabled:opacity-40"
                style={{ background: '#1E1B4B' }}>
                {busy ? 'Saving…' : 'Add Note'}
              </button>
            </div>
          </div>

          {/* STORE VISITS */}
          {visits.length > 0 && (
            <div className="bg-white rounded-xl border overflow-hidden" style={{ borderColor: '#E5E7EB' }}>
              <CardHeader
                icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>}
                title={`Store Visits (${visits.length})`}
              />
              <div className="p-4 space-y-2 max-h-[260px] overflow-y-auto">
                {visits.map(v => (
                  <div key={v.id} className="rounded-xl p-3 border" style={{ borderColor: '#E5E7EB', background: '#F9FAFB' }}>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-semibold" style={{ color: '#111827' }}>{prettyDate(v.visit_at)}</p>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${v.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : v.status === 'no_show' ? 'bg-red-100 text-red-700' : v.status === 'cancelled' ? 'bg-gray-100 text-gray-500' : 'bg-amber-100 text-amber-700'}`}>
                        {v.status.replace('_', ' ')}
                      </span>
                    </div>
                    {v.location && <p className="text-xs" style={{ color: '#6B7280' }}>📍 {v.location}</p>}
                    {v.outcome && <p className="text-sm mt-0.5" style={{ color: '#374151' }}>{v.outcome}</p>}
                    {v.notes && <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>{v.notes}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
