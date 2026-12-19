'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase';

type Telecaller = { id: string; display_name: string | null; role: string; is_active: boolean; email?: string };
type FieldDef   = { id: string; label: string; field_type: string; is_required: boolean; is_active: boolean; display_order: number; options: string[] };

const FIELD_TYPES = ['text', 'number', 'single_select', 'multi_select', 'boolean', 'date', 'textarea'];

export default function AdminPage() {
  const [tab, setTab] = useState<'telecallers' | 'fields'>('telecallers');

  // ── Telecallers ──────────────────────────────────────────────────────────────
  const [telecallers, setTelecallers]   = useState<Telecaller[]>([]);
  const [tcLoading, setTcLoading]       = useState(true);
  const [tcMsg, setTcMsg]               = useState('');
  const [tcBusy, setTcBusy]             = useState<string | null>(null);
  const [showInvite, setShowInvite]     = useState(false);
  const [inviteEmail, setInviteEmail]   = useState('');
  const [inviteName, setInviteName]     = useState('');
  const [inviteRole, setInviteRole]     = useState<'telecaller' | 'admin'>('telecaller');
  const [inviteBusy, setInviteBusy]     = useState(false);
  const [inviteMsg, setInviteMsg]       = useState('');

  const loadTelecallers = useCallback(async () => {
    setTcLoading(true);
    const supabase = createClient();
    const { data } = await supabase.from('profiles').select('id, display_name, role, is_active').order('display_name');
    setTelecallers((data as Telecaller[]) ?? []);
    setTcLoading(false);
  }, []);

  useEffect(() => { if (tab === 'telecallers') void loadTelecallers(); }, [tab, loadTelecallers]);

  async function toggleActive(tc: Telecaller) {
    setTcBusy(tc.id); setTcMsg('');
    const supabase = createClient();
    const { error } = await supabase.from('profiles').update({ is_active: !tc.is_active }).eq('id', tc.id);
    if (error) setTcMsg(error.message);
    else await loadTelecallers();
    setTcBusy(null);
  }

  async function changeRole(tc: Telecaller, role: 'admin' | 'telecaller') {
    setTcBusy(tc.id); setTcMsg('');
    const supabase = createClient();
    const { error } = await supabase.from('profiles').update({ role }).eq('id', tc.id);
    if (error) setTcMsg(error.message);
    else await loadTelecallers();
    setTcBusy(null);
  }

  async function doInvite() {
    if (!inviteEmail.trim() || !inviteName.trim()) { setInviteMsg('Name and email are required'); return; }
    setInviteBusy(true); setInviteMsg('');
    // Create user via Supabase Auth admin API — in production use an Edge Function
    // For now we just show instructions since admin user creation needs service_role key
    setInviteMsg('To invite a telecaller, ask them to sign up at the login page. Then activate their account here and set their role.');
    setInviteBusy(false);
  }

  // ── Custom Fields ─────────────────────────────────────────────────────────────
  const [fields, setFields]             = useState<FieldDef[]>([]);
  const [fldLoading, setFldLoading]     = useState(true);
  const [fldMsg, setFldMsg]             = useState('');
  const [fldBusy, setFldBusy]           = useState<string | null>(null);
  const [showAddField, setShowAddField] = useState(false);
  const [newLabel, setNewLabel]         = useState('');
  const [newType, setNewType]           = useState('text');
  const [newReq, setNewReq]             = useState(false);
  const [newOpts, setNewOpts]           = useState('');
  const [addBusy, setAddBusy]           = useState(false);
  const [addMsg, setAddMsg]             = useState('');
  const [editingOpts, setEditingOpts]   = useState<string | null>(null); // field id
  const [optInput, setOptInput]         = useState('');

  const loadFields = useCallback(async () => {
    setFldLoading(true);
    const supabase = createClient();
    const { data } = await supabase.from('custom_field_definitions').select('id, label, field_type, is_required, is_active, display_order, options').order('display_order');
    setFields((data as FieldDef[]) ?? []);
    setFldLoading(false);
  }, []);

  useEffect(() => { if (tab === 'fields') void loadFields(); }, [tab, loadFields]);

  async function toggleFieldActive(f: FieldDef) {
    setFldBusy(f.id); setFldMsg('');
    const supabase = createClient();
    const { error } = await supabase.from('custom_field_definitions').update({ is_active: !f.is_active }).eq('id', f.id);
    if (error) setFldMsg(error.message);
    else setFields(prev => prev.map(x => x.id === f.id ? { ...x, is_active: !f.is_active } : x));
    setFldBusy(null);
  }

  async function addField() {
    if (!newLabel.trim()) { setAddMsg('Label is required'); return; }
    setAddBusy(true); setAddMsg('');
    const supabase = createClient();
    const opts = (newType === 'single_select' || newType === 'multi_select')
      ? newOpts.split(',').map(s => s.trim()).filter(Boolean)
      : [];
    const { error } = await supabase.from('custom_field_definitions').insert({
      label: newLabel.trim(), field_type: newType, is_required: newReq, is_active: true,
      display_order: fields.length + 1, options: opts,
    });
    if (error) { setAddMsg(error.message); setAddBusy(false); return; }
    setShowAddField(false); setNewLabel(''); setNewType('text'); setNewReq(false); setNewOpts('');
    await loadFields();
    setAddBusy(false);
  }

  async function addOptionToField(f: FieldDef, opt: string) {
    const trimmed = opt.trim();
    if (!trimmed || f.options.includes(trimmed)) return;
    setFldBusy(f.id);
    const supabase = createClient();
    const updated = [...f.options, trimmed];
    const { error } = await supabase.from('custom_field_definitions').update({ options: updated }).eq('id', f.id);
    if (!error) setFields(prev => prev.map(x => x.id === f.id ? { ...x, options: updated } : x));
    setFldBusy(null); setOptInput('');
  }

  async function removeOption(f: FieldDef, opt: string) {
    setFldBusy(f.id);
    const supabase = createClient();
    const updated = f.options.filter(o => o !== opt);
    const { error } = await supabase.from('custom_field_definitions').update({ options: updated }).eq('id', f.id);
    if (!error) setFields(prev => prev.map(x => x.id === f.id ? { ...x, options: updated } : x));
    setFldBusy(null);
  }

  const Toggle = ({ on, onClick, busy }: { on: boolean; onClick: () => void; busy: boolean }) => (
    <button onClick={onClick} disabled={busy}
      style={{ width: 40, height: 22, borderRadius: 11, border: 'none', cursor: busy ? 'default' : 'pointer', background: on ? '#16A34A' : '#D1D5DB', position: 'relative', transition: 'background 0.2s', flexShrink: 0 }}>
      <div style={{ position: 'absolute', top: 2, left: on ? 20 : 2, width: 18, height: 18, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.2s' }} />
    </button>
  );

  return (
    <div style={{ padding: 24, background: 'var(--bg)', minHeight: '100%' }}>

      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <p style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)', margin: '0 0 2px' }}>Settings</p>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)', margin: 0 }}>Admin Panel</h1>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 9, padding: 4, width: 'fit-content' }}>
        {(['telecallers', 'fields'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ height: 30, padding: '0 18px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none', cursor: 'pointer', background: tab === t ? '#111111' : 'transparent', color: tab === t ? '#fff' : 'var(--muted)', transition: 'all 0.15s' }}>
            {t === 'telecallers' ? 'Telecallers' : 'Custom Fields'}
          </button>
        ))}
      </div>

      {/* ── TELECALLERS TAB ── */}
      {tab === 'telecallers' && (
        <div>
          {/* Invite modal */}
          {showInvite && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowInvite(false)}>
              <div style={{ background: '#fff', borderRadius: 14, padding: 24, minWidth: 380, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700 }}>Add Telecaller</h3>
                {inviteMsg && <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: '#FEF2F2', color: '#DC2626', fontSize: 12 }}>{inviteMsg}</div>}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#2563EB', display: 'block', marginBottom: 4 }}>Full Name</label>
                    <input value={inviteName} onChange={e => setInviteName(e.target.value)} placeholder="e.g. Priya Sharma"
                      style={{ width: '100%', height: 36, padding: '0 10px', fontSize: 13, border: '1px solid #C8C8D0', borderRadius: 7, outline: 'none', background: '#fff', boxSizing: 'border-box' }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#2563EB')}
                      onBlur={e => (e.currentTarget.style.borderColor = '#C8C8D0')} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#2563EB', display: 'block', marginBottom: 4 }}>Email</label>
                    <input value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="telecaller@example.com" type="email"
                      style={{ width: '100%', height: 36, padding: '0 10px', fontSize: 13, border: '1px solid #C8C8D0', borderRadius: 7, outline: 'none', background: '#fff', boxSizing: 'border-box' }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#2563EB')}
                      onBlur={e => (e.currentTarget.style.borderColor = '#C8C8D0')} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#2563EB', display: 'block', marginBottom: 4 }}>Role</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['telecaller', 'admin'] as const).map(r => (
                        <button key={r} onClick={() => setInviteRole(r)}
                          style={{ flex: 1, height: 34, borderRadius: 7, border: '1px solid', cursor: 'pointer', fontSize: 12, fontWeight: 600, borderColor: inviteRole === r ? '#111111' : 'var(--border)', background: inviteRole === r ? '#111111' : 'var(--surface)', color: inviteRole === r ? '#fff' : 'var(--muted)', textTransform: 'capitalize' }}>
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                  <button onClick={() => setShowInvite(false)} style={{ flex: 1, height: 36, borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>Cancel</button>
                  <button onClick={() => void doInvite()} disabled={inviteBusy} style={{ flex: 2, height: 36, borderRadius: 7, border: 'none', background: '#111111', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: inviteBusy ? 0.6 : 1 }}>
                    {inviteBusy ? 'Adding…' : 'Add Telecaller'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
            <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderLeft: '3px solid #7C3AED' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#7C3AED' }}>Team Members</span>
              <button onClick={() => { setShowInvite(true); setInviteMsg(''); setInviteEmail(''); setInviteName(''); }}
                style={{ height: 32, padding: '0 14px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: 'none', background: '#111111', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                Add Member
              </button>
            </div>
            {tcMsg && <div style={{ padding: '10px 20px', background: '#FEF2F2', color: '#DC2626', fontSize: 12 }}>{tcMsg}</div>}
            {tcLoading ? (
              <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><div style={{ width: 20, height: 20, borderRadius: '50%', border: '2px solid #111', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} /></div>
            ) : (
              <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--surface2)' }}>
                    {['Member', 'Role', 'Status', 'Actions'].map((h, i) => (
                      <th key={h} style={{ textAlign: i === 0 ? 'left' : 'center', padding: '8px 16px', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {telecallers.length === 0 ? (
                    <tr><td colSpan={4} style={{ padding: 32, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No team members yet</td></tr>
                  ) : telecallers.map((tc, i) => (
                    <tr key={tc.id} style={{ borderBottom: i < telecallers.length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <td style={{ padding: '10px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 32, height: 32, borderRadius: 8, background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                            {(tc.display_name ?? 'U').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                          </div>
                          <span style={{ fontWeight: 600, color: 'var(--text)' }}>{tc.display_name ?? 'Unnamed'}</span>
                        </div>
                      </td>
                      <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                          {(['telecaller', 'admin'] as const).map(r => (
                            <button key={r} onClick={() => { if (tc.role !== r) void changeRole(tc, r); }} disabled={tcBusy === tc.id}
                              style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, cursor: 'pointer', border: '1px solid', borderColor: tc.role === r ? '#111111' : 'var(--border)', background: tc.role === r ? '#111111' : 'transparent', color: tc.role === r ? '#fff' : 'var(--muted)', textTransform: 'capitalize' }}>
                              {r}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: tc.is_active ? '#F0FDF4' : '#FEF2F2', color: tc.is_active ? '#16A34A' : '#DC2626', border: `1px solid ${tc.is_active ? '#86EFAC' : '#FCA5A5'}` }}>
                          {tc.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                        <Toggle on={tc.is_active} onClick={() => void toggleActive(tc)} busy={tcBusy === tc.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── CUSTOM FIELDS TAB ── */}
      {tab === 'fields' && (
        <div>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
            <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderLeft: '3px solid #2563EB' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#2563EB' }}>Custom Fields</span>
              <button onClick={() => { setShowAddField(s => !s); setAddMsg(''); }}
                style={{ height: 32, padding: '0 14px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: 'none', background: '#111111', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                Add Field
              </button>
            </div>

            {/* Add field form */}
            {showAddField && (
              <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', margin: '0 0 12px' }}>New Custom Field</p>
                {addMsg && <div style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 7, background: '#FEF2F2', color: '#DC2626', fontSize: 12 }}>{addMsg}</div>}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: 10, alignItems: 'end' }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#2563EB', display: 'block', marginBottom: 4 }}>Label</label>
                    <input value={newLabel} onChange={e => setNewLabel(e.target.value)} placeholder="e.g. Budget Range"
                      style={{ width: '100%', height: 34, padding: '0 10px', fontSize: 13, border: '1px solid #C8C8D0', borderRadius: 7, outline: 'none', background: '#fff', boxSizing: 'border-box' }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#2563EB')}
                      onBlur={e => (e.currentTarget.style.borderColor = '#C8C8D0')} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#2563EB', display: 'block', marginBottom: 4 }}>Type</label>
                    <select value={newType} onChange={e => setNewType(e.target.value)}
                      style={{ width: '100%', height: 34, padding: '0 8px', fontSize: 13, border: '1px solid #C8C8D0', borderRadius: 7, outline: 'none', background: '#fff', boxSizing: 'border-box' }}>
                      {FIELD_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingBottom: 2 }}>
                    <input type="checkbox" id="req" checked={newReq} onChange={e => setNewReq(e.target.checked)} style={{ accentColor: '#111111', width: 14, height: 14 }} />
                    <label htmlFor="req" style={{ fontSize: 12, color: 'var(--text)', cursor: 'pointer', whiteSpace: 'nowrap' }}>Required</label>
                  </div>
                  <button onClick={() => void addField()} disabled={addBusy}
                    style={{ height: 34, padding: '0 16px', borderRadius: 7, border: 'none', background: '#111111', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: addBusy ? 0.6 : 1, whiteSpace: 'nowrap' }}>
                    {addBusy ? '…' : 'Add'}
                  </button>
                </div>
                {(newType === 'single_select' || newType === 'multi_select') && (
                  <div style={{ marginTop: 10 }}>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#2563EB', display: 'block', marginBottom: 4 }}>Options (comma-separated)</label>
                    <input value={newOpts} onChange={e => setNewOpts(e.target.value)} placeholder="Option A, Option B, Option C"
                      style={{ width: '100%', height: 34, padding: '0 10px', fontSize: 13, border: '1px solid #C8C8D0', borderRadius: 7, outline: 'none', background: '#fff', boxSizing: 'border-box' }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#2563EB')}
                      onBlur={e => (e.currentTarget.style.borderColor = '#C8C8D0')} />
                  </div>
                )}
              </div>
            )}

            {fldMsg && <div style={{ padding: '10px 20px', background: '#FEF2F2', color: '#DC2626', fontSize: 12 }}>{fldMsg}</div>}

            {fldLoading ? (
              <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><div style={{ width: 20, height: 20, borderRadius: '50%', border: '2px solid #111', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} /></div>
            ) : (
              <div>
                {fields.length === 0 ? (
                  <p style={{ padding: 32, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No custom fields defined yet</p>
                ) : fields.map((f, i) => (
                  <div key={f.id} style={{ padding: '14px 20px', borderBottom: i < fields.length - 1 ? '1px solid var(--border)' : 'none', opacity: f.is_active ? 1 : 0.5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      {/* Order number */}
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', width: 20, flexShrink: 0 }}>{f.display_order}</span>
                      {/* Label + type */}
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{f.label}</span>
                          {f.is_required && <span style={{ fontSize: 10, fontWeight: 700, color: '#DC2626', background: '#FEF2F2', padding: '1px 6px', borderRadius: 10 }}>Required</span>}
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'monospace' }}>{f.field_type}</span>
                      </div>
                      {/* Options management for select types */}
                      {(f.field_type === 'single_select' || f.field_type === 'multi_select') && (
                        <button onClick={() => setEditingOpts(editingOpts === f.id ? null : f.id)}
                          style={{ height: 28, padding: '0 10px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', cursor: 'pointer' }}>
                          Options ({f.options?.length ?? 0})
                        </button>
                      )}
                      {/* Active toggle */}
                      <Toggle on={f.is_active} onClick={() => void toggleFieldActive(f)} busy={fldBusy === f.id} />
                    </div>

                    {/* Options editor */}
                    {editingOpts === f.id && (
                      <div style={{ marginTop: 12, marginLeft: 32, padding: '12px 14px', background: 'var(--surface2)', borderRadius: 8, border: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                          {(f.options ?? []).map(opt => (
                            <div key={opt} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '3px 8px 3px 10px', borderRadius: 20, background: '#fff', border: '1px solid var(--border)', fontSize: 12, fontWeight: 500, color: 'var(--text)' }}>
                              {opt}
                              <button onClick={() => void removeOption(f, opt)} disabled={fldBusy === f.id}
                                style={{ width: 16, height: 16, borderRadius: '50%', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', padding: 0 }}>
                                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                              </button>
                            </div>
                          ))}
                          {(f.options ?? []).length === 0 && <span style={{ fontSize: 12, color: 'var(--muted)' }}>No options yet</span>}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input value={optInput} onChange={e => setOptInput(e.target.value)}
                            placeholder="New option…"
                            onKeyDown={e => { if (e.key === 'Enter') { void addOptionToField(f, optInput); } }}
                            style={{ flex: 1, height: 30, padding: '0 10px', fontSize: 12, border: '1px solid #C8C8D0', borderRadius: 6, outline: 'none', background: '#fff' }}
                            onFocus={e => (e.currentTarget.style.borderColor = '#2563EB')}
                            onBlur={e => (e.currentTarget.style.borderColor = '#C8C8D0')} />
                          <button onClick={() => void addOptionToField(f, optInput)} disabled={fldBusy === f.id || !optInput.trim()}
                            style={{ height: 30, padding: '0 12px', borderRadius: 6, border: 'none', background: '#111111', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: !optInput.trim() ? 0.4 : 1 }}>
                            Add
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
