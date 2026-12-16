import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlarmClock,
  BarChart3,
  Bell,
  Briefcase,
  CalendarDays,
  CheckSquare,
  CreditCard,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Receipt,
  Search,
  Settings,
  Sun,
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { markNotificationRead, updateReminder } from '../../lib/dataService.ts';
import { BRAND_ASSETS, type NavPage } from '../../types/erp.ts';

interface NavItem {
  id: NavPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  financeOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: Briefcase },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'employees', label: 'Employees', icon: UserCheck },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'reminders', label: 'Reminders', icon: AlarmClock },
  { id: 'quotations', label: 'Quotations', icon: FileSpreadsheet, financeOnly: true },
  { id: 'invoices', label: 'Invoices', icon: FileText, financeOnly: true },
  { id: 'payments', label: 'Payments', icon: CreditCard, financeOnly: true },
  { id: 'expenses', label: 'Expenses', icon: Receipt, financeOnly: true },
  { id: 'communication', label: 'Communication', icon: MessageSquare },
  { id: 'documents', label: 'Documents', icon: FolderOpen },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'activity_logs', label: 'Activity Logs', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{
  children: React.ReactNode;
  onQuickCreate: (type: 'client' | 'project' | 'task' | 'reminder' | 'quotation' | 'invoice' | 'expense') => void;
}> = ({ children, onQuickCreate }) => {
  const {
    profile,
    settings,
    theme,
    toggleTheme,
    activePage,
    navigateToRecord,
    globalSearchQuery,
    setGlobalSearchQuery,
    searchHistory,
    addSearchHistory,
    clients,
    projects,
    tasks,
    invoices,
    quotations,
    notifications,
    reminders,
    activeAlarms,
    dismissAlarmBanner,
    isOnline,
    canAccessFinance,
    isManagerOrCeo,
    signOutUser,
    showToast,
  } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => !item.financeOnly || canAccessFinance),
    [canAccessFinance]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const overdueRemindersCount = useMemo(
    () => reminders.filter((r) => r.status === 'Overdue').length,
    [reminders]
  );

  const searchSuggestions = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ id: string; label: string; sub: string; page: NavPage; recordId: string }> = [];
    projects.forEach((p) => {
      if (p.referenceNumber.toLowerCase().includes(q) || p.title.toLowerCase().includes(q)) {
        hits.push({ id: `p_${p.id}`, label: p.title, sub: `${p.referenceNumber} · Project`, page: 'projects', recordId: p.id });
      }
    });
    clients.forEach((c) => {
      if (c.referenceNumber.toLowerCase().includes(q) || c.companyName.toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q)) {
        hits.push({ id: `c_${c.id}`, label: c.companyName, sub: `${c.referenceNumber} · Client`, page: 'clients', recordId: c.id });
      }
    });
    tasks.forEach((t) => {
      if (t.referenceNumber.toLowerCase().includes(q) || t.title.toLowerCase().includes(q)) {
        hits.push({ id: `t_${t.id}`, label: t.title, sub: `${t.referenceNumber} · Task`, page: 'tasks', recordId: t.id });
      }
    });
    if (canAccessFinance) {
      invoices.forEach((i) => {
        if (i.referenceNumber.toLowerCase().includes(q) || (i.clientName || '').toLowerCase().includes(q)) {
          hits.push({ id: `i_${i.id}`, label: i.referenceNumber, sub: `${i.clientName || 'Client'} · Invoice`, page: 'invoices', recordId: i.id });
        }
      });
      quotations.forEach((quo) => {
        if (quo.referenceNumber.toLowerCase().includes(q) || quo.projectTitle.toLowerCase().includes(q)) {
          hits.push({ id: `q_${quo.id}`, label: quo.projectTitle, sub: `${quo.referenceNumber} · Quotation`, page: 'quotations', recordId: quo.id });
        }
      });
    }
    return hits.slice(0, 7);
  }, [globalSearchQuery, projects, clients, tasks, invoices, quotations, canAccessFinance]);

  const handleSnooze = async (remId: string, minutes: number) => {
    const snoozeUntil = new Date(Date.now() + minutes * 60000).toISOString();
    await updateReminder(remId, { status: 'Snoozed', snoozeUntil });
    dismissAlarmBanner(remId);
    showToast(`Snoozed for ${minutes} minutes`, 'info');
  };

  const handleCompleteAlarm = async (remId: string) => {
    await updateReminder(remId, { status: 'Completed' });
    dismissAlarmBanner(remId);
    showToast('Reminder marked as completed');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden no-print"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0F2744] text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => navigateToRecord('dashboard')}
            className="flex items-center gap-3 text-left"
          >
            <img
              src={settings.logoUrl || BRAND_ASSETS.logo}
              alt="CODEHUSTLERS"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover bg-white shrink-0"
            />
            <span className="font-bold text-base tracking-tight text-white whitespace-nowrap truncate max-w-[155px]">
              {settings.companyName || 'CODEHUSTLERS'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 text-slate-300 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  navigateToRecord(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-orange-500 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'reminders' && overdueRemindersCount > 0 && (
                  <span className="font-mono text-[11px] tabular-nums text-orange-200">
                    {overdueRemindersCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs text-slate-300">
          <div className="font-medium text-white truncate">{profile?.fullName}</div>
          <div className="text-slate-400 truncate mt-0.5">
            {profile?.designation || profile?.role} · {settings.timezone}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 flex-1 min-w-0 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Global Search */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    addSearchHistory(globalSearchQuery);
                    navigateToRecord('search');
                    setSearchFocused(false);
                  }
                }}
                placeholder="Search CH-PROJ, clients, tasks, invoices, phones..."
                className="w-full pl-9 pr-20 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/40"
              />
              <button
                type="button"
                onClick={() => {
                  if (globalSearchQuery.trim()) addSearchHistory(globalSearchQuery);
                  navigateToRecord('search');
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded"
              >
                Filters
              </button>

              {searchFocused && (searchSuggestions.length > 0 || (globalSearchQuery.trim() === '' && searchHistory.length > 0)) && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden z-50">
                  {globalSearchQuery.trim() === '' ? (
                    <div className="p-2">
                      <div className="px-2.5 py-1 text-xs font-medium text-slate-400">Recent Searches</div>
                      {searchHistory.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onMouseDown={() => {
                            setGlobalSearchQuery(term);
                            navigateToRecord('search');
                          }}
                          className="w-full text-left px-2.5 py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="p-2">
                      {searchSuggestions.map((hit) => (
                        <button
                          key={hit.id}
                          type="button"
                          onMouseDown={() => {
                            addSearchHistory(globalSearchQuery);
                            navigateToRecord(hit.page, hit.recordId);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center justify-between gap-3"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {hit.label}
                          </span>
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                            {hit.sub}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Quick Create */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setQuickOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Quick Create</span>
              </button>
              {quickOpen && (
                <div
                  className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl py-1.5 z-50"
                  onMouseLeave={() => setQuickOpen(false)}
                >
                  {isManagerOrCeo && (
                    <>
                      <button
                        type="button"
                        onClick={() => { setQuickOpen(false); onQuickCreate('client'); }}
                        className="w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        New Client
                      </button>
                      <button
                        type="button"
                        onClick={() => { setQuickOpen(false); onQuickCreate('project'); }}
                        className="w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        New Project
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => { setQuickOpen(false); onQuickCreate('task'); }}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    New Task
                  </button>
                  <button
                    type="button"
                    onClick={() => { setQuickOpen(false); onQuickCreate('reminder'); }}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    New Reminder
                  </button>
                  {canAccessFinance && (
                    <>
                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      <button
                        type="button"
                        onClick={() => { setQuickOpen(false); onQuickCreate('quotation'); }}
                        className="w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        New Quotation
                      </button>
                      <button
                        type="button"
                        onClick={() => { setQuickOpen(false); onQuickCreate('invoice'); }}
                        className="w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        New Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => { setQuickOpen(false); onQuickCreate('expense'); }}
                        className="w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Log Expense
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Calendar Shortcut */}
            <button
              type="button"
              onClick={() => navigateToRecord('calendar')}
              title="Calendar"
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              <CalendarDays className="w-4 h-4" />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                title="Notifications"
                className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-orange-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-sm font-semibold">Notification Center</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigateToRecord('reminders');
                      }}
                      className="text-xs font-medium text-orange-600 hover:underline"
                    >
                      All Reminders
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">No notifications yet.</div>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read) await markNotificationRead(n.id);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                            n.read ? 'opacity-65' : ''
                          }`}
                        >
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{n.title}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{n.message}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <img
                  src={profile?.avatarUrl || BRAND_ASSETS.avatarCeo}
                  alt={profile?.fullName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                />
                <span className="hidden md:block text-xs font-medium text-slate-700 dark:text-slate-300 max-w-[110px] truncate">
                  {profile?.fullName}
                </span>
              </button>
              {profileOpen && (
                <div
                  className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl py-2 z-50"
                  onMouseLeave={() => setProfileOpen(false)}
                >
                  <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="text-sm font-semibold truncate">{profile?.fullName}</div>
                    <div className="text-xs text-slate-500 truncate">{profile?.email}</div>
                    <div className="text-[11px] font-mono text-orange-600 mt-1">{profile?.role}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigateToRecord('settings');
                    }}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Account & Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      signOutUser();
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Offline Banner (shown strictly when disconnected) */}
        {!isOnline && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-6 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2 no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>You are offline. Changes will sync automatically once your internet connection is restored.</span>
          </div>
        )}

        {/* Active Reminder Alarm Banner */}
        {activeAlarms.length > 0 && (
          <div className="bg-[#0F2744] text-white border-b border-orange-500/40 px-4 lg:px-6 py-3 space-y-2 no-print">
            {activeAlarms.map((alarm) => (
              <div key={alarm.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <AlarmClock className="w-5 h-5 text-orange-400 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold">{alarm.title}</div>
                    <div className="text-xs text-slate-300 font-mono">
                      Due {alarm.date} {alarm.time} ({alarm.timezone || settings.timezone}) · {alarm.priority}
                    </div>
                  </div>
                </div>
                <div className="flex items-center flex-wrap gap-1.5">
                  {[5, 10, 30, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSnooze(alarm.id, m)}
                      className="px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/20 rounded"
                    >
                      Snooze {m}m
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleCompleteAlarm(alarm.id)}
                    className="px-3 py-1 text-xs font-semibold bg-orange-600 hover:bg-orange-500 rounded"
                  >
                    Mark Completed
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissAlarmBanner(alarm.id)}
                    className="px-2 py-1 text-xs text-slate-300 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
