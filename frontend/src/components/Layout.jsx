import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bookmark,
  Briefcase,
  CalendarClock,
  Database,
  FileText,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Play,
  Radar,
  Send,
  Settings,
  TrendingUp,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/feed', label: 'Funding Feed', icon: Zap },
  { to: '/hiring', label: 'Hiring Dashboard', icon: Briefcase },
  { to: '/jobs', label: 'Job Opportunities', icon: Radar },
  { to: '/outreach', label: 'Outreach Dashboard', icon: Send },
  { to: '/contacts', label: 'Contacts', icon: Users },
  { to: '/outreach-generator', label: 'Outreach Generator', icon: TrendingUp },
  { to: '/crm', label: 'Application CRM', icon: Kanban },
  { to: '/followups', label: 'Follow-up Calendar', icon: CalendarClock },
  { to: '/resumes', label: 'Resume Manager', icon: FileText },
  { to: '/outreach-analytics', label: 'Outreach Analytics', icon: BarChart3 },
  { to: '/profile', label: 'Candidate Profile', icon: UserCheck },
  { to: '/saved', label: 'Saved Startups', icon: Bookmark },
  { to: '/analytics', label: 'Funding Analytics', icon: BarChart3 },
  { to: '/sources', label: 'Sources', icon: Database },
  { to: '/health', label: 'System Health', icon: Activity },
  { to: '/settings', label: 'Settings & Integrations', icon: Settings },
];

export function Layout({ children, demoMode, onToggleDemoMode, onRunScan, scanning, scanBanner, showLogout = false, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 shadow-glow">
            <Radar className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-white">FundFlow</div>
            <div className="text-[10px] font-medium uppercase tracking-widest text-indigo-400">
              Funding • Hiring • CRM V3
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-elevated lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="ff-scrollbar-subtle flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain space-y-1 px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-accent/15 text-indigo-300 border border-accent/25'
                  : 'text-slate-400 border border-transparent hover:bg-elevated hover:text-slate-200'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="shrink-0 border-t border-border p-4">
        <div className="rounded-lg border border-border bg-surface p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Background Monitor
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Runs every 5 min independently of this dashboard.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-slate-100">
      {/* Desktop Sidebar — full viewport height, independent vertical scroll */}
      <aside className="hidden h-full w-64 shrink-0 overflow-hidden border-r border-border bg-surface lg:flex lg:flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setSidebarOpen(false)} />
          <aside className="relative flex h-full w-64 flex-col overflow-hidden border-r border-border bg-surface">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content — scrolls independently of sidebar */}
      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-30 flex shrink-0 items-center justify-between gap-3 border-b border-border bg-canvas/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-border bg-surface p-2 text-slate-300 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:block">
              <div className="text-xs text-slate-400">Automated Discovery &amp; Email Alert Engine</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleDemoMode}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                demoMode
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-border bg-surface text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle between real discovered records and isolated demo sandbox records"
            >
              {demoMode ? 'Mode: Demo Sandbox' : 'Mode: Real Data'}
            </button>

            <button
              type="button"
              onClick={onRunScan}
              disabled={scanning}
              className="ff-btn-primary !py-1.5 !px-3.5 !text-xs"
            >
              <Play className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
              {scanning ? 'Scanning...' : 'Run Scan Now'}
            </button>

            {showLogout && onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="ff-btn-secondary !py-1.5 !px-2.5 !text-xs"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>

        {demoMode && (
          <div className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-6 py-2 text-xs text-amber-200">
            <strong>Demo Sandbox Active:</strong> Viewing isolated sample records marked{' '}
            <code className="rounded bg-amber-500/20 px-1">isDemo: true</code>. Production alerts never use demo data.
          </div>
        )}

        {scanBanner && (
          <div
            className={`shrink-0 border-b px-6 py-2 text-xs ${
              scanBanner.type === 'error'
                ? 'border-red-500/30 bg-red-500/10 text-red-200'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {scanBanner.message}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain">
          <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
