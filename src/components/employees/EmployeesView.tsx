import React, { useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { createStaffMember, updateStaffRoleAndProfile } from '../../lib/dataService.ts';
import { getTodayInTimezone } from '../../lib/utils.ts';
import { BRAND_ASSETS, type StaffStatus, type UserProfile, type UserRole } from '../../types/erp.ts';
import { Modal, PageHeader, RefBadge, StatusLabel } from '../ui/CommonUI.tsx';

export const EmployeesView: React.FC = () => {
  const {
    profile,
    teamMembers,
    users,
    tasks,
    projects,
    isCeo,
    showToast,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    uid: '',
    email: '',
    fullName: '',
    role: 'EMPLOYEE' as UserRole,
    designation: 'Software Engineer',
    department: 'Engineering',
    phone: '',
    joiningDate: getTodayInTimezone(),
    status: 'Active' as StaffStatus,
    avatarUrl: BRAND_ASSETS.avatarDev,
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      uid: `staff_${Date.now()}`,
      email: '',
      fullName: '',
      role: 'EMPLOYEE',
      designation: 'Software Engineer',
      department: 'Engineering',
      phone: '',
      joiningDate: getTodayInTimezone(),
      status: 'Active',
      avatarUrl: BRAND_ASSETS.avatarDev,
    });
    setModalOpen(true);
  };

  const openEdit = (u: UserProfile) => {
    setEditing(u);
    setForm({
      uid: u.uid,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      designation: u.designation || '',
      department: u.department || '',
      phone: u.phone || '',
      joiningDate: u.joiningDate || getTodayInTimezone(),
      status: u.status,
      avatarUrl: u.avatarUrl || BRAND_ASSETS.avatarDev,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isCeo) return;
    setSaving(true);
    try {
      if (editing) {
        await updateStaffRoleAndProfile(profile, editing.uid, form, editing.role);
        showToast(`Updated ${form.fullName}`);
      } else {
        await createStaffMember(profile, form);
        showToast(`Added staff member ${form.fullName}`);
      }
      setModalOpen(false);
    } catch {
      showToast('Failed to save employee record.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Employee Directory & Roles"
        subtitle="Manage CODEHUSTLERS staff, departments, role permissions, and active task workload"
        actions={
          isCeo && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Add Employee
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {teamMembers.map((m) => {
          const fullUser = users.find((u) => u.uid === m.uid);
          const activeTasks = tasks.filter(
            (t) => t.assigneeIds.includes(m.uid) && t.status !== 'Completed' && t.status !== 'Cancelled'
          );
          const completedTasks = tasks.filter((t) => t.assigneeIds.includes(m.uid) && t.status === 'Completed');
          const assignedProjects = projects.filter((p) => p.memberIds.includes(m.uid));

          return (
            <div
              key={m.uid}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={m.avatarUrl || BRAND_ASSETS.avatarDev}
                      alt={m.fullName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{m.fullName}</div>
                      <div className="text-xs text-slate-500">{m.designation || 'Specialist'} · {m.department || 'General'}</div>
                      {m.employeeCode && <RefBadge value={m.employeeCode} className="mt-1" />}
                    </div>
                  </div>
                  <StatusLabel status={m.status} />
                </div>

                <div className="text-xs space-y-1 text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <div className="flex items-center justify-between">
                    <span>Access Role:</span>
                    <span className="font-mono font-semibold text-[#0F2744] dark:text-orange-400 inline-flex items-center gap-1">
                      <Shield className="w-3 h-3" /> {m.role}
                    </span>
                  </div>
                  {fullUser && (
                    <>
                      <div className="flex justify-between"><span>Email:</span> <span className="truncate max-w-[170px]">{fullUser.email}</span></div>
                      <div className="flex justify-between"><span>Phone:</span> <span className="font-mono">{fullUser.phone || '—'}</span></div>
                    </>
                  )}
                  <div className="flex justify-between pt-2">
                    <span>Projects: <strong className="font-mono">{assignedProjects.length}</strong></span>
                    <span>Active Tasks: <strong className="font-mono">{activeTasks.length}</strong></span>
                    <span>Done: <strong className="font-mono">{completedTasks.length}</strong></span>
                  </div>
                </div>
              </div>

              {isCeo && fullUser && (
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => openEdit(fullUser)}
                    className="text-xs font-medium text-orange-600 hover:underline"
                  >
                    Manage Role &amp; Profile
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Manage Employee Role & Profile' : 'Add Staff Member'}
        subtitle="Role permissions are enforced at the database security layer"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Full Name *</label>
              <input
                required
                type="text"
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email *</label>
              <input
                required
                type="email"
                disabled={Boolean(editing)}
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">System Role *</label>
              <select
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as UserRole }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="SUPER_ADMIN">SUPER_ADMIN (CEO)</option>
                <option value="ADMIN">ADMIN (Project Manager)</option>
                <option value="ACCOUNTANT">ACCOUNTANT</option>
                <option value="EMPLOYEE">EMPLOYEE</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Account Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as StaffStatus }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Designation</label>
              <input
                type="text"
                value={form.designation}
                onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Department</label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Joining Date</label>
              <input
                type="date"
                value={form.joiningDate}
                onChange={(e) => setForm((f) => ({ ...f, joiningDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium bg-slate-100 dark:bg-slate-800 rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-lg"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Employee'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
