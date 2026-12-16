import React, { useEffect, useState } from 'react';
import { Database, Download, Moon, Save, Sun, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  clearDemoDataset,
  loadDemoDataset,
  saveCompanySettings,
} from '../../lib/dataService.ts';
import type { CompanySettings, EntityTypeCode } from '../../types/erp.ts';
import { PageHeader } from '../ui/CommonUI.tsx';

export const SettingsView: React.FC = () => {
  const {
    profile,
    settings,
    theme,
    toggleTheme,
    clients,
    projects,
    tasks,
    quotations,
    invoices,
    payments,
    expenses,
    isCeo,
    showToast,
    requestConfirm,
  } = useApp();

  const [form, setForm] = useState<CompanySettings>(settings);
  const [saving, setSaving] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isCeo) return;
    setSaving(true);
    try {
      await saveCompanySettings(profile, form);
      showToast('Company settings saved');
    } catch {
      showToast('Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      settings: form,
      clients,
      projects,
      tasks,
      quotations,
      invoices,
      payments,
      expenses,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codehustlers-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Workspace JSON backup downloaded');
  };

  return (
    <div>
      <PageHeader
        title="Settings & Customization"
        subtitle="Configure CODEHUSTLERS branding, currency, Asia/Dhaka timezone, reference prefixes, and backups"
        actions={
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            {theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <h2 className="text-sm font-semibold border-b border-slate-100 dark:border-slate-800 pb-3">
            Company Branding &amp; Localization
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Company Name</label>
              <input
                type="text"
                disabled={!isCeo}
                value={form.companyName}
                onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Logo URL</label>
              <input
                type="text"
                disabled={!isCeo}
                value={form.logoUrl || ''}
                onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input
                type="email"
                disabled={!isCeo}
                value={form.email || ''}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input
                type="text"
                disabled={!isCeo}
                value={form.phone || ''}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Website</label>
              <input
                type="text"
                disabled={!isCeo}
                value={form.website || ''}
                onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Default Currency</label>
              <select
                disabled={!isCeo}
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
              >
                <option value="BDT">BDT (৳)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Default Timezone</label>
              <select
                disabled={!isCeo}
                value={form.timezone}
                onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
              >
                <option value="Asia/Dhaka">Asia/Dhaka (UTC+6)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
                <option value="Asia/Singapore">Asia/Singapore</option>
              </select>
            </div>
            <div className="flex items-center gap-2 pt-5">
              <input
                id="soundToggle"
                type="checkbox"
                disabled={!isCeo}
                checked={form.reminderSound !== false}
                onChange={(e) => setForm((f) => ({ ...f, reminderSound: e.target.checked }))}
              />
              <label htmlFor="soundToggle" className="text-xs font-medium">Enable Reminder Sound Chime</label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Office Address</label>
            <input
              type="text"
              disabled={!isCeo}
              value={form.address || ''}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-semibold mb-3">Reference Number Prefix (e.g. CH → CH-PROJ-2026-0001)</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(['PROJ', 'QUO', 'INV', 'TASK', 'PAY', 'CLI', 'EXP', 'EMP'] as EntityTypeCode[]).map((code) => (
                <div key={code}>
                  <label className="block text-[11px] font-mono text-slate-500 mb-1">{code}</label>
                  <input
                    type="text"
                    disabled={!isCeo}
                    maxLength={8}
                    value={form.prefixes?.[code] || 'CH'}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        prefixes: { ...(f.prefixes || {}), [code]: e.target.value } as Record<EntityTypeCode, string>,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Default Invoice Footer / Payment Instructions</label>
            <textarea
              rows={2}
              disabled={!isCeo}
              value={form.invoiceFooter || ''}
              onChange={(e) => setForm((f) => ({ ...f, invoiceFooter: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Default Quotation Terms &amp; Conditions</label>
            <textarea
              rows={2}
              disabled={!isCeo}
              value={form.quotationFooter || ''}
              onChange={(e) => setForm((f) => ({ ...f, quotationFooter: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
            />
          </div>

          {isCeo ? (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 rounded-lg"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Organization Settings'}
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Only Super Admin / CEO can modify organization-wide branding and reference settings.</p>
          )}
        </form>

        {/* Backup & Demo Controls */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold">Data Backup &amp; Export</h2>
            <p className="text-xs text-slate-500">
              Download a full JSON snapshot of your accessible workspace records for offline archiving.
            </p>
            <button
              type="button"
              onClick={handleExportBackup}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] rounded-lg"
            >
              <Download className="w-4 h-4" /> Download Full JSON Backup
            </button>
          </div>

          {isCeo && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h2 className="text-sm font-semibold">Sample Agency Dataset</h2>
              <p className="text-xs text-slate-500">
                Populate or remove clearly-tagged sample records (clients, projects, tasks, quotes, invoices, expenses) for evaluation.
              </p>
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={async () => {
                    if (!profile) return;
                    setDemoBusy(true);
                    try {
                      await loadDemoDataset(profile);
                      showToast('Sample agency dataset loaded');
                    } finally {
                      setDemoBusy(false);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg"
                >
                  <Database className="w-4 h-4 text-orange-600" />
                  {demoBusy ? 'Working...' : 'Load Sample Agency Data'}
                </button>
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={() =>
                    requestConfirm({
                      title: 'Remove Sample Records',
                      message: 'Delete all sample records tagged isDemo=true? Real production records remain untouched.',
                      confirmLabel: 'Remove Sample Data',
                      danger: true,
                      onConfirm: async () => {
                        await clearDemoDataset();
                        showToast('Sample records cleared');
                      },
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/40 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear Sample Data
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
