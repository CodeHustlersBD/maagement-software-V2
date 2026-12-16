import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Edit2, Plus, Search, Send, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  createProject,
  deleteProject,
  sendTeamMessage,
  updateProject,
} from '../../lib/dataService.ts';
import { formatCurrency, formatTimestamp, getTodayInTimezone } from '../../lib/utils.ts';
import {
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  type PriorityLevel,
  type ProjectMilestone,
  type ProjectRecord,
} from '../../types/erp.ts';
import { EmptyState, Modal, PageHeader, RefBadge, StatusLabel } from '../ui/CommonUI.tsx';

type ViewMode = 'table' | 'kanban' | 'calendar' | 'timeline';

export const ProjectsView: React.FC<{ openCreateSignal?: number }> = ({ openCreateSignal }) => {
  const {
    profile,
    clients,
    projects,
    tasks,
    payments,
    expenses,
    documents,
    teamMembers,
    teamMessages,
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

  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState('');

  const [form, setForm] = useState({
    title: '',
    clientId: '',
    category: 'Website Development',
    description: '',
    requirements: '',
    startDate: getTodayInTimezone(),
    expectedDeliveryDate: '',
    actualCompletionDate: '',
    budget: 0,
    agreedPrice: 0,
    advancePayment: 0,
    priority: 'Medium' as PriorityLevel,
    managerId: '',
    memberIds: [] as string[],
    status: 'In Progress',
    progress: 0,
    notes: '',
  });

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0 && isManagerOrCeo) {
      openNewModal();
    }
  }, [openCreateSignal]);

  const openNewModal = () => {
    setEditing(null);
    setForm({
      title: '',
      clientId: clients[0]?.id || '',
      category: 'Website Development',
      description: '',
      requirements: '',
      startDate: getTodayInTimezone(settings.timezone),
      expectedDeliveryDate: '',
      actualCompletionDate: '',
      budget: 0,
      agreedPrice: 0,
      advancePayment: 0,
      priority: 'Medium',
      managerId: profile?.uid || '',
      memberIds: profile ? [profile.uid] : [],
      status: 'In Progress',
      progress: 0,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (p: ProjectRecord) => {
    setEditing(p);
    setForm({
      title: p.title,
      clientId: p.clientId,
      category: p.category,
      description: p.description || '',
      requirements: p.requirements || '',
      startDate: p.startDate || '',
      expectedDeliveryDate: p.expectedDeliveryDate || '',
      actualCompletionDate: p.actualCompletionDate || '',
      budget: Number(p.budget || 0),
      agreedPrice: Number(p.agreedPrice || 0),
      advancePayment: Number(p.advancePayment || 0),
      priority: p.priority,
      managerId: p.managerId,
      memberIds: p.memberIds || [],
      status: p.status,
      progress: Number(p.progress || 0),
      notes: p.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!form.title.trim() || !form.clientId) {
      showToast('Project title and client are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const clientObj = clients.find((c) => c.id === form.clientId);
      const mgrObj = teamMembers.find((m) => m.uid === form.managerId);
      const payload = {
        ...form,
        clientName: clientObj?.companyName || '',
        managerName: mgrObj?.fullName || profile.fullName,
        remainingPayment: Math.max(0, Number(form.agreedPrice || 0) - Number(form.advancePayment || 0)),
      };
      if (editing) {
        await updateProject(profile, editing.id, payload, editing);
        showToast(`Updated ${form.title}`);
      } else {
        const newId = await createProject(profile, payload, settings.prefixes?.PROJ);
        showToast(`Created project ${form.title}`);
        setSelectedRecordId(newId);
      }
      setModalOpen(false);
    } catch {
      showToast('Failed to save project.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false;
      if (categoryFilter && p.category !== categoryFilter) return false;
      if (!q) return true;
      return `${p.referenceNumber} ${p.title} ${p.clientName || ''} ${p.category}`.toLowerCase().includes(q);
    });
  }, [projects, search, statusFilter, categoryFilter]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedRecordId) || null,
    [projects, selectedRecordId]
  );

  // Project Detail View (14 Sections)
  if (activeProject) {
    const clientObj = clients.find((c) => c.id === activeProject.clientId);
    const projectTasks = tasks.filter((t) => t.projectId === activeProject.id);
    const projectMembers = teamMembers.filter((m) => activeProject.memberIds.includes(m.uid));
    const projectDocs = documents.filter((d) => d.entityType === 'Project' && d.entityId === activeProject.id);
    const projectPayments = payments.filter((p) => p.projectId === activeProject.id);
    const projectExpenses = expenses.filter((e) => e.projectId === activeProject.id);
    const projectMsgs = teamMessages.filter((m) => m.channelType === 'project' && m.channelId === activeProject.id);
    const projectLogs = activityLogs.filter((l) => l.entityId === activeProject.id);

    const totalCollected = projectPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalExp = projectExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const profit = totalCollected - totalExp;

    const handleAddMilestone = async () => {
      if (!profile || !newMilestoneTitle.trim()) return;
      const item: ProjectMilestone = {
        id: `ms_${Date.now()}`,
        title: newMilestoneTitle.trim(),
        dueDate: newMilestoneDate || getTodayInTimezone(),
        completed: false,
      };
      const next = [...(activeProject.milestones || []), item];
      await updateProject(profile, activeProject.id, { milestones: next }, activeProject);
      setNewMilestoneTitle('');
      setNewMilestoneDate('');
    };

    const toggleMilestone = async (msId: string) => {
      if (!profile) return;
      const next = (activeProject.milestones || []).map((m) =>
        m.id === msId ? { ...m, completed: !m.completed } : m
      );
      await updateProject(profile, activeProject.id, { milestones: next }, activeProject);
    };

    const handleSendProjectMsg = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!profile || !newComment.trim()) return;
      await sendTeamMessage(profile, {
        channelType: 'project',
        channelId: activeProject.id,
        body: newComment.trim(),
      });
      setNewComment('');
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
                <h1 className="text-xl font-semibold">{activeProject.title}</h1>
                <RefBadge value={activeProject.referenceNumber} />
              </div>
              <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                <span>{activeProject.category}</span>
                <span>·</span>
                <StatusLabel status={activeProject.status} />
                <span>·</span>
                <StatusLabel status={activeProject.priority} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isManagerOrCeo && (
              <button
                type="button"
                onClick={() => openEditModal(activeProject)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <Edit2 className="w-3.5 h-3.5" /> Edit Project
              </button>
            )}
            {isCeo && (
              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: 'Delete Project',
                    message: `Delete ${activeProject.title} (${activeProject.referenceNumber})?`,
                    confirmLabel: 'Delete',
                    danger: true,
                    onConfirm: async () => {
                      if (!profile) return;
                      await deleteProject(profile, activeProject);
                      setSelectedRecordId(null);
                      showToast('Project deleted');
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
          {/* Left Column: Overview, Client, Progress, Deadlines, Financial */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold">Project Progress</span>
                  <span className="font-mono tabular-nums">{activeProject.progress ?? 0}%</span>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F2744] dark:bg-orange-500"
                    style={{ width: `${activeProject.progress ?? 0}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activeProject.progress ?? 0}
                  onChange={(e) => {
                    if (!profile) return;
                    updateProject(profile, activeProject.id, { progress: Number(e.target.value) }, activeProject);
                  }}
                  className="w-full mt-2 accent-orange-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1.5">
                <div><span className="text-slate-500">Manager:</span> {activeProject.managerName || '—'}</div>
                <div><span className="text-slate-500">Start Date:</span> <span className="font-mono">{activeProject.startDate || '—'}</span></div>
                <div><span className="text-slate-500">Expected Delivery:</span> <span className="font-mono">{activeProject.expectedDeliveryDate || '—'}</span></div>
                <div><span className="text-slate-500">Actual Completion:</span> <span className="font-mono">{activeProject.actualCompletionDate || '—'}</span></div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="font-semibold mb-1">Overview &amp; Description</div>
                <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line">
                  {activeProject.description || 'No description provided.'}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="font-semibold mb-1">Client Requirements</div>
                <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line">
                  {activeProject.requirements || 'No explicit requirements documented.'}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="font-semibold mb-1">Internal Notes</div>
                <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line">
                  {activeProject.notes || 'None'}
                </p>
              </div>
            </div>

            {/* Client Info */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Client Information</h2>
                {clientObj && (
                  <button
                    type="button"
                    onClick={() => navigateToRecord('clients', clientObj.id)}
                    className="text-orange-600 hover:underline"
                  >
                    Open CRM
                  </button>
                )}
              </div>
              <div className="font-medium text-sm">{clientObj?.companyName || activeProject.clientName || '—'}</div>
              {clientObj && (
                <>
                  <div className="text-slate-500 font-mono">{clientObj.referenceNumber}</div>
                  <div>Contact: {clientObj.contactPerson}</div>
                  <div className="font-mono">{clientObj.phone || clientObj.whatsapp}</div>
                </>
              )}
            </div>

            {/* Financial Info (Hidden from EMPLOYEE) */}
            {canAccessFinance && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-xs space-y-2">
                <h2 className="text-sm font-semibold mb-2">Financial &amp; Profitability</h2>
                <div className="flex justify-between"><span>Budget:</span> <span className="font-mono tabular-nums">{formatCurrency(activeProject.budget, settings.currency)}</span></div>
                <div className="flex justify-between"><span>Agreed Price:</span> <span className="font-mono tabular-nums">{formatCurrency(activeProject.agreedPrice, settings.currency)}</span></div>
                <div className="flex justify-between"><span>Collected Payments:</span> <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formatCurrency(totalCollected, settings.currency)}</span></div>
                <div className="flex justify-between"><span>Project Expenses:</span> <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">{formatCurrency(totalExp, settings.currency)}</span></div>
                <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-semibold">
                  <span>Actual Project Profit:</span>
                  <span className={`font-mono tabular-nums ${profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                    {formatCurrency(profit, settings.currency)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right 2 Columns: Team, Tasks, Milestones, Files, Communication, Timeline */}
          <div className="lg:col-span-2 space-y-6">
            {/* Assigned Team */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold mb-3">Assigned Team Members ({projectMembers.length})</h2>
              <div className="flex flex-wrap gap-3">
                {projectMembers.map((m) => (
                  <div key={m.uid} className="flex items-center gap-2 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs">
                    <span className="font-medium">{m.fullName}</span>
                    <span className="text-slate-500">· {m.designation || m.role}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Tasks & Subtasks */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold">Tasks &amp; Deliverables ({projectTasks.length})</h2>
                <button
                  type="button"
                  onClick={() => navigateToRecord('tasks')}
                  className="text-xs text-orange-600 hover:underline"
                >
                  Open Task Board
                </button>
              </div>
              {projectTasks.length === 0 ? (
                <p className="text-xs text-slate-500">No tasks assigned to this project yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {projectTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => navigateToRecord('tasks', t.id)}
                      className="py-2.5 flex items-center justify-between cursor-pointer hover:text-orange-600"
                    >
                      <div>
                        <div className="font-medium text-sm">{t.title}</div>
                        <div className="font-mono text-slate-500">{t.referenceNumber} · Due {t.dueDate || 'TBD'}</div>
                      </div>
                      <StatusLabel status={t.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Milestones */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold mb-3">Milestones</h2>
              <div className="space-y-2 mb-4">
                {(activeProject.milestones || []).map((ms) => (
                  <button
                    key={ms.id}
                    type="button"
                    onClick={() => toggleMilestone(ms.id)}
                    className="w-full flex items-center justify-between py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs text-left"
                  >
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className={`w-4 h-4 ${ms.completed ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span className={ms.completed ? 'line-through text-slate-500' : 'font-medium'}>{ms.title}</span>
                    </span>
                    <span className="font-mono text-slate-500">{ms.dueDate}</span>
                  </button>
                ))}
                {(!activeProject.milestones || activeProject.milestones.length === 0) && (
                  <p className="text-xs text-slate-500">No milestones added yet.</p>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newMilestoneTitle}
                  onChange={(e) => setNewMilestoneTitle(e.target.value)}
                  placeholder="Add milestone title..."
                  className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="date"
                  value={newMilestoneDate}
                  onChange={(e) => setNewMilestoneDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddMilestone}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-lg"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Project Communication & Files */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-semibold mb-3">Internal Project Discussion</h2>
                <div className="max-h-56 overflow-y-auto space-y-2.5 mb-3">
                  {projectMsgs.map((m) => (
                    <div key={m.id} className="text-xs">
                      <div className="font-semibold">{m.senderName} <span className="font-mono font-normal text-slate-400">{formatTimestamp(m.createdAt, settings.timezone)}</span></div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">{m.body}</p>
                    </div>
                  ))}
                  {projectMsgs.length === 0 && <p className="text-xs text-slate-500">No project messages yet.</p>}
                </div>
                <form onSubmit={handleSendProjectMsg} className="flex gap-2">
                  <input
                    type="text"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Write internal update..."
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <button type="submit" className="p-2 bg-orange-600 text-white rounded-lg">
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold">Project Files ({projectDocs.length})</h2>
                  <button
                    type="button"
                    onClick={() => navigateToRecord('documents')}
                    className="text-xs text-orange-600 hover:underline"
                  >
                    Upload File
                  </button>
                </div>
                {projectDocs.length === 0 ? (
                  <p className="text-xs text-slate-500">No files uploaded for this project.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {projectDocs.map((d) => (
                      <li key={d.id} className="flex justify-between">
                        <span className="truncate pr-2">{d.fileName}</span>
                        <span className="text-slate-500 shrink-0">{d.uploadedByName}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <h3 className="text-xs font-semibold mt-5 mb-2 pt-3 border-t border-slate-100 dark:border-slate-800">Activity Timeline</h3>
                <div className="space-y-1.5 text-xs">
                  {projectLogs.slice(0, 5).map((l) => (
                    <div key={l.id} className="text-slate-600 dark:text-slate-400">
                      {l.summary}
                    </div>
                  ))}
                  {projectLogs.length === 0 && <p className="text-slate-500">No timeline entries.</p>}
                </div>
              </div>
            </div>
          </div>
        </div>

        <ProjectFormModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          form={form}
          setForm={setForm}
          onSubmit={handleSave}
          saving={saving}
          editing={Boolean(editing)}
          clients={clients}
          teamMembers={teamMembers}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Project Management"
        subtitle="Track client engagements across Table, Kanban, Calendar, and Timeline views"
        actions={
          <>
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
              {(['table', 'kanban', 'calendar', 'timeline'] as ViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`px-3 py-1.5 font-medium rounded-md capitalize transition-colors ${
                    viewMode === mode
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            {isManagerOrCeo && (
              <button
                type="button"
                onClick={openNewModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg"
              >
                <Plus className="w-4 h-4" />
                New Project
              </button>
            )}
          </>
        }
      />

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search CH-PROJ, title, client..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Statuses</option>
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Categories</option>
          {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No projects found"
          description="Create a new project or convert an approved quotation to begin tracking milestones, deadlines, and profitability."
          actionLabel={isManagerOrCeo ? 'Create Project' : undefined}
          onAction={isManagerOrCeo ? openNewModal : undefined}
        />
      ) : viewMode === 'table' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Reference</th>
                  <th className="py-3 px-4 font-medium">Project Title</th>
                  <th className="py-3 px-4 font-medium">Client</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Deadline</th>
                  <th className="py-3 px-4 font-medium">Progress</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  {canAccessFinance && <th className="py-3 px-4 font-medium text-right">Agreed Price</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedRecordId(p.id)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="py-3 px-4"><RefBadge value={p.referenceNumber} /></td>
                    <td className="py-3 px-4 font-medium">{p.title}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{p.clientName || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{p.category}</td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums">{p.expectedDeliveryDate || '—'}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{p.progress ?? 0}%</td>
                    <td className="py-3 px-4"><StatusLabel status={p.status} /></td>
                    {canAccessFinance && (
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        {formatCurrency(p.agreedPrice, settings.currency)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {['Not Started', 'In Progress', 'Under Review', 'Completed'].map((col) => {
            const items = filtered.filter((p) => p.status === col || (col === 'Not Started' && ['Lead', 'Quotation Sent', 'Awaiting Approval', 'Approved', 'Not Started'].includes(p.status)));
            return (
              <div key={col} className="bg-slate-100/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                <div className="flex items-center justify-between text-xs font-semibold px-1 mb-3">
                  <span>{col}</span>
                  <span className="font-mono text-slate-500">{items.length}</span>
                </div>
                <div className="space-y-2.5">
                  {items.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setSelectedRecordId(p.id)}
                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 cursor-pointer hover:border-orange-500"
                    >
                      <div className="text-[11px] font-mono text-slate-500">{p.referenceNumber}</div>
                      <div className="text-sm font-medium mt-0.5">{p.title}</div>
                      <div className="text-xs text-slate-500 mt-1">{p.clientName} · {p.progress ?? 0}%</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold mb-4">Project Delivery Schedule</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {[...filtered]
              .sort((a, b) => (a.expectedDeliveryDate || '9999').localeCompare(b.expectedDeliveryDate || '9999'))
              .map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedRecordId(p.id)}
                  className="py-3 flex items-center justify-between cursor-pointer hover:text-orange-600"
                >
                  <div>
                    <div className="font-medium">{p.title}</div>
                    <div className="text-xs font-mono text-slate-500">{p.referenceNumber} · {p.clientName}</div>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <div>Due {p.expectedDeliveryDate || 'TBD'}</div>
                    <StatusLabel status={p.status} />
                  </div>
                </div>
              ))}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold">Project Timeline</h3>
          {filtered.map((p) => (
            <div
              key={p.id}
              onClick={() => setSelectedRecordId(p.id)}
              className="cursor-pointer group"
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium group-hover:text-orange-600">
                  {p.referenceNumber} · {p.title}
                </span>
                <span className="font-mono text-slate-500">
                  {p.startDate || '—'} → {p.expectedDeliveryDate || 'TBD'}
                </span>
              </div>
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0F2744] dark:bg-orange-500"
                  style={{ width: `${Math.max(5, p.progress ?? 10)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <ProjectFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        form={form}
        setForm={setForm}
        onSubmit={handleSave}
        saving={saving}
        editing={Boolean(editing)}
        clients={clients}
        teamMembers={teamMembers}
      />
    </div>
  );
};

interface ProjectFormState {
  title: string;
  clientId: string;
  category: string;
  description: string;
  requirements: string;
  startDate: string;
  expectedDeliveryDate: string;
  actualCompletionDate: string;
  budget: number;
  agreedPrice: number;
  advancePayment: number;
  priority: PriorityLevel;
  managerId: string;
  memberIds: string[];
  status: string;
  progress: number;
  notes: string;
}

const ProjectFormModal: React.FC<{
  open: boolean;
  onClose: () => void;
  form: ProjectFormState;
  setForm: React.Dispatch<React.SetStateAction<ProjectFormState>>;
  onSubmit: (e: React.FormEvent) => void;
  saving: boolean;
  editing: boolean;
  clients: { id: string; companyName: string }[];
  teamMembers: { uid: string; fullName: string }[];
}> = ({ open, onClose, form, setForm, onSubmit, saving, editing, clients, teamMembers }) => (
  <Modal
    open={open}
    onClose={onClose}
    title={editing ? 'Edit Project' : 'Create New Project'}
    subtitle="Unique CH-PROJ reference number is generated automatically on save"
    maxWidth="max-w-3xl"
  >
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium mb-1">Project Title *</label>
          <input
            required
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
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
          <label className="block text-xs font-medium mb-1">Category</label>
          <select
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Project Status</label>
          <select
            value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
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
          <label className="block text-xs font-medium mb-1">Start Date</label>
          <input
            type="date"
            value={form.startDate}
            onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Expected Delivery Date</label>
          <input
            type="date"
            value={form.expectedDeliveryDate}
            onChange={(e) => setForm((f) => ({ ...f, expectedDeliveryDate: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Agreed Price (BDT)</label>
          <input
            type="number"
            min={0}
            value={form.agreedPrice}
            onChange={(e) => setForm((f) => ({ ...f, agreedPrice: Number(e.target.value) }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Project Budget (BDT)</label>
          <input
            type="number"
            min={0}
            value={form.budget}
            onChange={(e) => setForm((f) => ({ ...f, budget: Number(e.target.value) }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Advance Payment (BDT)</label>
          <input
            type="number"
            min={0}
            value={form.advancePayment}
            onChange={(e) => setForm((f) => ({ ...f, advancePayment: Number(e.target.value) }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Project Manager</label>
          <select
            value={form.managerId}
            onChange={(e) => setForm((f) => ({ ...f, managerId: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            {teamMembers.map((m) => <option key={m.uid} value={m.uid}>{m.fullName}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1.5">Assigned Team Members</label>
        <div className="flex flex-wrap gap-2">
          {teamMembers.map((m) => {
            const checked = form.memberIds.includes(m.uid);
            return (
              <button
                key={m.uid}
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    memberIds: checked
                      ? f.memberIds.filter((id) => id !== m.uid)
                      : [...f.memberIds, m.uid],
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
        <label className="block text-xs font-medium mb-1">Project Description</label>
        <textarea
          rows={2}
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
        />
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">Client Requirements</label>
        <textarea
          rows={2}
          value={form.requirements}
          onChange={(e) => setForm((f) => ({ ...f, requirements: e.target.value }))}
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
          {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Project'}
        </button>
      </div>
    </form>
  </Modal>
);
