import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  BRAND_ASSETS,
  type ActivityLogRecord,
  type CalendarEventRecord,
  type ClientRecord,
  type CompanySettings,
  type DocumentRecord,
  type EntityTypeCode,
  type ExpenseRecord,
  type InvoiceRecord,
  type LineItem,
  type NotificationRecord,
  type PaymentMethod,
  type PaymentRecord,
  type ProjectRecord,
  type QuotationRecord,
  type ReminderRecord,
  type TaskRecord,
  type TeamMember,
  type TeamMessageRecord,
  type UserProfile,
  type UserRole,
} from '../types/erp.ts';
import { getTodayInTimezone } from './utils.ts';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as Partial<T>;
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  companyName: 'CODEHUSTLERS',
  logoUrl: BRAND_ASSETS.logo,
  address: 'House 42, Road 11, Banani, Dhaka 1213, Bangladesh',
  phone: '+880 1711-000000',
  email: 'operations@codehustlers.com',
  website: 'https://codehustlers.com',
  businessInfo: 'Full-Stack Software Engineering, E-Commerce & Digital Growth Agency',
  currency: 'BDT',
  timezone: 'Asia/Dhaka',
  primaryColor: '#0F2744',
  accentColor: '#F97316',
  prefixes: {
    PROJ: 'CH',
    QUO: 'CH',
    INV: 'CH',
    TASK: 'CH',
    PAY: 'CH',
    CLI: 'CH',
    EXP: 'CH',
    EMP: 'CH',
  },
  reminderSound: true,
  invoiceFooter: 'Payment due within 14 days via Bank Transfer, bKash, Nagad, or Rocket. Thank you for partnering with CODEHUSTLERS.',
  quotationFooter: 'This quotation is valid until the specified expiry date. 50% advance payment initiates project kickoff.',
};

export async function generateReferenceNumber(
  entityType: EntityTypeCode,
  prefixOverride?: string,
  timezone = 'Asia/Dhaka'
): Promise<string> {
  const yearStr = getTodayInTimezone(timezone).slice(0, 4);
  const year = Number(yearStr) || new Date().getFullYear();
  const prefix = (prefixOverride || 'CH').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'CH';
  const seqKey = `${entityType}_${year}`;
  const seqRef = doc(db, 'reference_sequences', seqKey);

  try {
    const nextNum = await runTransaction(db, async (tx) => {
      const snap = await tx.get(seqRef);
      if (!snap.exists()) {
        tx.set(seqRef, {
          prefix,
          entityType,
          year,
          lastNumber: 1,
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const current = Number(snap.data().lastNumber || 0);
      const next = current + 1;
      tx.update(seqRef, {
        lastNumber: next,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
    return `${prefix}-${entityType}-${year}-${String(nextNum).padStart(4, '0')}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reference_sequences/${seqKey}`);
  }
}

export async function logActivity(params: {
  actorId: string;
  actorName: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  entityReference?: string;
  summary: string;
  previousValue?: string;
  newValue?: string;
}) {
  try {
    await addDoc(
      collection(db, 'activity_logs'),
      stripUndefined({
        actorId: params.actorId,
        actorName: params.actorName,
        actorRole: params.actorRole,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        entityReference: params.entityReference,
        summary: params.summary.slice(0, 500),
        previousValue: params.previousValue?.slice(0, 1500),
        newValue: params.newValue?.slice(0, 1500),
        createdAt: serverTimestamp(),
      })
    );
  } catch (error) {
    console.warn('Audit log write skipped:', error);
  }
}

export async function createNotification(params: {
  userId: string;
  title: string;
  message: string;
  category?: string;
  relatedType?: string;
  relatedId?: string;
}) {
  try {
    await addDoc(
      collection(db, 'notifications'),
      stripUndefined({
        userId: params.userId,
        title: params.title.slice(0, 200),
        message: params.message.slice(0, 1000),
        category: params.category || 'System',
        relatedType: params.relatedType,
        relatedId: params.relatedId,
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  } catch (error) {
    console.warn('Notification dispatch failed:', error);
  }
}

export async function syncCurrentUserProfile(fbUser: FirebaseUser): Promise<UserProfile> {
  const userRef = doc(db, 'users', fbUser.uid);
  const teamRef = doc(db, 'team_directory', fbUser.uid);
  try {
    const snap = await getDoc(userRef);
    const isCeoEmail = fbUser.email?.toLowerCase() === 'hitakereuga@gmail.com';
    if (snap.exists()) {
      const existing = { id: snap.id, ...snap.data() } as UserProfile;
      if (isCeoEmail && existing.role !== 'SUPER_ADMIN') {
        await updateDoc(userRef, { role: 'SUPER_ADMIN', updatedAt: serverTimestamp() });
        await setDoc(
          teamRef,
          stripUndefined({
            uid: fbUser.uid,
            employeeCode: existing.employeeCode,
            fullName: existing.fullName,
            role: 'SUPER_ADMIN',
            designation: existing.designation || 'Founder & CEO',
            department: existing.department || 'Executive',
            status: existing.status || 'Active',
            avatarUrl: existing.avatarUrl || BRAND_ASSETS.avatarCeo,
            updatedAt: serverTimestamp(),
          })
        );
        return { ...existing, role: 'SUPER_ADMIN' };
      }
      return existing;
    }

    const role: UserRole = isCeoEmail ? 'SUPER_ADMIN' : 'EMPLOYEE';
    const empCode = await generateReferenceNumber('EMP');
    const fullName = fbUser.displayName || fbUser.email?.split('@')[0] || 'Team Member';
    const avatarUrl = fbUser.photoURL || (isCeoEmail ? BRAND_ASSETS.avatarCeo : BRAND_ASSETS.avatarDev);
    const profilePayload = {
      uid: fbUser.uid,
      employeeCode: empCode,
      email: fbUser.email || '',
      fullName,
      role,
      designation: isCeoEmail ? 'Founder & CEO' : 'Software Specialist',
      department: isCeoEmail ? 'Executive' : 'Engineering',
      phone: '',
      joiningDate: getTodayInTimezone(),
      status: 'Active' as const,
      avatarUrl,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, profilePayload);
    await setDoc(teamRef, {
      uid: fbUser.uid,
      employeeCode: empCode,
      fullName,
      role,
      designation: profilePayload.designation,
      department: profilePayload.department,
      status: 'Active',
      avatarUrl,
      updatedAt: serverTimestamp(),
    });

    if (isCeoEmail) {
      const settingsRef = doc(db, 'company_settings', 'default');
      const settingsSnap = await getDoc(settingsRef);
      if (!settingsSnap.exists()) {
        await setDoc(settingsRef, {
          ...DEFAULT_COMPANY_SETTINGS,
          updatedAt: serverTimestamp(),
        });
      }
    }

    return { id: fbUser.uid, ...profilePayload };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${fbUser.uid}`);
  }
}

export async function createStaffMember(
  actor: UserProfile,
  data: {
    uid: string;
    email: string;
    fullName: string;
    role: UserRole;
    designation: string;
    department: string;
    phone: string;
    joiningDate: string;
    status: 'Active' | 'Inactive' | 'On Leave';
    avatarUrl?: string;
  }
) {
  const empCode = await generateReferenceNumber('EMP');
  const cleanId = data.uid.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const userRef = doc(db, 'users', cleanId);
  const teamRef = doc(db, 'team_directory', cleanId);
  try {
    await setDoc(
      userRef,
      stripUndefined({
        uid: cleanId,
        employeeCode: empCode,
        email: data.email,
        fullName: data.fullName,
        role: data.role,
        designation: data.designation,
        department: data.department,
        phone: data.phone,
        joiningDate: data.joiningDate,
        status: data.status,
        avatarUrl: data.avatarUrl || BRAND_ASSETS.avatarDev,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await setDoc(
      teamRef,
      stripUndefined({
        uid: cleanId,
        employeeCode: empCode,
        fullName: data.fullName,
        role: data.role,
        designation: data.designation,
        department: data.department,
        status: data.status,
        avatarUrl: data.avatarUrl || BRAND_ASSETS.avatarDev,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE_EMPLOYEE',
      entityType: 'Employee',
      entityId: cleanId,
      entityReference: empCode,
      summary: `Added staff member ${data.fullName} (${data.role})`,
      newValue: `${data.designation} · ${data.department}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${cleanId}`);
  }
}

export async function updateStaffRoleAndProfile(
  actor: UserProfile,
  targetUid: string,
  updates: Partial<UserProfile>,
  prevRole?: string
) {
  try {
    await updateDoc(
      doc(db, 'users', targetUid),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
    await updateDoc(
      doc(db, 'team_directory', targetUid),
      stripUndefined({
        fullName: updates.fullName,
        role: updates.role,
        designation: updates.designation,
        department: updates.department,
        status: updates.status,
        avatarUrl: updates.avatarUrl,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_EMPLOYEE',
      entityType: 'Employee',
      entityId: targetUid,
      summary: `Updated staff profile ${updates.fullName || targetUid}`,
      previousValue: prevRole ? `Role: ${prevRole}` : undefined,
      newValue: updates.role ? `Role: ${updates.role}` : undefined,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function createClient(
  actor: UserProfile,
  data: Omit<ClientRecord, 'id' | 'referenceNumber' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  prefix?: string
): Promise<string> {
  const referenceNumber = await generateReferenceNumber('CLI', prefix);
  try {
    const ref = await addDoc(
      collection(db, 'clients'),
      stripUndefined({
        ...data,
        referenceNumber,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE_CLIENT',
      entityType: 'Client',
      entityId: ref.id,
      entityReference: referenceNumber,
      summary: `Created client ${data.companyName} (${referenceNumber})`,
      newValue: `${data.contactPerson} · ${data.status}`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'clients');
  }
}

export async function updateClient(
  actor: UserProfile,
  clientId: string,
  updates: Partial<ClientRecord>,
  refNum?: string
) {
  try {
    await updateDoc(
      doc(db, 'clients', clientId),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_CLIENT',
      entityType: 'Client',
      entityId: clientId,
      entityReference: refNum,
      summary: `Updated client ${updates.companyName || refNum || clientId}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clients/${clientId}`);
  }
}

export async function deleteClient(actor: UserProfile, client: ClientRecord) {
  try {
    await deleteDoc(doc(db, 'clients', client.id));
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE_CLIENT',
      entityType: 'Client',
      entityId: client.id,
      entityReference: client.referenceNumber,
      summary: `Deleted client ${client.companyName} (${client.referenceNumber})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clients/${client.id}`);
  }
}

export async function createProject(
  actor: UserProfile,
  data: Omit<ProjectRecord, 'id' | 'referenceNumber' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  prefix?: string
): Promise<string> {
  const referenceNumber = await generateReferenceNumber('PROJ', prefix);
  const memberSet = new Set<string>([...(data.memberIds || []), data.managerId, actor.uid]);
  const agreed = Number(data.agreedPrice || 0);
  const advance = Number(data.advancePayment || 0);
  const remaining = data.remainingPayment !== undefined ? Number(data.remainingPayment) : Math.max(0, agreed - advance);

  try {
    const ref = await addDoc(
      collection(db, 'projects'),
      stripUndefined({
        ...data,
        memberIds: Array.from(memberSet),
        remainingPayment: remaining,
        progress: data.progress ?? 0,
        referenceNumber,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE_PROJECT',
      entityType: 'Project',
      entityId: ref.id,
      entityReference: referenceNumber,
      summary: `Created project ${data.title} (${referenceNumber})`,
      newValue: `Status: ${data.status} · Priority: ${data.priority}`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'projects');
  }
}

export async function updateProject(
  actor: UserProfile,
  projectId: string,
  updates: Partial<ProjectRecord>,
  existing?: ProjectRecord
) {
  try {
    const payload: Record<string, unknown> = { ...updates, updatedAt: serverTimestamp() };
    if (updates.memberIds) {
      const set = new Set<string>(updates.memberIds);
      if (existing?.createdBy) set.add(existing.createdBy);
      if (updates.managerId || existing?.managerId) set.add((updates.managerId || existing?.managerId)!);
      payload.memberIds = Array.from(set);
    }
    await updateDoc(doc(db, 'projects', projectId), stripUndefined(payload));
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_PROJECT',
      entityType: 'Project',
      entityId: projectId,
      entityReference: existing?.referenceNumber,
      summary: `Updated project ${updates.title || existing?.title || projectId}`,
      previousValue: existing?.status ? `Status: ${existing.status}` : undefined,
      newValue: updates.status ? `Status: ${updates.status}` : undefined,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function deleteProject(actor: UserProfile, project: ProjectRecord) {
  try {
    await deleteDoc(doc(db, 'projects', project.id));
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE_PROJECT',
      entityType: 'Project',
      entityId: project.id,
      entityReference: project.referenceNumber,
      summary: `Deleted project ${project.title} (${project.referenceNumber})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${project.id}`);
  }
}

export async function createTask(
  actor: UserProfile,
  data: Omit<TaskRecord, 'id' | 'referenceNumber' | 'assignedBy' | 'assignedByName' | 'createdAt' | 'updatedAt'>,
  prefix?: string
): Promise<string> {
  const referenceNumber = await generateReferenceNumber('TASK', prefix);
  const assignees = data.assigneeIds?.length ? data.assigneeIds : [actor.uid];
  try {
    const ref = await addDoc(
      collection(db, 'tasks'),
      stripUndefined({
        ...data,
        assigneeIds: assignees,
        referenceNumber,
        assignedBy: actor.uid,
        assignedByName: actor.fullName,
        completionPercent: data.completionPercent ?? (data.status === 'Completed' ? 100 : 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE_TASK',
      entityType: 'Task',
      entityId: ref.id,
      entityReference: referenceNumber,
      summary: `Assigned task ${data.title} (${referenceNumber})`,
      newValue: `Status: ${data.status} · Due: ${data.dueDate || 'TBD'}`,
    });
    for (const uid of assignees) {
      if (uid !== actor.uid) {
        await createNotification({
          userId: uid,
          title: `New Task Assigned: ${referenceNumber}`,
          message: `${actor.fullName} assigned "${data.title}" (${data.projectTitle || 'Project'})`,
          category: 'Task',
          relatedType: 'Task',
          relatedId: ref.id,
        });
      }
    }
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'tasks');
  }
}

export async function updateTask(
  actor: UserProfile,
  taskId: string,
  updates: Partial<TaskRecord>,
  existing?: TaskRecord
) {
  try {
    const extra: Partial<TaskRecord> = { ...updates };
    if (updates.status === 'Completed' && existing?.status !== 'Completed') {
      extra.completionPercent = 100;
      extra.completedBy = actor.uid;
      extra.completedByName = actor.fullName;
      extra.completedAt = new Date().toISOString();
    }
    await updateDoc(
      doc(db, 'tasks', taskId),
      stripUndefined({
        ...extra,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_TASK',
      entityType: 'Task',
      entityId: taskId,
      entityReference: existing?.referenceNumber,
      summary: `Updated task ${updates.title || existing?.title || taskId}`,
      previousValue: existing?.status ? `Status: ${existing.status}` : undefined,
      newValue: updates.status ? `Status: ${updates.status}` : undefined,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function deleteTask(actor: UserProfile, task: TaskRecord) {
  try {
    await deleteDoc(doc(db, 'tasks', task.id));
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE_TASK',
      entityType: 'Task',
      entityId: task.id,
      entityReference: task.referenceNumber,
      summary: `Deleted task ${task.title} (${task.referenceNumber})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tasks/${task.id}`);
  }
}

export async function createQuotation(
  actor: UserProfile,
  data: Omit<QuotationRecord, 'id' | 'referenceNumber' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  prefix?: string
): Promise<string> {
  const referenceNumber = await generateReferenceNumber('QUO', prefix);
  try {
    const ref = await addDoc(
      collection(db, 'quotations'),
      stripUndefined({
        ...data,
        referenceNumber,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE_QUOTATION',
      entityType: 'Quotation',
      entityId: ref.id,
      entityReference: referenceNumber,
      summary: `Created quotation ${referenceNumber} for ${data.clientName || data.clientId}`,
      newValue: `Total: ${data.totalAmount} · Status: ${data.status}`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'quotations');
  }
}

export async function updateQuotation(
  actor: UserProfile,
  quotationId: string,
  updates: Partial<QuotationRecord>,
  existing?: QuotationRecord
) {
  try {
    await updateDoc(
      doc(db, 'quotations', quotationId),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_QUOTATION',
      entityType: 'Quotation',
      entityId: quotationId,
      entityReference: existing?.referenceNumber,
      summary: `Updated quotation ${existing?.referenceNumber || quotationId}`,
      previousValue: existing?.status,
      newValue: updates.status,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `quotations/${quotationId}`);
  }
}

export async function convertQuotationToProject(
  actor: UserProfile,
  q: QuotationRecord,
  prefix?: string
): Promise<string> {
  const projectId = await createProject(
    actor,
    {
      title: q.projectTitle,
      clientId: q.clientId,
      clientName: q.clientName,
      category: q.projectCategory || 'Website Development',
      description: q.notes || `Converted from quotation ${q.referenceNumber}`,
      requirements: q.items.map((i) => `- ${i.description} (Qty ${i.quantity})`).join('\n'),
      startDate: getTodayInTimezone(),
      expectedDeliveryDate: q.validityDate || '',
      budget: q.totalAmount,
      agreedPrice: q.totalAmount,
      advancePayment: 0,
      remainingPayment: q.totalAmount,
      priority: 'Medium',
      managerId: actor.uid,
      managerName: actor.fullName,
      memberIds: [actor.uid],
      status: 'Approved',
      progress: 0,
    },
    prefix
  );
  await updateQuotation(actor, q.id, { status: 'Approved', convertedProjectId: projectId }, q);
  return projectId;
}

export async function convertQuotationToInvoice(
  actor: UserProfile,
  q: QuotationRecord,
  prefix?: string
): Promise<string> {
  const today = getTodayInTimezone();
  const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const invoiceId = await createInvoice(
    actor,
    {
      clientId: q.clientId,
      clientName: q.clientName,
      projectId: q.convertedProjectId,
      projectTitle: q.projectTitle,
      invoiceDate: today,
      dueDate: due,
      items: q.items,
      subtotal: q.subtotal,
      discount: q.discount,
      taxAmount: q.taxAmount,
      totalAmount: q.totalAmount,
      amountPaid: 0,
      remainingBalance: q.totalAmount,
      paymentInstructions: q.paymentTerms || 'Payable via Bank Transfer, bKash, Nagad, or Rocket.',
      status: 'Unpaid',
    },
    prefix
  );
  await updateQuotation(actor, q.id, { convertedInvoiceId: invoiceId }, q);
  return invoiceId;
}

export async function createInvoice(
  actor: UserProfile,
  data: Omit<InvoiceRecord, 'id' | 'referenceNumber' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  prefix?: string
): Promise<string> {
  const referenceNumber = await generateReferenceNumber('INV', prefix);
  try {
    const ref = await addDoc(
      collection(db, 'invoices'),
      stripUndefined({
        ...data,
        referenceNumber,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE_INVOICE',
      entityType: 'Invoice',
      entityId: ref.id,
      entityReference: referenceNumber,
      summary: `Issued invoice ${referenceNumber} to ${data.clientName || data.clientId}`,
      newValue: `Amount: ${data.totalAmount}`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'invoices');
  }
}

export async function updateInvoice(
  actor: UserProfile,
  invoiceId: string,
  updates: Partial<InvoiceRecord>,
  existing?: InvoiceRecord
) {
  try {
    await updateDoc(
      doc(db, 'invoices', invoiceId),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_INVOICE',
      entityType: 'Invoice',
      entityId: invoiceId,
      entityReference: existing?.referenceNumber,
      summary: `Updated invoice ${existing?.referenceNumber || invoiceId}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `invoices/${invoiceId}`);
  }
}

export async function recordPaymentTransaction(
  actor: UserProfile,
  params: {
    invoice: InvoiceRecord;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionId?: string;
    paymentDate: string;
    receivedBy?: string;
    notes?: string;
    isDemo?: boolean;
  },
  prefix?: string
): Promise<string> {
  const referenceNumber = await generateReferenceNumber('PAY', prefix);
  const invRef = doc(db, 'invoices', params.invoice.id);
  const payRef = doc(collection(db, 'payments'));

  try {
    await runTransaction(db, async (tx) => {
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) {
        throw new Error('Invoice not found.');
      }
      const invData = invSnap.data() as InvoiceRecord;
      const newPaid = Number((Number(invData.amountPaid || 0) + Number(params.amount)).toFixed(2));
      const newBalance = Math.max(0, Number((Number(invData.totalAmount) - newPaid).toFixed(2)));
      const newStatus = newBalance <= 0 ? 'Paid' : 'Partially Paid';

      tx.set(
        payRef,
        stripUndefined({
          referenceNumber,
          clientId: invData.clientId,
          clientName: invData.clientName,
          projectId: invData.projectId,
          invoiceId: params.invoice.id,
          invoiceReference: invData.referenceNumber,
          amount: Number(params.amount),
          paymentMethod: params.paymentMethod,
          transactionId: params.transactionId,
          paymentDate: params.paymentDate,
          receivedBy: params.receivedBy || actor.fullName,
          notes: params.notes,
          isDemo: params.isDemo,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        })
      );

      tx.update(invRef, {
        amountPaid: newPaid,
        remainingBalance: newBalance,
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
    });

    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'RECORD_PAYMENT',
      entityType: 'Payment',
      entityId: payRef.id,
      entityReference: referenceNumber,
      summary: `Recorded ${params.amount} via ${params.paymentMethod} for ${params.invoice.referenceNumber}`,
      previousValue: `Paid: ${params.invoice.amountPaid}`,
      newValue: `Paid: ${params.invoice.amountPaid + params.amount}`,
    });
    return payRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${payRef.id}`);
  }
}

export async function createExpense(
  actor: UserProfile,
  data: Omit<ExpenseRecord, 'id' | 'referenceNumber' | 'createdBy' | 'createdAt'>,
  prefix?: string
): Promise<string> {
  const referenceNumber = await generateReferenceNumber('EXP', prefix);
  try {
    const ref = await addDoc(
      collection(db, 'expenses'),
      stripUndefined({
        ...data,
        referenceNumber,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE_EXPENSE',
      entityType: 'Expense',
      entityId: ref.id,
      entityReference: referenceNumber,
      summary: `Logged expense ${data.title} (${referenceNumber}) — ${data.amount}`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'expenses');
  }
}

export async function deleteExpense(actor: UserProfile, expense: ExpenseRecord) {
  try {
    await deleteDoc(doc(db, 'expenses', expense.id));
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE_EXPENSE',
      entityType: 'Expense',
      entityId: expense.id,
      entityReference: expense.referenceNumber,
      summary: `Deleted expense ${expense.title} (${expense.referenceNumber})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${expense.id}`);
  }
}

export async function createReminder(
  actor: UserProfile,
  data: Omit<ReminderRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  try {
    const ref = await addDoc(
      collection(db, 'reminders'),
      stripUndefined({
        ...data,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE_REMINDER',
      entityType: 'Reminder',
      entityId: ref.id,
      summary: `Scheduled reminder "${data.title}" for ${data.date} ${data.time}`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'reminders');
  }
}

export async function updateReminder(
  reminderId: string,
  updates: Partial<ReminderRecord>
) {
  try {
    await updateDoc(
      doc(db, 'reminders', reminderId),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reminders/${reminderId}`);
  }
}

export async function deleteReminder(reminderId: string) {
  try {
    await deleteDoc(doc(db, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reminders/${reminderId}`);
  }
}

export async function markNotificationRead(notificationId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function createCalendarEvent(
  actor: UserProfile,
  data: Omit<CalendarEventRecord, 'id' | 'createdBy' | 'createdAt'>
): Promise<string> {
  try {
    const ref = await addDoc(
      collection(db, 'calendar_events'),
      stripUndefined({
        ...data,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      })
    );
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'calendar_events');
  }
}

export async function deleteCalendarEvent(eventId: string) {
  try {
    await deleteDoc(doc(db, 'calendar_events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `calendar_events/${eventId}`);
  }
}

export async function sendTeamMessage(
  actor: UserProfile,
  data: Omit<TeamMessageRecord, 'id' | 'senderId' | 'senderName' | 'senderAvatar' | 'createdAt'>
) {
  try {
    await addDoc(
      collection(db, 'team_messages'),
      stripUndefined({
        ...data,
        senderId: actor.uid,
        senderName: actor.fullName,
        senderAvatar: actor.avatarUrl,
        createdAt: serverTimestamp(),
      })
    );
    if (data.mentions?.length) {
      for (const uid of data.mentions) {
        if (uid !== actor.uid) {
          await createNotification({
            userId: uid,
            title: `${actor.fullName} mentioned you`,
            message: data.body.slice(0, 140),
            category: 'Message',
            relatedType: 'Channel',
            relatedId: data.channelId,
          });
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'team_messages');
  }
}

export async function createDocumentRecord(
  actor: UserProfile,
  data: Omit<DocumentRecord, 'id' | 'uploadedBy' | 'uploadedByName' | 'createdAt'>,
  inlineDataUrl?: string
): Promise<string> {
  try {
    const docRef = doc(collection(db, 'documents'));
    await setDoc(
      docRef,
      stripUndefined({
        ...data,
        hasInlineContent: Boolean(inlineDataUrl),
        uploadedBy: actor.uid,
        uploadedByName: actor.fullName,
        createdAt: serverTimestamp(),
      })
    );
    if (inlineDataUrl && inlineDataUrl.length <= 740000) {
      await setDoc(doc(db, 'document_contents', docRef.id), {
        dataUrl: inlineDataUrl,
        uploadedBy: actor.uid,
        createdAt: serverTimestamp(),
      });
    }
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPLOAD_DOCUMENT',
      entityType: data.entityType,
      entityId: data.entityId,
      summary: `Uploaded file "${data.fileName}" under ${data.entityType}`,
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'documents');
  }
}

export async function getDocumentInlineContent(docId: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'document_contents', docId));
    return snap.exists() ? (snap.data().dataUrl as string) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `document_contents/${docId}`);
  }
}

export async function renameDocumentRecord(docId: string, fileName: string, description: string) {
  try {
    await updateDoc(doc(db, 'documents', docId), { fileName, description });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${docId}`);
  }
}

export async function deleteDocumentRecord(actor: UserProfile, docItem: DocumentRecord) {
  try {
    await deleteDoc(doc(db, 'documents', docItem.id));
    if (docItem.hasInlineContent) {
      try {
        await deleteDoc(doc(db, 'document_contents', docItem.id));
      } catch {
        // Ignore if content doc absent
      }
    }
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE_DOCUMENT',
      entityType: docItem.entityType,
      entityId: docItem.entityId,
      summary: `Removed file "${docItem.fileName}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `documents/${docItem.id}`);
  }
}

export async function saveCompanySettings(actor: UserProfile, settings: CompanySettings) {
  try {
    await setDoc(
      doc(db, 'company_settings', 'default'),
      stripUndefined({
        ...settings,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      actorId: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_SETTINGS',
      entityType: 'CompanySettings',
      entityId: 'default',
      summary: `Updated company settings for ${settings.companyName}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'company_settings/default');
  }
}

export async function loadDemoDataset(actor: UserProfile) {
  const today = getTodayInTimezone();
  const in7Days = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const in20Days = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  // Add sample team directory members
  const sampleStaff: Array<Omit<TeamMember, 'id' | 'updatedAt'> & { email: string }> = [
    {
      uid: 'demo_pm_nadia',
      employeeCode: 'CH-EMP-2026-0101',
      email: 'nadia@codehustlers.com',
      fullName: 'Nadia Rahman',
      role: 'ADMIN',
      designation: 'Senior Project Manager',
      department: 'Delivery',
      status: 'Active',
      avatarUrl: BRAND_ASSETS.avatarPm,
    },
    {
      uid: 'demo_dev_tariq',
      employeeCode: 'CH-EMP-2026-0102',
      email: 'tariq@codehustlers.com',
      fullName: 'Tariq Hasan',
      role: 'EMPLOYEE',
      designation: 'Lead Full-Stack Engineer',
      department: 'Engineering',
      status: 'Active',
      avatarUrl: BRAND_ASSETS.avatarDev,
    },
    {
      uid: 'demo_acc_farhan',
      employeeCode: 'CH-EMP-2026-0103',
      email: 'farhan@codehustlers.com',
      fullName: 'Farhan Ahmed',
      role: 'ACCOUNTANT',
      designation: 'Finance & Accounts Lead',
      department: 'Finance',
      status: 'Active',
      avatarUrl: BRAND_ASSETS.avatarAccountant,
    },
  ];

  for (const s of sampleStaff) {
    await setDoc(doc(db, 'users', s.uid), {
      ...s,
      phone: '+880 1700-000000',
      joiningDate: '2025-03-01',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'team_directory', s.uid), {
      uid: s.uid,
      employeeCode: s.employeeCode,
      fullName: s.fullName,
      role: s.role,
      designation: s.designation,
      department: s.department,
      status: s.status,
      avatarUrl: s.avatarUrl,
      updatedAt: serverTimestamp(),
    });
  }

  const c1 = await createClient(actor, {
    companyName: 'Dhaka Commerce Hub',
    contactPerson: 'Mahmudul Islam',
    phone: '+880 1711-234567',
    whatsapp: '+880 1711-234567',
    email: 'mahmud@dhakacommerce.bd',
    address: 'Gulshan-2, Dhaka 1212',
    companyDetails: 'Multi-vendor fashion & lifestyle retail marketplace',
    website: 'https://dhakacommerce.bd',
    status: 'Active',
    isDemo: true,
  });

  const c2 = await createClient(actor, {
    companyName: 'Sylhet Heritage Tea Co.',
    contactPerson: 'Anika Chowdhury',
    phone: '+880 1819-876543',
    whatsapp: '+880 1819-876543',
    email: 'anika@sylhettea.com',
    address: 'Zindabazar, Sylhet 3100',
    companyDetails: 'Direct-to-consumer specialty tea exporter',
    website: 'https://sylhettea.com',
    status: 'Active',
    isDemo: true,
  });

  const p1 = await createProject(actor, {
    title: 'Multi-Vendor E-Commerce Platform',
    clientId: c1,
    clientName: 'Dhaka Commerce Hub',
    category: 'E-commerce',
    description: 'Custom Next-Gen storefront with bKash/Nagad gateway integration and vendor portal.',
    requirements: 'Mobile-first storefront, inventory sync, courier webhook integration.',
    startDate: yesterday,
    expectedDeliveryDate: in20Days,
    budget: 280000,
    agreedPrice: 350000,
    advancePayment: 150000,
    remainingPayment: 200000,
    priority: 'High',
    managerId: actor.uid,
    managerName: actor.fullName,
    memberIds: [actor.uid, 'demo_pm_nadia', 'demo_dev_tariq'],
    status: 'In Progress',
    progress: 58,
    milestones: [
      { id: 'm1', title: 'UI/UX Architecture Signoff', dueDate: today, completed: true },
      { id: 'm2', title: 'bKash & Nagad Checkout API', dueDate: in7Days, completed: false },
    ],
    isDemo: true,
  });

  const p2 = await createProject(actor, {
    title: 'Sylhet Tea Export SEO & Growth Funnel',
    clientId: c2,
    clientName: 'Sylhet Heritage Tea Co.',
    category: 'Digital Marketing',
    description: 'International SEO, Meta Ads retargeting, and automated email onboarding.',
    startDate: yesterday,
    expectedDeliveryDate: in7Days,
    budget: 90000,
    agreedPrice: 120000,
    advancePayment: 120000,
    remainingPayment: 0,
    priority: 'Medium',
    managerId: 'demo_pm_nadia',
    managerName: 'Nadia Rahman',
    memberIds: [actor.uid, 'demo_pm_nadia'],
    status: 'Under Review',
    progress: 85,
    isDemo: true,
  });

  await createTask(actor, {
    title: 'Implement bKash Tokenized Checkout Webhook',
    description: 'Verify signature validation and idempotent order confirmation.',
    projectId: p1,
    projectTitle: 'Multi-Vendor E-Commerce Platform',
    department: 'Engineering',
    assigneeIds: [actor.uid, 'demo_dev_tariq'],
    startDate: today,
    dueDate: today,
    priority: 'Urgent',
    status: 'In Progress',
    estimatedHours: 12,
    actualHours: 7,
    completionPercent: 60,
    subtasks: [
      { id: 's1', title: 'Sandbox merchant credentials setup', done: true },
      { id: 's2', title: 'Callback signature verification', done: false },
    ],
    isDemo: true,
  });

  await createTask(actor, {
    title: 'Audit Core Web Vitals & Schema Markup',
    description: 'Ensure product JSON-LD passes rich results test.',
    projectId: p2,
    projectTitle: 'Sylhet Tea Export SEO & Growth Funnel',
    department: 'Marketing',
    assigneeIds: [actor.uid, 'demo_pm_nadia'],
    startDate: yesterday,
    dueDate: yesterday,
    priority: 'High',
    status: 'Under Review',
    estimatedHours: 6,
    actualHours: 6,
    completionPercent: 90,
    isDemo: true,
  });

  const qItems: LineItem[] = [
    { id: 'li1', description: 'Custom Storefront & Admin Dashboard', quantity: 1, unitPrice: 250000, total: 250000 },
    { id: 'li2', description: 'Payment Gateway & Courier API Integration', quantity: 1, unitPrice: 100000, total: 100000 },
  ];

  await createQuotation(actor, {
    clientId: c1,
    clientName: 'Dhaka Commerce Hub',
    projectTitle: 'Mobile App Companion (iOS & Android)',
    projectCategory: 'Software Development',
    items: qItems,
    subtotal: 350000,
    discount: 20000,
    taxPercent: 0,
    taxAmount: 0,
    totalAmount: 330000,
    paymentTerms: '50% Advance, 50% on UAT Delivery',
    validityDate: in20Days,
    status: 'Sent',
    isDemo: true,
  });

  const invId = await createInvoice(actor, {
    clientId: c1,
    clientName: 'Dhaka Commerce Hub',
    projectId: p1,
    projectTitle: 'Multi-Vendor E-Commerce Platform',
    invoiceDate: yesterday,
    dueDate: in7Days,
    items: qItems,
    subtotal: 350000,
    discount: 0,
    taxAmount: 0,
    totalAmount: 350000,
    amountPaid: 0,
    remainingBalance: 350000,
    paymentInstructions: 'Bank Transfer or bKash Merchant Pay',
    status: 'Unpaid',
    isDemo: true,
  });

  const invSnap = await getDoc(doc(db, 'invoices', invId));
  if (invSnap.exists()) {
    await recordPaymentTransaction(actor, {
      invoice: { id: invSnap.id, ...(invSnap.data() as Omit<InvoiceRecord, 'id'>) },
      amount: 150000,
      paymentMethod: 'Bank Transfer',
      transactionId: 'EBL-2026-88412',
      paymentDate: today,
      receivedBy: actor.fullName,
      notes: 'Initial 43% kickoff advance received',
      isDemo: true,
    });
  }

  await createExpense(actor, {
    title: 'Cloud Infrastructure & Managed DB Cluster',
    category: 'Hosting',
    amount: 24500,
    paymentDate: today,
    paymentMethod: 'Bank Transfer',
    paidTo: 'Cloud Hosting Provider',
    projectId: p1,
    projectTitle: 'Multi-Vendor E-Commerce Platform',
    notes: 'Annual staging & production hosting allocation',
    isDemo: true,
  });

  await createExpense(actor, {
    title: 'Meta Ads Campaign Retainer',
    category: 'Advertising',
    amount: 32000,
    paymentDate: today,
    paymentMethod: 'bKash',
    paidTo: 'Meta Platforms',
    projectId: p2,
    projectTitle: 'Sylhet Tea Export SEO & Growth Funnel',
    isDemo: true,
  });

  await createReminder(actor, {
    title: 'Collect Second Milestone Payment — Dhaka Commerce Hub',
    description: 'Follow up with Mahmudul Islam regarding bKash integration milestone invoice.',
    reminderType: 'Payment collection',
    projectId: p1,
    clientId: c1,
    date: in7Days,
    time: '11:00',
    timezone: 'Asia/Dhaka',
    priority: 'High',
    assignedTo: actor.uid,
    assignedToName: actor.fullName,
    repeatOption: 'One time',
    notificationMethod: 'All',
    status: 'Pending',
    isDemo: true,
  });

  await createCalendarEvent(actor, {
    title: 'Dhaka Commerce Hub Sprint Review',
    description: 'Review checkout flow and courier tracking webhook.',
    eventType: 'Meeting',
    date: today,
    startTime: '15:00',
    endTime: '16:00',
    projectId: p1,
    clientId: c1,
  });

  await sendTeamMessage(actor, {
    channelType: 'announcement',
    channelId: 'announcements',
    body: 'Welcome to CODEHUSTLERS Operations Hub! All project deadlines and invoice milestones are now synchronized live across Dhaka timezone (UTC+6).',
  });
}

export async function clearDemoDataset() {
  const collectionsToClean = [
    'clients',
    'projects',
    'tasks',
    'quotations',
    'invoices',
    'payments',
    'expenses',
    'reminders',
  ];
  for (const colName of collectionsToClean) {
    const q = query(collection(db, colName), where('isDemo', '==', true), limit(100));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
}
