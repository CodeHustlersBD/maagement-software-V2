import React, { useEffect, useMemo, useState } from 'react';
import { AlarmClock, BellRing, Check, Clock, Plus, Trash2, Volume2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  createReminder,
  deleteReminder,
  markNotificationRead,
  updateReminder,
} from '../../lib/dataService.ts';
import { getNowTimeInTimezone, getTodayInTimezone, playAlarmChime } from '../../lib/utils.ts';
import type { PriorityLevel, ReminderRecord, ReminderRepeat } from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader, StatusLabel } from '../ui/CommonUI.tsx';

export const RemindersView: React.FC<{ openCreateSignal?: number }> = ({ openCreateSignal }) => {
  const {
    profile,
    projects,
    clients,
    tasks,
    teamMembers,
    reminders,
    notifications,
    settings,
    showToast,
  } = useApp();

  const tz = settings.timezone || 'Asia/Dhaka';
  const today = getTodayInTimezone(tz);
  const [tab, setTab] = useState<'upcoming' | 'overdue' | 'completed' | 'notifications'>('upcoming');
  const [modalOpen, setModalOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<ReminderRecord | null>(null);
  const [reschedDate, setReschedDate] = useState(today);
  const [reschedTime, setReschedTime] = useState('10:00');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    reminderType: 'Project deadline',
    projectId: '',
    clientId: '',
    taskId: '',
    date: today,
    time: getNowTimeInTimezone(tz),
    timezone: tz,
    priority: 'High' as PriorityLevel,
    assignedTo: profile?.uid || '',
    repeatOption: 'One time' as ReminderRepeat,
    customIntervalDays: 7,
    notificationMethod: 'All' as 'In-app' | 'Browser' | 'Sound + Browser' | 'All',
  });

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      setModalOpen(true);
    }
  }, [openCreateSignal]);

  const requestBrowserPermission = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser notifications are not supported in this browser.', 'info');
      return;
    }
    const perm = await Notification.requestPermission();
    showToast(`Browser notification permission: ${perm}`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.title.trim()) return;
    setSaving(true);
    try {
      const targetUser = teamMembers.find((m) => m.uid === form.assignedTo);
      await createReminder(profile, {
        ...form,
        assignedTo: form.assignedTo || profile.uid,
        assignedToName: targetUser?.fullName || profile.fullName,
        status: 'Pending',
      });
      showToast('Reminder scheduled');
      setModalOpen(false);
      setForm((f) => ({ ...f, title: '', description: '' }));
    } catch {
      showToast('Failed to schedule reminder.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (r: ReminderRecord) => {
    await updateReminder(r.id, { status: 'Completed' });
    // If recurring, schedule next occurrence
    if (r.repeatOption !== 'One time' && profile) {
      const base = new Date(`${r.date}T12:00:00Z`);
      if (r.repeatOption === 'Daily') base.setUTCDate(base.getUTCDate() + 1);
      else if (r.repeatOption === 'Weekly') base.setUTCDate(base.getUTCDate() + 7);
      else if (r.repeatOption === 'Monthly') base.setUTCMonth(base.getUTCMonth() + 1);
      else if (r.repeatOption === 'Yearly') base.setUTCFullYear(base.getUTCFullYear() + 1);
      else if (r.repeatOption === 'Custom interval') base.setUTCDate(base.getUTCDate() + (r.customIntervalDays || 7));
      const nextDate = base.toISOString().slice(0, 10);
      await createReminder(profile, {
        title: r.title,
        description: r.description,
        reminderType: r.reminderType,
        projectId: r.projectId,
        clientId: r.clientId,
        taskId: r.taskId,
        date: nextDate,
        time: r.time,
        timezone: r.timezone || tz,
        priority: r.priority,
        assignedTo: r.assignedTo,
        assignedToName: r.assignedToName,
        repeatOption: r.repeatOption,
        customIntervalDays: r.customIntervalDays,
        notificationMethod: r.notificationMethod || 'All',
        status: 'Pending',
      });
    }
    showToast('Reminder completed');
  };

  const handleSnooze = async (r: ReminderRecord, mins: number) => {
    await updateReminder(r.id, {
      status: 'Snoozed',
      snoozeUntil: new Date(Date.now() + mins * 60000).toISOString(),
    });
    showToast(`Snoozed for ${mins} minutes`, 'info');
  };

  const upcoming = useMemo(
    () => reminders.filter((r) => r.status === 'Pending' || r.status === 'Snoozed'),
    [reminders]
  );
  const overdue = useMemo(
    () => reminders.filter((r) => r.status === 'Overdue' || (r.status === 'Pending' && r.date < today)),
    [reminders, today]
  );
  const completed = useMemo(
    () => reminders.filter((r) => r.status === 'Completed'),
    [reminders]
  );

  const visibleList = tab === 'upcoming' ? upcoming : tab === 'overdue' ? overdue : completed;

  return (
    <div>
      <PageHeader
        title="Reminders, Alarms & Notifications"
        subtitle={`Automated alerts synced to ${tz} with snooze, recurring intervals, and browser sound chimes`}
        actions={
          <>
            <button
              type="button"
              onClick={() => { playAlarmChime(); requestBrowserPermission(); }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <Volume2 className="w-3.5 h-3.5 text-orange-600" />
              Test Alarm &amp; Enable Alerts
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 rounded-lg"
            >
              <Plus className="w-4 h-4" /> New Reminder
            </button>
          </>
        }
      />

      {/* Tabs */}
      <div className="flex items-center gap-2 mb-6 flex-wrap">
        {[
          { id: 'upcoming', label: `Upcoming (${upcoming.length})` },
          { id: 'overdue', label: `Overdue (${overdue.length})` },
          { id: 'completed', label: `Completed (${completed.length})` },
          { id: 'notifications', label: `Notification History (${notifications.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors ${
              tab === t.id
                ? 'bg-[#0F2744] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'notifications' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No notifications recorded yet.</div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className={`text-sm font-medium ${n.read ? 'text-slate-500' : ''}`}>{n.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{n.message}</div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(n.id)}
                    className="px-2.5 py-1 text-xs font-medium text-orange-600 border border-orange-200 dark:border-orange-900 rounded"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      ) : visibleList.length === 0 ? (
        <EmptyState
          title="No reminders in this view"
          description="Schedule deadline alarms, domain/hosting renewals, client follow-ups, or payment collection alerts."
          actionLabel="Create Reminder"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {visibleList.map((r) => (
            <div
              key={r.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlarmClock className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-sm">{r.title}</div>
                  {r.description && <p className="text-xs text-slate-500 mt-0.5">{r.description}</p>}
                  <div className="text-xs font-mono text-slate-500 mt-1 flex items-center flex-wrap gap-2">
                    <span>{r.date} {r.time}</span>
                    <span>·</span>
                    <span>{r.reminderType || 'General'}</span>
                    <span>·</span>
                    <span>{r.repeatOption}</span>
                    <span>·</span>
                    <StatusLabel status={r.priority} />
                    <span>·</span>
                    <StatusLabel status={r.status} />
                  </div>
                </div>
              </div>

              <div className="flex items-center flex-wrap gap-1.5 shrink-0">
                {r.status !== 'Completed' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSnooze(r, 10)}
                      className="px-2.5 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 rounded-lg"
                    >
                      Snooze 10m
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSnooze(r, 30)}
                      className="px-2.5 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 rounded-lg"
                    >
                      30m
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleTarget(r);
                        setReschedDate(r.date);
                        setReschedTime(r.time);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 rounded-lg"
                    >
                      <Clock className="w-3 h-3" /> Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => handleComplete(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                    >
                      <Check className="w-3.5 h-3.5" /> Complete
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => deleteReminder(r.id)}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Reminder Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Scheduled Reminder">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Reminder Title *</label>
            <input
              required
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={form.reminderType}
                onChange={(e) => setForm((f) => ({ ...f, reminderType: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {[
                  'Project deadline',
                  'Task deadline',
                  'Client follow-up',
                  'Payment collection',
                  'Invoice due date',
                  'Domain renewal',
                  'Hosting renewal',
                  'Meeting',
                  'Contract renewal',
                  'Custom reminder',
                ].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as PriorityLevel }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date *</label>
              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Time ({tz}) *</label>
              <input
                required
                type="time"
                value={form.time}
                onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Repeat Option</label>
              <select
                value={form.repeatOption}
                onChange={(e) => setForm((f) => ({ ...f, repeatOption: e.target.value as ReminderRepeat }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {(['One time', 'Daily', 'Weekly', 'Monthly', 'Yearly', 'Custom interval'] as ReminderRepeat[]).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Assigned Person</label>
              <select
                value={form.assignedTo}
                onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {teamMembers.map((m) => <option key={m.uid} value={m.uid}>{m.fullName}</option>)}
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
              <label className="block text-xs font-medium mb-1">Related Client</label>
              <select
                value={form.clientId}
                onChange={(e) => setForm((f) => ({ ...f, clientId: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">None</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Related Task</label>
            <select
              value={form.taskId}
              onChange={(e) => setForm((f) => ({ ...f, taskId: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="">None</option>
              {tasks.map((t) => <option key={t.id} value={t.id}>{t.referenceNumber} · {t.title}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-orange-600 rounded-lg inline-flex items-center gap-1.5">
              <BellRing className="w-4 h-4" />
              {saving ? 'Scheduling...' : 'Schedule Alarm'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Reminder"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">New Date</label>
            <input
              type="date"
              value={reschedDate}
              onChange={(e) => setReschedDate(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">New Time</label>
            <input
              type="time"
              value={reschedTime}
              onChange={(e) => setReschedTime(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRescheduleTarget(null)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
            <button
              type="button"
              onClick={async () => {
                if (!rescheduleTarget) return;
                await updateReminder(rescheduleTarget.id, { date: reschedDate, time: reschedTime, status: 'Pending', snoozeUntil: '' });
                setRescheduleTarget(null);
                showToast('Reminder rescheduled');
              }}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2744] rounded-lg"
            >
              Save Schedule
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
