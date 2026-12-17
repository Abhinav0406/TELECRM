'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { createClient, type Profile } from '@/lib/supabase';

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
  { href: '/visits', label: 'Store Visits', icon: <IconMapPin />, shortcut: 'V' },
  { href: '/notifications', label: 'Notifications', icon: <IconBell />, shortcut: 'N' },
];

const ADMIN_NAV: NavItem[] = [
  { href: '/reports', label: 'Reports', icon: <IconBarChart />, shortcut: 'R' },
  { href: '/team', label: 'Team', icon: <IconUserCircle />, shortcut: 'T' },
  { href: '/fields', label: 'Field Mgmt', icon: <IconSliders />, shortcut: 'M' },
  { href: '/assignments', label: 'Assignments', icon: <IconShuffle />, shortcut: 'A' },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/leads': 'Leads',
  '/followups': 'Follow-ups',
  '/visits': 'Store Visits',
  '/notifications': 'Notifications',
  '/reports': 'Reports',
  '/team': 'Team Management',
  '/fields': 'Field Management',
  '/assignments': 'Assignments',
};

function NavLink({ item, active, collapsed }: { item: NavItem; active: boolean; collapsed: boolean }) {
  return (
    <Link
      href={item.href}
      title={collapsed ? `${item.label} (g→${item.shortcut.toLowerCase()})` : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: collapsed ? '9px 0' : '8px 14px 8px 16px',
        justifyContent: collapsed ? 'center' : 'flex-start',
        marginBottom: 1,
        borderRadius: 6,
        borderLeft: active ? '3px solid #4F46E5' : '3px solid transparent',
        background: active ? 'rgba(79,70,229,0.18)' : 'transparent',
        color: active ? '#fff' : 'rgba(255,255,255,0.45)',
        fontWeight: active ? 500 : 400,
        fontSize: 13,
        letterSpacing: '-0.01em',
        textDecoration: 'none',
        transition: 'background 0.12s, color 0.12s',
      }}
      onMouseEnter={e => {
        if (!active) {
          (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.06)';
          (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.8)';
        }
      }}
      onMouseLeave={e => {
        if (!active) {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
          (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.45)';
        }
      }}
    >
      <span style={{ flexShrink: 0, opacity: active ? 1 : 0.7 }}>{item.icon}</span>
      {!collapsed && (
        <>
          <span style={{ lineHeight: 1, flex: 1 }}>{item.label}</span>
          <span style={{
            fontSize: 9, fontWeight: 600, letterSpacing: '0.04em',
            padding: '2px 5px', borderRadius: 4,
            background: 'rgba(255,255,255,0.08)',
            color: active ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.25)',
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
  if (collapsed) return <div style={{ height: 20 }} />;
  return (
    <p style={{
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
      color: 'rgba(255,255,255,0.22)',
      padding: '16px 19px 6px',
    }}>{label}</p>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);

  // Global keyboard shortcuts: press g then key (Gmail-style, works without Alt)
  useEffect(() => {
    const allNav = [...NAV, ...ADMIN_NAV];
    let gPressed = false;
    let timer: ReturnType<typeof setTimeout>;
    function handleKey(e: KeyboardEvent) {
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
          <div style={{ width: 40, height: 40, borderRadius: 10, background: '#0C0C0C', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <span style={{ color: '#4F46E5', fontWeight: 900, fontSize: 13, letterSpacing: '0.08em' }}>TC</span>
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

      {/* ── Sidebar ── */}
      <aside style={{
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
        width: collapsed ? 56 : 220,
        background: '#0C0C0C',
        transition: 'width 0.2s cubic-bezier(0.4,0,0.2,1)',
        borderRight: '1px solid rgba(255,255,255,0.05)',
      }}>

        {/* Brand header */}
        <div style={{
          height: 56,
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
          padding: collapsed ? '0 10px' : '0 16px',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          justifyContent: collapsed ? 'center' : 'space-between',
          gap: 8,
        }}>
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div style={{ width: 28, height: 28, borderRadius: 7, background: '#4F46E5', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <span style={{ color: '#fff', fontSize: 10, fontWeight: 900, letterSpacing: '0.08em' }}>TC</span>
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ color: '#fff', fontWeight: 700, fontSize: 13, letterSpacing: '0.06em', margin: 0, lineHeight: 1.2 }}>TELECRM</p>
                <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10, margin: 0, lineHeight: 1.2, marginTop: 2 }}>
                  {isAdmin ? 'Business Admin' : 'Telecaller'}
                </p>
              </div>
            </div>
          )}
          <button
            onClick={() => setCollapsed(c => !c)}
            style={{
              width: 28, height: 28,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(255,255,255,0.05)',
              border: 'none', borderRadius: 6, cursor: 'pointer',
              color: 'rgba(255,255,255,0.4)',
              transform: collapsed ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.2s, background 0.12s',
              flexShrink: 0,
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
          >
            <IconChevronLeft />
          </button>
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: collapsed ? '10px 6px' : '10px 8px' }}>
          <SectionLabel label="Workspace" collapsed={collapsed} />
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
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', padding: collapsed ? '10px 6px' : '10px 8px' }}>
          {!collapsed && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 10px',
              borderRadius: 7,
              background: 'rgba(255,255,255,0.04)',
              marginBottom: 6,
            }}>
              <div style={{
                width: 30, height: 30, borderRadius: 7, flexShrink: 0,
                background: '#4F46E5',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontSize: 11, fontWeight: 700,
              }}>
                {initials}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ color: '#fff', fontSize: 12, fontWeight: 600, margin: 0, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {profile?.display_name ?? 'User'}
                </p>
                <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 10, margin: 0, lineHeight: 1.3, textTransform: 'capitalize' }}>
                  {profile?.role}
                </p>
              </div>
            </div>
          )}
          {collapsed && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
              <div style={{ width: 32, height: 32, borderRadius: 7, background: '#4F46E5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 11, fontWeight: 700 }}
                title={profile?.display_name ?? 'User'}>
                {initials}
              </div>
            </div>
          )}
          <button onClick={signOut}
            title={collapsed ? 'Sign out' : undefined}
            style={{
              width: '100%', display: 'flex', alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'center',
              gap: 6,
              padding: '7px 10px',
              borderRadius: 6, border: 'none', cursor: 'pointer',
              background: 'rgba(239,68,68,0.08)',
              color: 'rgba(239,68,68,0.7)',
              fontSize: 12, fontWeight: 500,
              transition: 'background 0.12s, color 0.12s',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(239,68,68,0.15)'; (e.currentTarget as HTMLButtonElement).style.color = '#ef4444'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(239,68,68,0.08)'; (e.currentTarget as HTMLButtonElement).style.color = 'rgba(239,68,68,0.7)'; }}
          >
            <IconLogout />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* ── Main area ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Top bar */}
        <header style={{
          flexShrink: 0,
          height: 56,
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '0 24px',
          background: 'var(--surface)',
          borderBottom: '1px solid var(--border)',
        }}>
          {/* Page breadcrumb */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', margin: 0, letterSpacing: '-0.02em' }}>{pageTitle}</h1>
          </div>

          {/* Right actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {/* Notification bell */}
            <Link href="/notifications"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 34, height: 34, borderRadius: 8,
                border: '1px solid var(--border)',
                color: 'var(--muted)',
                background: 'transparent',
                textDecoration: 'none',
                transition: 'background 0.12s',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <IconBell />
            </Link>

            {/* Divider */}
            <div style={{ width: 1, height: 20, background: 'var(--border)', margin: '0 2px' }} />

            {/* Avatar + name */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, cursor: 'default',
              padding: '5px 10px 5px 5px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--surface)',
            }}>
              <div style={{
                width: 26, height: 26, borderRadius: 6, flexShrink: 0,
                background: '#4F46E5',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontSize: 10, fontWeight: 700,
              }}>
                {initials}
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{firstName}</span>
              <span style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'capitalize', paddingLeft: 2, borderLeft: '1px solid var(--border)' }}>
                &nbsp;{profile?.role}
              </span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main style={{ flex: 1, overflowY: 'auto', background: 'var(--bg)' }}>
          {children}
        </main>
      </div>
    </div>
  );
}
