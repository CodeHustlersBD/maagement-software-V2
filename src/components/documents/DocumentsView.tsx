import React, { useMemo, useState } from 'react';
import { Download, Edit2, Eye, Plus, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  createDocumentRecord,
  deleteDocumentRecord,
  getDocumentInlineContent,
  renameDocumentRecord,
} from '../../lib/dataService.ts';
import { formatTimestamp, safeUrl } from '../../lib/utils.ts';
import type { DocumentRecord } from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader } from '../ui/CommonUI.tsx';

export const DocumentsView: React.FC = () => {
  const {
    profile,
    clients,
    projects,
    tasks,
    invoices,
    quotations,
    teamMembers,
    documents,
    settings,
    canAccessFinance,
    isManagerOrCeo,
    showToast,
    requestConfirm,
  } = useApp();

  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ rec: DocumentRecord; content: string | null } | null>(null);
  const [renameTarget, setRenameTarget] = useState<DocumentRecord | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameDesc, setRenameDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    entityType: 'Project' as DocumentRecord['entityType'],
    entityId: '',
    fileName: '',
    description: '',
    externalUrl: '',
    mimeType: '',
    fileSize: 0,
    inlineDataUrl: '',
  });

  const entityOptions = useMemo(() => {
    if (form.entityType === 'Client') return clients.map((c) => ({ id: c.id, label: `${c.referenceNumber} · ${c.companyName}` }));
    if (form.entityType === 'Project') return projects.map((p) => ({ id: p.id, label: `${p.referenceNumber} · ${p.title}` }));
    if (form.entityType === 'Task') return tasks.map((t) => ({ id: t.id, label: `${t.referenceNumber} · ${t.title}` }));
    if (form.entityType === 'Invoice') return invoices.map((i) => ({ id: i.id, label: `${i.referenceNumber} · ${i.clientName}` }));
    if (form.entityType === 'Quotation') return quotations.map((q) => ({ id: q.id, label: `${q.referenceNumber} · ${q.projectTitle}` }));
    return teamMembers.map((m) => ({ id: m.uid, label: m.fullName }));
  }, [form.entityType, clients, projects, tasks, invoices, quotations, teamMembers]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      showToast('File exceeds 500KB inline limit — please provide a cloud URL link or smaller file.', 'info');
      setForm((f) => ({ ...f, fileName: file.name, mimeType: file.type, fileSize: file.size, inlineDataUrl: '' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({
        ...f,
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size,
        inlineDataUrl: typeof reader.result === 'string' ? reader.result : '',
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.fileName.trim() || !form.entityId) {
      showToast('Please select a file name and linked record.', 'error');
      return;
    }
    setSaving(true);
    try {
      const label = entityOptions.find((o) => o.id === form.entityId)?.label || form.entityId;
      await createDocumentRecord(
        profile,
        {
          fileName: form.fileName,
          mimeType: form.mimeType || 'application/octet-stream',
          fileSize: form.fileSize,
          entityType: form.entityType,
          entityId: form.entityId,
          entityLabel: label,
          description: form.description,
          externalUrl: form.externalUrl || undefined,
        },
        form.inlineDataUrl || undefined
      );
      showToast('Document uploaded');
      setModalOpen(false);
    } catch {
      showToast('Failed to save document.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPreview = async (d: DocumentRecord) => {
    if (d.hasInlineContent) {
      const content = await getDocumentInlineContent(d.id);
      setPreviewDoc({ rec: d, content });
    } else {
      setPreviewDoc({ rec: d, content: null });
    }
  };

  const filtered = useMemo(
    () => documents.filter((d) => !entityTypeFilter || d.entityType === entityTypeFilter),
    [documents, entityTypeFilter]
  );

  return (
    <div>
      <PageHeader
        title="File & Document Management"
        subtitle="Centralized document repository organized by Client, Project, Task, Invoice, Quotation, and Employee"
        actions={
          <button
            type="button"
            onClick={() => {
              setForm({
                entityType: 'Project',
                entityId: projects[0]?.id || '',
                fileName: '',
                description: '',
                externalUrl: '',
                mimeType: '',
                fileSize: 0,
                inlineDataUrl: '',
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 rounded-lg"
          >
            <Plus className="w-4 h-4" /> Upload File
          </button>
        }
      />

      <div className="flex items-center gap-2 mb-5 flex-wrap">
        {['', 'Client', 'Project', 'Task', ...(canAccessFinance ? ['Invoice', 'Quotation'] : []), 'Employee'].map((t) => (
          <button
            key={t || 'all'}
            type="button"
            onClick={() => setEntityTypeFilter(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
              entityTypeFilter === t
                ? 'bg-[#0F2744] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {t || 'All Categories'}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No documents stored"
          description="Upload project briefs, contracts, receipts, or deliverables linked to any record."
          actionLabel="Upload First Document"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">File Name</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Linked Record</th>
                  <th className="py-3 px-4 font-medium">Uploaded By</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((d) => {
                  const canEdit = isManagerOrCeo || d.uploadedBy === profile?.uid;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-medium">{d.fileName}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">{d.entityType}</td>
                      <td className="py-3 px-4 text-xs">{d.entityLabel || d.entityId}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">{d.uploadedByName || '—'}</td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-500">{formatTimestamp(d.createdAt, settings.timezone)}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenPreview(d)}
                            title="Preview / Download"
                            className="p-1.5 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenameTarget(d);
                                  setRenameName(d.fileName);
                                  setRenameDesc(d.description || '');
                                }}
                                title="Rename"
                                className="p-1.5 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  requestConfirm({
                                    title: 'Delete Document',
                                    message: `Delete "${d.fileName}"?`,
                                    danger: true,
                                    onConfirm: async () => {
                                      if (!profile) return;
                                      await deleteDocumentRecord(profile, d);
                                      showToast('Document deleted');
                                    },
                                  })
                                }
                                title="Delete"
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Document">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Entity Category *</label>
              <select
                value={form.entityType}
                onChange={(e) => setForm((f) => ({ ...f, entityType: e.target.value as DocumentRecord['entityType'], entityId: '' }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="Project">Project</option>
                <option value="Client">Client</option>
                <option value="Task">Task</option>
                {canAccessFinance && (
                  <>
                    <option value="Invoice">Invoice</option>
                    <option value="Quotation">Quotation</option>
                  </>
                )}
                <option value="Employee">Employee</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Linked Record *</label>
              <select
                required
                value={form.entityId}
                onChange={(e) => setForm((f) => ({ ...f, entityId: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">Select record...</option>
                {entityOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
          </div>

          <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 text-center">
            <label className="cursor-pointer inline-flex items-center gap-2 text-xs font-medium text-orange-600">
              <Upload className="w-4 h-4" />
              <span>Select Local File (up to 500KB for instant preview)</span>
              <input type="file" onChange={handleFilePick} className="hidden" />
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">File Name *</label>
            <input
              required
              type="text"
              value={form.fileName}
              onChange={(e) => setForm((f) => ({ ...f, fileName: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Or External File URL</label>
            <input
              type="url"
              placeholder="https://..."
              value={form.externalUrl}
              onChange={(e) => setForm((f) => ({ ...f, externalUrl: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] rounded-lg">
              {saving ? 'Uploading...' : 'Save Document'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.rec.fileName || 'Document Preview'}
        subtitle={previewDoc?.rec.description}
        maxWidth="max-w-3xl"
      >
        {previewDoc && (
          <div className="space-y-4">
            {previewDoc.content && previewDoc.rec.mimeType?.startsWith('image/') && (
              <img src={previewDoc.content} alt={previewDoc.rec.fileName} className="max-h-96 mx-auto rounded-lg" />
            )}
            {previewDoc.content && previewDoc.rec.mimeType === 'application/pdf' && (
              <iframe src={previewDoc.content} title={previewDoc.rec.fileName} className="w-full h-96 rounded-lg border" />
            )}
            <div className="flex items-center justify-end gap-3">
              {previewDoc.content && (
                <a
                  href={previewDoc.content}
                  download={previewDoc.rec.fileName}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" /> Download File
                </a>
              )}
              {safeUrl(previewDoc.rec.externalUrl) && (
                <a
                  href={safeUrl(previewDoc.rec.externalUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg"
                >
                  Open External Link
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Rename Modal */}
      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Document"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">File Name</label>
            <input
              type="text"
              value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <input
              type="text"
              value={renameDesc}
              onChange={(e) => setRenameDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRenameTarget(null)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
            <button
              type="button"
              onClick={async () => {
                if (!renameTarget) return;
                await renameDocumentRecord(renameTarget.id, renameName, renameDesc);
                setRenameTarget(null);
                showToast('Document updated');
              }}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2744] rounded-lg"
            >
              Save
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
