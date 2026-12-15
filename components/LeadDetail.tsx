'use client';

import { useEffect, useState } from 'react';
import { createClient, STAGE_LABELS, STAGE_COLORS, type FollowUp, type StoreVisit } from '@/lib/supabase';

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  incoming: ['screening', 'processing', 'general_enquiry', 'junk'],
  screening: ['processing', 'general_enquiry', 'junk'],
  processing: ['screening', 'pre_visit', 'general_enquiry', 'junk'],
  pre_visit: ['post_visit', 'junk'],
  post_visit: ['deal_closed', 'general_enquiry', 'junk'],
  deal_closed: [],
  general_enquiry: ['junk'],
  junk: [],
};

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

type TabKey = 'update' | 'fields' | 'activity' | 'followups' | 'visits';

function InfoRow({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-xs" style={{ color: 'var(--muted)' }}>{label}</p>
      <p className="text-sm font-semibold mt-0.5 break-all" style={{ color: 'var(--text)' }}>{value}</p>
    </div>
  );
}

function displayValue(field: FieldDef, val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (field.field_type === 'boolean') return val ? 'Yes' : 'No';
  if (field.field_type === 'multi_select' && Array.isArray(val)) return val.join(', ');
  return String(val);
}

export default function LeadDetail({ leadId, onClose, onRefresh }: Props) {
  const [lead, setLead] = useState<LeadFull | null>(null);
  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, unknown>>({});
  const [timeline, setTimeline] = useState<Activity[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [visits, setVisits] = useState<StoreVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<TabKey>('update');

  const [newStage, setNewStage] = useState('');
  const [reason, setReason] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [callNote, setCallNote] = useState('');
  const [noteText, setNoteText] = useState('');
  const [msg, setMsg] = useState('');

  // Custom fields: all editable at once
  const [fieldEdits, setFieldEdits] = useState<Record<string, unknown>>({});
  const [fieldsSaved, setFieldsSaved] = useState(false);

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
        <div className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--primary)' }} />
      </div>
    );
  }
  if (!lead) return (
    <div className="flex items-center justify-center h-64">
      <p className="text-sm" style={{ color: 'var(--muted)' }}>Lead not found.</p>
    </div>
  );

  const allowedNext = ALLOWED_TRANSITIONS[lead.stage] ?? [];
  const slaMet = lead.first_response_sla_met;

  const tabDefs: { key: TabKey; label: string; count?: number }[] = [
    { key: 'update', label: 'Update' },
    { key: 'fields', label: 'Fields', count: fieldDefs.length },
    { key: 'activity', label: 'Activity', count: timeline.length },
    { key: 'followups', label: 'Follow-ups', count: followUps.length },
    { key: 'visits', label: 'Visits', count: visits.length },
  ];

  return (
    <div className="min-h-full" style={{ background: 'var(--bg)' }}>
      {/* Top bar */}
      <div className="sticky top-0 z-10 border-b flex items-center gap-4 px-6 h-14"
        style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <button onClick={onClose}
          className="flex items-center gap-1.5 text-sm font-semibold transition-opacity hover:opacity-70"
          style={{ color: 'var(--primary)' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
          Back to Leads
        </button>
        <div className="w-px h-5" style={{ background: 'var(--border)' }} />
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
            style={{ background: 'var(--primary)' }}>
            {lead.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-base leading-tight truncate" style={{ color: 'var(--text)' }}>{lead.name}</h1>
            <p className="text-sm" style={{ color: 'var(--primary)' }}>{lead.phone}</p>
          </div>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${STAGE_COLORS[lead.stage] ?? ''}`}>
            {STAGE_LABELS[lead.stage] ?? lead.stage}
          </span>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <a href={`tel:${lead.phone}`}
            className="h-8 px-3 rounded-xl flex items-center text-xs font-semibold gap-1.5 transition-opacity hover:opacity-80"
            style={{ background: 'var(--success-bg)', color: 'var(--success)' }}>
            📞 Call
          </a>
          <a href={`https://wa.me/${lead.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"
            className="h-8 px-3 rounded-xl flex items-center text-xs font-semibold gap-1.5 transition-opacity hover:opacity-80"
            style={{ background: '#DCFCE7', color: '#16A34A' }}>
            💬 WhatsApp
          </a>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 grid lg:grid-cols-[260px_1fr_300px] gap-6">

        {/* Col 1: Lead info */}
        <div className="space-y-4">
          {lead.first_response_sla_due_at && (
            <div className="rounded-2xl p-4 border"
              style={{
                borderColor: 'var(--border)',
                background: slaMet === false ? 'var(--danger-bg)' : slaMet === true ? 'var(--success-bg)' : 'var(--warning-bg)',
              }}>
              <p className="text-xs font-bold uppercase tracking-wider mb-1"
                style={{ color: slaMet === false ? 'var(--danger)' : slaMet === true ? 'var(--success)' : 'var(--warning)' }}>
                SLA {slaMet === true ? 'Met ✓' : slaMet === false ? 'Breached ✗' : 'Active'}
              </p>
              <p className="text-xs" style={{ color: slaMet === false ? 'var(--danger)' : slaMet === true ? 'var(--success)' : 'var(--warning)' }}>
                Due: {prettyDate(lead.first_response_sla_due_at)}
              </p>
            </div>
          )}

          <div className="rounded-2xl p-4 border bg-white space-y-3" style={{ borderColor: 'var(--border)' }}>
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Lead Info</p>
            <InfoRow label="Source" value={lead.source} />
            <InfoRow label="Campaign" value={lead.campaign_name} />
            <InfoRow label="Ad Set" value={lead.adset_name} />
            <InfoRow label="Ad" value={lead.ad_name} />
            <InfoRow label="Received" value={prettyDate(lead.created_at)} />
            {lead.first_response_at && <InfoRow label="First Response" value={prettyDate(lead.first_response_at)} />}
          </div>

          {lead.profiles?.display_name && (
            <div className="rounded-2xl p-4 border bg-white" style={{ borderColor: 'var(--border)' }}>
              <p className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>Assigned To</p>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-bold"
                  style={{ background: 'var(--primary)' }}>
                  {(lead.profiles.display_name ?? 'U').charAt(0).toUpperCase()}
                </div>
                <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                  {lead.profiles.display_name}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Col 2 + 3: Tabs spanning remaining space */}
        <div className="lg:col-span-2 space-y-4">
          {msg && (
            <div className="px-4 py-3 rounded-xl text-sm font-medium"
              style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
              {msg}
            </div>
          )}

          {/* Tab bar */}
          <div className="rounded-2xl border bg-white overflow-hidden" style={{ borderColor: 'var(--border)' }}>
            <div className="flex border-b overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
              {tabDefs.map(({ key, label, count }) => {
                const active = tab === key;
                return (
                  <button key={key} onClick={() => setTab(key)}
                    className="flex-shrink-0 px-5 py-3.5 text-xs font-semibold transition-colors border-b-2 flex items-center gap-1.5"
                    style={{
                      borderBottomColor: active ? 'var(--primary)' : 'transparent',
                      color: active ? 'var(--primary)' : 'var(--muted)',
                    }}>
                    {label}
                    {count !== undefined && count > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-xs font-bold leading-none"
                        style={{ background: active ? 'var(--primary)' : 'var(--border)', color: active ? '#fff' : 'var(--muted)' }}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="p-5">
              {/* UPDATE tab */}
              {tab === 'update' && (
                <div className="grid md:grid-cols-2 gap-4">
                  {/* Stage change */}
                  <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}>
                    <p className="text-xs font-bold uppercase tracking-wider mb-4" style={{ color: 'var(--muted)' }}>Move Stage</p>
                    {allowedNext.length > 0 ? (
                      <>
                        <div className="flex flex-wrap gap-2 mb-4">
                          {allowedNext.map(s => (
                            <button key={s} onClick={() => setNewStage(newStage === s ? '' : s)}
                              className={`text-xs font-semibold px-3 py-1.5 rounded-full border-2 transition-all ${STAGE_COLORS[s]}`}
                              style={{ opacity: newStage && newStage !== s ? 0.4 : 1, borderColor: newStage === s ? 'var(--primary)' : 'transparent' }}>
                              {STAGE_LABELS[s]}
                            </button>
                          ))}
                        </div>
                        {newStage === 'pre_visit' && (
                          <input type="datetime-local" value={visitDate} onChange={e => setVisitDate(e.target.value)}
                            className="w-full h-10 rounded-xl px-3 text-sm mb-3 border outline-none"
                            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                        )}
                        {newStage && (
                          <>
                            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2}
                              placeholder="Reason for stage change (required)…"
                              className="w-full rounded-xl px-3 py-2.5 text-sm mb-3 border outline-none resize-none"
                              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                            <button onClick={() => void changeStage()} disabled={busy || !reason.trim()}
                              className="w-full h-10 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
                              style={{ background: 'var(--primary)' }}>
                              {busy ? 'Saving…' : `Move to ${STAGE_LABELS[newStage]}`}
                            </button>
                          </>
                        )}
                      </>
                    ) : (
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Lead is in final stage.</p>
                    )}
                  </div>

                  {/* Log call */}
                  <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}>
                    <p className="text-xs font-bold uppercase tracking-wider mb-4" style={{ color: 'var(--muted)' }}>Log Call Attempt</p>
                    <textarea value={callNote} onChange={e => setCallNote(e.target.value)} rows={4}
                      placeholder="e.g. No answer, left voicemail. Customer interested in product X…"
                      className="w-full rounded-xl px-3 py-2.5 text-sm mb-3 border outline-none resize-none"
                      style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                    <button onClick={() => void logCall()} disabled={busy || !callNote.trim()}
                      className="w-full h-10 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
                      style={{ background: 'var(--primary)' }}>
                      {busy ? 'Saving…' : 'Save Call'}
                    </button>
                  </div>

                  {/* Add note */}
                  <div className="rounded-xl p-4 border md:col-span-2" style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}>
                    <p className="text-xs font-bold uppercase tracking-wider mb-4" style={{ color: 'var(--muted)' }}>Internal Note</p>
                    <textarea value={noteText} onChange={e => setNoteText(e.target.value)} rows={3}
                      placeholder="Add an internal note visible to the team…"
                      className="w-full rounded-xl px-3 py-2.5 text-sm mb-3 border outline-none resize-none"
                      style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                    <button onClick={() => void addNote()} disabled={busy || !noteText.trim()}
                      className="h-10 px-5 rounded-xl text-sm font-semibold disabled:opacity-40 border"
                      style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--primary)' }}>
                      {busy ? 'Saving…' : 'Save Note'}
                    </button>
                  </div>
                </div>
              )}

              {/* FIELDS tab */}
              {tab === 'fields' && (
                fieldDefs.length === 0 ? (
                  <p className="text-sm py-6 text-center" style={{ color: 'var(--muted)' }}>No custom fields defined.</p>
                ) : (
                  <>
                    <div className="grid md:grid-cols-2 gap-x-6 gap-y-4">
                      {fieldDefs.map(field => {
                        const val = fieldEdits[field.id];
                        const strVal = val != null ? String(val) : '';
                        const multiVal: string[] = Array.isArray(val) ? val as string[] : [];
                        return (
                          <div key={field.id}>
                            <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--muted)' }}>
                              {field.label}{field.is_required && <span className="text-red-400 ml-0.5">*</span>}
                            </label>

                            {(field.field_type === 'text' || field.field_type === 'number' || field.field_type === 'date') && (
                              <input
                                type={field.field_type === 'number' ? 'number' : field.field_type === 'date' ? 'date' : 'text'}
                                value={strVal}
                                onChange={e => setFieldEdits(prev => ({ ...prev, [field.id]: e.target.value }))}
                                placeholder={`Enter ${field.label.toLowerCase()}…`}
                                className="w-full h-9 rounded-lg px-3 text-sm border outline-none transition-colors"
                                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                                onFocus={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
                                onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                              />
                            )}

                            {field.field_type === 'textarea' && (
                              <textarea
                                value={strVal}
                                onChange={e => setFieldEdits(prev => ({ ...prev, [field.id]: e.target.value }))}
                                placeholder={`Enter ${field.label.toLowerCase()}…`}
                                rows={2}
                                className="w-full rounded-lg px-3 py-2 text-sm border outline-none resize-none transition-colors"
                                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                                onFocus={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
                                onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                              />
                            )}

                            {field.field_type === 'single_select' && (
                              <select
                                value={strVal}
                                onChange={e => setFieldEdits(prev => ({ ...prev, [field.id]: e.target.value }))}
                                className="w-full h-9 rounded-lg px-3 text-sm border outline-none transition-colors"
                                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}>
                                <option value="">— not set —</option>
                                {field.options.map(o => <option key={o} value={o}>{o}</option>)}
                              </select>
                            )}

                            {field.field_type === 'boolean' && (
                              <select
                                value={strVal}
                                onChange={e => setFieldEdits(prev => ({ ...prev, [field.id]: e.target.value }))}
                                className="w-full h-9 rounded-lg px-3 text-sm border outline-none transition-colors"
                                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}>
                                <option value="">— not set —</option>
                                <option value="true">Yes</option>
                                <option value="false">No</option>
                              </select>
                            )}

                            {field.field_type === 'multi_select' && (
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {field.options.map(o => {
                                  const sel = multiVal.includes(o);
                                  return (
                                    <button key={o} type="button"
                                      onClick={() => setFieldEdits(prev => ({
                                        ...prev,
                                        [field.id]: sel ? multiVal.filter(x => x !== o) : [...multiVal, o],
                                      }))}
                                      className="text-xs font-semibold px-2.5 py-1 rounded-full transition-colors"
                                      style={{
                                        background: sel ? 'var(--primary)' : 'var(--bg)',
                                        color: sel ? '#fff' : 'var(--text)',
                                        border: `1px solid ${sel ? 'var(--primary)' : 'var(--border)'}`,
                                      }}>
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

                    <div className="flex items-center gap-3 mt-5 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
                      <button onClick={() => void saveAllFields()} disabled={busy}
                        className="h-9 px-5 rounded-lg text-sm font-semibold text-white disabled:opacity-40 transition-opacity hover:opacity-90"
                        style={{ background: 'var(--primary)' }}>
                        {busy ? 'Saving…' : 'Save Changes'}
                      </button>
                      {fieldsSaved && (
                        <span className="text-sm font-medium" style={{ color: 'var(--success)' }}>✓ Saved</span>
                      )}
                    </div>
                  </>
                )
              )}

              {/* ACTIVITY tab */}
              {tab === 'activity' && (
                <div className="space-y-3 max-h-[520px] overflow-y-auto">
                  {timeline.length === 0 ? (
                    <div className="text-center py-10">
                      <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>No activity yet</p>
                      <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>Log a call or add a note.</p>
                    </div>
                  ) : timeline.map(e => (
                    <div key={e.id} className="rounded-xl p-3.5 border" style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full"
                          style={{
                            background: e.kind === 'note' ? 'var(--warning-bg)' : 'var(--primary-muted)',
                            color: e.kind === 'note' ? 'var(--warning)' : 'var(--primary)',
                          }}>
                          {e.kind === 'note' ? 'Note' : (e.activity_type ?? '').replace(/_/g, ' ')}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--muted)' }}>{prettyDate(e.created_at)}</span>
                      </div>
                      <p className="text-sm" style={{ color: 'var(--text)' }}>{e.kind === 'note' ? e.body : e.summary}</p>
                      {e.profiles?.display_name && (
                        <p className="text-xs mt-1.5" style={{ color: 'var(--muted)' }}>by {e.profiles.display_name}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* FOLLOW-UPS tab */}
              {tab === 'followups' && (
                <div className="space-y-4">
                  {/* Error */}
                  {fuMsg && (
                    <div className="px-3 py-2 rounded-lg text-xs font-medium"
                      style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
                      {fuMsg}
                    </div>
                  )}

                  {/* Create form */}
                  {fuShowCreate ? (
                    <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--primary)', background: 'var(--primary-muted)' }}>
                      <p className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: 'var(--primary)' }}>
                        New Follow-up
                      </p>
                      <div className="space-y-3">
                        <div>
                          <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--muted)' }}>
                            Due Date &amp; Time <span style={{ color: 'var(--danger)' }}>*</span>
                          </label>
                          <input type="datetime-local" value={fuDueAt} onChange={e => setFuDueAt(e.target.value)}
                            className="w-full h-9 rounded-lg px-3 text-sm border outline-none"
                            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                            onFocus={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
                            onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')} />
                        </div>
                        <div>
                          <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--muted)' }}>Note (optional)</label>
                          <textarea value={fuNote} onChange={e => setFuNote(e.target.value)} rows={2}
                            placeholder="e.g. Call back after 6 PM…"
                            className="w-full rounded-lg px-3 py-2 text-sm border outline-none resize-none"
                            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                            onFocus={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
                            onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')} />
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => void createFollowUp()} disabled={fuBusy || !fuDueAt}
                            className="h-9 px-4 rounded-lg text-sm font-semibold text-white disabled:opacity-40"
                            style={{ background: 'var(--primary)' }}>
                            {fuBusy ? 'Saving…' : 'Create Follow-up'}
                          </button>
                          <button onClick={() => { setFuShowCreate(false); setFuDueAt(''); setFuNote(''); setFuMsg(''); }}
                            className="h-9 px-4 rounded-lg text-sm font-semibold border"
                            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => { setFuShowCreate(true); setFuMsg(''); }}
                      className="w-full h-10 rounded-xl text-sm font-semibold border-2 border-dashed transition-colors hover:opacity-80"
                      style={{ borderColor: 'var(--primary)', color: 'var(--primary)', background: 'transparent' }}>
                      + Schedule Follow-up
                    </button>
                  )}

                  {/* Follow-up list */}
                  <div className="space-y-3 max-h-[400px] overflow-y-auto">
                    {followUps.length === 0 ? (
                      <div className="text-center py-8">
                        <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>No follow-ups yet</p>
                        <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>Schedule one using the button above.</p>
                      </div>
                    ) : followUps.map(f => {
                      const overdue = f.status === 'scheduled' && new Date(f.due_at) < new Date();
                      const isEditing = fuEditId === f.id;
                      return (
                        <div key={f.id} className="rounded-xl border overflow-hidden"
                          style={{ borderColor: overdue ? '#FEE2E2' : 'var(--border)' }}>
                          {isEditing ? (
                            <div className="p-4 space-y-3" style={{ background: 'var(--bg)' }}>
                              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Edit Follow-up</p>
                              <div>
                                <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--muted)' }}>Date &amp; Time</label>
                                <input type="datetime-local" value={fuEditDueAt} onChange={e => setFuEditDueAt(e.target.value)}
                                  className="w-full h-9 rounded-lg px-3 text-sm border outline-none"
                                  style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
                                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')} />
                              </div>
                              <div>
                                <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--muted)' }}>Note</label>
                                <textarea value={fuEditNote} onChange={e => setFuEditNote(e.target.value)} rows={2}
                                  className="w-full rounded-lg px-3 py-2 text-sm border outline-none resize-none"
                                  style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
                                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')} />
                              </div>
                              <div className="flex gap-2">
                                <button onClick={() => void saveFollowUpEdit()} disabled={fuBusy || !fuEditDueAt}
                                  className="h-8 px-4 rounded-lg text-xs font-semibold text-white disabled:opacity-40"
                                  style={{ background: 'var(--primary)' }}>
                                  {fuBusy ? 'Saving…' : 'Save'}
                                </button>
                                <button onClick={() => { setFuEditId(null); setFuMsg(''); }}
                                  className="h-8 px-4 rounded-lg text-xs font-semibold border"
                                  style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="p-3.5 flex items-start justify-between gap-3"
                              style={{ background: overdue ? '#FFF5F5' : 'var(--bg)' }}>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{prettyDate(f.due_at)}</p>
                                {f.note && <p className="text-xs mt-1 truncate" style={{ color: 'var(--muted)' }}>{f.note}</p>}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                                  f.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                                  overdue ? 'bg-red-100 text-red-700' : 'bg-purple-100 text-purple-700'}`}>
                                  {overdue ? 'Overdue' : f.status}
                                </span>
                                {f.status === 'scheduled' && (
                                  <>
                                    <button onClick={() => startEditFollowUp(f)} title="Reschedule"
                                      className="h-7 px-2.5 rounded-lg text-xs font-semibold border transition-opacity hover:opacity-70"
                                      style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                                      Edit
                                    </button>
                                    <button onClick={() => void completeFollowUp(f.id)} disabled={fuBusy} title="Mark complete"
                                      className="h-7 px-2.5 rounded-lg text-xs font-semibold text-white disabled:opacity-40 transition-opacity hover:opacity-80"
                                      style={{ background: 'var(--success)' }}>
                                      Done
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* VISITS tab */}
              {tab === 'visits' && (
                <div className="space-y-3 max-h-[520px] overflow-y-auto">
                  {visits.length === 0 ? (
                    <div className="text-center py-10">
                      <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>No store visits</p>
                      <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>Move lead to Pre-Visit to schedule.</p>
                    </div>
                  ) : visits.map(v => (
                    <div key={v.id} className="rounded-xl p-3.5 border" style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}>
                      <div className="flex items-center justify-between mb-1.5">
                        <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{prettyDate(v.visit_at)}</p>
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                          v.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                          v.status === 'no_show' ? 'bg-red-100 text-red-700' :
                          v.status === 'cancelled' ? 'bg-gray-100 text-gray-500' : 'bg-amber-100 text-amber-700'}`}>
                          {v.status.replace('_', ' ')}
                        </span>
                      </div>
                      {v.location && <p className="text-xs" style={{ color: 'var(--muted)' }}>📍 {v.location}</p>}
                      {v.outcome && <p className="text-xs mt-1" style={{ color: 'var(--text)' }}>{v.outcome}</p>}
                      {v.notes && <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{v.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
