'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase';

type Lead = { id: string; name: string; phone: string };
type VisitWithLead = {
  id: string; lead_id: string; visit_at: string; status: string;
  location: string | null; outcome: string | null; notes: string | null;
  leads: Lead | null;
};

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  scheduled:   { label: 'Scheduled',   cls: 'bg-orange-100 text-orange-600' },
  completed:   { label: 'Completed',   cls: 'bg-emerald-100 text-emerald-700' },
  cancelled:   { label: 'Cancelled',   cls: 'bg-gray-100 text-gray-500' },
  no_show:     { label: 'No Show',     cls: 'bg-red-100 text-red-700' },
  rescheduled: { label: 'Rescheduled', cls: 'bg-amber-100 text-amber-700' },
};

const STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show', 'rescheduled'];

export default function VisitsPage() {
  const [items, setItems]           = useState<VisitWithLead[]>([]);
  const [leads, setLeads]           = useState<Lead[]>([]);
  const [loading, setLoading]       = useState(true);
  const [showForm, setShowForm]     = useState(false);
  const [editing, setEditing]       = useState<VisitWithLead | null>(null);
  const [busy, setBusy]             = useState(false);
  const [error, setError]           = useState('');

  // form fields
  const [leadId, setLeadId]         = useState('');
  const [visitAt, setVisitAt]       = useState('');
  const [location, setLocation]     = useState('');
  const [status, setStatus]         = useState('scheduled');
  const [outcome, setOutcome]       = useState('');
  const [notes, setNotes]           = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [{ data: visits }, { data: leadList }] = await Promise.all([
      supabase.from('store_visits').select('*,leads(id,name,phone)').order('visit_at', { ascending: false }),
      supabase.from('leads').select('id,name,phone').order('name'),
    ]);
    setItems((visits ?? []) as VisitWithLead[]);
    setLeads((leadList ?? []) as Lead[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('visits-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_visits' }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  function openNew() {
    setEditing(null);
    setLeadId(''); setVisitAt(''); setLocation(''); setStatus('scheduled'); setOutcome(''); setNotes('');
    setError(''); setShowForm(true);
  }

  function openEdit(v: VisitWithLead) {
    setEditing(v);
    setLeadId(v.lead_id);
    setVisitAt(v.visit_at.slice(0, 16)); // datetime-local format
    setLocation(v.location ?? '');
    setStatus(v.status);
    setOutcome(v.outcome ?? '');
    setNotes(v.notes ?? '');
    setError(''); setShowForm(true);
  }

  async function save() {
    if (!leadId || !visitAt) { setError('Lead and visit date/time are required.'); return; }
    setBusy(true); setError('');
    const supabase = createClient();
    const payload = {
      lead_id: leadId,
      visit_at: new Date(visitAt).toISOString(),
      location: location.trim() || null,
      status,
      outcome: outcome.trim() || null,
      notes: notes.trim() || null,
    };
    const { error: err } = editing
      ? await supabase.from('store_visits').update(payload).eq('id', editing.id)
      : await supabase.from('store_visits').insert(payload);
    setBusy(false);
    if (err) { setError(err.message); return; }
    setShowForm(false);
    void load();
  }

  async function updateStatus(id: string, newStatus: string) {
    const supabase = createClient();
    await supabase.from('store_visits').update({ status: newStatus }).eq('id', id);
    void load();
  }

  function prettyDate(d: string) {
    return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const todayCount = items.filter(i => i.visit_at?.slice(0, 10) === todayStr).length;
  const completedCount = items.filter(i => i.status === 'completed').length;
  const scheduledCount = items.filter(i => i.status === 'scheduled').length;

  const inputCls = 'w-full h-10 rounded-lg px-3 text-sm outline-none border transition-colors';
  const inputStyle = { background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' };

  return (
    <div className="p-6 max-w-6xl">

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Store Visits</h2>
          <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>Schedule and track in-person lead visits</p>
        </div>
        <button onClick={openNew}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90"
          style={{ background: 'var(--primary)', color: '#fff' }}>
          + Schedule Visit
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total',      value: items.length,    color: '#F97316', bg: '#FFF3E8' },
          { label: 'Today',      value: todayCount,      color: '#3B82F6', bg: '#DBEAFE' },
          { label: 'Scheduled',  value: scheduledCount,  color: '#F59E0B', bg: '#FEF3C7' },
          { label: 'Completed',  value: completedCount,  color: '#16A34A', bg: '#DCFCE7' },
        ].map(c => (
          <div key={c.label} className="rounded-xl p-4 border flex items-center gap-3"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <div className="w-10 h-10 rounded-lg flex items-center justify-center text-xl font-black flex-shrink-0"
              style={{ background: c.bg, color: c.color }}>{c.value}</div>
            <p className="text-sm font-medium" style={{ color: 'var(--muted)' }}>{c.label}</p>
          </div>
        ))}
      </div>

      {/* Schedule / Edit modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.4)' }}>
          <div className="w-full max-w-md rounded-2xl p-6 shadow-2xl" style={{ background: 'var(--surface)' }}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-bold text-base" style={{ color: 'var(--text)' }}>
                {editing ? 'Edit Visit' : 'Schedule Store Visit'}
              </h3>
              <button onClick={() => setShowForm(false)} className="text-lg leading-none" style={{ color: 'var(--muted)' }}>✕</button>
            </div>

            {error && <p className="text-xs mb-4 px-3 py-2 rounded-lg" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>{error}</p>}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold mb-1 block" style={{ color: 'var(--muted)' }}>Lead *</label>
                <select value={leadId} onChange={e => setLeadId(e.target.value)} className={inputCls} style={inputStyle}>
                  <option value="">Select a lead…</option>
                  {leads.map(l => <option key={l.id} value={l.id}>{l.name} — {l.phone}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold mb-1 block" style={{ color: 'var(--muted)' }}>Visit Date & Time *</label>
                <input type="datetime-local" value={visitAt} onChange={e => setVisitAt(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="text-xs font-semibold mb-1 block" style={{ color: 'var(--muted)' }}>Location</label>
                <input type="text" placeholder="Showroom, branch name…" value={location} onChange={e => setLocation(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="text-xs font-semibold mb-1 block" style={{ color: 'var(--muted)' }}>Status</label>
                <select value={status} onChange={e => setStatus(e.target.value)} className={inputCls} style={inputStyle}>
                  {STATUSES.map(s => <option key={s} value={s}>{STATUS_STYLE[s]?.label ?? s}</option>)}
                </select>
              </div>
              {(status === 'completed' || status === 'no_show') && (
                <div>
                  <label className="text-xs font-semibold mb-1 block" style={{ color: 'var(--muted)' }}>Outcome</label>
                  <input type="text" placeholder="Deal closed, interested, needs follow-up…" value={outcome} onChange={e => setOutcome(e.target.value)} className={inputCls} style={inputStyle} />
                </div>
              )}
              <div>
                <label className="text-xs font-semibold mb-1 block" style={{ color: 'var(--muted)' }}>Notes</label>
                <textarea rows={2} placeholder="Any additional notes…" value={notes} onChange={e => setNotes(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 text-sm outline-none border resize-none transition-colors"
                  style={inputStyle} />
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button onClick={() => setShowForm(false)}
                className="flex-1 h-10 rounded-lg text-sm font-semibold border transition-colors"
                style={{ borderColor: 'var(--border)', color: 'var(--muted)', background: 'var(--bg)' }}>
                Cancel
              </button>
              <button onClick={() => void save()} disabled={busy}
                className="flex-1 h-10 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ background: 'var(--primary)', color: '#fff' }}>
                {busy ? 'Saving…' : editing ? 'Update Visit' : 'Schedule Visit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center h-32">
          <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--primary)' }} />
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 rounded-xl border" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
          <p className="text-2xl mb-2">🏪</p>
          <p className="font-semibold" style={{ color: 'var(--text)' }}>No store visits yet</p>
          <p className="text-sm mt-1 mb-4" style={{ color: 'var(--muted)' }}>Schedule the first visit using the button above.</p>
          <button onClick={openNew}
            className="px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ background: 'var(--primary)', color: '#fff' }}>
            + Schedule Visit
          </button>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden border border-collapse" style={{ borderColor: 'var(--border)', background: 'var(--surface)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr style={{ background: 'var(--bg)' }}>
                {['Lead', 'Visit Date & Time', 'Location', 'Status', 'Outcome / Notes', ''].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--muted)', borderBottom: '2px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map(item => (
                <tr key={item.id} className="transition-colors" style={{ borderBottom: '1px solid var(--border)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#FFF8F3')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <td className="px-5 py-4">
                    <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{item.leads?.name ?? '—'}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--primary)' }}>{item.leads?.phone}</p>
                  </td>
                  <td className="px-5 py-4 text-xs" style={{ color: 'var(--muted)' }}>{prettyDate(item.visit_at)}</td>
                  <td className="px-5 py-4 text-xs" style={{ color: 'var(--muted)' }}>{item.location ?? '—'}</td>
                  <td className="px-5 py-4">
                    <select
                      value={item.status}
                      onChange={e => void updateStatus(item.id, e.target.value)}
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full border-0 outline-none cursor-pointer ${(STATUS_STYLE[item.status] ?? STATUS_STYLE.scheduled).cls}`}>
                      {STATUSES.map(s => <option key={s} value={s}>{STATUS_STYLE[s]?.label ?? s}</option>)}
                    </select>
                  </td>
                  <td className="px-5 py-4 text-xs max-w-[200px]" style={{ color: 'var(--muted)' }}>
                    {item.outcome ?? item.notes ?? '—'}
                  </td>
                  <td className="px-5 py-4">
                    <button onClick={() => openEdit(item)}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors"
                      style={{ background: 'var(--primary-muted)', color: 'var(--primary)', borderColor: 'var(--primary)' }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--primary)'; (e.currentTarget as HTMLElement).style.color = '#fff'; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--primary-muted)'; (e.currentTarget as HTMLElement).style.color = 'var(--primary)'; }}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
