import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { exportToCsv, formatCurrency, getTodayInTimezone } from '../../lib/utils.ts';
import { PageHeader, StatusLabel } from '../ui/CommonUI.tsx';

type ReportType =
  | 'project_performance'
  | 'employee_performance'
  | 'task_completion'
  | 'delayed_projects'
  | 'client_acquisition'
  | 'profit_loss'
  | 'outstanding_payments'
  | 'paid_invoices'
  | 'pending_quotations'
  | 'marketing_performance';

export const ReportsView: React.FC = () => {
  const {
    projects,
    tasks,
    clients,
    teamMembers,
    quotations,
    invoices,
    payments,
    expenses,
    settings,
    canAccessFinance,
  } = useApp();

  const today = getTodayInTimezone(settings.timezone);
  const [report, setReport] = useState<ReportType>('project_performance');
  const [startDate, setStartDate] = useState(`${today.slice(0, 4)}-01-01`);
  const [endDate, setEndDate] = useState(`${today.slice(0, 4)}-12-31`);

  const inRange = (d?: string) => {
    if (!d) return true;
    return d >= startDate && d <= endDate;
  };

  const reportPayload = useMemo(() => {
    if (report === 'project_performance') {
      const headers = ['Reference', 'Project', 'Category', 'Deadline', 'Progress', 'Status'];
      const rows = projects
        .filter((p) => inRange(p.startDate || p.expectedDeliveryDate))
        .map((p) => [p.referenceNumber, p.title, p.category, p.expectedDeliveryDate || '—', `${p.progress ?? 0}%`, p.status]);
      return { title: 'Project Performance Report', headers, rows };
    }
    if (report === 'employee_performance') {
      const headers = ['Employee', 'Department', 'Assigned Tasks', 'Completed Tasks', 'Est. Hours', 'Actual Hours'];
      const rows = teamMembers.map((m) => {
        const myTasks = tasks.filter((t) => t.assigneeIds.includes(m.uid) && inRange(t.dueDate));
        const done = myTasks.filter((t) => t.status === 'Completed').length;
        const est = myTasks.reduce((s, t) => s + Number(t.estimatedHours || 0), 0);
        const act = myTasks.reduce((s, t) => s + Number(t.actualHours || 0), 0);
        return [m.fullName, m.department || '—', myTasks.length, done, est, act];
      });
      return { title: 'Employee Performance Report', headers, rows };
    }
    if (report === 'task_completion') {
      const headers = ['Reference', 'Task', 'Project', 'Due Date', 'Completed By', 'Status'];
      const rows = tasks
        .filter((t) => inRange(t.dueDate))
        .map((t) => [t.referenceNumber, t.title, t.projectTitle || '—', t.dueDate || '—', t.completedByName || '—', t.status]);
      return { title: 'Task Completion Report', headers, rows };
    }
    if (report === 'delayed_projects') {
      const headers = ['Reference', 'Project', 'Client', 'Expected Delivery', 'Progress', 'Status'];
      const rows = projects
        .filter(
          (p) =>
            p.expectedDeliveryDate &&
            p.expectedDeliveryDate < today &&
            p.status !== 'Completed' &&
            p.status !== 'Delivered' &&
            p.status !== 'Cancelled'
        )
        .map((p) => [p.referenceNumber, p.title, p.clientName || '—', p.expectedDeliveryDate || '—', `${p.progress ?? 0}%`, p.status]);
      return { title: 'Delayed Projects Report', headers, rows };
    }
    if (report === 'client_acquisition') {
      const headers = ['Reference', 'Company', 'Contact Person', 'Phone', 'Email', 'Status'];
      const rows = clients.map((c) => [c.referenceNumber, c.companyName, c.contactPerson, c.phone || '—', c.email || '—', c.status]);
      return { title: 'Client Acquisition Report', headers, rows };
    }
    if (report === 'marketing_performance') {
      const mktCats = new Set(['Digital Marketing', 'Facebook Marketing', 'Email Marketing', 'SEO']);
      const headers = ['Reference', 'Campaign / Project', 'Category', 'Client', 'Progress', 'Status'];
      const rows = projects
        .filter((p) => mktCats.has(p.category))
        .map((p) => [p.referenceNumber, p.title, p.category, p.clientName || '—', `${p.progress ?? 0}%`, p.status]);
      return { title: 'Marketing & Growth Performance', headers, rows };
    }
    if (report === 'outstanding_payments') {
      const headers = ['Invoice #', 'Client', 'Due Date', 'Total', 'Paid', 'Outstanding', 'Status'];
      const rows = invoices
        .filter((i) => i.remainingBalance > 0 && inRange(i.invoiceDate))
        .map((i) => [
          i.referenceNumber,
          i.clientName || '—',
          i.dueDate,
          formatCurrency(i.totalAmount, settings.currency),
          formatCurrency(i.amountPaid, settings.currency),
          formatCurrency(i.remainingBalance, settings.currency),
          i.status,
        ]);
      return { title: 'Outstanding Payments Report', headers, rows };
    }
    if (report === 'paid_invoices') {
      const headers = ['Invoice #', 'Client', 'Invoice Date', 'Total Paid', 'Status'];
      const rows = invoices
        .filter((i) => i.status === 'Paid' && inRange(i.invoiceDate))
        .map((i) => [i.referenceNumber, i.clientName || '—', i.invoiceDate, formatCurrency(i.totalAmount, settings.currency), i.status]);
      return { title: 'Paid Invoices Report', headers, rows };
    }
    if (report === 'pending_quotations') {
      const headers = ['Quotation #', 'Project', 'Client', 'Validity Date', 'Amount', 'Status'];
      const rows = quotations
        .filter((q) => ['Draft', 'Sent', 'Viewed'].includes(q.status))
        .map((q) => [q.referenceNumber, q.projectTitle, q.clientName || '—', q.validityDate || '—', formatCurrency(q.totalAmount, settings.currency), q.status]);
      return { title: 'Pending Quotations Report', headers, rows };
    }
    // Profit & Loss
    const rev = payments.filter((p) => inRange(p.paymentDate)).reduce((s, p) => s + Number(p.amount || 0), 0);
    const exp = expenses.filter((e) => inRange(e.paymentDate)).reduce((s, e) => s + Number(e.amount || 0), 0);
    return {
      title: 'Profit & Loss Statement',
      headers: ['Metric', 'Period', 'Amount'],
      rows: [
        ['Total Collected Revenue', `${startDate} to ${endDate}`, formatCurrency(rev, settings.currency)],
        ['Total Operational Expenses', `${startDate} to ${endDate}`, formatCurrency(exp, settings.currency)],
        ['Net Profit / (Loss)', `${startDate} to ${endDate}`, formatCurrency(rev - exp, settings.currency)],
      ],
    };
  }, [report, startDate, endDate, projects, teamMembers, tasks, clients, invoices, quotations, payments, expenses, today, settings.currency]);

  const availableReports: { id: ReportType; label: string; finance?: boolean }[] = [
    { id: 'project_performance', label: 'Project Performance' },
    { id: 'employee_performance', label: 'Employee Performance' },
    { id: 'task_completion', label: 'Task Completion' },
    { id: 'delayed_projects', label: 'Delayed Projects' },
    { id: 'client_acquisition', label: 'Client Acquisition' },
    { id: 'marketing_performance', label: 'Marketing Performance' },
    { id: 'profit_loss', label: 'Profit & Loss / Revenue vs Expenses', finance: true },
    { id: 'outstanding_payments', label: 'Outstanding Payments', finance: true },
    { id: 'paid_invoices', label: 'Paid Invoices', finance: true },
    { id: 'pending_quotations', label: 'Pending Quotations', finance: true },
  ];

  return (
    <div>
      <PageHeader
        title="Reports & Business Analytics"
        subtitle="Filter operational and financial reports by custom date range, print PDF, or export CSV"
        actions={
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg no-print"
            >
              <Printer className="w-3.5 h-3.5" /> Print Report
            </button>
            <button
              type="button"
              onClick={() =>
                exportToCsv(`${report}.csv`, reportPayload.headers, reportPayload.rows)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] rounded-lg no-print"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </>
        }
      />

      {/* Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 mb-6 flex flex-wrap items-center gap-3 no-print">
        <select
          value={report}
          onChange={(e) => setReport(e.target.value as ReportType)}
          className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
        >
          {availableReports
            .filter((r) => !r.finance || canAccessFinance)
            .map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">From:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <span className="text-slate-500">To:</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
      </div>

      {/* Report Table */}
      <div className="print-container bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">{reportPayload.title}</h2>
            <p className="text-xs text-slate-500 font-mono">
              {settings.companyName} · {startDate} to {endDate}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">{reportPayload.rows.length} rows</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                {reportPayload.headers.map((h) => (
                  <th key={h} className="py-3 px-4 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {reportPayload.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="py-3 px-4 text-xs font-mono tabular-nums">
                      {cIdx === row.length - 1 && typeof cell === 'string' && report !== 'profit_loss' ? (
                        <StatusLabel status={cell} />
                      ) : (
                        String(cell)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {reportPayload.rows.length === 0 && (
                <tr>
                  <td colSpan={reportPayload.headers.length} className="py-10 text-center text-sm text-slate-500">
                    No records found for this date range.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
