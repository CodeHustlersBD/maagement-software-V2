import React, { useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { recordPaymentTransaction } from '../../lib/dataService.ts';
import { exportToCsv, formatCurrency, getTodayInTimezone } from '../../lib/utils.ts';
import { PAYMENT_METHODS, type PaymentMethod } from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader, RefBadge } from '../ui/CommonUI.tsx';

export const PaymentsView: React.FC = () => {
  const { profile, invoices, payments, settings, showToast } = useApp();
  const [methodFilter, setMethodFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const unpaidInvoices = useMemo(
    () => invoices.filter((i) => i.remainingBalance > 0),
    [invoices]
  );

  const [form, setForm] = useState({
    invoiceId: unpaidInvoices[0]?.id || '',
    amount: 0,
    paymentMethod: 'bKash' as PaymentMethod,
    transactionId: '',
    paymentDate: getTodayInTimezone(settings.timezone),
    notes: '',
  });

  const filtered = useMemo(
    () => payments.filter((p) => !methodFilter || p.paymentMethod === methodFilter),
    [payments, methodFilter]
  );

  const totalCollected = filtered.reduce((s, p) => s + Number(p.amount || 0), 0);

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const inv = invoices.find((i) => i.id === form.invoiceId);
    if (!inv || form.amount <= 0) return;
    setSaving(true);
    try {
      await recordPaymentTransaction(
        profile,
        {
          invoice: inv,
          amount: form.amount,
          paymentMethod: form.paymentMethod,
          transactionId: form.transactionId,
          paymentDate: form.paymentDate,
          receivedBy: profile.fullName,
          notes: form.notes,
        },
        settings.prefixes?.PAY
      );
      showToast('Payment recorded');
      setModalOpen(false);
    } catch {
      showToast('Failed to record payment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Payment Ledger"
        subtitle="Track Cash, Bank Transfer, bKash, Nagad, and Rocket settlements against client invoices"
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'codehustlers-payments.csv',
                  ['Reference', 'Date', 'Client', 'Invoice', 'Method', 'Transaction ID', 'Amount', 'Received By'],
                  filtered.map((p) => [p.referenceNumber, p.paymentDate, p.clientName, p.invoiceReference, p.paymentMethod, p.transactionId, p.amount, p.receivedBy])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                const firstInv = unpaidInvoices[0];
                setForm({
                  invoiceId: firstInv?.id || '',
                  amount: firstInv?.remainingBalance || 0,
                  paymentMethod: 'bKash',
                  transactionId: '',
                  paymentDate: getTodayInTimezone(settings.timezone),
                  notes: '',
                });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 rounded-lg"
            >
              <Plus className="w-4 h-4" /> Record Payment
            </button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2 flex-wrap">
          {['', ...PAYMENT_METHODS].map((m) => (
            <button
              key={m || 'all'}
              type="button"
              onClick={() => setMethodFilter(m)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                methodFilter === m
                  ? 'bg-[#0F2744] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {m || 'All Methods'}
            </button>
          ))}
        </div>
        <div className="text-sm font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
          Total Shown: {formatCurrency(totalCollected, settings.currency)}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No payments recorded"
          description="Record partial or full invoice settlements via bKash, Nagad, Rocket, Bank Transfer, or Cash."
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Payment Ref</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Client</th>
                  <th className="py-3 px-4 font-medium">Invoice #</th>
                  <th className="py-3 px-4 font-medium">Method / Txn ID</th>
                  <th className="py-3 px-4 font-medium">Received By</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4"><RefBadge value={p.referenceNumber} /></td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{p.paymentDate}</td>
                    <td className="py-3 px-4 font-medium">{p.clientName || '—'}</td>
                    <td className="py-3 px-4 font-mono text-xs">{p.invoiceReference || '—'}</td>
                    <td className="py-3 px-4 text-xs">
                      {p.paymentMethod} {p.transactionId ? `· ${p.transactionId}` : ''}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">{p.receivedBy || '—'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(p.amount, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Payment">
        {unpaidInvoices.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">All existing invoices are fully settled. Create an invoice first to log a payment.</p>
        ) : (
          <form onSubmit={handleRecord} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1">Invoice *</label>
              <select
                required
                value={form.invoiceId}
                onChange={(e) => {
                  const inv = invoices.find((i) => i.id === e.target.value);
                  setForm((f) => ({ ...f, invoiceId: e.target.value, amount: inv?.remainingBalance || 0 }));
                }}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {unpaidInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.referenceNumber} — {inv.clientName} (Due: {formatCurrency(inv.remainingBalance, settings.currency)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Amount *</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Payment Method *</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value as PaymentMethod }))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Transaction ID</label>
                <input
                  type="text"
                  value={form.transactionId}
                  onChange={(e) => setForm((f) => ({ ...f, transactionId: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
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
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-orange-600 rounded-lg">
                {saving ? 'Saving...' : 'Record Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
