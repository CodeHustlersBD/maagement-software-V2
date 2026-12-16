import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  logOut,
  OperationType,
  signInWithGoogle,
  testConnection,
} from '../lib/firebase.ts';
import {
  createNotification,
  DEFAULT_COMPANY_SETTINGS,
  syncCurrentUserProfile,
  updateReminder,
} from '../lib/dataService.ts';
import { getNowTimeInTimezone, getTodayInTimezone, playAlarmChime } from '../lib/utils.ts';
import type {
  ActivityLogRecord,
  CalendarEventRecord,
  ClientRecord,
  CompanySettings,
  DocumentRecord,
  ExpenseRecord,
  InvoiceRecord,
  NavPage,
  NotificationRecord,
  PaymentRecord,
  ProjectRecord,
  QuotationRecord,
  ReminderRecord,
  TaskRecord,
  TeamMember,
  TeamMessageRecord,
  UserProfile,
} from '../types/erp.ts';

interface ToastItem {
  id: string;
  title: string;
  type: 'success' | 'error' | 'info';
}

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface AppContextValue {
  authReady: boolean;
  fbUser: FirebaseUser | null;
  profile: UserProfile | null;
  loadingData: boolean;
  isOnline: boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  selectedRecordId: string | null;
  setSelectedRecordId: (id: string | null) => void;
  navigateToRecord: (page: NavPage, recordId?: string | null) => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  searchHistory: string[];
  addSearchHistory: (term: string) => void;
  settings: CompanySettings;
  teamMembers: TeamMember[];
  users: UserProfile[];
  clients: ClientRecord[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  quotations: QuotationRecord[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  reminders: ReminderRecord[];
  notifications: NotificationRecord[];
  calendarEvents: CalendarEventRecord[];
  teamMessages: TeamMessageRecord[];
  documents: DocumentRecord[];
  activityLogs: ActivityLogRecord[];
  activeAlarms: ReminderRecord[];
  dismissAlarmBanner: (id: string) => void;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  showToast: (title: string, type?: 'success' | 'error' | 'info') => void;
  requestConfirm: (dialog: ConfirmDialogState) => void;
  canAccessFinance: boolean;
  isManagerOrCeo: boolean;
  isCeo: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ch_theme') : null;
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('ch_search_history');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventRecord[]>([]);
  const [teamMessages, setTeamMessages] = useState<TeamMessageRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [activeAlarms, setActiveAlarms] = useState<ReminderRecord[]>([]);
  const triggeredAlarmIdsRef = useRef<Set<string>>(new Set());

  const showToast = (title: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, title, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  };

  const requestConfirm = (dialog: ConfirmDialogState) => {
    setConfirmDialog(dialog);
  };

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('ch_theme', next);
      return next;
    });
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    testConnection();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (user) {
        setLoadingData(true);
        try {
          const synced = await syncCurrentUserProfile(user);
          setProfile(synced);
        } catch (err) {
          console.error('Failed to sync profile:', err);
          showToast('Failed to synchronize user profile.', 'error');
        } finally {
          setLoadingData(false);
          setAuthReady(true);
        }
      } else {
        setProfile(null);
        setClients([]);
        setProjects([]);
        setTasks([]);
        setQuotations([]);
        setInvoices([]);
        setPayments([]);
        setExpenses([]);
        setReminders([]);
        setNotifications([]);
        setCalendarEvents([]);
        setTeamMessages([]);
        setDocuments([]);
        setActivityLogs([]);
        setUsers([]);
        setTeamMembers([]);
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const isCeo = profile?.role === 'SUPER_ADMIN';
  const isManagerOrCeo = profile?.role === 'SUPER_ADMIN' || profile?.role === 'ADMIN';
  const canAccessFinance =
    profile?.role === 'SUPER_ADMIN' || profile?.role === 'ADMIN' || profile?.role === 'ACCOUNTANT';

  useEffect(() => {
    if (!authReady || !fbUser || !profile) return;
    const uid = fbUser.uid;
    const unsubs: (() => void)[] = [];

    // 1. Company Settings
    unsubs.push(
      onSnapshot(
        doc(db, 'company_settings', 'default'),
        (snap) => {
          if (snap.exists()) {
            setSettings({ ...DEFAULT_COMPANY_SETTINGS, ...(snap.data() as CompanySettings) });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'company_settings/default')
      )
    );

    // 2. Team directory
    unsubs.push(
      onSnapshot(
        query(collection(db, 'team_directory'), limit(100)),
        (snap) => {
          setTeamMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamMember, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'team_directory')
      )
    );

    // 3. Full users list (only admin/accountant)
    if (isManagerOrCeo || canAccessFinance) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(100)),
          (snap) => {
            setUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
    } else {
      setUsers([profile]);
    }

    // 4. Clients
    unsubs.push(
      onSnapshot(
        query(collection(db, 'clients'), limit(200)),
        (snap) => {
          setClients(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientRecord, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'clients')
      )
    );

    // 5. Projects (role-scoped)
    const projectsQ =
      isManagerOrCeo || canAccessFinance
        ? query(collection(db, 'projects'), limit(200))
        : query(collection(db, 'projects'), where('memberIds', 'array-contains', uid), limit(100));
    unsubs.push(
      onSnapshot(
        projectsQ,
        (snap) => {
          setProjects(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectRecord, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
      )
    );

    // 6. Tasks (role-scoped)
    const tasksQ = isManagerOrCeo
      ? query(collection(db, 'tasks'), limit(300))
      : query(collection(db, 'tasks'), where('assigneeIds', 'array-contains', uid), limit(200));
    unsubs.push(
      onSnapshot(
        tasksQ,
        (snap) => {
          setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskRecord, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
      )
    );

    // 7. Financial collections (strictly isolated from EMPLOYEE)
    if (canAccessFinance) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'quotations'), limit(200)),
          (snap) => {
            setQuotations(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuotationRecord, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'quotations')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'invoices'), limit(200)),
          (snap) => {
            setInvoices(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InvoiceRecord, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'invoices')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'payments'), limit(250)),
          (snap) => {
            setPayments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'expenses'), limit(250)),
          (snap) => {
            setExpenses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
        )
      );
    }

    // 8. Reminders
    const remindersQ = isManagerOrCeo
      ? query(collection(db, 'reminders'), limit(200))
      : query(collection(db, 'reminders'), where('assignedTo', '==', uid), limit(100));
    unsubs.push(
      onSnapshot(
        remindersQ,
        (snap) => {
          setReminders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReminderRecord, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'reminders')
      )
    );

    // 9. Notifications
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('userId', '==', uid), limit(60)),
        (snap) => {
          setNotifications(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    // 10. Calendar events
    unsubs.push(
      onSnapshot(
        query(collection(db, 'calendar_events'), limit(200)),
        (snap) => {
          setCalendarEvents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarEventRecord, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'calendar_events')
      )
    );

    // 11. Team messages
    unsubs.push(
      onSnapshot(
        query(collection(db, 'team_messages'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) => {
          setTeamMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamMessageRecord, 'id'>) })).reverse());
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'team_messages')
      )
    );

    // 12. Documents
    const docsQ =
      isManagerOrCeo || canAccessFinance
        ? query(collection(db, 'documents'), limit(200))
        : query(collection(db, 'documents'), where('uploadedBy', '==', uid), limit(100));
    unsubs.push(
      onSnapshot(
        docsQ,
        (snap) => {
          setDocuments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentRecord, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'documents')
      )
    );

    // 13. Activity Logs
    const logsQ =
      isManagerOrCeo || canAccessFinance
        ? query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(200))
        : query(collection(db, 'activity_logs'), where('actorId', '==', uid), limit(100));
    unsubs.push(
      onSnapshot(
        logsQ,
        (snap) => {
          setActivityLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogRecord, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'activity_logs')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, fbUser, profile?.uid, profile?.role, isManagerOrCeo, canAccessFinance]);

  // Scheduled Reminder & Alarm Engine (Asia/Dhaka default)
  useEffect(() => {
    if (!profile || reminders.length === 0) return;
    const checkReminders = () => {
      const tz = settings.timezone || 'Asia/Dhaka';
      const today = getTodayInTimezone(tz);
      const nowTime = getNowTimeInTimezone(tz);
      const nowMs = Date.now();

      for (const rem of reminders) {
        if (rem.status === 'Completed') continue;
        if (rem.assignedTo !== profile.uid && !isManagerOrCeo) continue;

        if (rem.status === 'Snoozed' && rem.snoozeUntil) {
          const snoozeMs = new Date(rem.snoozeUntil).getTime();
          if (nowMs < snoozeMs) continue;
        }

        const isDue = rem.date < today || (rem.date === today && rem.time <= nowTime);
        if (isDue && !triggeredAlarmIdsRef.current.has(rem.id)) {
          triggeredAlarmIdsRef.current.add(rem.id);
          setActiveAlarms((prev) => (prev.some((a) => a.id === rem.id) ? prev : [...prev, rem]));

          if (settings.reminderSound !== false && (rem.notificationMethod === 'Sound + Browser' || rem.notificationMethod === 'All' || !rem.notificationMethod)) {
            playAlarmChime();
          }

          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification(`CODEHUSTLERS Reminder: ${rem.title}`, {
                body: `${rem.date} ${rem.time} (${tz}) — ${rem.description || rem.reminderType || 'Scheduled Alert'}`,
              });
            } catch {
              // Ignore Notification error
            }
          }

          if (rem.status === 'Pending' && rem.date < today) {
            updateReminder(rem.id, { status: 'Overdue' }).catch(() => {});
          }

          createNotification({
            userId: profile.uid,
            title: `Reminder Due: ${rem.title}`,
            message: `Scheduled for ${rem.date} ${rem.time} (${tz})`,
            category: 'Reminder',
            relatedType: 'Reminder',
            relatedId: rem.id,
          });
        }
      }
    };

    checkReminders();
    const timer = setInterval(checkReminders, 15000);
    return () => clearInterval(timer);
  }, [reminders, profile?.uid, settings.timezone, settings.reminderSound, isManagerOrCeo]);

  const dismissAlarmBanner = (id: string) => {
    setActiveAlarms((prev) => prev.filter((a) => a.id !== id));
  };

  const navigateToRecord = (page: NavPage, recordId: string | null = null) => {
    setActivePage(page);
    setSelectedRecordId(recordId);
  };

  const addSearchHistory = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setSearchHistory((prev) => {
      const next = [clean, ...prev.filter((t) => t !== clean)].slice(0, 10);
      localStorage.setItem('ch_search_history', JSON.stringify(next));
      return next;
    });
  };

  const signIn = async () => {
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error('Sign in failed:', error);
      showToast('Sign in failed or popup was closed.', 'error');
    }
  };

  const signOutUser = async () => {
    await logOut();
    setActivePage('dashboard');
    setSelectedRecordId(null);
  };

  const value = useMemo<AppContextValue>(
    () => ({
      authReady,
      fbUser,
      profile,
      loadingData,
      isOnline,
      theme,
      toggleTheme,
      activePage,
      setActivePage,
      selectedRecordId,
      setSelectedRecordId,
      navigateToRecord,
      globalSearchQuery,
      setGlobalSearchQuery,
      searchHistory,
      addSearchHistory,
      settings,
      teamMembers,
      users,
      clients,
      projects,
      tasks,
      quotations,
      invoices,
      payments,
      expenses,
      reminders,
      notifications,
      calendarEvents,
      teamMessages,
      documents,
      activityLogs,
      activeAlarms,
      dismissAlarmBanner,
      signIn,
      signOutUser,
      showToast,
      requestConfirm,
      canAccessFinance,
      isManagerOrCeo,
      isCeo,
    }),
    [
      authReady,
      fbUser,
      profile,
      loadingData,
      isOnline,
      theme,
      activePage,
      selectedRecordId,
      globalSearchQuery,
      searchHistory,
      settings,
      teamMembers,
      users,
      clients,
      projects,
      tasks,
      quotations,
      invoices,
      payments,
      expenses,
      reminders,
      notifications,
      calendarEvents,
      teamMessages,
      documents,
      activityLogs,
      activeAlarms,
      canAccessFinance,
      isManagerOrCeo,
      isCeo,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}

      {/* Non-blocking Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-lg border text-sm font-medium shadow-lg transition-all ${
              t.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                : t.type === 'info'
                ? 'bg-slate-900 text-white border-slate-700'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
            }`}
          >
            {t.title}
          </div>
        ))}
      </div>

      {/* Confirmation Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 no-print">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
              {confirmDialog.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
              {confirmDialog.message}
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap ${
                  confirmDialog.danger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#0F2744] hover:bg-[#173963]'
                }`}
              >
                {confirmBusy ? 'Processing...' : confirmDialog.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
