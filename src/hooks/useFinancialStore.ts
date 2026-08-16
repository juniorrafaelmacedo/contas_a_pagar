import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  FinancialAssistantState,
  DailyRoutineItem,
  WeeklyScheduleItem,
  MonthlyDueItem,
  SpecialRuleItem,
  ContactItem,
  BankAccountItem,
  FolderPathItem,
  ExpenseTypeItem,
  WeeklyClosureRecord,
  DayOfWeekKey,
  HrExpenseItem,
} from '../types';
import { INITIAL_STATE } from '../data/initialData';
import { getISOWeekNumber } from '../utils/weekUtils';
import { db, isFirebaseConfigured, initFirebaseAuth } from '../lib/firebase';
import {
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  collection,
  deleteDoc,
} from 'firebase/firestore';

const STORAGE_KEY = 'mpp_treasury_financial_assistant_v1';
const WORKSPACE_DOC_ID = 'shared_main';

function sanitizeForFirestore<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (key, value) => {
      if (value === undefined) {
        return null;
      }
      return value;
    })
  );
}

function mergeWithStandardRoutines(routines: DailyRoutineItem[]): DailyRoutineItem[] {
  if (!routines || !routines.length) return INITIAL_STATE.dailyRoutines;
  const hasCashflow = routines.some(
    r => r.id === 'daily-cashflow' || r.title.toLowerCase().includes('cashflow') || r.title.toLowerCase().includes('cash flow')
  );
  if (!hasCashflow) {
    const cashflowItem = INITIAL_STATE.dailyRoutines.find(r => r.id === 'daily-cashflow');
    if (cashflowItem) {
      return [...routines, cashflowItem].sort((a, b) => (a.order || 0) - (b.order || 0));
    }
  }
  return routines;
}

function mergeWithStandardFolders(folders: FolderPathItem[]): FolderPathItem[] {
  if (!folders || !folders.length) return INITIAL_STATE.folderPaths;
  const hasCashflowFolder = folders.some(
    f => f.id === 'folder-cashflow' || f.name.toLowerCase().includes('cashflow')
  );
  if (!hasCashflowFolder) {
    const cfFolder = INITIAL_STATE.folderPaths.find(f => f.id === 'folder-cashflow');
    if (cfFolder) {
      return [...folders, cfFolder];
    }
  }
  return folders;
}

function sanitizeHrExpenses(expenses?: HrExpenseItem[]): HrExpenseItem[] {
  if (!Array.isArray(expenses)) return [];
  // Remove demo placeholders hr-1, hr-2, hr-3 and any initial mockup
  return expenses.filter(
    e => e && e.id !== 'hr-1' && e.id !== 'hr-2' && e.id !== 'hr-3' && !e.employeeName?.includes('Colaborador RH (Férias)')
  );
}

export function useFinancialStore() {
  const [syncStatus, setSyncStatus] = useState<'connected' | 'syncing' | 'offline'>(
    isFirebaseConfigured ? 'connected' : 'offline'
  );
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const isRemoteUpdateRef = useRef(false);

  const [state, setState] = useState<FinancialAssistantState>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          ...INITIAL_STATE,
          ...parsed,
          dailyRoutines: mergeWithStandardRoutines(parsed.dailyRoutines),
          weeklySchedules: parsed.weeklySchedules?.length ? parsed.weeklySchedules : INITIAL_STATE.weeklySchedules,
          monthlyDues: parsed.monthlyDues?.length ? parsed.monthlyDues : INITIAL_STATE.monthlyDues,
          specialRules: parsed.specialRules?.length ? parsed.specialRules : INITIAL_STATE.specialRules,
          contacts: parsed.contacts?.length ? parsed.contacts : INITIAL_STATE.contacts,
          bankAccounts: parsed.bankAccounts?.length ? parsed.bankAccounts : INITIAL_STATE.bankAccounts,
          folderPaths: mergeWithStandardFolders(parsed.folderPaths),
          expenseTypes: parsed.expenseTypes?.length ? parsed.expenseTypes : INITIAL_STATE.expenseTypes,
          weeklyClosures: Array.isArray(parsed.weeklyClosures) ? parsed.weeklyClosures : INITIAL_STATE.weeklyClosures,
          hrExpenses: sanitizeHrExpenses(parsed.hrExpenses),
          completedWeeklyByWeek: parsed.completedWeeklyByWeek || {},
        };
      }
    } catch (e) {
      console.error('Falha ao carregar localStorage:', e);
    }
    return INITIAL_STATE;
  });

  // Helper to sync whole workspace to Firestore
  const syncToCloud = useCallback(async (stateToSync: FinancialAssistantState) => {
    if (!isFirebaseConfigured || isRemoteUpdateRef.current) return;
    try {
      setSyncStatus('syncing');
      const workspaceRef = doc(db, 'treasury_workspace', WORKSPACE_DOC_ID);
      const payload = sanitizeForFirestore({
        dailyRoutines: stateToSync.dailyRoutines || [],
        weeklySchedules: stateToSync.weeklySchedules || [],
        monthlyDues: stateToSync.monthlyDues || [],
        specialRules: stateToSync.specialRules || [],
        contacts: stateToSync.contacts || [],
        bankAccounts: stateToSync.bankAccounts || [],
        folderPaths: stateToSync.folderPaths || [],
        expenseTypes: stateToSync.expenseTypes || [],
        hrExpenses: stateToSync.hrExpenses || [],
        completedDailyIds: stateToSync.completedDailyIds || [],
        completedWeeklyIds: stateToSync.completedWeeklyIds || [],
        completedWeeklyByWeek: stateToSync.completedWeeklyByWeek || {},
        completedMonthlyIds: stateToSync.completedMonthlyIds || [],
        customNotes: stateToSync.customNotes || [],
        weeklyClosures: stateToSync.weeklyClosures || [],
        lastCompletedDate: stateToSync.lastCompletedDate || new Date().toISOString().split('T')[0],
        lastUpdated: new Date().toISOString(),
      });
      await setDoc(workspaceRef, payload, { merge: true });
      setSyncStatus('connected');
      setLastSyncTime(new Date().toLocaleTimeString('pt-BR'));
    } catch (error) {
      console.error('Erro ao sincronizar com Firestore:', error);
      setSyncStatus('offline');
    }
  }, []);

  // Real-time Firestore Listeners (Workspace, HR Expenses, and Dedicated Collections)
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    let unsubWorkspace: (() => void) | undefined;
    let unsubClosures: (() => void) | undefined;
    let unsubHr: (() => void) | undefined;

    initFirebaseAuth()
      .then(() => {
        // 1. Workspace Listener
        const workspaceRef = doc(db, 'treasury_workspace', WORKSPACE_DOC_ID);
        unsubWorkspace = onSnapshot(
          workspaceRef,
          (docSnap) => {
            if (docSnap.exists()) {
              const cloudData = docSnap.data();
              isRemoteUpdateRef.current = true;
              setState(prev => {
                const cloudHrList = Array.isArray(cloudData.hrExpenses) ? sanitizeHrExpenses(cloudData.hrExpenses) : [];
                // Merge cloud HR expenses with current local items to prevent dropping unsynced items
                const hrMap = new Map<string, HrExpenseItem>();
                (prev.hrExpenses || []).forEach(h => hrMap.set(h.id, h));
                cloudHrList.forEach(h => hrMap.set(h.id, h));
                const mergedHrExpenses = Array.from(hrMap.values()).sort(
                  (a, b) => a.paymentDate.localeCompare(b.paymentDate)
                );

                const nextState: FinancialAssistantState = {
                  ...prev,
                  dailyRoutines: mergeWithStandardRoutines(cloudData.dailyRoutines || prev.dailyRoutines),
                  weeklySchedules: cloudData.weeklySchedules || prev.weeklySchedules,
                  monthlyDues: cloudData.monthlyDues || prev.monthlyDues,
                  specialRules: cloudData.specialRules || prev.specialRules,
                  contacts: cloudData.contacts || prev.contacts,
                  bankAccounts: cloudData.bankAccounts || prev.bankAccounts,
                  folderPaths: mergeWithStandardFolders(cloudData.folderPaths || prev.folderPaths),
                  expenseTypes: cloudData.expenseTypes || prev.expenseTypes,
                  hrExpenses: mergedHrExpenses,
                  completedDailyIds: Array.isArray(cloudData.completedDailyIds) ? cloudData.completedDailyIds : prev.completedDailyIds,
                  completedWeeklyIds: Array.isArray(cloudData.completedWeeklyIds) ? cloudData.completedWeeklyIds : prev.completedWeeklyIds,
                  completedWeeklyByWeek: cloudData.completedWeeklyByWeek || prev.completedWeeklyByWeek || {},
                  completedMonthlyIds: Array.isArray(cloudData.completedMonthlyIds) ? cloudData.completedMonthlyIds : prev.completedMonthlyIds,
                  customNotes: Array.isArray(cloudData.customNotes) ? cloudData.customNotes : prev.customNotes,
                  weeklyClosures: Array.isArray(cloudData.weeklyClosures)
                    ? cloudData.weeklyClosures
                    : prev.weeklyClosures,
                  lastCompletedDate: cloudData.lastCompletedDate || prev.lastCompletedDate || new Date().toISOString().split('T')[0],
                };
                try {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
                } catch (e) {
                  console.error(e);
                }
                return nextState;
              });
              setTimeout(() => {
                isRemoteUpdateRef.current = false;
              }, 400);
              setSyncStatus('connected');
              setLastSyncTime(new Date().toLocaleTimeString('pt-BR'));
            } else {
              // Document does not exist in Firestore yet -> seed with current state
              syncToCloud(state);
            }
          },
          (error) => {
            console.error('Erro no listener do Firestore (workspace):', error);
            setSyncStatus('offline');
          }
        );

        // 2. HR Expenses Collection Listener
        const hrColRef = collection(db, 'hr_expenses');
        unsubHr = onSnapshot(
          hrColRef,
          (querySnap) => {
            if (!querySnap.empty) {
              const remoteHrList: HrExpenseItem[] = [];
              querySnap.forEach(docSnap => {
                if (docSnap.exists()) {
                  remoteHrList.push(docSnap.data() as HrExpenseItem);
                }
              });

              if (remoteHrList.length > 0) {
                setState(prev => {
                  const currentMap = new Map<string, HrExpenseItem>();
                  (prev.hrExpenses || []).forEach(h => currentMap.set(h.id, h));
                  remoteHrList.forEach(h => currentMap.set(h.id, h));
                  const merged = Array.from(currentMap.values()).sort(
                    (a, b) => a.paymentDate.localeCompare(b.paymentDate)
                  );
                  const nextState = { ...prev, hrExpenses: merged };
                  try {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
                  } catch (e) {
                    console.error(e);
                  }
                  return nextState;
                });
              }
            }
          },
          (error) => {
            console.warn('Listener de hr_expenses info:', error.message);
          }
        );

        // 3. Weekly Closures Collection Listener
        const closuresColRef = collection(db, 'weekly_closures');
        unsubClosures = onSnapshot(
          closuresColRef,
          (querySnap) => {
            if (!querySnap.empty) {
              const remoteClosures: WeeklyClosureRecord[] = [];
              querySnap.forEach(docSnap => {
                if (docSnap.exists()) {
                  remoteClosures.push(docSnap.data() as WeeklyClosureRecord);
                }
              });

              if (remoteClosures.length > 0) {
                setState(prev => {
                  const currentMap = new Map<string, WeeklyClosureRecord>();
                  (prev.weeklyClosures || []).forEach(c => {
                    const key = `${c.year}_w${c.weekNumber}`;
                    currentMap.set(key, c);
                  });
                  remoteClosures.forEach(c => {
                    const key = `${c.year}_w${c.weekNumber}`;
                    currentMap.set(key, c);
                  });
                  const merged = Array.from(currentMap.values()).sort(
                    (a, b) => b.weekNumber - a.weekNumber
                  );
                  const nextState = { ...prev, weeklyClosures: merged };
                  try {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
                  } catch (e) {
                    console.error(e);
                  }
                  return nextState;
                });
              }
            }
          },
          (error) => {
            console.warn('Listener de weekly_closures info:', error.message);
          }
        );
      })
      .catch((err) => {
        console.error('Erro ao inicializar Firebase Auth:', err);
      });

    return () => {
      if (unsubWorkspace) unsubWorkspace();
      if (unsubClosures) unsubClosures();
      if (unsubHr) unsubHr();
    };
  }, [syncToCloud]);

  // Save to localStorage whenever state changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Falha ao salvar no localStorage:', e);
    }
  }, [state]);

  // Debounced Auto-sync local changes to Firestore Cloud
  useEffect(() => {
    if (!isFirebaseConfigured || isRemoteUpdateRef.current) return;
    const timer = setTimeout(() => {
      syncToCloud(state);
    }, 400);
    return () => clearTimeout(timer);
  }, [state, syncToCloud]);

  // Today's date calculations
  const today = useMemo(() => new Date(), []);
  const todayDateStr = useMemo(() => today.toISOString().split('T')[0], [today]);
  
  // Day of week key
  const currentDayKey = useMemo<DayOfWeekKey>(() => {
    const dayIndex = today.getDay(); // 0 = Sunday, 1 = Monday, etc.
    const map: Record<number, DayOfWeekKey> = {
      0: 'dom',
      1: 'seg',
      2: 'ter',
      3: 'qua',
      4: 'qui',
      5: 'sex',
      6: 'sab',
    };
    return map[dayIndex] || 'seg';
  }, [today]);

  const currentDayOfMonth = useMemo(() => today.getDate(), [today]);

  // Auto reset daily checklist on a brand new calendar day (only when day truly rolled over)
  useEffect(() => {
    if (state.lastCompletedDate && state.lastCompletedDate !== todayDateStr) {
      setState(prev => ({
        ...prev,
        completedDailyIds: [],
        lastCompletedDate: todayDateStr,
      }));
    }
  }, [state.lastCompletedDate, todayDateStr]);

  // Helper to get completed tasks for a specific week
  const getCompletedWeeklyIds = useCallback(
    (year: number, weekNumber: number): string[] => {
      const weekKey = `${year}_w${weekNumber}`;
      if (state.completedWeeklyByWeek && Array.isArray(state.completedWeeklyByWeek[weekKey])) {
        return state.completedWeeklyByWeek[weekKey];
      }
      // Check if there is an existing closure record
      const closure = (state.weeklyClosures || []).find(
        c => c.year === year && c.weekNumber === weekNumber
      );
      if (closure && Array.isArray(closure.completedTaskIds)) {
        return closure.completedTaskIds;
      }
      // If current week and has completedWeeklyIds
      const currentISO = getISOWeekNumber(new Date());
      if (
        year === currentISO.year &&
        weekNumber === currentISO.weekNumber &&
        Array.isArray(state.completedWeeklyIds)
      ) {
        return state.completedWeeklyIds;
      }
      return [];
    },
    [state.completedWeeklyByWeek, state.weeklyClosures, state.completedWeeklyIds]
  );

  // Actions for checklists
  const toggleDailyItem = useCallback((id: string) => {
    setState(prev => {
      const exists = prev.completedDailyIds.includes(id);
      return {
        ...prev,
        completedDailyIds: exists
          ? prev.completedDailyIds.filter(i => i !== id)
          : [...prev.completedDailyIds, id],
      };
    });
  }, []);

  const toggleWeeklyItem = useCallback(
    (id: string, weekNumber?: number, year?: number): { success: boolean; isClosed?: boolean; reason?: string } => {
      const currentISO = getISOWeekNumber(new Date());
      const targetYear = year ?? currentISO.year;
      const targetWeek = weekNumber ?? currentISO.weekNumber;
      const weekKey = `${targetYear}_w${targetWeek}`;

      let result: { success: boolean; isClosed?: boolean; reason?: string } = { success: true };

      setState(prev => {
        // Check if week is locked / closed
        const closure = (prev.weeklyClosures || []).find(
          c => c.year === targetYear && c.weekNumber === targetWeek
        );
        if (closure && closure.status === 'closed') {
          result = {
            success: false,
            isClosed: true,
            reason: `A Semana ${targetWeek}/${targetYear} já foi fechada. Para alterar tarefas, reabra o período.`,
          };
          return prev;
        }

        const byWeek = { ...(prev.completedWeeklyByWeek || {}) };
        let currentWeekList = byWeek[weekKey];

        if (!currentWeekList) {
          if (closure && Array.isArray(closure.completedTaskIds)) {
            currentWeekList = [...closure.completedTaskIds];
          } else if (
            targetYear === currentISO.year &&
            targetWeek === currentISO.weekNumber &&
            Array.isArray(prev.completedWeeklyIds)
          ) {
            currentWeekList = [...prev.completedWeeklyIds];
          } else {
            currentWeekList = [];
          }
        }

        const exists = currentWeekList.includes(id);
        const updatedList = exists
          ? currentWeekList.filter(i => i !== id)
          : [...currentWeekList, id];

        byWeek[weekKey] = updatedList;

        // If an in_progress closure exists for this week, update snapshot & count
        let updatedClosures = prev.weeklyClosures;
        if (closure) {
          updatedClosures = prev.weeklyClosures.map(c => {
            if (c.id === closure.id) {
              const newTasksSnapshot =
                c.tasksSnapshot?.map(t => ({
                  ...t,
                  completed: updatedList.includes(t.id),
                })) || [];
              return {
                ...c,
                completedTaskIds: updatedList,
                completedTasksCount: updatedList.length,
                tasksSnapshot: newTasksSnapshot,
              };
            }
            return c;
          });
        }

        const nextState: FinancialAssistantState = {
          ...prev,
          completedWeeklyByWeek: byWeek,
          completedWeeklyIds:
            targetYear === currentISO.year && targetWeek === currentISO.weekNumber
              ? updatedList
              : prev.completedWeeklyIds,
          weeklyClosures: updatedClosures,
        };

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.error(e);
        }
        return nextState;
      });

      return result;
    },
    []
  );

  const toggleMonthlyItem = useCallback((id: string) => {
    setState(prev => {
      const exists = prev.completedMonthlyIds.includes(id);
      return {
        ...prev,
        completedMonthlyIds: exists
          ? prev.completedMonthlyIds.filter(i => i !== id)
          : [...prev.completedMonthlyIds, id],
      };
    });
  }, []);

  const resetDailyChecklist = useCallback(() => {
    setState(prev => ({
      ...prev,
      completedDailyIds: [],
    }));
  }, []);

  const resetWeeklyChecklist = useCallback((weekNumber?: number, year?: number) => {
    const currentISO = getISOWeekNumber(new Date());
    const targetYear = year ?? currentISO.year;
    const targetWeek = weekNumber ?? currentISO.weekNumber;
    const weekKey = `${targetYear}_w${targetWeek}`;

    setState(prev => {
      const closure = (prev.weeklyClosures || []).find(
        c => c.year === targetYear && c.weekNumber === targetWeek
      );
      if (closure && closure.status === 'closed') {
        return prev;
      }

      const byWeek = { ...(prev.completedWeeklyByWeek || {}) };
      byWeek[weekKey] = [];

      const nextState = {
        ...prev,
        completedWeeklyByWeek: byWeek,
        completedWeeklyIds:
          targetYear === currentISO.year && targetWeek === currentISO.weekNumber
            ? []
            : prev.completedWeeklyIds,
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch (e) {
        console.error(e);
      }
      return nextState;
    });
  }, []);

  const resetMonthlyChecklist = useCallback(() => {
    setState(prev => ({
      ...prev,
      completedMonthlyIds: [],
    }));
  }, []);

  // Add Item actions
  const addDailyRoutine = useCallback((item: Omit<DailyRoutineItem, 'id' | 'order'>) => {
    setState(prev => {
      const newItem: DailyRoutineItem = {
        ...item,
        id: 'daily-' + Date.now(),
        order: prev.dailyRoutines.length + 1,
      };
      return {
        ...prev,
        dailyRoutines: [...prev.dailyRoutines, newItem],
      };
    });
  }, []);

  const addWeeklySchedule = useCallback((item: Omit<WeeklyScheduleItem, 'id'>) => {
    setState(prev => {
      const newItem: WeeklyScheduleItem = {
        ...item,
        id: 'weekly-' + Date.now(),
      };
      return {
        ...prev,
        weeklySchedules: [...prev.weeklySchedules, newItem],
      };
    });
  }, []);

  const addSpecialRule = useCallback((item: Omit<SpecialRuleItem, 'id'>) => {
    setState(prev => {
      const newItem: SpecialRuleItem = {
        ...item,
        id: 'rule-' + Date.now(),
      };
      return {
        ...prev,
        specialRules: [newItem, ...prev.specialRules],
      };
    });
  }, []);

  const addContact = useCallback((item: Omit<ContactItem, 'id'>) => {
    setState(prev => {
      const newItem: ContactItem = {
        ...item,
        id: 'contact-' + Date.now(),
      };
      return {
        ...prev,
        contacts: [...prev.contacts, newItem],
      };
    });
  }, []);

  const addBankAccount = useCallback((item: Omit<BankAccountItem, 'id'>) => {
    setState(prev => {
      const newItem: BankAccountItem = {
        ...item,
        id: 'bank-' + Date.now(),
      };
      return {
        ...prev,
        bankAccounts: [...prev.bankAccounts, newItem],
      };
    });
  }, []);

  const addFolderPath = useCallback((item: Omit<FolderPathItem, 'id'>) => {
    setState(prev => {
      const newItem: FolderPathItem = {
        ...item,
        id: 'folder-' + Date.now(),
      };
      return {
        ...prev,
        folderPaths: [...prev.folderPaths, newItem],
      };
    });
  }, []);

  // Guideline / Step management for Daily Routines
  const addDailyRoutineGuideline = useCallback((routineId: string, guidelineText: string) => {
    if (!guidelineText.trim()) return;
    setState(prev => ({
      ...prev,
      dailyRoutines: prev.dailyRoutines.map(r => {
        if (r.id !== routineId) return r;
        const currentSteps = r.actionableSteps || [];
        return {
          ...r,
          actionableSteps: [...currentSteps, guidelineText.trim()],
        };
      }),
    }));
  }, []);

  const removeDailyRoutineGuideline = useCallback((routineId: string, stepIndex: number) => {
    setState(prev => ({
      ...prev,
      dailyRoutines: prev.dailyRoutines.map(r => {
        if (r.id !== routineId) return r;
        const currentSteps = r.actionableSteps || [];
        return {
          ...r,
          actionableSteps: currentSteps.filter((_, idx) => idx !== stepIndex),
        };
      }),
    }));
  }, []);

  const editDailyRoutineGuideline = useCallback((routineId: string, stepIndex: number, newText: string) => {
    if (!newText.trim()) return;
    setState(prev => ({
      ...prev,
      dailyRoutines: prev.dailyRoutines.map(r => {
        if (r.id !== routineId) return r;
        const currentSteps = r.actionableSteps || [];
        return {
          ...r,
          actionableSteps: currentSteps.map((step, idx) => (idx === stepIndex ? newText.trim() : step)),
        };
      }),
    }));
  }, []);

  const updateDailyRoutine = useCallback((id: string, updated: Partial<DailyRoutineItem>) => {
    setState(prev => ({
      ...prev,
      dailyRoutines: prev.dailyRoutines.map(r => (r.id === id ? { ...r, ...updated } : r)),
    }));
  }, []);

  // Guideline / Step management for Weekly Schedules
  const addWeeklyScheduleGuideline = useCallback((scheduleId: string, guidelineText: string) => {
    if (!guidelineText.trim()) return;
    setState(prev => ({
      ...prev,
      weeklySchedules: prev.weeklySchedules.map(w => {
        if (w.id !== scheduleId) return w;
        const currentSteps = w.actionableSteps || [];
        return {
          ...w,
          actionableSteps: [...currentSteps, guidelineText.trim()],
        };
      }),
    }));
  }, []);

  const removeWeeklyScheduleGuideline = useCallback((scheduleId: string, stepIndex: number) => {
    setState(prev => ({
      ...prev,
      weeklySchedules: prev.weeklySchedules.map(w => {
        if (w.id !== scheduleId) return w;
        const currentSteps = w.actionableSteps || [];
        return {
          ...w,
          actionableSteps: currentSteps.filter((_, idx) => idx !== stepIndex),
        };
      }),
    }));
  }, []);

  const updateWeeklySchedule = useCallback((id: string, updated: Partial<WeeklyScheduleItem>) => {
    setState(prev => ({
      ...prev,
      weeklySchedules: prev.weeklySchedules.map(w => (w.id === id ? { ...w, ...updated } : w)),
    }));
  }, []);

  // Guideline / Step management for Monthly Dues
  const addMonthlyDueGuideline = useCallback((dueId: string, guidelineText: string) => {
    if (!guidelineText.trim()) return;
    setState(prev => ({
      ...prev,
      monthlyDues: prev.monthlyDues.map(m => {
        if (m.id !== dueId) return m;
        const currentSteps = m.actionableSteps || [];
        return {
          ...m,
          actionableSteps: [...currentSteps, guidelineText.trim()],
        };
      }),
    }));
  }, []);

  const removeMonthlyDueGuideline = useCallback((dueId: string, stepIndex: number) => {
    setState(prev => ({
      ...prev,
      monthlyDues: prev.monthlyDues.map(m => {
        if (m.id !== dueId) return m;
        const currentSteps = m.actionableSteps || [];
        return {
          ...m,
          actionableSteps: currentSteps.filter((_, idx) => idx !== stepIndex),
        };
      }),
    }));
  }, []);

  const updateMonthlyDue = useCallback((id: string, updated: Partial<MonthlyDueItem>) => {
    setState(prev => ({
      ...prev,
      monthlyDues: prev.monthlyDues.map(m => (m.id === id ? { ...m, ...updated } : m)),
    }));
  }, []);

  const updateSpecialRule = useCallback((id: string, updated: Partial<SpecialRuleItem>) => {
    setState(prev => ({
      ...prev,
      specialRules: prev.specialRules.map(r => (r.id === id ? { ...r, ...updated } : r)),
    }));
  }, []);

  const addMonthlyDue = useCallback((item: Omit<MonthlyDueItem, 'id'>) => {
    setState(prev => {
      const newItem: MonthlyDueItem = {
        ...item,
        id: 'monthly-' + Date.now(),
      };
      return {
        ...prev,
        monthlyDues: [...prev.monthlyDues, newItem],
      };
    });
  }, []);

  const removeMonthlyDue = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      monthlyDues: prev.monthlyDues.filter(m => m.id !== id),
      completedMonthlyIds: prev.completedMonthlyIds.filter(i => i !== id),
    }));
  }, []);

  const removeBankAccount = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      bankAccounts: prev.bankAccounts.filter(b => b.id !== id),
    }));
  }, []);

  const removeFolderPath = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      folderPaths: prev.folderPaths.filter(f => f.id !== id),
    }));
  }, []);

  const updateBankAccount = useCallback((id: string, updated: Partial<BankAccountItem>) => {
    setState(prev => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map(b => (b.id === id ? { ...b, ...updated } : b)),
    }));
  }, []);

  const updateFolderPath = useCallback((id: string, updated: Partial<FolderPathItem>) => {
    setState(prev => ({
      ...prev,
      folderPaths: prev.folderPaths.map(f => (f.id === id ? { ...f, ...updated } : f)),
    }));
  }, []);

  const updateContact = useCallback((id: string, updated: Partial<ContactItem>) => {
    setState(prev => ({
      ...prev,
      contacts: prev.contacts.map(c => (c.id === id ? { ...c, ...updated } : c)),
    }));
  }, []);

  // Remove actions
  const removeSpecialRule = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      specialRules: prev.specialRules.filter(r => r.id !== id),
    }));
  }, []);

  const removeDailyRoutine = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      dailyRoutines: prev.dailyRoutines.filter(r => r.id !== id),
      completedDailyIds: prev.completedDailyIds.filter(i => i !== id),
    }));
  }, []);

  const removeWeeklySchedule = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      weeklySchedules: prev.weeklySchedules.filter(r => r.id !== id),
      completedWeeklyIds: prev.completedWeeklyIds.filter(i => i !== id),
    }));
  }, []);

  const removeContact = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      contacts: prev.contacts.filter(c => c.id !== id),
    }));
  }, []);

  // Expense Types Actions
  const addExpenseType = useCallback((item: Omit<ExpenseTypeItem, 'id'>) => {
    const newItem: ExpenseTypeItem = {
      ...item,
      id: `exp-custom-${Date.now()}`,
    };
    setState(prev => ({
      ...prev,
      expenseTypes: [newItem, ...(prev.expenseTypes || [])],
    }));
  }, []);

  const updateExpenseType = useCallback((id: string, updated: Partial<ExpenseTypeItem>) => {
    setState(prev => ({
      ...prev,
      expenseTypes: (prev.expenseTypes || []).map(exp => (exp.id === id ? { ...exp, ...updated } : exp)),
    }));
  }, []);

  const removeExpenseType = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      expenseTypes: (prev.expenseTypes || []).filter(exp => exp.id !== id),
    }));
  }, []);

  const resetExpenseTypesToDefault = useCallback(() => {
    if (window.confirm('Deseja restaurar a lista original de 74 tipos de despesas corporativas (PT/EN)?')) {
      setState(prev => ({
        ...prev,
        expenseTypes: INITIAL_STATE.expenseTypes,
      }));
    }
  }, []);

  // HR Expenses Actions
  const addHrExpense = useCallback(
    (item: Omit<HrExpenseItem, 'id' | 'createdAt'>) => {
      const newId = 'hr-' + Date.now();
      const newItem: HrExpenseItem = {
        ...item,
        id: newId,
        createdAt: new Date().toISOString(),
      };

      setState(prev => {
        const nextList = [newItem, ...(prev.hrExpenses || []).filter(e => e.id !== newId)];
        const nextState = {
          ...prev,
          hrExpenses: nextList,
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.error(e);
        }

        // Direct write to dedicated hr_expenses Firestore collection
        if (isFirebaseConfigured) {
          const expenseDocRef = doc(db, 'hr_expenses', newId);
          setDoc(expenseDocRef, sanitizeForFirestore(newItem), { merge: true }).catch(err => {
            console.error('Erro ao salvar em hr_expenses collection:', err);
          });
        }

        syncToCloud(nextState);
        return nextState;
      });
      return newItem;
    },
    [syncToCloud]
  );

  const updateHrExpense = useCallback(
    (id: string, updated: Partial<HrExpenseItem>) => {
      setState(prev => {
        let updatedRecord: HrExpenseItem | null = null;
        const nextList = (prev.hrExpenses || []).map(exp => {
          if (exp.id !== id) return exp;
          updatedRecord = { ...exp, ...updated };
          return updatedRecord;
        });

        if (updatedRecord && isFirebaseConfigured) {
          const expenseDocRef = doc(db, 'hr_expenses', id);
          setDoc(expenseDocRef, sanitizeForFirestore(updatedRecord), { merge: true }).catch(err => {
            console.error('Erro ao atualizar em hr_expenses collection:', err);
          });
        }

        const nextState = {
          ...prev,
          hrExpenses: nextList,
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.error(e);
        }
        syncToCloud(nextState);
        return nextState;
      });
    },
    [syncToCloud]
  );

  const removeHrExpense = useCallback(
    (id: string) => {
      setState(prev => {
        const nextList = (prev.hrExpenses || []).filter(exp => exp.id !== id);
        const nextState = {
          ...prev,
          hrExpenses: nextList,
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.error(e);
        }
        if (isFirebaseConfigured) {
          const expenseDocRef = doc(db, 'hr_expenses', id);
          deleteDoc(expenseDocRef).catch(err => {
            console.error('Erro ao excluir em hr_expenses collection:', err);
          });
        }
        syncToCloud(nextState);
        return nextState;
      });
    },
    [syncToCloud]
  );

  const toggleHrExpenseStatus = useCallback(
    (id: string) => {
      setState(prev => {
        let toggledRecord: HrExpenseItem | null = null;
        const nextList = (prev.hrExpenses || []).map(exp => {
          if (exp.id !== id) return exp;
          const newStatus = exp.status === 'paid' ? 'pending' : 'paid';
          toggledRecord = {
            ...exp,
            status: newStatus,
            paidAt: newStatus === 'paid' ? new Date().toISOString() : undefined,
          };
          return toggledRecord;
        });

        if (toggledRecord && isFirebaseConfigured) {
          const expenseDocRef = doc(db, 'hr_expenses', id);
          setDoc(expenseDocRef, sanitizeForFirestore(toggledRecord), { merge: true }).catch(err => {
            console.error('Erro ao atualizar status em hr_expenses collection:', err);
          });
        }

        const nextState = {
          ...prev,
          hrExpenses: nextList,
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.error(e);
        }
        syncToCloud(nextState);
        return nextState;
      });
    },
    [syncToCloud]
  );

  const clearAllHrExpenses = useCallback(() => {
    setState(prev => {
      const existingItems = prev.hrExpenses || [];
      const nextState = {
        ...prev,
        hrExpenses: [],
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch (e) {
        console.error(e);
      }
      // Clean up dedicated collection documents in Firestore
      if (isFirebaseConfigured && existingItems.length > 0) {
        existingItems.forEach(item => {
          const expenseDocRef = doc(db, 'hr_expenses', item.id);
          deleteDoc(expenseDocRef).catch(err => {
            console.warn('Erro ao deletar documento individual de hr_expenses:', err);
          });
        });
      }
      syncToCloud(nextState);
      return nextState;
    });
  }, [syncToCloud]);


  // Weekly Closures Actions
  const saveWeeklyClosure = useCallback(
    (closureData: Omit<WeeklyClosureRecord, 'id' | 'closedAt'>) => {
      const now = new Date().toISOString();
      const docId = `closure_${closureData.year}_w${closureData.weekNumber}`;
      const weekKey = `${closureData.year}_w${closureData.weekNumber}`;
      const newRecord: WeeklyClosureRecord = {
        ...closureData,
        id: docId,
        closedAt: now,
      };

      setState(prev => {
        const existingList = prev.weeklyClosures || [];
        // Replace existing closure for the same year and weekNumber or prepend new
        const filtered = existingList.filter(
          c => !(c.year === closureData.year && c.weekNumber === closureData.weekNumber) && c.id !== docId
        );
        const updatedClosures = [newRecord, ...filtered];

        // Also ensure completedWeeklyByWeek has these task IDs
        const byWeek = { ...(prev.completedWeeklyByWeek || {}) };
        byWeek[weekKey] = [...closureData.completedTaskIds];

        const nextState = {
          ...prev,
          weeklyClosures: updatedClosures,
          completedWeeklyByWeek: byWeek,
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.error('Falha ao salvar fechamento no localStorage:', e);
        }

        // Direct write to dedicated weekly_closures collection
        if (isFirebaseConfigured) {
          const closureDocRef = doc(db, 'weekly_closures', docId);
          setDoc(closureDocRef, sanitizeForFirestore(newRecord), { merge: true }).catch(err => {
            console.error('Erro ao salvar em weekly_closures collection:', err);
          });
        }

        // Sync to main workspace document
        syncToCloud(nextState);
        return nextState;
      });
      return newRecord;
    },
    [syncToCloud]
  );

  const reopenWeeklyClosure = useCallback(
    (year: number, weekNumber: number, userName?: string) => {
      const weekKey = `${year}_w${weekNumber}`;
      const docId = `closure_${year}_w${weekNumber}`;

      setState(prev => {
        const existing = (prev.weeklyClosures || []).find(
          c => c.year === year && c.weekNumber === weekNumber
        );
        if (!existing) return prev;

        const updatedClosure: WeeklyClosureRecord = {
          ...existing,
          status: 'in_progress',
          reopenedAt: new Date().toISOString(),
          reopenedBy: userName || 'Tesouraria',
        };

        const byWeek = { ...(prev.completedWeeklyByWeek || {}) };
        if (!byWeek[weekKey] && existing.completedTaskIds) {
          byWeek[weekKey] = [...existing.completedTaskIds];
        }

        const updatedClosures = prev.weeklyClosures.map(c =>
          c.id === existing.id ? updatedClosure : c
        );

        const nextState = {
          ...prev,
          weeklyClosures: updatedClosures,
          completedWeeklyByWeek: byWeek,
        };

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.error(e);
        }

        if (isFirebaseConfigured) {
          const closureDocRef = doc(db, 'weekly_closures', existing.id || docId);
          setDoc(closureDocRef, sanitizeForFirestore(updatedClosure), { merge: true }).catch(err => {
            console.error('Erro ao reabrir semana no Firestore:', err);
          });
        }

        syncToCloud(nextState);
        return nextState;
      });
    },
    [syncToCloud]
  );

  const lockWeeklyClosure = useCallback(
    (year: number, weekNumber: number) => {
      const docId = `closure_${year}_w${weekNumber}`;

      setState(prev => {
        const existing = (prev.weeklyClosures || []).find(
          c => c.year === year && c.weekNumber === weekNumber
        );
        if (!existing) return prev;

        const updatedClosure: WeeklyClosureRecord = {
          ...existing,
          status: 'closed',
        };

        const updatedClosures = prev.weeklyClosures.map(c =>
          c.id === existing.id ? updatedClosure : c
        );

        const nextState = {
          ...prev,
          weeklyClosures: updatedClosures,
        };

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.error(e);
        }

        if (isFirebaseConfigured) {
          const closureDocRef = doc(db, 'weekly_closures', existing.id || docId);
          setDoc(closureDocRef, sanitizeForFirestore(updatedClosure), { merge: true }).catch(err => {
            console.error('Erro ao fechar semana no Firestore:', err);
          });
        }

        syncToCloud(nextState);
        return nextState;
      });
    },
    [syncToCloud]
  );

  const updateWeeklyClosure = useCallback((id: string, updated: Partial<WeeklyClosureRecord>) => {
    setState(prev => {
      const updatedClosures = (prev.weeklyClosures || []).map(c =>
        c.id === id ? { ...c, ...updated } : c
      );
      const nextState = {
        ...prev,
        weeklyClosures: updatedClosures,
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch (e) {
        console.error('Falha ao atualizar fechamento no localStorage:', e);
      }

      if (isFirebaseConfigured) {
        const closureDocRef = doc(db, 'weekly_closures', id);
        setDoc(closureDocRef, sanitizeForFirestore(updated), { merge: true }).catch(err => {
          console.error('Erro ao atualizar em weekly_closures collection:', err);
        });
      }

      syncToCloud(nextState);
      return nextState;
    });
  }, [syncToCloud]);

  const deleteWeeklyClosure = useCallback((id: string) => {
    setState(prev => {
      const updatedClosures = (prev.weeklyClosures || []).filter(c => c.id !== id);
      const nextState = {
        ...prev,
        weeklyClosures: updatedClosures,
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch (e) {
        console.error('Falha ao excluir fechamento no localStorage:', e);
      }

      if (isFirebaseConfigured) {
        const closureDocRef = doc(db, 'weekly_closures', id);
        deleteDoc(closureDocRef).catch(err => {
          console.error('Erro ao excluir em weekly_closures collection:', err);
        });
      }

      syncToCloud(nextState);
      return nextState;
    });
  }, [syncToCloud]);

  // Reset to factory defaults
  const resetToFactoryDefaults = useCallback(() => {
    if (window.confirm('Tem certeza que deseja restaurar as anotações e rotinas padrão da empresa? Suas modificações manuais serão redefinidas.')) {
      setState(INITIAL_STATE);
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  // Export / Import
  const exportDataJson = useCallback(() => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `rotina_financeira_mpp_treasury_${todayDateStr}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }, [state, todayDateStr]);

  const importDataJson = useCallback((jsonString: string) => {
    try {
      const parsed = JSON.parse(jsonString);
      if (parsed.dailyRoutines || parsed.specialRules) {
        setState(prev => ({
          ...prev,
          ...parsed,
        }));
        return { success: true, message: 'Dados importados com sucesso!' };
      }
      return { success: false, message: 'Arquivo JSON inválido para a estrutura de rotina financeira.' };
    } catch (e: any) {
      return { success: false, message: 'Erro ao analisar arquivo: ' + e.message };
    }
  }, []);

  return {
    state,
    today,
    todayDateStr,
    currentDayKey,
    currentDayOfMonth,
    toggleDailyItem,
    toggleWeeklyItem,
    toggleMonthlyItem,
    resetDailyChecklist,
    resetWeeklyChecklist,
    resetMonthlyChecklist,
    addDailyRoutine,
    addDailyRoutineGuideline,
    removeDailyRoutineGuideline,
    editDailyRoutineGuideline,
    updateDailyRoutine,
    addWeeklySchedule,
    addWeeklyScheduleGuideline,
    removeWeeklyScheduleGuideline,
    updateWeeklySchedule,
    addMonthlyDue,
    removeMonthlyDue,
    addMonthlyDueGuideline,
    removeMonthlyDueGuideline,
    updateMonthlyDue,
    addSpecialRule,
    updateSpecialRule,
    addContact,
    updateContact,
    addBankAccount,
    updateBankAccount,
    addFolderPath,
    updateFolderPath,
    removeSpecialRule,
    removeDailyRoutine,
    removeWeeklySchedule,
    removeContact,
    removeBankAccount,
    removeFolderPath,
    addExpenseType,
    updateExpenseType,
    removeExpenseType,
    resetExpenseTypesToDefault,
    addHrExpense,
    updateHrExpense,
    removeHrExpense,
    toggleHrExpenseStatus,
    clearAllHrExpenses,
    getCompletedWeeklyIds,
    saveWeeklyClosure,
    reopenWeeklyClosure,
    lockWeeklyClosure,
    updateWeeklyClosure,
    deleteWeeklyClosure,
    resetToFactoryDefaults,
    exportDataJson,
    importDataJson,
    syncStatus,
    lastSyncTime,
    forceSyncCloud: () => syncToCloud(state),
  };
}
