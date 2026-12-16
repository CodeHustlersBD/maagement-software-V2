import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LoginGate } from './components/auth/LoginGate.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { DashboardView } from './components/dashboard/DashboardView.tsx';
import { GlobalSearchView } from './components/search/GlobalSearchView.tsx';
import { ClientsView } from './components/clients/ClientsView.tsx';
import { ProjectsView } from './components/projects/ProjectsView.tsx';
import { TasksView } from './components/tasks/TasksView.tsx';
import { EmployeesView } from './components/employees/EmployeesView.tsx';
import { CalendarView } from './components/calendar/CalendarView.tsx';
import { QuotationsView } from './components/finance/QuotationsView.tsx';
import { InvoicesView } from './components/finance/InvoicesView.tsx';
import { PaymentsView } from './components/finance/PaymentsView.tsx';
import { ExpensesView } from './components/finance/ExpensesView.tsx';
import { RemindersView } from './components/reminders/RemindersView.tsx';
import { CommunicationView } from './components/communication/CommunicationView.tsx';
import { DocumentsView } from './components/documents/DocumentsView.tsx';
import { ReportsView } from './components/reports/ReportsView.tsx';
import { ActivityLogsView } from './components/activity/ActivityLogsView.tsx';
import { SettingsView } from './components/settings/SettingsView.tsx';
import type { NavPage } from './types/erp.ts';

const WorkspaceRouter: React.FC = () => {
  const { authReady, fbUser, profile, loadingData, activePage, navigateToRecord, canAccessFinance } = useApp();
  const [createSignals, setCreateSignals] = useState<Record<string, number>>({});

  const triggerQuickCreate = (
    type: 'client' | 'project' | 'task' | 'reminder' | 'quotation' | 'invoice' | 'expense'
  ) => {
    const pageMap: Record<typeof type, NavPage> = {
      client: 'clients',
      project: 'projects',
      task: 'tasks',
      reminder: 'reminders',
      quotation: 'quotations',
      invoice: 'invoices',
      expense: 'expenses',
    };
    navigateToRecord(pageMap[type], null);
    setCreateSignals((prev) => ({ ...prev, [type]: (prev[type] || 0) + 1 }));
  };

  if (!authReady || loadingData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0F2744] dark:border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="text-xs font-medium text-slate-500">Synchronizing CODEHUSTLERS workspace...</div>
        </div>
      </div>
    );
  }

  if (!fbUser || !profile) {
    return <LoginGate />;
  }

  const renderPage = () => {
    if (activePage === 'dashboard') return <DashboardView onQuickCreate={triggerQuickCreate} />;
    if (activePage === 'search') return <GlobalSearchView />;
    if (activePage === 'clients') return <ClientsView openCreateSignal={createSignals['client']} />;
    if (activePage === 'projects') return <ProjectsView openCreateSignal={createSignals['project']} />;
    if (activePage === 'tasks') return <TasksView openCreateSignal={createSignals['task']} />;
    if (activePage === 'employees') return <EmployeesView />;
    if (activePage === 'calendar') return <CalendarView />;
    if (activePage === 'reminders') return <RemindersView openCreateSignal={createSignals['reminder']} />;
    if (activePage === 'quotations' && canAccessFinance) return <QuotationsView openCreateSignal={createSignals['quotation']} />;
    if (activePage === 'invoices' && canAccessFinance) return <InvoicesView openCreateSignal={createSignals['invoice']} />;
    if (activePage === 'payments' && canAccessFinance) return <PaymentsView />;
    if (activePage === 'expenses' && canAccessFinance) return <ExpensesView openCreateSignal={createSignals['expense']} />;
    if (activePage === 'communication') return <CommunicationView />;
    if (activePage === 'documents') return <DocumentsView />;
    if (activePage === 'reports') return <ReportsView />;
    if (activePage === 'activity_logs') return <ActivityLogsView />;
    if (activePage === 'settings') return <SettingsView />;
    return <DashboardView onQuickCreate={triggerQuickCreate} />;
  };

  return <AppShell onQuickCreate={triggerQuickCreate}>{renderPage()}</AppShell>;
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <WorkspaceRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
