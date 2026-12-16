import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { exportToCsv, formatTimestamp } from '../../lib/utils.ts';
import { PageHeader, RefBadge } from '../ui/CommonUI.tsx';

export const ActivityLogsView: React.FC = () => {
  const { activityLogs, settings } = useApp();
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activityLogs.filter((l) => {
      if (entityFilter && l.entityType !== entityFilter) return false;
      if (!q) return true;
      return `${l.actorName} ${l.action} ${l.entityType} ${l.entityReference || ''} ${l.summary}`
        .toLowerCase()
        .includes(q);
    });
  }, [activityLogs, search, entityFilter]);

  return (
    <div>
      <PageHeader
        title="Activity Log & Audit History"
        subtitle="Immutable chronological ledger of record creations, edits, status changes, and financial transactions"
        actions={
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'codehustlers-audit-log.csv',
                ['Timestamp', 'Actor', 'Role', 'Action', 'Entity', 'Reference', 'Summary', 'Previous', 'New'],
                filtered.map((l) => [
                  formatTimestamp(l.createdAt, settings.timezone),
                  l.actorName,
                  l.actorRole,
                  l.action,
                  l.entityType,
                  l.entityReference,
                  l.summary,
                  l.previousValue,
                  l.newValue,
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> Export Audit CSV
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, reference, action, summary..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>
        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Entities</option>
          {['Client', 'Project', 'Task', 'Quotation', 'Invoice', 'Payment', 'Expense', 'Reminder', 'Employee', 'CompanySettings'].map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Timestamp</th>
                <th className="py-3 px-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Action</th>
                <th className="py-3 px-4 font-medium">Reference</th>
                <th className="py-3 px-4 font-medium">Summary &amp; Value Changes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatTimestamp(l.createdAt, settings.timezone)}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-medium">{l.actorName}</div>
                    <div className="text-slate-400 font-mono">{l.actorRole || 'STAFF'}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono">{l.action}</td>
                  <td className="py-3 px-4">
                    {l.entityReference ? <RefBadge value={l.entityReference} /> : <span className="text-xs text-slate-400">{l.entityType}</span>}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div>{l.summary}</div>
                    {(l.previousValue || l.newValue) && (
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        {l.previousValue ? `From: ${l.previousValue}` : ''}{l.previousValue && l.newValue ? ' → ' : ''}{l.newValue ? `To: ${l.newValue}` : ''}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    No activity logs recorded yet.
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
