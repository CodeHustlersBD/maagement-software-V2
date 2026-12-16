import React, { useMemo, useState } from 'react';
import { ArrowRight, Database, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { loadDemoDataset } from '../../lib/dataService.ts';
import { formatCurrency, formatTimestamp, getTodayInTimezone } from '../../lib/utils.ts';
import { PageHeader, RefBadge, StatusLabel } from '../ui/CommonUI.tsx';
import { BRAND_ASSETS } from '../../types/erp.ts';

export const DashboardView: React.FC<{
  onQuickCreate: (type: 'client' | 'project' | 'task' | 'reminder' | 'quotation' | 'invoice' | 'expense') => void;
}> = ({ onQuickCreate }) => {
  const {
    profile,
    settings,
    teamMembers,
    clients,
    projects,
    tasks,
    invoices,
    payments,
    expenses,
    reminders,
    notifications,
    teamMessages,
    activityLogs,
    canAccessFinance,
    isManagerOrCeo,
    navigateToRecord,
    showToast,
  } = useApp();

  const [seeding, setSeeding] = useState(false);
  const tz = settings.timezone || 'Asia/Dhaka';
  const today = getTodayInTimezone(tz);
  const thisMonth = today.slice(0, 7);

  const stats = useMemo(() => {
    const activeStatuses = new Set(['In Progress', 'Approved', 'Under Review', 'Revision Required']);
    const completedStatuses = new Set(['Completed', 'Delivered']);
    const pendingStatuses = new Set(['Lead', 'Quotation Sent', 'Awaiting Approval', 'Not Started', 'On Hold']);

    const activeProjects = projects.filter((p) => activeStatuses.has(p.status)).length;
    const completedProjects = projects.filter((p) => completedStatuses.has(p.status)).length;
    const pendingProjects = projects.filter((p) => pendingStatuses.has(p.status)).length;
    const overdueProjects = projects.filter(
      (p) =>
        p.expectedDeliveryDate &&
        p.expectedDeliveryDate < today &&
        !completedStatuses.has(p.status) &&
        p.status !== 'Cancelled'
    ).length;

    const pendingTasks = tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled').length;
    const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
    const todayTasks = tasks.filter((t) => t.dueDate === today && t.status !== 'Completed' && t.status !== 'Cancelled');
    const overdueTasks = tasks.filter(
      (t) => t.dueDate && t.dueDate < today && t.status !== 'Completed' && t.status !== 'Cancelled'
    );
    const waitingApprovalTasks = tasks.filter((t) => t.status === 'Under Review' || t.status === 'Waiting');

    const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const upcomingDeadlines = [
      ...projects
        .filter((p) => p.expectedDeliveryDate && p.expectedDeliveryDate >= today && p.expectedDeliveryDate <= in14Days && !completedStatuses.has(p.status))
        .map((p) => ({ id: p.id, ref: p.referenceNumber, title: p.title, date: p.expectedDeliveryDate!, type: 'Project' as const })),
      ...tasks
        .filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= in14Days && t.status !== 'Completed' && t.status !== 'Cancelled')
        .map((t) => ({ id: t.id, ref: t.referenceNumber, title: t.title, date: t.dueDate!, type: 'Task' as const })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    const totalRevenue = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const monthlyRevenue = payments
      .filter((p) => (p.paymentDate || '').startsWith(thisMonth))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const monthlyExpenses = expenses
      .filter((e) => (e.paymentDate || '').startsWith(thisMonth))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const pendingPayments = invoices.reduce((sum, i) => sum + Number(i.remainingBalance || 0), 0);
    const netProfit = totalRevenue - totalExpenses;

    return {
      totalProjects: projects.length,
      activeProjects,
      completedProjects,
      pendingProjects,
      overdueProjects,
      totalClients: clients.length,
      totalEmployees: teamMembers.length,
      pendingTasks,
      completedTasks,
      todayTasks,
      overdueTasks,
      waitingApprovalTasks,
      upcomingDeadlines,
      totalRevenue,
      monthlyRevenue,
      monthlyExpenses,
      pendingPayments,
      netProfit,
    };
  }, [projects, clients, teamMembers, tasks, invoices, payments, expenses, today, thisMonth]);

  // 6-Month Revenue vs Expenses Chart Series
  const chartData = useMemo(() => {
    const months: { key: string; label: string; revenue: number; expense: number }[] = [];
    const baseDate = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      const revenue = payments
        .filter((p) => (p.paymentDate || '').startsWith(key))
        .reduce((s, p) => s + Number(p.amount || 0), 0);
      const expense = expenses
        .filter((e) => (e.paymentDate || '').startsWith(key))
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      months.push({ key, label, revenue, expense });
    }
    const maxVal = Math.max(1, ...months.flatMap((m) => [m.revenue, m.expense]));
    return { months, maxVal };
  }, [payments, expenses]);

  const workload = useMemo(() => {
    return teamMembers.map((m) => {
      const assigned = tasks.filter(
        (t) => t.assigneeIds.includes(m.uid) && t.status !== 'Completed' && t.status !== 'Cancelled'
      );
      const hours = assigned.reduce((s, t) => s + Number(t.estimatedHours || 0), 0);
      return { member: m, count: assigned.length, hours };
    });
  }, [teamMembers, tasks]);

  const handleLoadDemo = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await loadDemoDataset(profile);
      showToast('Sample agency dataset loaded into database.');
    } catch {
      showToast('Failed to load sample dataset.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const isEmployeeOnly = profile?.role === 'EMPLOYEE';

  return (
    <div>
      <PageHeader
        title={isEmployeeOnly ? `Welcome back, ${profile?.fullName}` : 'Executive Operations Dashboard'}
        subtitle={
          isEmployeeOnly
            ? `Personal task queue, active projects, and upcoming deadlines (${tz})`
            : `Live CODEHUSTLERS business metrics, project health, and cashflow (${tz})`
        }
        actions={
          <>
            {isManagerOrCeo && clients.length === 0 && projects.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Database className="w-4 h-4 text-orange-600" />
                {seeding ? 'Loading Sample Data...' : 'Load Sample Agency Data'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onQuickCreate(isManagerOrCeo ? 'project' : 'task')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {isManagerOrCeo ? 'New Project' : 'New Task'}
            </button>
          </>
        }
      />

      {/* Primary KPI Grid */}
      {isEmployeeOnly ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          {[
            { label: 'My Active Projects', value: stats.activeProjects },
            { label: 'My Pending Tasks', value: stats.pendingTasks },
            { label: "Today's Tasks", value: stats.todayTasks.length },
            { label: 'Overdue Tasks', value: stats.overdueTasks.length, danger: stats.overdueTasks.length > 0 },
            { label: 'Completed Tasks', value: stats.completedTasks },
            { label: 'Waiting Review', value: stats.waitingApprovalTasks.length },
            { label: 'Upcoming Deadlines', value: stats.upcomingDeadlines.length },
            { label: 'Unread Notifications', value: notifications.filter((n) => !n.read).length },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
              <div
                className={`text-2xl font-bold tabular-nums mt-1 ${
                  kpi.danger ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {kpi.value}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Operational KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-4">
            {[
              { label: 'Total Projects', value: stats.totalProjects, sub: `${stats.activeProjects} Active · ${stats.completedProjects} Completed` },
              { label: 'Pending / Overdue Projects', value: `${stats.pendingProjects} / ${stats.overdueProjects}`, danger: stats.overdueProjects > 0, sub: 'Pipeline & delayed' },
              { label: 'Clients & Staff', value: `${stats.totalClients} / ${stats.totalEmployees}`, sub: 'CRM accounts & team' },
              { label: 'Tasks (Pending / Done)', value: `${stats.pendingTasks} / ${stats.completedTasks}`, sub: `${stats.overdueTasks.length} Overdue today` },
              { label: 'Upcoming Deadlines', value: stats.upcomingDeadlines.length, sub: 'Next 14 days' },
            ].map((k) => (
              <div
                key={k.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{k.label}</div>
                <div
                  className={`text-xl font-bold tabular-nums mt-1 ${
                    k.danger ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {k.value}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Financial KPIs (Authorized Roles Only) */}
          {canAccessFinance && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
              {[
                { label: 'Total Revenue', value: formatCurrency(stats.totalRevenue, settings.currency), tone: 'text-emerald-700 dark:text-emerald-400' },
                { label: 'Monthly Revenue', value: formatCurrency(stats.monthlyRevenue, settings.currency), tone: 'text-slate-900 dark:text-slate-100' },
                { label: 'Monthly Expenses', value: formatCurrency(stats.monthlyExpenses, settings.currency), tone: 'text-amber-700 dark:text-amber-400' },
                { label: 'Pending Payments', value: formatCurrency(stats.pendingPayments, settings.currency), tone: 'text-rose-700 dark:text-rose-400' },
                { label: 'Net Profit (All-Time)', value: formatCurrency(stats.netProfit, settings.currency), tone: stats.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400' },
              ].map((k) => (
                <div
                  key={k.label}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">{k.label}</div>
                  <div className={`text-lg font-bold tabular-nums mt-1 ${k.tone}`}>{k.value}</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Main Analytics + Project Progress Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        {canAccessFinance ? (
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Revenue vs Expenses (Last 6 Months)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Actual recorded payments against logged operational expenses
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#0F2744] dark:bg-sky-500 inline-block" />
                  Revenue
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 inline-block" />
                  Expenses
                </span>
              </div>
            </div>

            <div className="h-56 flex items-end gap-4 pt-4 border-b border-slate-200 dark:border-slate-800">
              {chartData.months.map((m) => {
                const revH = Math.round((m.revenue / chartData.maxVal) * 100);
                const expH = Math.round((m.expense / chartData.maxVal) * 100);
                return (
                  <div key={m.key} className="flex-1 flex flex-col items-center h-full justify-end group">
                    <div className="w-full flex items-end justify-center gap-1.5 h-44">
                      <div
                        title={`Revenue ${m.label}: ${formatCurrency(m.revenue, settings.currency)}`}
                        style={{ height: `${Math.max(revH, m.revenue > 0 ? 6 : 2)}%` }}
                        className="w-5 sm:w-7 bg-[#0F2744] dark:bg-sky-500 rounded-t transition-all"
                      />
                      <div
                        title={`Expenses ${m.label}: ${formatCurrency(m.expense, settings.currency)}`}
                        style={{ height: `${Math.max(expH, m.expense > 0 ? 6 : 2)}%` }}
                        className="w-5 sm:w-7 bg-orange-500 rounded-t transition-all"
                      />
                    </div>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-2">{m.label}</span>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-6 gap-2 pt-3 text-center">
              {chartData.months.map((m) => (
                <div key={m.key} className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                  {formatCurrency(m.revenue - m.expense, settings.currency)}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold">Recent Team Comments & Updates</h2>
              <button
                type="button"
                onClick={() => navigateToRecord('communication')}
                className="text-xs font-medium text-orange-600 hover:underline"
              >
                Open Chat
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {teamMessages.slice(-6).reverse().map((m) => (
                <div key={m.id} className="py-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{m.senderName}</span>
                    <span className="font-mono">{formatTimestamp(m.createdAt, tz)}</span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">{m.body}</p>
                </div>
              ))}
              {teamMessages.length === 0 && (
                <p className="text-sm text-slate-500 py-8 text-center">No recent team discussions yet.</p>
              )}
            </div>
          </div>
        )}

        {/* Project Progress Overview */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Project Progress Overview</h2>
            <button
              type="button"
              onClick={() => navigateToRecord('projects')}
              className="text-xs font-medium text-orange-600 hover:underline inline-flex items-center gap-1"
            >
              View All <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-4">
            {projects.slice(0, 5).map((p) => (
              <div
                key={p.id}
                onClick={() => navigateToRecord('projects', p.id)}
                className="cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-orange-600 truncate pr-2">
                    {p.title}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">{p.progress ?? 0}%</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1.5">
                  <span className="font-mono">{p.referenceNumber}</span>
                  <span>·</span>
                  <StatusLabel status={p.status} />
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F2744] dark:bg-orange-500 rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, p.progress ?? 0))}%` }}
                  />
                </div>
              </div>
            ))}
            {projects.length === 0 && (
              <p className="text-sm text-slate-500 py-8 text-center">No active projects found.</p>
            )}
          </div>
        </div>
      </div>

      {/* Tasks, Deadlines, Reminders Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Today's & Overdue Tasks */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Today&apos;s &amp; Overdue Tasks</h2>
            <button
              type="button"
              onClick={() => navigateToRecord('tasks')}
              className="text-xs font-medium text-orange-600 hover:underline"
            >
              Task Board
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[...stats.overdueTasks, ...stats.todayTasks].slice(0, 6).map((t) => {
              const isOverdue = Boolean(t.dueDate && t.dueDate < today);
              return (
                <div
                  key={t.id}
                  onClick={() => navigateToRecord('tasks', t.id)}
                  className="py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">{t.title}</span>
                    <span className={`text-xs font-mono shrink-0 ${isOverdue ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                      {isOverdue ? 'Overdue' : 'Today'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                    <span className="font-mono">{t.referenceNumber}</span>
                    <span>·</span>
                    <span className="truncate">{t.projectTitle}</span>
                  </div>
                </div>
              );
            })}
            {stats.overdueTasks.length === 0 && stats.todayTasks.length === 0 && (
              <p className="text-xs text-slate-500 py-6 text-center">All caught up for today.</p>
            )}
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Upcoming Deadlines</h2>
            <button
              type="button"
              onClick={() => navigateToRecord('calendar')}
              className="text-xs font-medium text-orange-600 hover:underline"
            >
              Calendar
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stats.upcomingDeadlines.slice(0, 6).map((d) => (
              <div
                key={`${d.type}_${d.id}`}
                onClick={() => navigateToRecord(d.type === 'Project' ? 'projects' : 'tasks', d.id)}
                className="py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">{d.title}</span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">{d.date}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  <span className="font-mono">{d.ref}</span> · {d.type}
                </div>
              </div>
            ))}
            {stats.upcomingDeadlines.length === 0 && (
              <p className="text-xs text-slate-500 py-6 text-center">No deadlines in the next 14 days.</p>
            )}
          </div>
        </div>

        {/* Important Reminders */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Important Reminders</h2>
            <button
              type="button"
              onClick={() => navigateToRecord('reminders')}
              className="text-xs font-medium text-orange-600 hover:underline"
            >
              Manage
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reminders
              .filter((r) => r.status !== 'Completed')
              .slice(0, 6)
              .map((r) => (
                <div key={r.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">{r.title}</span>
                    <StatusLabel status={r.status} />
                  </div>
                  <div className="text-xs font-mono text-slate-500 mt-0.5">
                    {r.date} {r.time} · {r.priority}
                  </div>
                </div>
              ))}
            {reminders.filter((r) => r.status !== 'Completed').length === 0 && (
              <p className="text-xs text-slate-500 py-6 text-center">No pending reminders.</p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Clients, Payments, Employee Workload, Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Employee Workload Overview */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Employee Workload Overview</h2>
            <button
              type="button"
              onClick={() => navigateToRecord('employees')}
              className="text-xs font-medium text-orange-600 hover:underline"
            >
              Directory
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {workload.slice(0, 6).map(({ member, count, hours }) => (
              <div key={member.uid} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={member.avatarUrl || BRAND_ASSETS.avatarDev}
                    alt={member.fullName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{member.fullName}</div>
                    <div className="text-xs text-slate-500 truncate">{member.designation || member.role}</div>
                  </div>
                </div>
                <div className="text-right font-mono text-xs tabular-nums shrink-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{count} tasks</div>
                  <div className="text-slate-500">{hours}h est.</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Clients or Recent Payments + Activity Feed */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">
              {canAccessFinance ? 'Recent Payments & Clients' : 'Recent Activity Trail'}
            </h2>
            <button
              type="button"
              onClick={() => navigateToRecord(canAccessFinance ? 'payments' : 'activity_logs')}
              className="text-xs font-medium text-orange-600 hover:underline"
            >
              View All
            </button>
          </div>

          {canAccessFinance ? (
            <div className="space-y-4">
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.slice(0, 4).map((pay) => (
                  <div key={pay.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{pay.clientName || 'Client'}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        <RefBadge value={pay.referenceNumber} /> · {pay.paymentMethod}
                      </div>
                    </div>
                    <div className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                      {formatCurrency(pay.amount, settings.currency)}
                    </div>
                  </div>
                ))}
                {payments.length === 0 && (
                  <p className="text-xs text-slate-500 py-3">No payments recorded yet.</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-500 mb-2">Recent Clients</div>
                <div className="space-y-1.5">
                  {clients.slice(0, 3).map((c) => (
                    <div
                      key={c.id}
                      onClick={() => navigateToRecord('clients', c.id)}
                      className="flex items-center justify-between text-xs cursor-pointer hover:text-orange-600"
                    >
                      <span className="font-medium truncate">{c.companyName}</span>
                      <span className="font-mono text-slate-500 shrink-0">{c.referenceNumber}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activityLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 text-xs">
                  <div className="font-medium text-slate-800 dark:text-slate-200">{log.summary}</div>
                  <div className="text-slate-500 font-mono mt-0.5">{formatTimestamp(log.createdAt, tz)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activities Full Width Strip */}
      {!isEmployeeOnly && (
        <div className="mt-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent Activity Log</h2>
            <button
              type="button"
              onClick={() => navigateToRecord('activity_logs')}
              className="text-xs font-medium text-orange-600 hover:underline"
            >
              Full Audit Trail
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activityLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{log.actorName}</span>
                  <span className="text-slate-500"> · {log.summary}</span>
                </div>
                <div className="font-mono text-slate-400 shrink-0">
                  {log.entityReference ? `${log.entityReference} · ` : ''}
                  {formatTimestamp(log.createdAt, tz)}
                </div>
              </div>
            ))}
            {activityLogs.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No activity logged yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
