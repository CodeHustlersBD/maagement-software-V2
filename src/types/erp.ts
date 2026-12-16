export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'EMPLOYEE' | 'ACCOUNTANT';

export type StaffStatus = 'Active' | 'Inactive' | 'On Leave';

export type ClientStatus = 'Lead' | 'Active' | 'Inactive' | 'Archived';

export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Urgent';

export type ProjectStatus =
  | 'Lead'
  | 'Quotation Sent'
  | 'Awaiting Approval'
  | 'Approved'
  | 'Not Started'
  | 'In Progress'
  | 'On Hold'
  | 'Under Review'
  | 'Revision Required'
  | 'Completed'
  | 'Delivered'
  | 'Cancelled';

export type ProjectCategory =
  | 'Website Development'
  | 'Web Application'
  | 'E-commerce'
  | 'Software Development'
  | 'Digital Marketing'
  | 'Facebook Marketing'
  | 'Email Marketing'
  | 'SEO'
  | 'Website Management'
  | 'Automation'
  | 'Other';

export type TaskStatus =
  | 'To Do'
  | 'Assigned'
  | 'In Progress'
  | 'Waiting'
  | 'Under Review'
  | 'Revision Required'
  | 'Completed'
  | 'Cancelled';

export type QuotationStatus = 'Draft' | 'Sent' | 'Viewed' | 'Approved' | 'Rejected' | 'Expired';

export type InvoiceStatus = 'Unpaid' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Refunded';

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'bKash' | 'Nagad' | 'Rocket' | 'Other';

export type ExpenseCategory =
  | 'Hosting'
  | 'Domain'
  | 'Software Subscription'
  | 'Employee Salary'
  | 'Marketing'
  | 'Advertising'
  | 'Office Expenses'
  | 'Equipment'
  | 'Internet'
  | 'Other';

export type ReminderRepeat = 'One time' | 'Daily' | 'Weekly' | 'Monthly' | 'Yearly' | 'Custom interval';

export type ReminderStatus = 'Pending' | 'Snoozed' | 'Completed' | 'Overdue';

export type EntityTypeCode = 'PROJ' | 'QUO' | 'INV' | 'TASK' | 'PAY' | 'CLI' | 'EXP' | 'EMP';

export interface UserProfile {
  id: string;
  uid: string;
  employeeCode?: string;
  email: string;
  fullName: string;
  role: UserRole;
  designation?: string;
  department?: string;
  phone?: string;
  joiningDate?: string;
  status: StaffStatus;
  avatarUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMember {
  id: string;
  uid: string;
  employeeCode?: string;
  fullName: string;
  role: UserRole;
  designation?: string;
  department?: string;
  status: StaffStatus;
  avatarUrl?: string;
  updatedAt?: unknown;
}

export interface ClientRecord {
  id: string;
  referenceNumber: string;
  companyName: string;
  contactPerson: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  companyDetails?: string;
  website?: string;
  facebookPage?: string;
  notes?: string;
  status: ClientStatus;
  createdBy: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string;
  completed: boolean;
}

export interface ProjectRecord {
  id: string;
  referenceNumber: string;
  title: string;
  clientId: string;
  clientName?: string;
  category: ProjectCategory | string;
  description?: string;
  requirements?: string;
  startDate?: string;
  expectedDeliveryDate?: string;
  actualCompletionDate?: string;
  budget?: number;
  agreedPrice?: number;
  advancePayment?: number;
  remainingPayment?: number;
  priority: PriorityLevel;
  managerId: string;
  managerName?: string;
  memberIds: string[];
  status: ProjectStatus | string;
  progress?: number;
  notes?: string;
  milestones?: ProjectMilestone[];
  createdBy: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskRecord {
  id: string;
  referenceNumber: string;
  title: string;
  description?: string;
  projectId: string;
  projectTitle?: string;
  department?: string;
  assigneeIds: string[];
  assignedBy: string;
  assignedByName?: string;
  startDate?: string;
  dueDate?: string;
  priority: PriorityLevel;
  status: TaskStatus;
  estimatedHours?: number;
  actualHours?: number;
  completionPercent?: number;
  dependencyTaskId?: string;
  subtasks?: SubtaskItem[];
  completedBy?: string;
  completedByName?: string;
  completedAt?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface QuotationRecord {
  id: string;
  referenceNumber: string;
  clientId: string;
  clientName?: string;
  projectTitle: string;
  projectCategory?: string;
  items: LineItem[];
  subtotal?: number;
  discount?: number;
  taxPercent?: number;
  taxAmount?: number;
  totalAmount: number;
  paymentTerms?: string;
  validityDate?: string;
  notes?: string;
  termsAndConditions?: string;
  status: QuotationStatus;
  convertedProjectId?: string;
  convertedInvoiceId?: string;
  createdBy: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InvoiceRecord {
  id: string;
  referenceNumber: string;
  clientId: string;
  clientName?: string;
  projectId?: string;
  projectTitle?: string;
  invoiceDate: string;
  dueDate: string;
  items: LineItem[];
  subtotal?: number;
  discount?: number;
  taxAmount?: number;
  totalAmount: number;
  amountPaid: number;
  remainingBalance: number;
  paymentInstructions?: string;
  status: InvoiceStatus;
  createdBy: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  referenceNumber: string;
  clientId: string;
  clientName?: string;
  projectId?: string;
  invoiceId: string;
  invoiceReference?: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionId?: string;
  paymentDate: string;
  receivedBy?: string;
  notes?: string;
  createdBy: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface ExpenseRecord {
  id: string;
  referenceNumber: string;
  title: string;
  category: ExpenseCategory | string;
  amount: number;
  paymentDate: string;
  paymentMethod?: string;
  paidTo?: string;
  projectId?: string;
  projectTitle?: string;
  receiptName?: string;
  notes?: string;
  createdBy: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface ReminderRecord {
  id: string;
  title: string;
  description?: string;
  reminderType?: string;
  projectId?: string;
  clientId?: string;
  taskId?: string;
  date: string;
  time: string;
  timezone?: string;
  priority: PriorityLevel;
  assignedTo: string;
  assignedToName?: string;
  repeatOption: ReminderRepeat;
  customIntervalDays?: number;
  notificationMethod?: 'In-app' | 'Browser' | 'Sound + Browser' | 'All';
  status: ReminderStatus;
  snoozeUntil?: string;
  createdBy: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  category?: string;
  relatedType?: string;
  relatedId?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface CalendarEventRecord {
  id: string;
  title: string;
  description?: string;
  eventType: string;
  date: string;
  startTime?: string;
  endTime?: string;
  projectId?: string;
  clientId?: string;
  participantIds?: string[];
  createdBy: string;
  createdAt?: unknown;
}

export interface TeamMessageRecord {
  id: string;
  channelType: 'announcement' | 'project' | 'task' | 'direct' | 'general';
  channelId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  recipientId?: string;
  body: string;
  mentions?: string[];
  attachmentName?: string;
  createdAt?: unknown;
}

export interface DocumentRecord {
  id: string;
  fileName: string;
  mimeType?: string;
  fileSize?: number;
  entityType: 'Client' | 'Project' | 'Task' | 'Invoice' | 'Quotation' | 'Employee';
  entityId: string;
  entityLabel?: string;
  description?: string;
  externalUrl?: string;
  hasInlineContent?: boolean;
  uploadedBy: string;
  uploadedByName?: string;
  createdAt?: unknown;
}

export interface ActivityLogRecord {
  id: string;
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
  createdAt?: unknown;
}

export interface CompanySettings {
  companyName: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  businessInfo?: string;
  currency: string;
  timezone: string;
  primaryColor?: string;
  accentColor?: string;
  prefixes?: Record<EntityTypeCode, string>;
  reminderSound?: boolean;
  invoiceFooter?: string;
  quotationFooter?: string;
  updatedAt?: unknown;
}

export type NavPage =
  | 'dashboard'
  | 'projects'
  | 'tasks'
  | 'clients'
  | 'employees'
  | 'calendar'
  | 'reminders'
  | 'quotations'
  | 'invoices'
  | 'payments'
  | 'expenses'
  | 'communication'
  | 'documents'
  | 'reports'
  | 'activity_logs'
  | 'settings'
  | 'search';

export const PROJECT_CATEGORIES: ProjectCategory[] = [
  'Website Development',
  'Web Application',
  'E-commerce',
  'Software Development',
  'Digital Marketing',
  'Facebook Marketing',
  'Email Marketing',
  'SEO',
  'Website Management',
  'Automation',
  'Other',
];

export const PROJECT_STATUSES: ProjectStatus[] = [
  'Lead',
  'Quotation Sent',
  'Awaiting Approval',
  'Approved',
  'Not Started',
  'In Progress',
  'On Hold',
  'Under Review',
  'Revision Required',
  'Completed',
  'Delivered',
  'Cancelled',
];

export const TASK_STATUSES: TaskStatus[] = [
  'To Do',
  'Assigned',
  'In Progress',
  'Waiting',
  'Under Review',
  'Revision Required',
  'Completed',
  'Cancelled',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Hosting',
  'Domain',
  'Software Subscription',
  'Employee Salary',
  'Marketing',
  'Advertising',
  'Office Expenses',
  'Equipment',
  'Internet',
  'Other',
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Bank Transfer',
  'bKash',
  'Nagad',
  'Rocket',
  'Other',
];

export const BRAND_ASSETS = {
  logo: '/src/assets/images/codehustlers_logo_mark_1797442687606.jpg',
  avatarCeo: '/src/assets/images/avatar_ceo_1797442688158.jpg',
  avatarPm: '/src/assets/images/avatar_pm_1797442689253.jpg',
  avatarDev: '/src/assets/images/avatar_dev_1797442689052.jpg',
  avatarAccountant: '/src/assets/images/avatar_accountant_1797442689643.jpg',
};
