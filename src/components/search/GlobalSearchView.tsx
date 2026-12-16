import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, RotateCcw, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { exportToCsv, formatCurrency } from '../../lib/utils.ts';
import {
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  type NavPage,
  type PriorityLevel,
} from '../../types/erp.ts';
import { PageHeader, RefBadge, StatusLabel } from '../ui/CommonUI.tsx';

interface UnifiedResult {
  id: string;
  recordId: string;
  entityType: 'Client' | 'Project' | 'Task' | 'Quotation' | 'Invoice' | 'Payment' | 'Employee';
  page: NavPage;
  reference: string;
  title: string;
  clientName: string;
  assigneeOrContact: string;
  date: string;
  status: string;
  category: string;
  priority: string;
  amount?: number;
}

export const GlobalSearchView: React.FC = () => {
  const {
    globalSearchQuery,
    setGlobalSearchQuery,
    searchHistory,
    addSearchHistory,
    clients,
    projects,
    tasks,
    quotations,
    invoices,
    payments,
    teamMembers,
    canAccessFinance,
    settings,
    navigateToRecord,
  } = useApp();

  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | ''>('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const allRecords = useMemo<UnifiedResult[]>(() => {
    const items: UnifiedResult[] = [];
    clients.forEach((c) => {
      items.push({
        id: `cli_${c.id}`,
        recordId: c.id,
        entityType: 'Client',
        page: 'clients',
        reference: c.referenceNumber,
        title: c.companyName,
        clientName: c.companyName,
        assigneeOrContact: `${c.contactPerson} ${c.phone || ''} ${c.email || ''}`,
        date: '',
        status: c.status,
        category: 'CRM',
        priority: '',
      });
    });
    projects.forEach((p) => {
      items.push({
        id: `proj_${p.id}`,
        recordId: p.id,
        entityType: 'Project',
        page: 'projects',
        reference: p.referenceNumber,
        title: p.title,
        clientName: p.clientName || '',
        assigneeOrContact: p.managerName || '',
        date: p.expectedDeliveryDate || p.startDate || '',
        status: p.status,
        category: p.category,
        priority: p.priority,
        amount: p.agreedPrice,
      });
    });
    tasks.forEach((t) => {
      const assigneeNames = teamMembers
        .filter((m) => t.assigneeIds.includes(m.uid))
        .map((m) => m.fullName)
        .join(', ');
      items.push({
        id: `task_${t.id}`,
        recordId: t.id,
        entityType: 'Task',
        page: 'tasks',
        reference: t.referenceNumber,
        title: t.title,
        clientName: t.projectTitle || '',
        assigneeOrContact: assigneeNames,
        date: t.dueDate || t.startDate || '',
        status: t.status,
        category: t.department || '',
        priority: t.priority,
      });
    });
    teamMembers.forEach((m) => {
      items.push({
        id: `emp_${m.uid}`,
        recordId: m.uid,
        entityType: 'Employee',
        page: 'employees',
        reference: m.employeeCode || m.uid,
        title: m.fullName,
        clientName: m.department || '',
        assigneeOrContact: m.designation || m.role,
        date: '',
        status: m.status,
        category: m.department || '',
        priority: '',
      });
    });
    if (canAccessFinance) {
      quotations.forEach((q) => {
        items.push({
          id: `quo_${q.id}`,
          recordId: q.id,
          entityType: 'Quotation',
          page: 'quotations',
          reference: q.referenceNumber,
          title: q.projectTitle,
          clientName: q.clientName || '',
          assigneeOrContact: q.clientName || '',
          date: q.validityDate || '',
          status: q.status,
          category: q.projectCategory || 'Quotation',
          priority: '',
          amount: q.totalAmount,
        });
      });
      invoices.forEach((inv) => {
        items.push({
          id: `inv_${inv.id}`,
          recordId: inv.id,
          entityType: 'Invoice',
          page: 'invoices',
          reference: inv.referenceNumber,
          title: inv.projectTitle || inv.referenceNumber,
          clientName: inv.clientName || '',
          assigneeOrContact: inv.clientName || '',
          date: inv.dueDate || inv.invoiceDate,
          status: inv.status,
          category: 'Invoice',
          priority: '',
          amount: inv.totalAmount,
        });
      });
      payments.forEach((pay) => {
        items.push({
          id: `pay_${pay.id}`,
          recordId: pay.id,
          entityType: 'Payment',
          page: 'payments',
          reference: pay.referenceNumber,
          title: `${pay.invoiceReference || 'Payment'} · ${pay.paymentMethod}`,
          clientName: pay.clientName || '',
          assigneeOrContact: pay.receivedBy || '',
          date: pay.paymentDate,
          status: pay.paymentMethod,
          category: 'Payment',
          priority: '',
          amount: pay.amount,
        });
      });
    }
    return items;
  }, [clients, projects, tasks, teamMembers, quotations, invoices, payments, canAccessFinance]);

  const filtered = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    return allRecords
      .filter((item) => {
        if (entityFilter !== 'ALL' && item.entityType !== entityFilter) return false;
        if (statusFilter && item.status !== statusFilter) return false;
        if (paymentStatusFilter && (item.entityType !== 'Invoice' || item.status !== paymentStatusFilter)) return false;
        if (employeeFilter && !item.assigneeOrContact.toLowerCase().includes(employeeFilter.toLowerCase()) && item.title !== employeeFilter) return false;
        if (clientFilter && !item.clientName.toLowerCase().includes(clientFilter.toLowerCase())) return false;
        if (categoryFilter && item.category !== categoryFilter) return false;
        if (priorityFilter && item.priority !== priorityFilter) return false;
        if (startDate && item.date && item.date < startDate) return false;
        if (endDate && item.date && item.date > endDate) return false;
        if (q) {
          const hay = `${item.reference} ${item.title} ${item.clientName} ${item.assigneeOrContact} ${item.status} ${item.date}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = (a.reference || a.title).localeCompare(b.reference || b.title);
        return sortAsc ? cmp : -cmp;
      });
  }, [
    allRecords,
    globalSearchQuery,
    entityFilter,
    statusFilter,
    paymentStatusFilter,
    employeeFilter,
    clientFilter,
    categoryFilter,
    priorityFilter,
    startDate,
    endDate,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const clearAll = () => {
    setGlobalSearchQuery('');
    setEntityFilter('ALL');
    setStartDate('');
    setEndDate('');
    setStatusFilter('');
    setPaymentStatusFilter('');
    setEmployeeFilter('');
    setClientFilter('');
    setCategoryFilter('');
    setPriorityFilter('');
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="Global Search & Advanced Filtering"
        subtitle="Search across references, projects, clients, phones, emails, employees, tasks, invoices, and payments"
        actions={
          <>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Filters
            </button>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'codehustlers-search-results.csv',
                  ['Type', 'Reference', 'Title', 'Client/Context', 'Contact/Assignee', 'Date', 'Status', 'Amount'],
                  filtered.map((r) => [r.entityType, r.reference, r.title, r.clientName, r.assigneeOrContact, r.date, r.status, r.amount ?? ''])
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </>
        }
      />

      {/* Search & Filter Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 mb-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearchQuery}
              onChange={(e) => { setGlobalSearchQuery(e.target.value); setPage(1); }}
              onBlur={() => { if (globalSearchQuery.trim()) addSearchHistory(globalSearchQuery); }}
              placeholder="Reference (CH-PROJ-2026-0001), name, phone, email..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <select
            value={entityFilter}
            onChange={(e) => { setEntityFilter(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="ALL">All Record Types</option>
            <option value="Project">Projects</option>
            <option value="Client">Clients</option>
            <option value="Task">Tasks</option>
            <option value="Employee">Employees</option>
            {canAccessFinance && (
              <>
                <option value="Quotation">Quotations</option>
                <option value="Invoice">Invoices</option>
                <option value="Payment">Payments</option>
              </>
            )}
          </select>
          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 rounded-lg whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            {sortAsc ? 'Sort A–Z' : 'Sort Z–A'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            title="Start date"
            className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            title="End date"
            className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">All Statuses</option>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">All Categories</option>
            {PROJECT_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as PriorityLevel | '')}
            className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">All Priorities</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Urgent">Urgent</option>
          </select>
          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.companyName}>{c.companyName}</option>
            ))}
          </select>
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">All Employees</option>
            {teamMembers.map((m) => (
              <option key={m.uid} value={m.fullName}>{m.fullName}</option>
            ))}
          </select>
        </div>

        {canAccessFinance && (
          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-500">Payment Status:</span>
            {['', 'Unpaid', 'Partially Paid', 'Paid', 'Overdue'].map((ps) => (
              <button
                key={ps || 'any'}
                type="button"
                onClick={() => setPaymentStatusFilter(ps)}
                className={`px-2.5 py-1 rounded ${
                  paymentStatusFilter === ps
                    ? 'bg-[#0F2744] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {ps || 'Any'}
              </button>
            ))}
          </div>
        )}

        {searchHistory.length > 0 && (
          <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500 pt-1">
            <span>Recent:</span>
            {searchHistory.slice(0, 6).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setGlobalSearchQuery(term)}
                className="underline hover:text-orange-600"
              >
                {term}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-medium">Reference</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Record Title</th>
                <th className="py-3 px-4 font-medium">Client / Context</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Status</th>
                {canAccessFinance && <th className="py-3 px-4 font-medium text-right">Amount</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {pageRows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => navigateToRecord(row.page, row.recordId)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="py-3 px-4"><RefBadge value={row.reference} /></td>
                  <td className="py-3 px-4 text-xs text-slate-500">{row.entityType}</td>
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{row.title}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">{row.clientName || row.assigneeOrContact || '—'}</td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500">{row.date || '—'}</td>
                  <td className="py-3 px-4"><StatusLabel status={row.status} /></td>
                  {canAccessFinance && (
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {row.amount !== undefined ? formatCurrency(row.amount, settings.currency) : '—'}
                    </td>
                  )}
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={canAccessFinance ? 7 : 6} className="py-10 text-center text-sm text-slate-500">
                    No records match your search or filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            Showing {pageRows.length} of {filtered.length} matching records
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-mono tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
