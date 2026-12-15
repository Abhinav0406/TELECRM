'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';

type FieldDef = {
  id: string; label: string; key: string; field_type: string;
  is_active: boolean; is_required: boolean; display_order: number; source_scope: string | null;
};

const TYPE_STYLE: Record<string, string> = {
  text:          'bg-blue-100 text-blue-700',
  textarea:      'bg-indigo-100 text-indigo-700',
  number:        'bg-amber-100 text-amber-700',
  date:          'bg-sky-100 text-sky-700',
  boolean:       'bg-orange-100 text-orange-600',
  single_select: 'bg-emerald-100 text-emerald-700',
  multi_select:  'bg-teal-100 text-teal-700',
};

export default function FieldsPage() {
  const [fields, setFields] = useState<FieldDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  async function load() {
    const supabase = createClient();
    const { data, error } = await supabase.from('custom_field_definitions').select('*').order('display_order');
    if (!error) setFields((data ?? []) as FieldDef[]);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function toggleActive(field: FieldDef) {
    setBusy(field.id);
    const supabase = createClient();
    await supabase.from('custom_field_definitions').update({ is_active: !field.is_active }).eq('id', field.id);
    await load();
    setBusy('');
  }

  return (
    <div className="p-6">
      {/* Stats */}
      <div className="flex gap-4 mb-6">
        {[
          { label: 'Total Fields', value: fields.length, color: 'var(--primary)', bg: 'var(--primary-muted)' },
          { label: 'Active', value: fields.filter(f => f.is_active).length, color: 'var(--success)', bg: 'var(--success-bg)' },
          { label: 'Required', value: fields.filter(f => f.is_required).length, color: 'var(--warning)', bg: 'var(--warning-bg)' },
        ].map(c => (
          <div key={c.label} className="rounded-xl px-4 py-3 border flex items-center gap-3"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
            <div className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm"
              style={{ background: c.bg, color: c.color }}>{c.value}</div>
            <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>{c.label}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-32">
          <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--primary)' }} />
        </div>
      ) : fields.length === 0 ? (
        <div className="text-center py-16 rounded-2xl border bg-white" style={{ borderColor: 'var(--border)' }}>
          <p className="font-semibold" style={{ color: 'var(--text)' }}>No custom fields defined</p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>Fields will appear after Google Sheets sync creates them.</p>
        </div>
      ) : (
        <div className="rounded-2xl border overflow-hidden bg-white"
          style={{ borderColor: 'var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.07)' }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                {['Label', 'Key', 'Type', 'Required', 'Scope', 'Status', ''].map(h => (
                  <th key={h} className="text-left px-5 py-3.5 text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--muted)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fields.map((f, i) => (
                <tr key={f.id} style={{ borderTop: i > 0 ? '1px solid var(--border)' : undefined }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg)')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <td className="px-5 py-4 font-semibold text-sm" style={{ color: 'var(--text)' }}>{f.label}</td>
                  <td className="px-5 py-4">
                    <code className="text-xs px-2 py-0.5 rounded"
                      style={{ background: 'var(--surface2)', color: 'var(--muted)', fontFamily: 'monospace' }}>
                      {f.key}
                    </code>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${TYPE_STYLE[f.field_type] ?? 'bg-gray-100 text-gray-500'}`}>
                      {f.field_type}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold ${f.is_required ? 'text-amber-600' : ''}`}
                      style={{ color: f.is_required ? undefined : 'var(--muted)' }}>
                      {f.is_required ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs" style={{ color: 'var(--muted)' }}>{f.source_scope ?? 'All'}</td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${f.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                      {f.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <button onClick={() => void toggleActive(f)} disabled={busy === f.id}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-40 transition-opacity border"
                      style={{
                        background: f.is_active ? 'var(--danger-bg)' : 'var(--success-bg)',
                        color: f.is_active ? 'var(--danger)' : 'var(--success)',
                        borderColor: f.is_active ? '#FEE2E2' : '#DCFCE7',
                      }}>
                      {busy === f.id ? '…' : f.is_active ? 'Deactivate' : 'Activate'}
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
