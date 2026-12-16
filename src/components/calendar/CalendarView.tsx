import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { createCalendarEvent, deleteCalendarEvent } from '../../lib/dataService.ts';
import { getTodayInTimezone } from '../../lib/utils.ts';
import { Modal, PageHeader } from '../ui/CommonUI.tsx';

type CalView = 'monthly' | 'weekly' | 'daily' | 'agenda';

interface UnifiedEvent {
  id: string;
  date: string;
  time?: string;
  title: string;
  kind: 'Project Deadline' | 'Task Deadline' | 'Reminder' | 'Invoice Due' | 'Meeting / Event';
  deletableEventId?: string;
}

export const CalendarView: React.FC = () => {
  const {
    profile,
    projects,
    tasks,
    reminders,
    invoices,
    calendarEvents,
    clients,
    canAccessFinance,
    settings,
    showToast,
  } = useApp();

  const today = getTodayInTimezone(settings.timezone);
  const [calView, setCalView] = useState<CalView>('monthly');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(today);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    eventType: 'Meeting',
    date: today,
    startTime: '10:00',
    endTime: '11:00',
    projectId: '',
    clientId: '',
  });

  const allEvents = useMemo<UnifiedEvent[]>(() => {
    const items: UnifiedEvent[] = [];
    projects.forEach((p) => {
      if (p.expectedDeliveryDate) {
        items.push({ id: `p_${p.id}`, date: p.expectedDeliveryDate, title: `${p.referenceNumber}: ${p.title}`, kind: 'Project Deadline' });
      }
    });
    tasks.forEach((t) => {
      if (t.dueDate && t.status !== 'Completed') {
        items.push({ id: `t_${t.id}`, date: t.dueDate, title: `${t.referenceNumber}: ${t.title}`, kind: 'Task Deadline' });
      }
    });
    reminders.forEach((r) => {
      if (r.status !== 'Completed') {
        items.push({ id: `r_${r.id}`, date: r.date, time: r.time, title: r.title, kind: 'Reminder' });
      }
    });
    if (canAccessFinance) {
      invoices.forEach((inv) => {
        if (inv.status !== 'Paid') {
          items.push({ id: `i_${inv.id}`, date: inv.dueDate, title: `Invoice Due ${inv.referenceNumber} (${inv.clientName || ''})`, kind: 'Invoice Due' });
        }
      });
    }
    calendarEvents.forEach((ev) => {
      items.push({
        id: `ev_${ev.id}`,
        date: ev.date,
        time: ev.startTime,
        title: `${ev.eventType}: ${ev.title}`,
        kind: 'Meeting / Event',
        deletableEventId: ev.id,
      });
    });
    return items.sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`));
  }, [projects, tasks, reminders, invoices, calendarEvents, canAccessFinance]);

  const monthMatrix = useMemo(() => {
    const y = cursorDate.getFullYear();
    const m = cursorDate.getMonth();
    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const base = new Date(selectedDay);
    const dayIdx = base.getDay();
    const start = new Date(base);
    start.setDate(base.getDate() - dayIdx);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, [selectedDay]);

  const openCreateOnDate = (dateStr: string) => {
    setForm((f) => ({ ...f, date: dateStr }));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.title.trim()) return;
    setSaving(true);
    try {
      await createCalendarEvent(profile, form);
      showToast('Calendar event scheduled');
      setModalOpen(false);
      setForm((f) => ({ ...f, title: '', description: '' }));
    } catch {
      showToast('Failed to save calendar event.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const kindColor = (kind: UnifiedEvent['kind']) => {
    if (kind === 'Project Deadline') return 'bg-[#0F2744] text-white';
    if (kind === 'Invoice Due') return 'bg-rose-600 text-white';
    if (kind === 'Reminder') return 'bg-amber-500 text-white';
    if (kind === 'Task Deadline') return 'bg-sky-600 text-white';
    return 'bg-orange-600 text-white';
  };

  return (
    <div>
      <PageHeader
        title="Calendar & Scheduling"
        subtitle={`Unified view of project deadlines, tasks, meetings, reminders, and invoice collections (${settings.timezone})`}
        actions={
          <>
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
              {(['monthly', 'weekly', 'daily', 'agenda'] as CalView[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setCalView(v)}
                  className={`px-3 py-1.5 font-medium rounded-md capitalize ${
                    calView === v
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openCreateOnDate(selectedDay)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              New Event
            </button>
          </>
        }
      />

      {/* Calendar Navigation */}
      <div className="flex items-center justify-between mb-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
        <button
          type="button"
          onClick={() => setCursorDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-sm font-semibold">
          {cursorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </div>
        <button
          type="button"
          onClick={() => setCursorDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {calView === 'monthly' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 text-center py-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {monthMatrix.map((dateStr, idx) => {
              if (!dateStr) {
                return <div key={`empty_${idx}`} className="min-h-[104px] bg-slate-50/50 dark:bg-slate-950/30" />;
              }
              const dayEvents = allEvents.filter((e) => e.date === dateStr);
              const isToday = dateStr === today;
              return (
                <div
                  key={dateStr}
                  onClick={() => { setSelectedDay(dateStr); openCreateOnDate(dateStr); }}
                  className="min-h-[104px] p-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isToday ? 'px-1.5 py-0.5 rounded bg-orange-600 text-white font-bold' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {Number(dateStr.slice(8))}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <div
                        key={ev.id}
                        className={`text-[10px] px-1.5 py-0.5 rounded truncate ${kindColor(ev.kind)}`}
                        title={ev.title}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <div className="text-[10px] text-slate-500 font-mono">+{dayEvents.length - 3} more</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {calView === 'weekly' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((d) => {
            const evs = allEvents.filter((e) => e.date === d);
            return (
              <div key={d} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-mono font-semibold">{d}</span>
                  <button type="button" onClick={() => openCreateOnDate(d)} className="text-orange-600 text-xs">+</button>
                </div>
                <div className="space-y-1.5">
                  {evs.map((ev) => (
                    <div key={ev.id} className={`text-[11px] p-1.5 rounded ${kindColor(ev.kind)}`}>
                      {ev.time ? `${ev.time} · ` : ''}{ev.title}
                    </div>
                  ))}
                  {evs.length === 0 && <div className="text-[11px] text-slate-400">Clear</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {calView === 'daily' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <input
              type="date"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="px-3 py-1.5 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <button
              type="button"
              onClick={() => openCreateOnDate(selectedDay)}
              className="text-xs font-semibold text-orange-600 hover:underline"
            >
              + Add event for {selectedDay}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {allEvents.filter((e) => e.date === selectedDay).map((ev) => (
              <div key={ev.id} className="py-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">{ev.title}</div>
                  <div className="text-xs text-slate-500 font-mono">{ev.kind} {ev.time ? `· ${ev.time}` : ''}</div>
                </div>
                {ev.deletableEventId && (
                  <button
                    type="button"
                    onClick={() => deleteCalendarEvent(ev.deletableEventId!)}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {allEvents.filter((e) => e.date === selectedDay).length === 0 && (
              <p className="text-sm text-slate-500 py-8 text-center">No events scheduled on {selectedDay}.</p>
            )}
          </div>
        </div>
      )}

      {calView === 'agenda' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {allEvents.map((ev) => (
            <div key={ev.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">{ev.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{ev.kind}</div>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                {ev.date} {ev.time || ''}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Calendar Event">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Event Title *</label>
            <input
              required
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Type</label>
              <select
                value={form.eventType}
                onChange={(e) => setForm((f) => ({ ...f, eventType: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="Meeting">Client Meeting</option>
                <option value="Payment Collection">Payment Collection</option>
                <option value="Sprint Review">Sprint Review</option>
                <option value="Team Standup">Team Standup</option>
                <option value="Renewal">Domain / Hosting Renewal</option>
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
              <label className="block text-xs font-medium mb-1">Start Time</label>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End Time</label>
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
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
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] rounded-lg">
              {saving ? 'Saving...' : 'Schedule Event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
