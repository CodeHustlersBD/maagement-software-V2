import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, Plus, Search, Trash2, Edit2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { createClient, deleteClient, updateClient } from '../../lib/dataService.ts';
import { formatCurrency, formatTimestamp, safeUrl } from '../../lib/utils.ts';
import type { ClientRecord, ClientStatus } from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader, RefBadge, StatusLabel } from '../ui/CommonUI.tsx';

export const ClientsView: React.FC<{ openCreateSignal?: number }> = ({ openCreateSignal }) => {
  const {
    profile,
    clients,
    projects,
    quotations,
    invoices,
    payments,
    documents,
    activityLogs,
    settings,
    selectedRecordId,
    setSelectedRecordId,
    navigateToRecord,
    canAccessFinance,
    isManagerOrCeo,
    isCeo,
    showToast,
    requestConfirm,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClientRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    companyDetails: '',
    website: '',
    facebookPage: '',
    notes: '',
    status: 'Active' as ClientStatus,
  });

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0 && isManagerOrCeo) {
      openNewModal();
    }
  }, [openCreateSignal]);

  const openNewModal = () => {
    setEditing(null);
    setForm({
      companyName: '',
      contactPerson: '',
      phone: '',
      whatsapp: '',
      email: '',
      address: '',
      companyDetails: '',
      website: '',
      facebookPage: '',
      notes: '',
      status: 'Active',
    });
    setModalOpen(true);
  };

  const openEditModal = (c: ClientRecord) => {
    setEditing(c);
    setForm({
      companyName: c.companyName,
      contactPerson: c.contactPerson,
      phone: c.phone || '',
      whatsapp: c.whatsapp || '',
      email: c.email || '',
      address: c.address || '',
      companyDetails: c.companyDetails || '',
      website: c.website || '',
      facebookPage: c.facebookPage || '',
      notes: c.notes || '',
      status: c.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!form.companyName.trim() || !form.contactPerson.trim()) {
      showToast('Company name and contact person are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateClient(profile, editing.id, form, editing.referenceNumber);
        showToast(`Updated ${form.companyName}`);
      } else {
        const newId = await createClient(profile, form, settings.prefixes?.CLI);
        showToast(`Created client ${form.companyName}`);
        setSelectedRecordId(newId);
      }
      setModalOpen(false);
    } catch {
      showToast('Failed to save client record.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (!q) return true;
      return `${c.referenceNumber} ${c.companyName} ${c.contactPerson} ${c.phone || ''} ${c.email || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [clients, search, statusFilter]);

  const activeClient = useMemo(
    () => clients.find((c) => c.id === selectedRecordId) || null,
    [clients, selectedRecordId]
  );

  // Client Detail Profile View
  if (activeClient) {
    const clientProjects = projects.filter((p) => p.clientId === activeClient.id);
    const clientQuotations = quotations.filter((q) => q.clientId === activeClient.id);
    const clientInvoices = invoices.filter((i) => i.clientId === activeClient.id);
    const clientPayments = payments.filter((p) => p.clientId === activeClient.id);
    const clientDocs = documents.filter((d) => d.entityType === 'Client' && d.entityId === activeClient.id);
    const clientLogs = activityLogs.filter((l) => l.entityId === activeClient.id);
    const pendingBalance = clientInvoices.reduce((s, i) => s + Number(i.remainingBalance || 0), 0);
    const totalPaid = clientPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const websiteSafe = safeUrl(activeClient.website);
    const fbSafe = safeUrl(activeClient.facebookPage);

    return (
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-6">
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
                <h1 className="text-xl font-semibold">{activeClient.companyName}</h1>
                <RefBadge value={activeClient.referenceNumber} />
              </div>
              <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                <span>Contact: {activeClient.contactPerson}</span>
                <span>·</span>
                <StatusLabel status={activeClient.status} />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isManagerOrCeo && (
              <button
                type="button"
                onClick={() => openEditModal(activeClient)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <Edit2 className="w-3.5 h-3.5" /> Edit Client
              </button>
            )}
            {isCeo && (
              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: 'Delete Client Record',
                    message: `Are you sure you want to permanently remove ${activeClient.companyName} (${activeClient.referenceNumber})?`,
                    confirmLabel: 'Delete',
                    danger: true,
                    onConfirm: async () => {
                      if (!profile) return;
                      await deleteClient(profile, activeClient);
                      setSelectedRecordId(null);
                      showToast('Client deleted');
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/50 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Contact & Notes */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-sm">
              <h2 className="text-sm font-semibold">Client Information</h2>
              <div className="space-y-2 text-xs">
                <div><span className="text-slate-500">Phone:</span> <span className="font-mono">{activeClient.phone || '—'}</span></div>
                <div><span className="text-slate-500">WhatsApp:</span> <span className="font-mono">{activeClient.whatsapp || '—'}</span></div>
                <div><span className="text-slate-500">Email:</span> <span>{activeClient.email || '—'}</span></div>
                <div><span className="text-slate-500">Address:</span> <span>{activeClient.address || '—'}</span></div>
                <div><span className="text-slate-500">Added:</span> <span className="font-mono">{formatTimestamp(activeClient.createdAt, settings.timezone)}</span></div>
                {websiteSafe && (
                  <div>
                    <a href={websiteSafe} target="_blank" rel="noopener noreferrer" className="text-orange-600 hover:underline inline-flex items-center gap-1">
                      Website <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
                {fbSafe && (
                  <div>
                    <a href={fbSafe} target="_blank" rel="noopener noreferrer" className="text-orange-600 hover:underline inline-flex items-center gap-1">
                      Facebook Page <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
              {activeClient.companyDetails && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                  <div className="font-medium text-slate-700 dark:text-slate-300 mb-1">Company Details</div>
                  {activeClient.companyDetails}
                </div>
              )}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <div className="font-medium text-slate-700 dark:text-slate-300 mb-1">Conversations &amp; Notes</div>
                {activeClient.notes || 'No client notes added yet.'}
              </div>
            </div>

            {canAccessFinance && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-semibold mb-3">Financial Summary</h2>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500">Total Paid</div>
                    <div className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(totalPaid, settings.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Pending Balance</div>
                    <div className="text-base font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400">
                      {formatCurrency(pendingBalance, settings.currency)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Associated Projects, Quotations, Invoices, Files, Activity */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold mb-3">Associated Projects ({clientProjects.length})</h2>
              {clientProjects.length === 0 ? (
                <p className="text-xs text-slate-500">No projects linked to this client yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {clientProjects.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => navigateToRecord('projects', p.id)}
                      className="py-2.5 flex items-center justify-between cursor-pointer hover:text-orange-600"
                    >
                      <div>
                        <div className="text-sm font-medium">{p.title}</div>
                        <div className="text-xs text-slate-500 font-mono">{p.referenceNumber} · {p.category}</div>
                      </div>
                      <StatusLabel status={p.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canAccessFinance && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <h2 className="text-sm font-semibold mb-3">Quotations ({clientQuotations.length})</h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {clientQuotations.map((q) => (
                      <div
                        key={q.id}
                        onClick={() => navigateToRecord('quotations', q.id)}
                        className="py-2 flex items-center justify-between cursor-pointer hover:text-orange-600"
                      >
                        <div>
                          <div className="font-mono font-medium">{q.referenceNumber}</div>
                          <div className="text-slate-500">{q.projectTitle}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono tabular-nums">{formatCurrency(q.totalAmount, settings.currency)}</div>
                          <StatusLabel status={q.status} />
                        </div>
                      </div>
                    ))}
                    {clientQuotations.length === 0 && <p className="text-slate-500">No quotations.</p>}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <h2 className="text-sm font-semibold mb-3">Invoices &amp; Payments ({clientInvoices.length})</h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {clientInvoices.map((inv) => (
                      <div
                        key={inv.id}
                        onClick={() => navigateToRecord('invoices', inv.id)}
                        className="py-2 flex items-center justify-between cursor-pointer hover:text-orange-600"
                      >
                        <div>
                          <div className="font-mono font-medium">{inv.referenceNumber}</div>
                          <div className="text-slate-500">Due: {inv.dueDate}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono tabular-nums">{formatCurrency(inv.totalAmount, settings.currency)}</div>
                          <StatusLabel status={inv.status} />
                        </div>
                      </div>
                    ))}
                    {clientInvoices.length === 0 && <p className="text-slate-500">No invoices.</p>}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold">Files &amp; Documents ({clientDocs.length})</h2>
                  <button
                    type="button"
                    onClick={() => navigateToRecord('documents')}
                    className="text-xs text-orange-600 hover:underline"
                  >
                    Manage Files
                  </button>
                </div>
                {clientDocs.length === 0 ? (
                  <p className="text-xs text-slate-500">No documents attached.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {clientDocs.map((d) => (
                      <li key={d.id} className="flex justify-between">
                        <span>{d.fileName}</span>
                        <span className="text-slate-500">{d.uploadedByName}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-semibold mb-3">Activity History</h2>
                {clientLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No logged events.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {clientLogs.slice(0, 6).map((l) => (
                      <div key={l.id}>
                        <div className="font-medium">{l.summary}</div>
                        <div className="text-slate-500 font-mono">{formatTimestamp(l.createdAt, settings.timezone)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Edit Client Modal */}
        <ClientFormModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          form={form}
          setForm={setForm}
          onSubmit={handleSave}
          saving={saving}
          editing={Boolean(editing)}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Client Management / CRM"
        subtitle="Manage client accounts, contact channels, project portfolios, and payment history"
        actions={
          isManagerOrCeo && (
            <button
              type="button"
              onClick={openNewModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              New Client
            </button>
          )
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by CH-CLI ref, company, contact, phone, email..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Statuses</option>
          <option value="Lead">Lead</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          <option value="Archived">Archived</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No clients found"
          description="Add your first client account to track projects, quotations, invoices, and communication history."
          actionLabel={isManagerOrCeo ? 'Add First Client' : undefined}
          onAction={isManagerOrCeo ? openNewModal : undefined}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Reference</th>
                  <th className="py-3 px-4 font-medium">Client / Company</th>
                  <th className="py-3 px-4 font-medium">Contact Person</th>
                  <th className="py-3 px-4 font-medium">Phone / WhatsApp</th>
                  <th className="py-3 px-4 font-medium">Email</th>
                  <th className="py-3 px-4 font-medium">Projects</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((c) => {
                  const pCount = projects.filter((p) => p.clientId === c.id).length;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedRecordId(c.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-3 px-4"><RefBadge value={c.referenceNumber} /></td>
                      <td className="py-3 px-4 font-medium">{c.companyName}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{c.contactPerson}</td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums">{c.phone || c.whatsapp || '—'}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">{c.email || '—'}</td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums">{pCount}</td>
                      <td className="py-3 px-4"><StatusLabel status={c.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ClientFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        form={form}
        setForm={setForm}
        onSubmit={handleSave}
        saving={saving}
        editing={Boolean(editing)}
      />
    </div>
  );
};

interface ClientFormState {
  companyName: string;
  contactPerson: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  companyDetails: string;
  website: string;
  facebookPage: string;
  notes: string;
  status: ClientStatus;
}

const ClientFormModal: React.FC<{
  open: boolean;
  onClose: () => void;
  form: ClientFormState;
  setForm: React.Dispatch<React.SetStateAction<ClientFormState>>;
  onSubmit: (e: React.FormEvent) => void;
  saving: boolean;
  editing: boolean;
}> = ({ open, onClose, form, setForm, onSubmit, saving, editing }) => (
  <Modal
    open={open}
    onClose={onClose}
    title={editing ? 'Edit Client Profile' : 'Create New Client'}
    subtitle="Unique CH-CLI reference number is generated automatically on save"
  >
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Company / Client Name *</label>
          <input
            required
            type="text"
            value={form.companyName}
            onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Contact Person *</label>
          <input
            required
            type="text"
            value={form.contactPerson}
            onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Phone Number</label>
          <input
            type="text"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">WhatsApp Number</label>
          <input
            type="text"
            value={form.whatsapp}
            onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Email</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Client Status</label>
          <select
            value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ClientStatus }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="Lead">Lead</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Archived">Archived</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Website</label>
          <input
            type="text"
            placeholder="https://"
            value={form.website}
            onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Facebook Page</label>
          <input
            type="text"
            placeholder="https://facebook.com/..."
            value={form.facebookPage}
            onChange={(e) => setForm((f) => ({ ...f, facebookPage: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Address</label>
        <input
          type="text"
          value={form.address}
          onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
          className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Company Details</label>
        <textarea
          rows={2}
          value={form.companyDetails}
          onChange={(e) => setForm((f) => ({ ...f, companyDetails: e.target.value }))}
          className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Client Notes &amp; Conversations</label>
        <textarea
          rows={3}
          value={form.notes}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium bg-slate-100 dark:bg-slate-800 rounded-lg"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg disabled:opacity-60"
        >
          {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Client'}
        </button>
      </div>
    </form>
  </Modal>
);
