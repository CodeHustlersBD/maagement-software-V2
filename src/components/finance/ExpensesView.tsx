import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { createExpense, deleteExpense } from '../../lib/dataService.ts';
import { exportToCsv, formatCurrency, getTodayInTimezone } from '../../lib/utils.ts';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader, RefBadge } from '../ui/CommonUI.tsx';

export const ExpensesView: React.FC<{ openCreateSignal?: number }> = ({ openCreateSignal }) => {
  const {
    profile,
    projects,
    expenses,
    payments,
    settings,
    isCeo,
    showToast,
    requestConfirm,
  } = useApp();

  const today = getTodayInTimezone(settings.timezone);
  const thisMonth = today.slice(0, 7);
  const [catFilter, setCatFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'Hosting',
    amount: 0,
    paymentDate: today,
    paymentMethod: 'Bank Transfer',
    paidTo: '',
    projectId: '',
    receiptName: '',
    notes: '',
  });

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      setModalOpen(true);
    }
  }, [openCreateSignal]);

  const filtered = useMemo(
    () => expenses.filter((e) => !catFilter || e.category === catFilter),
    [expenses, catFilter]
  );

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const monthlyExpenses = expenses
    .filter((e) => (e.paymentDate || '').startsWith(thisMonth))
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalIncome = payments.reduce((s, p) => s + Number(p.amount || 0), 0);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach((e) => map.set(e.category, (map.get(e.category) || 0) + Number(e.amount || 0)));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.title.trim()) return;
    setSaving(true);
    try {
      const proj = projects.find((p) => p.id === form.projectId);
      await createExpense(
        profile,
        {
          ...form,
          projectTitle: proj?.title || undefined,
        },
        settings.prefixes?.EXP
      );
      showToast('Expense logged');
      setModalOpen(false);
      setForm({
        title: '',
        category: 'Hosting',
        amount: 0,
        paymentDate: today,
        paymentMethod: 'Bank Transfer',
        paidTo: '',
        projectId: '',
        receiptName: '',
        notes: '',
      });
    } catch {
      showToast('Failed to log expense.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Business Expense Management"
        subtitle="Track operational, salary, marketing, and project-specific costs to calculate real net profit"
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'codehustlers-expenses.csv',
                  ['Reference', 'Title', 'Category', 'Date', 'Paid To', 'Project', 'Amount'],
                  filtered.map((e) => [e.referenceNumber, e.title, e.category, e.paymentDate, e.paidTo, e.projectTitle, e.amount])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 rounded-lg"
            >
              <Plus className="w-4 h-4" /> Log Expense
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Expenses</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1 text-amber-700 dark:text-amber-400">
            {formatCurrency(totalExpenses, settings.currency)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">This Month Expenses</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatCurrency(monthlyExpenses, settings.currency)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Net Profit (Revenue - Expenses)</div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1 ${
              totalIncome - totalExpenses >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700'
            }`}
          >
            {formatCurrency(totalIncome - totalExpenses, settings.currency)}
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      {categoryBreakdown.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 mb-6">
          <h2 className="text-sm font-semibold mb-3">Category Breakdown</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {categoryBreakdown.map(([cat, amt]) => (
              <div key={cat} className="border border-slate-100 dark:border-slate-800 rounded-lg p-3">
                <div className="text-slate-500">{cat}</div>
                <div className="font-mono font-semibold tabular-nums mt-1">{formatCurrency(amt, settings.currency)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 mb-4">
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No expenses logged"
          description="Record hosting, domains, salaries, marketing, and project expenses."
          actionLabel="Log Expense"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Reference</th>
                  <th className="py-3 px-4 font-medium">Title</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Paid To / Project</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  {isCeo && <th className="py-3 px-4 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4"><RefBadge value={exp.referenceNumber} /></td>
                    <td className="py-3 px-4 font-medium">{exp.title}</td>
                    <td className="py-3 px-4 text-xs">{exp.category}</td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums">{exp.paymentDate}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {exp.paidTo || '—'} {exp.projectTitle ? `· ${exp.projectTitle}` : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatCurrency(exp.amount, settings.currency)}
                    </td>
                    {isCeo && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: 'Delete Expense',
                              message: `Remove ${exp.title} (${exp.referenceNumber})?`,
                              danger: true,
                              onConfirm: async () => {
                                if (!profile) return;
                                await deleteExpense(profile, exp);
                                showToast('Expense deleted');
                              },
                            })
                          }
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log Business Expense">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Expense Title *</label>
              <input
                required
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Amount (BDT) *</label>
              <input
                required
                type="number"
                min={0}
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Payment Date *</label>
              <input
                required
                type="date"
                value={form.paymentDate}
                onChange={(e) => setForm((f) => ({ ...f, paymentDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Payment Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Paid To</label>
              <input
                type="text"
                value={form.paidTo}
                onChange={(e) => setForm((f) => ({ ...f, paidTo: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Related Project</label>
              <select
                value={form.projectId}
                onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">General Business Expense</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] rounded-lg">
              {saving ? 'Logging...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
