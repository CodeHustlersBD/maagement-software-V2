import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckSquare, Edit2, Plus, Search, Send, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  createTask,
  deleteTask,
  sendTeamMessage,
  updateTask,
} from '../../lib/dataService.ts';
import { formatTimestamp, getTodayInTimezone } from '../../lib/utils.ts';
import {
  TASK_STATUSES,
  type PriorityLevel,
  type SubtaskItem,
  type TaskRecord,
  type TaskStatus,
} from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader, RefBadge, StatusLabel } from '../ui/CommonUI.tsx';

export const TasksView: React.FC<{ openCreateSignal?: number }> = ({ openCreateSignal }) => {
  const {
    profile,
    projects,
    tasks,
    teamMembers,
    teamMessages,
    settings,
    selectedRecordId,
    setSelectedRecordId,
    isManagerOrCeo,
    showToast,
    requestConfirm,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaskRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');

  const today = getTodayInTimezone(settings.timezone);

  const [form, setForm] = useState({
    title: '',
    description: '',
    projectId: '',
    department: 'Engineering',
    assigneeIds: [] as string[],
    startDate: today,
    dueDate: today,
    priority: 'Medium' as PriorityLevel,
    status: 'Assigned' as TaskStatus,
    estimatedHours: 4,
    actualHours: 0,
    completionPercent: 0,
    dependencyTaskId: '',
  });

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      openNewModal();
    }
  }, [openCreateSignal]);

  const openNewModal = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      projectId: projects[0]?.id || '',
      department: 'Engineering',
      assigneeIds: profile ? [profile.uid] : [],
      startDate: today,
      dueDate: today,
      priority: 'Medium',
      status: 'Assigned',
      estimatedHours: 4,
      actualHours: 0,
      completionPercent: 0,
      dependencyTaskId: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (t: TaskRecord) => {
    setEditing(t);
    setForm({
      title: t.title,
      description: t.description || '',
      projectId: t.projectId,
      department: t.department || 'Engineering',
      assigneeIds: t.assigneeIds || [],
      startDate: t.startDate || today,
      dueDate: t.dueDate || today,
      priority: t.priority,
      status: t.status,
      estimatedHours: Number(t.estimatedHours || 0),
      actualHours: Number(t.actualHours || 0),
      completionPercent: Number(t.completionPercent || 0),
      dependencyTaskId: t.dependencyTaskId || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!form.title.trim() || !form.projectId) {
      showToast('Task title and related project are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const proj = projects.find((p) => p.id === form.projectId);
      const payload = {
        ...form,
        projectTitle: proj?.title || '',
        assigneeIds: form.assigneeIds.length ? form.assigneeIds : [profile.uid],
      };
      if (editing) {
        await updateTask(profile, editing.id, payload, editing);
        showToast(`Updated ${form.title}`);
      } else {
        const newId = await createTask(profile, payload, settings.prefixes?.TASK);
        showToast(`Created task ${form.title}`);
        setSelectedRecordId(newId);
      }
      setModalOpen(false);
    } catch {
      showToast('Failed to save task.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (assigneeFilter && !t.assigneeIds.includes(assigneeFilter)) return false;
      if (!q) return true;
      return `${t.referenceNumber} ${t.title} ${t.projectTitle || ''} ${t.department || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [tasks, search, statusFilter, assigneeFilter]);

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === selectedRecordId) || null,
    [tasks, selectedRecordId]
  );

  if (activeTask) {
    const taskComments = teamMessages.filter((m) => m.channelType === 'task' && m.channelId === activeTask.id);
    const assignees = teamMembers.filter((m) => activeTask.assigneeIds.includes(m.uid));
    const depTask = tasks.find((t) => t.id === activeTask.dependencyTaskId);

    const handleAddSubtask = async () => {
      if (!profile || !newSubtaskTitle.trim()) return;
      const item: SubtaskItem = { id: `sub_${Date.now()}`, title: newSubtaskTitle.trim(), done: false };
      const next = [...(activeTask.subtasks || []), item];
      await updateTask(profile, activeTask.id, { subtasks: next }, activeTask);
      setNewSubtaskTitle('');
    };

    const toggleSubtask = async (id: string) => {
      if (!profile) return;
      const next = (activeTask.subtasks || []).map((s) => (s.id === id ? { ...s, done: !s.done } : s));
      const doneCount = next.filter((s) => s.done).length;
      const pct = next.length ? Math.round((doneCount / next.length) * 100) : activeTask.completionPercent;
      await updateTask(profile, activeTask.id, { subtasks: next, completionPercent: pct }, activeTask);
    };

    const handleComment = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!profile || !commentBody.trim()) return;
      await sendTeamMessage(profile, {
        channelType: 'task',
        channelId: activeTask.id,
        body: commentBody.trim(),
      });
      setCommentBody('');
    };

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
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-semibold">{activeTask.title}</h1>
                <RefBadge value={activeTask.referenceNumber} />
              </div>
              <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                <span>{activeTask.projectTitle}</span>
                <span>·</span>
                <span>{activeTask.department || 'General'}</span>
                <span>·</span>
                <StatusLabel status={activeTask.priority} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isManagerOrCeo && (
              <>
                <button
                  type="button"
                  onClick={() => openEditModal(activeTask)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Edit / Reassign
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm({
                      title: 'Delete Task',
                      message: `Delete task ${activeTask.title} (${activeTask.referenceNumber})?`,
                      confirmLabel: 'Delete',
                      danger: true,
                      onConfirm: async () => {
                        if (!profile) return;
                        await deleteTask(profile, activeTask);
                        setSelectedRecordId(null);
                        showToast('Task deleted');
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/50 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Status, Progress, Hours */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Task Status</label>
                <select
                  value={activeTask.status}
                  onChange={(e) => {
                    if (!profile) return;
                    updateTask(profile, activeTask.id, { status: e.target.value as TaskStatus }, activeTask);
                    showToast(`Task moved to ${e.target.value}`);
                  }}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>Completion</span>
                  <span className="font-mono tabular-nums">{activeTask.completionPercent ?? 0}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activeTask.completionPercent ?? 0}
                  onChange={(e) => {
                    if (!profile) return;
                    updateTask(profile, activeTask.id, { completionPercent: Number(e.target.value) }, activeTask);
                  }}
                  className="w-full accent-orange-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-500 mb-1">Estimated Hours</label>
                  <div className="font-mono font-semibold text-sm">{activeTask.estimatedHours ?? 0}h</div>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Actual Hours</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={activeTask.actualHours ?? 0}
                    onChange={(e) => {
                      if (!profile) return;
                      updateTask(profile, activeTask.id, { actualHours: Number(e.target.value) }, activeTask);
                    }}
                    className="w-full px-2.5 py-1 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1.5">
                <div><span className="text-slate-500">Assigned By:</span> {activeTask.assignedByName || '—'}</div>
                <div><span className="text-slate-500">Start Date:</span> <span className="font-mono">{activeTask.startDate || '—'}</span></div>
                <div><span className="text-slate-500">Due Date:</span> <span className="font-mono">{activeTask.dueDate || '—'}</span></div>
                {depTask && (
                  <div><span className="text-slate-500">Depends On:</span> <span className="font-mono">{depTask.referenceNumber}</span> ({depTask.status})</div>
                )}
                {activeTask.completedByName && (
                  <div className="text-emerald-700 dark:text-emerald-400">
                    Completed by {activeTask.completedByName} on {formatTimestamp(activeTask.completedAt, settings.timezone)}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="font-semibold mb-1.5">Assignees</div>
                <div className="flex flex-wrap gap-1.5">
                  {assignees.map((a) => (
                    <span key={a.uid} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs">
                      {a.fullName}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Description, Subtasks, Comments */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold mb-2">Task Description</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                {activeTask.description || 'No description added.'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold mb-3">Subtasks</h2>
              <div className="space-y-2 mb-3">
                {(activeTask.subtasks || []).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSubtask(s.id)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-left text-xs"
                  >
                    <CheckSquare className={`w-4 h-4 ${s.done ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span className={s.done ? 'line-through text-slate-500' : ''}>{s.title}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  placeholder="Add subtask..."
                  className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddSubtask}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-lg"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold mb-3">Internal Task Comments</h2>
              <div className="space-y-3 max-h-64 overflow-y-auto mb-3">
                {taskComments.map((c) => (
                  <div key={c.id} className="text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
                    <div className="font-semibold">
                      {c.senderName}{' '}
                      <span className="font-mono font-normal text-slate-400">{formatTimestamp(c.createdAt, settings.timezone)}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{c.body}</p>
                  </div>
                ))}
                {taskComments.length === 0 && <p className="text-xs text-slate-500">No comments yet.</p>}
              </div>
              <form onSubmit={handleComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Add internal comment..."
                  className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button type="submit" className="px-3 py-2 bg-orange-600 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1">
                  <Send className="w-3.5 h-3.5" /> Post
                </button>
              </form>
            </div>
          </div>
        </div>

        <TaskFormModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          form={form}
          setForm={setForm}
          onSubmit={handleSave}
          saving={saving}
          editing={Boolean(editing)}
          projects={projects}
          teamMembers={teamMembers}
          tasks={tasks}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Task Assignment & Tracking"
        subtitle="Manage multi-employee assignments, subtasks, dependencies, hours, and completion audits"
        actions={
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            New Task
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
            placeholder="Search CH-TASK, title, project, department..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Statuses</option>
          {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Assignees</option>
          {teamMembers.map((m) => <option key={m.uid} value={m.uid}>{m.fullName}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No tasks found"
          description="Assign tasks to team members, track hours, and monitor overdue deliverables."
          actionLabel="Create Task"
          onAction={openNewModal}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Reference</th>
                  <th className="py-3 px-4 font-medium">Task</th>
                  <th className="py-3 px-4 font-medium">Project</th>
                  <th className="py-3 px-4 font-medium">Assignees</th>
                  <th className="py-3 px-4 font-medium">Due Date</th>
                  <th className="py-3 px-4 font-medium">Hours</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((t) => {
                  const isOverdue = Boolean(t.dueDate && t.dueDate < today && t.status !== 'Completed' && t.status !== 'Cancelled');
                  const names = teamMembers.filter((m) => t.assigneeIds.includes(m.uid)).map((m) => m.fullName).join(', ');
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedRecordId(t.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-3 px-4"><RefBadge value={t.referenceNumber} /></td>
                      <td className="py-3 px-4 font-medium">{t.title}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">{t.projectTitle || '—'}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-[180px] truncate">{names || 'Unassigned'}</td>
                      <td className={`py-3 px-4 text-xs font-mono tabular-nums ${isOverdue ? 'text-rose-600 font-semibold' : ''}`}>
                        {t.dueDate || '—'}{isOverdue ? ' (Overdue)' : ''}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums">{t.actualHours ?? 0} / {t.estimatedHours ?? 0}h</td>
                      <td className="py-3 px-4"><StatusLabel status={t.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <TaskFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        form={form}
        setForm={setForm}
        onSubmit={handleSave}
        saving={saving}
        editing={Boolean(editing)}
        projects={projects}
        teamMembers={teamMembers}
        tasks={tasks}
      />
    </div>
  );
};

interface TaskFormState {
  title: string;
  description: string;
  projectId: string;
  department: string;
  assigneeIds: string[];
  startDate: string;
  dueDate: string;
  priority: PriorityLevel;
  status: TaskStatus;
  estimatedHours: number;
  actualHours: number;
  completionPercent: number;
  dependencyTaskId: string;
}

const TaskFormModal: React.FC<{
  open: boolean;
  onClose: () => void;
  form: TaskFormState;
  setForm: React.Dispatch<React.SetStateAction<TaskFormState>>;
  onSubmit: (e: React.FormEvent) => void;
  saving: boolean;
  editing: boolean;
  projects: { id: string; title: string }[];
  teamMembers: { uid: string; fullName: string }[];
  tasks: TaskRecord[];
}> = ({ open, onClose, form, setForm, onSubmit, saving, editing, projects, teamMembers, tasks }) => (
  <Modal
    open={open}
    onClose={onClose}
    title={editing ? 'Edit Task' : 'Assign New Task'}
    subtitle="Unique CH-TASK reference number is generated automatically on save"
  >
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium mb-1">Task Title *</label>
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
          <label className="block text-xs font-medium mb-1">Related Project *</label>
          <select
            required
            value={form.projectId}
            onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">Select project...</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Department</label>
          <select
            value={form.department}
            onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            {['Engineering', 'Design', 'Marketing', 'SEO', 'Operations', 'Finance'].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Start Date</label>
          <input
            type="date"
            value={form.startDate}
            onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Due Date</label>
          <input
            type="date"
            value={form.dueDate}
            onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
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
          <label className="block text-xs font-medium mb-1">Status</label>
          <select
            value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as TaskStatus }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Estimated Hours</label>
          <input
            type="number"
            min={0}
            step={0.5}
            value={form.estimatedHours}
            onChange={(e) => setForm((f) => ({ ...f, estimatedHours: Number(e.target.value) }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Dependency Task</label>
          <select
            value={form.dependencyTaskId}
            onChange={(e) => setForm((f) => ({ ...f, dependencyTaskId: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">None</option>
            {tasks.map((t) => <option key={t.id} value={t.id}>{t.referenceNumber} · {t.title}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1.5">Assign Employees</label>
        <div className="flex flex-wrap gap-2">
          {teamMembers.map((m) => {
            const checked = form.assigneeIds.includes(m.uid);
            return (
              <button
                key={m.uid}
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    assigneeIds: checked
                      ? f.assigneeIds.filter((id) => id !== m.uid)
                      : [...f.assigneeIds, m.uid],
                  }))
                }
                className={`px-3 py-1 text-xs rounded-lg border transition-colors ${
                  checked
                    ? 'bg-[#0F2744] text-white border-[#0F2744]'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                {m.fullName}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">Description</label>
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium bg-slate-100 dark:bg-slate-800 rounded-lg">
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg disabled:opacity-60"
        >
          {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Task'}
        </button>
      </div>
    </form>
  </Modal>
);
