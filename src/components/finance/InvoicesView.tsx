import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CreditCard, Plus, Printer, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  createInvoice,
  recordPaymentTransaction,
  updateInvoice,
} from '../../lib/dataService.ts';
import { formatCurrency, getTodayInTimezone } from '../../lib/utils.ts';
import {
  BRAND_ASSETS,
  PAYMENT_METHODS,
  type InvoiceStatus,
  type LineItem,
  type PaymentMethod,
} from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader, RefBadge, StatusLabel } from '../ui/CommonUI.tsx';

export const InvoicesView: React.FC<{ openCreateSignal?: number }> = ({ openCreateSignal }) => {
  const {
    profile,
    clients,
    projects,
    invoices,
    payments,
    settings,
    selectedRecordId,
    setSelectedRecordId,
    showToast,
  } = useApp();

  const today = getTodayInTimezone(settings.timezone);
  const [modalOpen, setModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    clientId: '',
    projectId: '',
    invoiceDate: today,
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    discount: 0,
    taxAmount: 0,
    paymentInstructions: settings.invoiceFooter || '',
    items: [{ id: '1', description: '', quantity: 1, unitPrice: 0, total: 0 }] as LineItem[],
  });

  const [payForm, setPayForm] = useState({
    amount: 0,
    paymentMethod: 'Bank Transfer' as PaymentMethod,
    transactionId: '',
    paymentDate: today,
    notes: '',
  });

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      openNew();
    }
  }, [openCreateSignal]);

  const openNew = () => {
    setForm({
      clientId: clients[0]?.id || '',
      projectId: '',
      invoiceDate: today,
      dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      discount: 0,
      taxAmount: 0,
      paymentInstructions: settings.invoiceFooter || '',
      items: [{ id: '1', description: '', quantity: 1, unitPrice: 0, total: 0 }],
    });
    setModalOpen(true);
  };

  const subtotal = form.items.reduce((s, i) => s + Number(i.quantity) * Number(i.unitPrice), 0);
  const totalAmount = Math.max(0, subtotal - Number(form.discount || 0) + Number(form.taxAmount || 0));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.clientId) return;
    setSaving(true);
    try {
      const clientObj = clients.find((c) => c.id === form.clientId);
      const projObj = projects.find((p) => p.id === form.projectId);
      const cleanItems = form.items
        .filter((i) => i.description.trim())
        .map((i) => ({ ...i, total: Number(i.quantity) * Number(i.unitPrice) }));
      const newId = await createInvoice(
        profile,
        {
          clientId: form.clientId,
          clientName: clientObj?.companyName || '',
          projectId: form.projectId || undefined,
          projectTitle: projObj?.title || undefined,
          invoiceDate: form.invoiceDate,
          dueDate: form.dueDate,
          items: cleanItems,
          subtotal,
          discount: Number(form.discount || 0),
          taxAmount: Number(form.taxAmount || 0),
          totalAmount,
          amountPaid: 0,
          remainingBalance: totalAmount,
          paymentInstructions: form.paymentInstructions,
          status: 'Unpaid',
        },
        settings.prefixes?.INV
      );
      showToast('Invoice created');
      setModalOpen(false);
      setSelectedRecordId(newId);
    } catch {
      showToast('Failed to create invoice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeInvoice = useMemo(
    () => invoices.find((i) => i.id === selectedRecordId) || null,
    [invoices, selectedRecordId]
  );

  if (activeInvoice) {
    const clientObj = clients.find((c) => c.id === activeInvoice.clientId);
    const invPayments = payments.filter((p) => p.invoiceId === activeInvoice.id);

    const handleRecordPayment = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!profile || payForm.amount <= 0) return;
      setSaving(true);
      try {
        await recordPaymentTransaction(
          profile,
          {
            invoice: activeInvoice,
            amount: payForm.amount,
            paymentMethod: payForm.paymentMethod,
            transactionId: payForm.transactionId,
            paymentDate: payForm.paymentDate,
            receivedBy: profile.fullName,
            notes: payForm.notes,
          },
          settings.prefixes?.PAY
        );
        showToast('Payment recorded and invoice balance updated');
        setPayModalOpen(false);
      } catch {
        showToast('Failed to record payment.', 'error');
      } finally {
        setSaving(false);
      }
    };

    return (
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-6 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedRecordId(null)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-semibold">{activeInvoice.referenceNumber}</h1>
                <RefBadge value={activeInvoice.referenceNumber} />
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {activeInvoice.clientName} · <StatusLabel status={activeInvoice.status} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={activeInvoice.status}
              onChange={(e) => {
                if (!profile) return;
                updateInvoice(profile, activeInvoice.id, { status: e.target.value as InvoiceStatus }, activeInvoice);
              }}
              className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {(['Unpaid', 'Partially Paid', 'Paid', 'Overdue', 'Refunded'] as InvoiceStatus[]).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" /> Print Invoice
            </button>
            {activeInvoice.remainingBalance > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPayForm({
                    amount: activeInvoice.remainingBalance,
                    paymentMethod: 'Bank Transfer',
                    transactionId: '',
                    paymentDate: today,
                    notes: '',
                  });
                  setPayModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg"
              >
                <CreditCard className="w-3.5 h-3.5" /> Record Payment
              </button>
            )}
          </div>
        </div>

        <div className="print-container bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 max-w-4xl mx-auto">
          <div className="flex flex-col sm:flex-row justify-between gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-start gap-3">
              <img src={settings.logoUrl || BRAND_ASSETS.logo} alt={settings.companyName} className="w-12 h-12 rounded-lg object-cover" />
              <div>
                <div className="text-lg font-bold">{settings.companyName}</div>
                <div className="text-xs text-slate-500 max-w-xs">{settings.address}</div>
                <div className="text-xs text-slate-500 font-mono mt-0.5">{settings.phone} · {settings.email}</div>
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-2xl font-bold text-[#0F2744] dark:text-orange-400">INVOICE</div>
              <div className="text-sm font-mono font-semibold mt-1">{activeInvoice.referenceNumber}</div>
              <div className="text-xs text-slate-500 font-mono mt-1">
                Issued: {activeInvoice.invoiceDate} · Due: {activeInvoice.dueDate}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 text-xs">
            <div>
              <div className="font-semibold text-slate-500 mb-1">Bill To</div>
              <div className="text-sm font-semibold">{activeInvoice.clientName}</div>
              {clientObj && (
                <>
                  <div>{clientObj.contactPerson}</div>
                  <div className="font-mono">{clientObj.phone}</div>
                  <div>{clientObj.address}</div>
                </>
              )}
            </div>
            <div className="sm:text-right">
              <div className="font-semibold text-slate-500 mb-1">Related Project</div>
              <div className="text-sm font-medium">{activeInvoice.projectTitle || 'General Billing'}</div>
              <div className="mt-1"><StatusLabel status={activeInvoice.status} /></div>
            </div>
          </div>

          <table className="w-full text-left border-collapse my-4 text-sm">
            <thead>
              <tr className="border-y border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <th className="py-2.5 px-3">Service Description</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Unit Price</th>
                <th className="py-2.5 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeInvoice.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 px-3">{item.description}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{item.quantity}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{formatCurrency(item.unitPrice, settings.currency)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">{formatCurrency(item.total, settings.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="w-72 space-y-1.5 text-xs">
              <div className="flex justify-between"><span>Total Amount:</span><span className="font-mono tabular-nums font-semibold">{formatCurrency(activeInvoice.totalAmount, settings.currency)}</span></div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>Amount Paid:</span><span className="font-mono tabular-nums">{formatCurrency(activeInvoice.amountPaid, settings.currency)}</span></div>
              <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-200 dark:border-slate-800 text-rose-700 dark:text-rose-400">
                <span>Remaining Balance:</span>
                <span className="font-mono tabular-nums">{formatCurrency(activeInvoice.remainingBalance, settings.currency)}</span>
              </div>
            </div>
          </div>

          {invPayments.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold mb-2">Recorded Payments</div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {invPayments.map((p) => (
                  <div key={p.id} className="py-2 flex justify-between">
                    <span className="font-mono">{p.referenceNumber} · {p.paymentDate} · {p.paymentMethod} {p.transactionId ? `(${p.transactionId})` : ''}</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700">{formatCurrency(p.amount, settings.currency)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Payment Instructions</div>
            <p>{activeInvoice.paymentInstructions || settings.invoiceFooter}</p>
          </div>
        </div>

        <Modal open={payModalOpen} onClose={() => setPayModalOpen(false)} title="Record Payment">
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="text-xs text-slate-500">
              Remaining balance on <strong>{activeInvoice.referenceNumber}</strong>:{' '}
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {formatCurrency(activeInvoice.remainingBalance, settings.currency)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Payment Amount *</label>
                <input
                  required
                  type="number"
                  min={1}
                  max={activeInvoice.remainingBalance}
                  value={payForm.amount}
                  onChange={(e) => setPayForm((f) => ({ ...f, amount: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Payment Method *</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) => setPayForm((f) => ({ ...f, paymentMethod: e.target.value as PaymentMethod }))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Transaction ID</label>
                <input
                  type="text"
                  value={payForm.transactionId}
                  onChange={(e) => setPayForm((f) => ({ ...f, transactionId: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Payment Date *</label>
                <input
                  required
                  type="date"
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm((f) => ({ ...f, paymentDate: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Notes</label>
              <input
                type="text"
                value={payForm.notes}
                onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setPayModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-orange-600 rounded-lg">
                {saving ? 'Processing...' : 'Save Payment'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Invoices & Billing"
        subtitle="Issue client invoices, print statements, and track partial/full payment balances"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            New Invoice
          </button>
        }
      />

      {invoices.length === 0 ? (
        <EmptyState
          title="No invoices issued yet"
          description="Create an invoice directly or convert an approved quotation."
          actionLabel="Create Invoice"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Invoice #</th>
                  <th className="py-3 px-4 font-medium">Client</th>
                  <th className="py-3 px-4 font-medium">Project</th>
                  <th className="py-3 px-4 font-medium">Due Date</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium text-right">Paid</th>
                  <th className="py-3 px-4 font-medium text-right">Balance</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => setSelectedRecordId(inv.id)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="py-3 px-4"><RefBadge value={inv.referenceNumber} /></td>
                    <td className="py-3 px-4 font-medium">{inv.clientName || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{inv.projectTitle || '—'}</td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums">{inv.dueDate}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(inv.totalAmount, settings.currency)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formatCurrency(inv.amountPaid, settings.currency)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700 dark:text-rose-400">{formatCurrency(inv.remainingBalance, settings.currency)}</td>
                    <td className="py-3 px-4"><StatusLabel status={inv.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create New Invoice" maxWidth="max-w-3xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Client *</label>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm((f) => ({ ...f, clientId: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">Select client...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Related Project</label>
              <select
                value={form.projectId}
                onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">None</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Invoice Date *</label>
              <input
                required
                type="date"
                value={form.invoiceDate}
                onChange={(e) => setForm((f) => ({ ...f, invoiceDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Due Date *</label>
              <input
                required
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold">Invoice Line Items</label>
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    items: [...f.items, { id: String(Date.now()), description: '', quantity: 1, unitPrice: 0, total: 0 }],
                  }))
                }
                className="text-xs font-medium text-orange-600 hover:underline"
              >
                + Add Item
              </button>
            </div>
            <div className="space-y-2">
              {form.items.map((item, idx) => (
                <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    required
                    type="text"
                    placeholder="Service description"
                    value={item.description}
                    onChange={(e) => {
                      const items = [...form.items];
                      items[idx].description = e.target.value;
                      setForm((f) => ({ ...f, items }));
                    }}
                    className="col-span-6 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => {
                      const items = [...form.items];
                      items[idx].quantity = Number(e.target.value);
                      setForm((f) => ({ ...f, items }));
                    }}
                    className="col-span-2 px-2 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    value={item.unitPrice}
                    onChange={(e) => {
                      const items = [...form.items];
                      items[idx].unitPrice = Number(e.target.value);
                      setForm((f) => ({ ...f, items }));
                    }}
                    className="col-span-3 px-2 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (form.items.length <= 1) return;
                      setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
                    }}
                    className="col-span-1 p-1.5 text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Discount</label>
              <input
                type="number"
                min={0}
                value={form.discount}
                onChange={(e) => setForm((f) => ({ ...f, discount: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tax Amount</label>
              <input
                type="number"
                min={0}
                value={form.taxAmount}
                onChange={(e) => setForm((f) => ({ ...f, taxAmount: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Total</label>
              <div className="px-3 py-2 text-sm font-mono font-bold bg-slate-100 dark:bg-slate-800 rounded-lg">
                {formatCurrency(totalAmount, settings.currency)}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] rounded-lg">
              {saving ? 'Issuing...' : 'Create Invoice'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
