'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { createClient, type Profile } from '@/lib/supabase';

// ── Global Search overlay ─────────────────────────────────────────────────────
type SearchResult = { id: string; name: string; phone: string; stage: string; campaign_name: string | null };
const STAGE_LABELS_SEARCH: Record<string, string> = {
  incoming: 'Incoming', screening: 'Screening', processing: 'Processing',
  pre_visit: 'Pre-Visit', post_visit: 'Post-Visit', deal_closed: 'Deal Closed',
  general_enquiry: 'General Enquiry', junk: 'Junk',
};
const STAGE_COLORS_SEARCH: Record<string, { bg: string; color: string }> = {
  incoming: { bg: '#EFF6FF', color: '#1D4ED8' },
  screening: { bg: '#F5F3FF', color: '#6D28D9' },
  processing: { bg: '#ECFEFF', color: '#0E7490' },
  pre_visit: { bg: '#FFFBEB', color: '#92400E' },
  post_visit: { bg: '#FFF7ED', color: '#9A3412' },
  deal_closed: { bg: '#F0FDF4', color: '#14532D' },
  general_enquiry: { bg: '#F0FDFA', color: '#134E4A' },
  junk: { bg: '#F5F4F0', color: '#8C8B85' },
};

function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [cursor, setCursor] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (open) { setQuery(''); setResults([]); setCursor(0); setTimeout(() => inputRef.current?.focus(), 60); }
  }, [open]);

  const search = useCallback(async (q: string) => {
    if (!q.trim()) { setResults([]); return; }
    setSearching(true);
    const supabase = createClient();
    const { data } = await supabase.from('leads').select('id, name, phone, stage, campaign_name')
      .or(`name.ilike.%${q}%,phone.ilike.%${q}%,campaign_name.ilike.%${q}%`)
      .order('created_at', { ascending: false }).limit(8);
    setResults((data as SearchResult[]) ?? []);
    setSearching(false);
    setCursor(0);
  }, []);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => void search(query), 220);
    return () => clearTimeout(debounceRef.current);
  }, [query, search]);

  function openLead(id: string) {
    onClose();
    router.push(`/leads?open=${id}`);
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, results.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
    if (e.key === 'Enter' && results[cursor]) openLead(results[cursor].id);
  }

  if (!open) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 80 }}
      onClick={onClose}>
      <div style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 14, boxShadow: '0 24px 64px rgba(0,0,0,0.22)', overflow: 'hidden' }}
        onClick={e => e.stopPropagation()}>
        {/* Search input */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={handleKey}
            placeholder="Search leads by name, phone, campaign…"
            style={{ flex: 1, fontSize: 15, border: 'none', outline: 'none', color: 'var(--text)', background: 'transparent' }} />
          {searching && <div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid #111', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />}
          <kbd style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border)', fontFamily: 'monospace' }}>Esc</kbd>
        </div>
        {/* Results */}
        {results.length > 0 ? (
          <div style={{ maxHeight: 380, overflowY: 'auto' }}>
            {results.map((r, i) => {
              const sc = STAGE_COLORS_SEARCH[r.stage];
              return (
                <button key={r.id} onClick={() => openLead(r.id)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', border: 'none', background: i === cursor ? 'var(--surface2)' : 'transparent', cursor: 'pointer', textAlign: 'left', borderBottom: i < results.length - 1 ? '1px solid var(--border)' : 'none' }}
                  onMouseEnter={() => setCursor(i)}>
                  <div style={{ width: 34, height: 34, borderRadius: 8, background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                    {r.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 600, fontSize: 13, color: 'var(--text)' }}>{r.name}</p>
                    <p style={{ margin: '1px 0 0', fontSize: 11, color: 'var(--muted)' }}>{r.phone}{r.campaign_name ? ` · ${r.campaign_name}` : ''}</p>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: sc?.bg ?? 'var(--surface2)', color: sc?.color ?? 'var(--muted)', flexShrink: 0 }}>
                    {STAGE_LABELS_SEARCH[r.stage] ?? r.stage}
                  </span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              );
            })}
          </div>
        ) : query.trim() && !searching ? (
          <div style={{ padding: '24px 16px', textAlign: 'center' }}>
            <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>No leads found for &ldquo;{query}&rdquo;</p>
          </div>
        ) : !query.trim() ? (
          <div style={{ padding: '16px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <p style={{ width: '100%', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', margin: '0 0 6px' }}>Tip</p>
            <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>Search by lead name, phone number, or campaign name. Use ↑↓ to navigate, Enter to open.</p>
          </div>
        ) : null}
        {/* Footer */}
        <div style={{ display: 'flex', gap: 12, padding: '8px 16px', borderTop: '1px solid var(--border)', background: 'var(--surface2)' }}>
          {[['↵', 'Open'], ['↑↓', 'Navigate'], ['Esc', 'Close']].map(([key, label]) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <kbd style={{ fontSize: 10, fontWeight: 600, padding: '1px 5px', borderRadius: 4, background: '#fff', border: '1px solid var(--border)', fontFamily: 'monospace', color: 'var(--muted)' }}>{key}</kbd>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function IconGrid() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>;
}
function IconUsers() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>;
}
function IconClock() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>;
}
function IconMapPin() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>;
}
function IconBell() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>;
}
function IconBarChart() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>;
}
function IconUserCircle() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
}
function IconSliders() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>;
}
function IconShuffle() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/></svg>;
}
function IconCalendar() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;
}
function IconLogout() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="14" height="14"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
}
function IconChevronLeft() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" width="13" height="13"><polyline points="15 18 9 12 15 6"/></svg>;
}

type NavItem = { href: string; label: string; icon: React.ReactNode; shortcut: string };

const NAV: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: <IconGrid />, shortcut: 'D' },
  { href: '/leads', label: 'Leads', icon: <IconUsers />, shortcut: 'L' },
  { href: '/followups', label: 'Follow-ups', icon: <IconClock />, shortcut: 'F' },
  { href: '/calendar', label: 'Calendar', icon: <IconCalendar />, shortcut: 'C' },
  { href: '/visits', label: 'Store Visits', icon: <IconMapPin />, shortcut: 'V' },
  { href: '/notifications', label: 'Notifications', icon: <IconBell />, shortcut: 'N' },
];

const ADMIN_NAV: NavItem[] = [
  { href: '/reports', label: 'Reports', icon: <IconBarChart />, shortcut: 'R' },
  { href: '/admin', label: 'Admin', icon: <IconSliders />, shortcut: 'A' },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/leads': 'Leads',
  '/followups': 'Follow-ups',
  '/calendar': 'Calendar',
  '/visits': 'Store Visits',
  '/notifications': 'Notifications',
  '/reports': 'Reports',
  '/admin': 'Admin Panel',
};

function NavLink({ item, active, collapsed }: { item: NavItem; active: boolean; collapsed: boolean }) {
  return (
    <Link
      href={item.href}
      title={collapsed ? `${item.label} (g→${item.shortcut.toLowerCase()})` : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 9,
        padding: collapsed ? '8px 0' : '7px 12px',
        justifyContent: collapsed ? 'center' : 'flex-start',
        marginBottom: 1,
        borderRadius: 7,
        background: active ? '#111111' : 'transparent',
        color: active ? '#ffffff' : '#44423E',
        fontWeight: active ? 600 : 400,
        fontSize: 13,
        letterSpacing: 0,
        textDecoration: 'none',
        transition: 'background 0.12s, color 0.12s',
      }}
      onMouseEnter={e => {
        if (!active) {
          (e.currentTarget as HTMLElement).style.background = 'rgba(0,0,0,0.07)';
          (e.currentTarget as HTMLElement).style.color = '#111111';
        }
      }}
      onMouseLeave={e => {
        if (!active) {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
          (e.currentTarget as HTMLElement).style.color = '#44423E';
        }
      }}
    >
      <span style={{ flexShrink: 0, opacity: active ? 1 : 0.55 }}>{item.icon}</span>
      {!collapsed && (
        <>
          <span style={{ lineHeight: 1, flex: 1 }}>{item.label}</span>
          <span style={{
            fontSize: 9, fontWeight: 600, letterSpacing: '0.05em',
            padding: '2px 5px', borderRadius: 4,
            background: active ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.07)',
            color: active ? 'rgba(255,255,255,0.7)' : '#9C9B95',
            fontFamily: 'monospace',
            flexShrink: 0,
          }}>
            g{item.shortcut.toLowerCase()}
          </span>
        </>
      )}
    </Link>
  );
}

function SectionLabel({ label, collapsed }: { label: string; collapsed: boolean }) {
  if (collapsed) return <div style={{ height: 16 }} />;
  return (
    <p style={{
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      color: '#A8A7A0',
      padding: '14px 12px 5px',
      margin: 0,
    }}>{label}</p>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [showSearch, setShowSearch] = useState(false);

  // Global keyboard shortcuts: press g then key (Gmail-style, works without Alt)
  useEffect(() => {
    const allNav = [...NAV, ...ADMIN_NAV];
    let gPressed = false;
    let timer: ReturnType<typeof setTimeout>;
    function handleKey(e: KeyboardEvent) {
      // Cmd+K / Ctrl+K → open global search
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setShowSearch(s => !s); return; }
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'g') {
        gPressed = true;
        clearTimeout(timer);
        timer = setTimeout(() => { gPressed = false; }, 1000);
        return;
      }
      if (gPressed) {
        clearTimeout(timer);
        gPressed = false;
        const item = allNav.find(n => n.shortcut === e.key.toUpperCase());
        if (item) { e.preventDefault(); router.push(item.href); }
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [router]);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) { router.replace('/login'); return; }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any)
        .from('profiles')
        .select('id, display_name, role, is_active')
        .eq('id', session.user.id)
        .single();
      const p = data as Profile | null;
      if (!p || !p.is_active) { router.replace('/login'); return; }
      setProfile(p);
      setLoading(false);
    });
  }, [router]);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace('/login');
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: '#E8A020', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <span style={{ color: '#fff', fontWeight: 900, fontSize: 12, letterSpacing: '0.06em' }}>TC</span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>Loading…</p>
        </div>
      </div>
    );
  }

  const isAdmin = profile?.role === 'admin';
  const pageTitle = Object.entries(PAGE_TITLES).find(([k]) => pathname.startsWith(k))?.[1] ?? 'TELECRM';
  const initials = (profile?.display_name ?? 'U').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const firstName = profile?.display_name?.split(' ')[0] ?? 'User';

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg)' }}>
      <GlobalSearch open={showSearch} onClose={() => setShowSearch(false)} />

      {/* ── Sidebar ── */}
      <aside style={{
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
        width: collapsed ? 56 : 220,
        background: 'var(--bg)',
        transition: 'width 0.2s cubic-bezier(0.4,0,0.2,1)',
        borderRight: '1px solid var(--border)',
      }}>

        {/* Brand header */}
        <div style={{
          height: 60,
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
          padding: collapsed ? '0 12px' : '0 16px',
          borderBottom: '1px solid var(--border)',
          justifyContent: collapsed ? 'center' : 'space-between',
          gap: 8,
        }}>
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div style={{ width: 30, height: 30, borderRadius: 7, background: '#E8A020', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <span style={{ color: '#fff', fontSize: 10, fontWeight: 900, letterSpacing: '0.06em' }}>TC</span>
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ color: 'var(--text)', fontWeight: 700, fontSize: 14, margin: 0, lineHeight: 1.2 }}>TELECRM</p>
                <p style={{ color: 'var(--muted)', fontSize: 10, margin: 0, lineHeight: 1.2, marginTop: 1, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                  {isAdmin ? 'Admin' : 'Telecaller'}
                </p>
              </div>
            </div>
          )}
          {collapsed && (
            <div style={{ width: 30, height: 30, borderRadius: 7, background: '#E8A020', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ color: '#fff', fontSize: 10, fontWeight: 900 }}>TC</span>
            </div>
          )}
          {!collapsed && (
            <button
              onClick={() => setCollapsed(c => !c)}
              style={{
                width: 26, height: 26,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'transparent',
                border: '1px solid var(--border)',
                borderRadius: 6, cursor: 'pointer',
                color: 'var(--muted)',
                transition: 'background 0.12s',
                flexShrink: 0,
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(0,0,0,0.06)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <IconChevronLeft />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: collapsed ? '8px 6px' : '8px 10px' }}>
          <SectionLabel label="Your Workspace" collapsed={collapsed} />
          {NAV.map(item => (
            <NavLink key={item.href} item={item} active={pathname.startsWith(item.href)} collapsed={collapsed} />
          ))}

          {isAdmin && (
            <>
              <SectionLabel label="Admin" collapsed={collapsed} />
              {ADMIN_NAV.map(item => (
                <NavLink key={item.href} item={item} active={pathname.startsWith(item.href)} collapsed={collapsed} />
              ))}
            </>
          )}
        </nav>

        {/* User footer */}
        <div style={{ borderTop: '1px solid var(--border)', padding: collapsed ? '10px 6px' : '10px 10px' }}>
          {!collapsed && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 9,
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              marginBottom: 6,
            }}>
              <div style={{
                width: 28, height: 28, borderRadius: 7, flexShrink: 0,
                background: '#111111',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontSize: 10, fontWeight: 700,
              }}>
                {initials}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ color: 'var(--text)', fontSize: 12, fontWeight: 600, margin: 0, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {profile?.display_name ?? 'User'}
                </p>
                <p style={{ color: 'var(--muted)', fontSize: 10, margin: 0, lineHeight: 1.3, textTransform: 'capitalize' }}>
                  {profile?.role}
                </p>
              </div>
            </div>
          )}
          {collapsed && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
              <div style={{ width: 32, height: 32, borderRadius: 7, background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 10, fontWeight: 700 }}
                title={profile?.display_name ?? 'User'}>
                {initials}
              </div>
            </div>
          )}
          <button onClick={signOut}
            title={collapsed ? 'Sign out' : undefined}
            style={{
              width: '100%', display: 'flex', alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              padding: '7px 10px',
              borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer',
              background: 'transparent',
              color: 'var(--muted)',
              fontSize: 12, fontWeight: 500,
              transition: 'background 0.12s, color 0.12s',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(220,38,38,0.07)'; (e.currentTarget as HTMLButtonElement).style.color = '#DC2626'; (e.currentTarget as HTMLButtonElement).style.borderColor = '#FCA5A5'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--muted)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)'; }}
          >
            <IconLogout />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* ── Main area ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Top bar — breadcrumb style */}
        <header style={{
          flexShrink: 0,
          height: 44,
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '0 28px',
          background: 'var(--bg)',
          borderBottom: '1px solid var(--border)',
        }}>
          {/* Breadcrumb */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--muted)', letterSpacing: '0.07em', textTransform: 'uppercase' }}>Workspace</span>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>/</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text)', letterSpacing: '0.07em', textTransform: 'uppercase' }}>{pageTitle}</span>
          </div>

          {/* Global search button */}
          <button onClick={() => setShowSearch(true)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, height: 30, padding: '0 12px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', cursor: 'pointer', fontSize: 12 }}
            onMouseEnter={e => (e.currentTarget.style.borderColor = '#111111')}
            onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <span>Search</span>
            <kbd style={{ fontSize: 10, fontWeight: 600, padding: '1px 5px', borderRadius: 4, background: 'var(--surface2)', border: '1px solid var(--border)', fontFamily: 'monospace', letterSpacing: 0 }}>⌘K</kbd>
          </button>

          {/* Right: date + user */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--muted)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase()}
            </span>
            <div style={{ width: 1, height: 14, background: 'var(--border)' }} />
            <Link href="/notifications"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 6, border: '1px solid var(--border)', color: 'var(--muted)', background: 'transparent', textDecoration: 'none' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(0,0,0,0.05)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <IconBell />
            </Link>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '4px 8px 4px 4px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface)' }}>
              <div style={{ width: 22, height: 22, borderRadius: 5, background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 9, fontWeight: 700, flexShrink: 0 }}>
                {initials}
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{firstName}</span>
            </div>
          </div>
        </header>

        {/* Collapsed sidebar toggle — shown as a small floating button when collapsed */}
        {collapsed && (
          <button
            onClick={() => setCollapsed(false)}
            style={{
              position: 'absolute', left: 56, top: 10, zIndex: 20,
              width: 24, height: 24, borderRadius: 6,
              background: 'var(--surface)', border: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'var(--muted)',
              transform: 'rotate(180deg)',
            }}>
            <IconChevronLeft />
          </button>
        )}

        {/* Page content */}
        <main style={{ flex: 1, overflowY: 'auto', background: 'var(--bg)' }}>
          {children}
        </main>
      </div>
    </div>
  );
}
