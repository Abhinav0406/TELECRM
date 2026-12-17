'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase';

type FollowUp = {
  id: string;
  lead_id: string;
  due_at: string;
  note: string | null;
  status: string;
  leads: { name: string; phone: string } | null;
};

const DAYS   = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function daysInMonth(y: number, m: number) { return new Date(y, m + 1, 0).getDate(); }
function monthOffset(y: number, m: number) { const d = new Date(y, m, 1).getDay(); return d === 0 ? 6 : d - 1; }

export default function CalendarPage() {
  const today = new Date();
  const [year,  setYear]  = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [selectedDay, setSelectedDay] = useState<number | null>(today.getDate());

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const from = new Date(year, month, 1).toISOString();
    const to   = new Date(year, month + 1, 0, 23, 59, 59).toISOString();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabase as any)
      .from('follow_ups')
      .select('id, lead_id, due_at, note, status, leads(name, phone)')
      .gte('due_at', from).lte('due_at', to).order('due_at');
    setFollowUps((data ?? []) as FollowUp[]);
    setLoading(false);
  }, [year, month]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const supabase = createClient();
    const ch = supabase.channel('cal-rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'follow_ups' }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [load]);

  function prevMonth() {
    if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1);
    setSelectedDay(null);
  }
  function nextMonth() {
    if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1);
    setSelectedDay(null);
  }
  function goToday() { setYear(today.getFullYear()); setMonth(today.getMonth()); setSelectedDay(today.getDate()); }

  function fupsByDay(day: number) {
    return followUps.filter(f => new Date(f.due_at).getDate() === day);
  }

  function prettyTime(d: string) {
    return new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  }

  const selectedFups = selectedDay ? fupsByDay(selectedDay) : [];
  const offset    = monthOffset(year, month);
  const totalDays = daysInMonth(year, month);
  const totalCells = Math.ceil((offset + totalDays) / 7) * 7;
  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();

  const totalMonth    = followUps.length;
  const overdueMonth  = followUps.filter(f => f.status === 'scheduled' && new Date(f.due_at) < new Date()).length;
  const doneMonth     = followUps.filter(f => f.status === 'completed').length;

  return (
    <div style={{ display: 'flex', height: '100%', background: 'var(--bg)' }}>

      {/* ── Calendar ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '20px 20px 16px', minWidth: 0, overflow: 'hidden' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <p style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)', margin: '0 0 2px' }}>Schedule</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)', margin: 0 }}>{MONTHS[month]} {year}</h1>
              {loading && <div style={{ width: 12, height: 12, borderRadius: '50%', border: '2px solid #111', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} />}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <button onClick={goToday} style={{ height: 32, padding: '0 14px', fontSize: 12, fontWeight: 600, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}>Today</button>
            <button onClick={prevMonth} style={{ width: 32, height: 32, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <button onClick={nextMonth} style={{ width: 32, height: 32, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
        </div>

        {/* Day header row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderBottom: '1px solid var(--border)', paddingBottom: 8, marginBottom: 8 }}>
          {DAYS.map(d => (
            <div key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)' }}>{d}</div>
          ))}
        </div>

        {/* Grid */}
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gridTemplateRows: `repeat(${totalCells / 7}, 1fr)`, gap: 4 }}>
          {Array.from({ length: totalCells }).map((_, i) => {
            const day = i - offset + 1;
            const valid = day >= 1 && day <= totalDays;
            const isToday  = isCurrentMonth && day === today.getDate();
            const isSel    = day === selectedDay && valid;
            const fups     = valid ? fupsByDay(day) : [];
            const overdueFups   = fups.filter(f => f.status === 'scheduled' && new Date(f.due_at) < new Date());
            const scheduledFups = fups.filter(f => f.status === 'scheduled' && new Date(f.due_at) >= new Date());
            const completedFups = fups.filter(f => f.status === 'completed');

            return (
              <div key={i}
                onClick={() => valid && setSelectedDay(day === selectedDay ? null : day)}
                style={{
                  borderRadius: 8,
                  border: `1px solid ${isSel ? '#111111' : 'var(--border)'}`,
                  background: isSel ? '#111111' : valid ? 'var(--surface)' : 'transparent',
                  cursor: valid ? 'pointer' : 'default',
                  padding: '7px 8px 5px',
                  display: 'flex', flexDirection: 'column', gap: 3,
                  overflow: 'hidden',
                  transition: 'border-color 0.1s, background 0.1s',
                  opacity: valid ? 1 : 0,
                }}
                onMouseEnter={e => { if (valid && !isSel) { (e.currentTarget as HTMLElement).style.borderColor = '#111111'; } }}
                onMouseLeave={e => { if (valid && !isSel) { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; } }}
              >
                {valid && (
                  <>
                    {/* Day number */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 1 }}>
                      <span style={{
                        width: 22, height: 22, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        fontSize: 12, fontWeight: isToday ? 700 : 500,
                        background: isToday && !isSel ? '#111111' : 'transparent',
                        color: isSel ? '#fff' : isToday ? '#fff' : 'var(--text)',
                      }}>
                        {day}
                      </span>
                      {fups.length > 1 && (
                        <span style={{ fontSize: 9, fontWeight: 700, color: isSel ? 'rgba(255,255,255,0.5)' : 'var(--muted)' }}>
                          {fups.length}
                        </span>
                      )}
                    </div>

                    {/* Event pills — show up to 2 */}
                    {overdueFups.slice(0, 1).map(f => (
                      <div key={f.id} style={{
                        fontSize: 10, fontWeight: 600, padding: '2px 5px', borderRadius: 4, lineHeight: 1.3,
                        background: isSel ? 'rgba(220,38,38,0.3)' : '#FEE2E2',
                        color: isSel ? '#fca5a5' : '#DC2626',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>
                        {f.leads?.name ?? '—'}
                      </div>
                    ))}
                    {scheduledFups.slice(0, overdueFups.length > 0 ? 0 : 1).map(f => (
                      <div key={f.id} style={{
                        fontSize: 10, fontWeight: 600, padding: '2px 5px', borderRadius: 4, lineHeight: 1.3,
                        background: isSel ? 'rgba(37,99,235,0.3)' : '#DBEAFE',
                        color: isSel ? '#93c5fd' : '#1D4ED8',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>
                        {f.leads?.name ?? '—'}
                      </div>
                    ))}
                    {completedFups.length > 0 && overdueFups.length === 0 && scheduledFups.length === 0 && (
                      <div style={{
                        fontSize: 10, fontWeight: 600, padding: '2px 5px', borderRadius: 4, lineHeight: 1.3,
                        background: isSel ? 'rgba(22,163,74,0.3)' : '#D1FAE5',
                        color: isSel ? '#86efac' : '#16A34A',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>
                        {completedFups[0].leads?.name ?? '—'}
                      </div>
                    )}
                    {/* Remaining count */}
                    {fups.length > 1 && (
                      <div style={{ fontSize: 9, fontWeight: 600, color: isSel ? 'rgba(255,255,255,0.4)' : 'var(--muted)', paddingLeft: 2 }}>
                        +{fups.length - 1} more
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Side panel ── */}
      <div style={{ width: 280, flexShrink: 0, borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column', background: 'var(--surface)' }}>

        {/* Panel header */}
        <div style={{ padding: '20px 18px 14px', borderBottom: '1px solid var(--border)' }}>
          <p style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)', margin: '0 0 3px' }}>Follow-ups</p>
          <p style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)', margin: 0 }}>
            {selectedDay
              ? `${selectedDay} ${MONTHS_SHORT[month]} ${year}`
              : 'Select a day'}
          </p>
          {selectedDay && selectedFups.length > 0 && (
            <p style={{ fontSize: 11, color: 'var(--muted)', margin: '3px 0 0' }}>
              {selectedFups.length} follow-up{selectedFups.length > 1 ? 's' : ''}
            </p>
          )}
        </div>

        {/* Follow-up list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px' }}>
          {!selectedDay ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 160, gap: 10 }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--border)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0, textAlign: 'center' }}>Click any day to see its follow-ups</p>
            </div>
          ) : selectedFups.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 160, gap: 8 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#F0FDF4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', margin: 0 }}>All clear!</p>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>No follow-ups this day.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedFups.map(f => {
                const overdue   = f.status === 'scheduled' && new Date(f.due_at) < new Date();
                const completed = f.status === 'completed';
                return (
                  <div key={f.id} style={{
                    padding: '10px 12px', borderRadius: 9,
                    border: `1px solid ${overdue ? '#FEE2E2' : completed ? '#D1FAE5' : 'var(--border)'}`,
                    background: overdue ? '#FFF5F5' : completed ? '#F0FDF4' : 'var(--bg)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 }}>
                      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', margin: 0, lineHeight: 1.3 }}>
                        {f.leads?.name ?? '—'}
                      </p>
                      <span style={{ fontSize: 11, fontWeight: 600, flexShrink: 0, color: overdue ? '#DC2626' : completed ? '#16A34A' : '#2563EB' }}>
                        {prettyTime(f.due_at)}
                      </span>
                    </div>
                    {f.leads?.phone && <p style={{ fontSize: 11, color: 'var(--muted)', margin: '2px 0 4px' }}>{f.leads.phone}</p>}
                    {f.note && <p style={{ fontSize: 12, color: 'var(--text)', margin: '0 0 6px', opacity: 0.7, lineHeight: 1.4 }}>{f.note}</p>}
                    <span style={{
                      fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase',
                      padding: '2px 7px', borderRadius: 20,
                      background: overdue ? '#FEE2E2' : completed ? '#D1FAE5' : '#DBEAFE',
                      color: overdue ? '#DC2626' : completed ? '#16A34A' : '#1D4ED8',
                    }}>
                      {overdue ? 'Overdue' : completed ? 'Done' : 'Scheduled'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Month summary */}
        <div style={{ padding: '12px 14px 16px', borderTop: '1px solid var(--border)' }}>
          <p style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', margin: '0 0 8px' }}>
            {MONTHS_SHORT[month]} Summary
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            {[
              { label: 'Total',   value: totalMonth,   color: 'var(--text)' },
              { label: 'Overdue', value: overdueMonth,  color: '#DC2626'     },
              { label: 'Done',    value: doneMonth,     color: '#16A34A'     },
            ].map(s => (
              <div key={s.label} style={{ textAlign: 'center', padding: '8px 4px', borderRadius: 7, background: 'var(--surface2)' }}>
                <p style={{ fontSize: 20, fontWeight: 700, color: s.color, margin: 0, lineHeight: 1 }}>{s.value}</p>
                <p style={{ fontSize: 10, color: 'var(--muted)', margin: '3px 0 0', fontWeight: 500 }}>{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
