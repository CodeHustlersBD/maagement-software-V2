import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Briefcase, FileText, Plus, Printer, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  convertQuotationToInvoice,
  convertQuotationToProject,
  createQuotation,
  updateQuotation,
} from '../../lib/dataService.ts';
import { formatCurrency, getTodayInTimezone } from '../../lib/utils.ts';
import {
  BRAND_ASSETS,
  PROJECT_CATEGORIES,
  type LineItem,
  type QuotationRecord,
  type QuotationStatus,
} from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader, RefBadge, StatusLabel } from '../ui/CommonUI.tsx';

export const QuotationsView: React.FC<{ openCreateSignal?: number }> = ({ openCreateSignal }) => {
  const {
    profile,
    clients,
    quotations,
    settings,
    selectedRecordId,
    setSelectedRecordId,
    navigateToRecord,
    showToast,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);

  const [form, setForm] = useState({
    clientId: '',
    projectTitle: '',
    projectCategory: 'Website Development',
    discount: 0,
    taxPercent: 0,
    paymentTerms: '50% Advance upon approval, 50% upon delivery',
    validityDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    notes: '',
    termsAndConditions: settings.quotationFooter || '',
    status: 'Draft' as QuotationStatus,
    items: [{ id: '1', description: 'Custom Design & Engineering', quantity: 1, unitPrice: 50000, total: 50000 }] as LineItem[],
  });

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      openNew();
    }
  }, [openCreateSignal]);

  const openNew = () => {
    setForm({
      clientId: clients[0]?.id || '',
      projectTitle: '',
      projectCategory: 'Website Development',
      discount: 0,
      taxPercent: 0,
      paymentTerms: '50% Advance upon approval, 50% upon delivery',
      validityDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
      notes: '',
      termsAndConditions: settings.quotationFooter || '',
      status: 'Draft',
      items: [{ id: '1', description: '', quantity: 1, unitPrice: 0, total: 0 }],
    });
    setModalOpen(true);
  };

  const subtotal = form.items.reduce((s, i) => s + Number(i.quantity) * Number(i.unitPrice), 0);
  const taxable = Math.max(0, subtotal - Number(form.discount || 0));
  const taxAmount = Number(((taxable * Number(form.taxPercent || 0)) / 100).toFixed(2));
  const totalAmount = Number((taxable + taxAmount).toFixed(2));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.clientId || !form.projectTitle.trim()) return;
    setSaving(true);
    try {
      const clientObj = clients.find((c) => c.id === form.clientId);
      const cleanItems = form.items
        .filter((i) => i.description.trim())
        .map((i) => ({ ...i, total: Number(i.quantity) * Number(i.unitPrice) }));
      const newId = await createQuotation(
        profile,
        {
          clientId: form.clientId,
          clientName: clientObj?.companyName || '',
          projectTitle: form.projectTitle,
          projectCategory: form.projectCategory,
          items: cleanItems,
          subtotal,
          discount: Number(form.discount || 0),
          taxPercent: Number(form.taxPercent || 0),
          taxAmount,
          totalAmount,
          paymentTerms: form.paymentTerms,
          validityDate: form.validityDate,
          notes: form.notes,
          termsAndConditions: form.termsAndConditions,
          status: form.status,
        },
        settings.prefixes?.QUO
      );
      showToast('Quotation generated');
      setModalOpen(false);
      setSelectedRecordId(newId);
    } catch {
      showToast('Failed to save quotation.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeQuotation = useMemo(
    () => quotations.find((q) => q.id === selectedRecordId) || null,
    [quotations, selectedRecordId]
  );

  if (activeQuotation) {
    const clientObj = clients.find((c) => c.id === activeQuotation.clientId);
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
                <h1 className="text-xl font-semibold">{activeQuotation.projectTitle}</h1>
                <RefBadge value={activeQuotation.referenceNumber} />
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Client: {activeQuotation.clientName} · <StatusLabel status={activeQuotation.status} />
              </div>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <select
              value={activeQuotation.status}
              onChange={(e) => {
                if (!profile) return;
                updateQuotation(profile, activeQuotation.id, { status: e.target.value as QuotationStatus }, activeQuotation);
                showToast(`Status updated to ${e.target.value}`);
              }}
              className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {(['Draft', 'Sent', 'Viewed', 'Approved', 'Rejected', 'Expired'] as QuotationStatus[]).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
            {!activeQuotation.convertedProjectId && (
              <button
                type="button"
                disabled={converting}
                onClick={async () => {
                  if (!profile) return;
                  setConverting(true);
                  try {
                    const pid = await convertQuotationToProject(profile, activeQuotation, settings.prefixes?.PROJ);
                    showToast('Converted quotation into active Project');
                    navigateToRecord('projects', pid);
                  } finally {
                    setConverting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] rounded-lg"
              >
                <Briefcase className="w-3.5 h-3.5" /> Convert to Project
              </button>
            )}
            {!activeQuotation.convertedInvoiceId && (
              <button
                type="button"
                disabled={converting}
                onClick={async () => {
                  if (!profile) return;
                  setConverting(true);
                  try {
                    const iid = await convertQuotationToInvoice(profile, activeQuotation, settings.prefixes?.INV);
                    showToast('Converted quotation into Invoice');
                    navigateToRecord('invoices', iid);
                  } finally {
                    setConverting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg"
              >
                <FileText className="w-3.5 h-3.5" /> Convert to Invoice
              </button>
            )}
          </div>
        </div>

        {/* Printable Document Canvas */}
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
              <div className="text-2xl font-bold text-[#0F2744] dark:text-orange-400">QUOTATION</div>
              <div className="text-sm font-mono font-semibold mt-1">{activeQuotation.referenceNumber}</div>
              <div className="text-xs text-slate-500 font-mono mt-1">Valid Until: {activeQuotation.validityDate || '—'}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 text-xs">
            <div>
              <div className="font-semibold text-slate-500 mb-1">Prepared For</div>
              <div className="text-sm font-semibold">{activeQuotation.clientName}</div>
              {clientObj && (
                <>
                  <div>Attn: {clientObj.contactPerson}</div>
                  <div className="font-mono">{clientObj.phone}</div>
                  <div>{clientObj.address}</div>
                </>
              )}
            </div>
            <div className="sm:text-right">
              <div className="font-semibold text-slate-500 mb-1">Project Proposal</div>
              <div className="text-sm font-semibold">{activeQuotation.projectTitle}</div>
              <div className="text-slate-500">{activeQuotation.projectCategory}</div>
            </div>
          </div>

          <table className="w-full text-left border-collapse my-4 text-sm">
            <thead>
              <tr className="border-y border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <th className="py-2.5 px-3">Service / Scope Item</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Unit Price</th>
                <th className="py-2.5 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeQuotation.items.map((item) => (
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
            <div className="w-64 space-y-1.5 text-xs">
              <div className="flex justify-between"><span>Subtotal:</span><span className="font-mono tabular-nums">{formatCurrency(activeQuotation.subtotal, settings.currency)}</span></div>
              {(activeQuotation.discount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700"><span>Discount:</span><span className="font-mono tabular-nums">-{formatCurrency(activeQuotation.discount, settings.currency)}</span></div>
              )}
              {(activeQuotation.taxAmount || 0) > 0 && (
                <div className="flex justify-between"><span>Tax ({activeQuotation.taxPercent}%):</span><span className="font-mono tabular-nums">{formatCurrency(activeQuotation.taxAmount, settings.currency)}</span></div>
              )}
              <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
                <span>Total:</span>
                <span className="font-mono tabular-nums">{formatCurrency(activeQuotation.totalAmount, settings.currency)}</span>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-slate-600 dark:text-slate-400">
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Payment Terms</div>
              <p>{activeQuotation.paymentTerms || '—'}</p>
            </div>
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Terms &amp; Conditions</div>
              <p>{activeQuotation.termsAndConditions || settings.quotationFooter}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Quotations & Proposals"
        subtitle="Create client proposals, export PDFs, and convert approved quotes into projects or invoices"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            New Quotation
          </button>
        }
      />

      {quotations.length === 0 ? (
        <EmptyState
          title="No quotations created yet"
          description="Generate a branded CODEHUSTLERS quotation with itemized services, discounts, and taxes."
          actionLabel="Create First Quotation"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Reference</th>
                  <th className="py-3 px-4 font-medium">Project / Proposal</th>
                  <th className="py-3 px-4 font-medium">Client</th>
                  <th className="py-3 px-4 font-medium">Validity Date</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {quotations.map((q) => (
                  <tr
                    key={q.id}
                    onClick={() => setSelectedRecordId(q.id)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="py-3 px-4"><RefBadge value={q.referenceNumber} /></td>
                    <td className="py-3 px-4 font-medium">{q.projectTitle}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{q.clientName || '—'}</td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums">{q.validityDate || '—'}</td>
                    <td className="py-3 px-4"><StatusLabel status={q.status} /></td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                      {formatCurrency(q.totalAmount, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Quotation"
        subtitle="Unique CH-QUO reference is generated automatically"
        maxWidth="max-w-3xl"
      >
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
              <label className="block text-xs font-medium mb-1">Project Title *</label>
              <input
                required
                type="text"
                value={form.projectTitle}
                onChange={(e) => setForm((f) => ({ ...f, projectTitle: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={form.projectCategory}
                onChange={(e) => setForm((f) => ({ ...f, projectCategory: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Validity Date</label>
              <input
                type="date"
                value={form.validityDate}
                onChange={(e) => setForm((f) => ({ ...f, validityDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold">Services &amp; Line Items</label>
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
                + Add Service Row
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
                    className="col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Discount (BDT)</label>
              <input
                type="number"
                min={0}
                value={form.discount}
                onChange={(e) => setForm((f) => ({ ...f, discount: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tax %</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.taxPercent}
                onChange={(e) => setForm((f) => ({ ...f, taxPercent: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Calculated Total</label>
              <div className="px-3 py-2 text-sm font-mono font-bold bg-slate-100 dark:bg-slate-800 rounded-lg">
                {formatCurrency(totalAmount, settings.currency)}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Payment Terms</label>
            <input
              type="text"
              value={form.paymentTerms}
              onChange={(e) => setForm((f) => ({ ...f, paymentTerms: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] rounded-lg">
              {saving ? 'Generating...' : 'Create Quotation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
