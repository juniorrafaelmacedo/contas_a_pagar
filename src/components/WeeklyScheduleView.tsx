import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Clock,
  Send,
  CreditCard,
  RotateCcw,
  Plus,
  Trash2,
  ArrowRight,
  FileCheck2,
  ChevronLeft,
  ChevronRight,
  Layers,
  CalendarDays,
  Sparkles,
  Check,
  Lock,
  Unlock,
  ShieldCheck,
  Users,
  Building,
  DollarSign,
  ArrowUpRight,
} from 'lucide-react';
import { WeeklyScheduleItem, WeeklyClosureRecord, DayOfWeekKey, HrExpenseItem } from '../types';
import {
  getISOWeekNumber,
  getWeekPeriodInfo,
  getAllWeeksOfYear,
  WeekPeriodInfo,
  formatBRLCurrency,
  formatDateToBR,
  isDateInWeek,
  getDayOfWeekKeyFromDate,
} from '../utils/weekUtils';

interface WeeklyScheduleViewProps {
  weeklySchedules: WeeklyScheduleItem[];
  completedWeeklyIds: string[];
  completedWeeklyByWeek?: Record<string, string[]>;
  currentDayKey: DayOfWeekKey;
  weeklyClosures?: WeeklyClosureRecord[];
  hrExpenses?: HrExpenseItem[];
  onToggleWeeklyItem: (id: string, weekNumber?: number, year?: number) => { success: boolean; isClosed?: boolean; reason?: string } | void;
  onResetWeeklyChecklist: (weekNumber?: number, year?: number) => void;
  onAddWeeklySchedule: (item: Omit<WeeklyScheduleItem, 'id'>) => void;
  onDeleteWeeklySchedule: (id: string) => void;
  onAddWeeklyGuideline?: (scheduleId: string, guidelineText: string) => void;
  onRemoveWeeklyGuideline?: (scheduleId: string, stepIndex: number) => void;
  onUpdateWeeklySchedule?: (id: string, updated: Partial<WeeklyScheduleItem>) => void;
  onOpenClosureModal?: (weekNum: number) => void;
  onNavigateToClosures?: () => void;
  onReopenWeeklyClosure?: (year: number, weekNumber: number) => void;
  onLockWeeklyClosure?: (year: number, weekNumber: number) => void;
  onToggleHrExpenseStatus?: (id: string) => void;
  onNavigateToHrExpenses?: () => void;
  targetWeekNumber?: number;
}

export const WeeklyScheduleView: React.FC<WeeklyScheduleViewProps> = ({
  weeklySchedules,
  completedWeeklyIds,
  completedWeeklyByWeek = {},
  currentDayKey,
  weeklyClosures = [],
  hrExpenses = [],
  onToggleWeeklyItem,
  onResetWeeklyChecklist,
  onAddWeeklySchedule,
  onDeleteWeeklySchedule,
  onAddWeeklyGuideline,
  onRemoveWeeklyGuideline,
  onUpdateWeeklySchedule,
  onOpenClosureModal,
  onNavigateToClosures,
  onReopenWeeklyClosure,
  onLockWeeklyClosure,
  onToggleHrExpenseStatus,
  onNavigateToHrExpenses,
  targetWeekNumber,
}) => {

  const [filterDay, setFilterDay] = useState<DayOfWeekKey | 'all'>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeekKey>('qua');
  const [criticalRule, setCriticalRule] = useState('');
  const [dueTime, setDueTime] = useState('14:00');
  const [badgeText, setBadgeText] = useState('Semanal');

  // Week of the year state
  const currentISO = useMemo(() => getISOWeekNumber(new Date()), []);
  const [selectedWeekNumber, setSelectedWeekNumber] = useState<number>(() => {
    return targetWeekNumber || currentISO.weekNumber;
  });
  const selectedYear = currentISO.year;

  // Sync if targetWeekNumber changes from outside navigation
  useEffect(() => {
    if (targetWeekNumber && targetWeekNumber >= 1 && targetWeekNumber <= 53) {
      setSelectedWeekNumber(targetWeekNumber);
    }
  }, [targetWeekNumber]);

  // Calculate selected week details
  const selectedWeekInfo: WeekPeriodInfo = useMemo(() => {
    return getWeekPeriodInfo(selectedWeekNumber, selectedYear);
  }, [selectedWeekNumber, selectedYear]);

  // HR Expenses for the selected week
  const hrExpensesForWeek = useMemo(() => {
    return (hrExpenses || []).filter(item => {
      return isDateInWeek(item.paymentDate, selectedWeekNumber, selectedYear);
    });
  }, [hrExpenses, selectedWeekNumber, selectedYear]);

  const hrWeekTotalAmount = useMemo(() => {
    return hrExpensesForWeek.reduce((sum, item) => sum + (item.amount || 0), 0);
  }, [hrExpensesForWeek]);

  const hrWeekPendingAmount = useMemo(() => {
    return hrExpensesForWeek
      .filter(i => i.status !== 'paid')
      .reduce((sum, item) => sum + (item.amount || 0), 0);
  }, [hrExpensesForWeek]);

  const hrWeekPaidAmount = useMemo(() => {
    return hrExpensesForWeek
      .filter(i => i.status === 'paid')
      .reduce((sum, item) => sum + (item.amount || 0), 0);
  }, [hrExpensesForWeek]);


  // List of all weeks of the year for selector
  const allWeeks = useMemo(() => getAllWeeksOfYear(selectedYear), [selectedYear]);

  // Inline orientation states for weekly items
  const [inlineGuidelineInputs, setInlineGuidelineInputs] = useState<Record<string, string>>({});
  const [activeInlineFormId, setActiveInlineFormId] = useState<string | null>(null);

  const daysList: { key: DayOfWeekKey; name: string; short: string; dateFormatted?: string }[] = [
    { key: 'seg', name: 'Segunda-feira', short: 'SEG', dateFormatted: selectedWeekInfo.mondayFormatted },
    { key: 'ter', name: 'Terça-feira', short: 'TER', dateFormatted: selectedWeekInfo.tuesdayFormatted },
    { key: 'qua', name: 'Quarta-feira', short: 'QUA', dateFormatted: selectedWeekInfo.wednesdayFormatted },
    { key: 'qui', name: 'Quinta-feira', short: 'QUI', dateFormatted: selectedWeekInfo.thursdayFormatted },
    { key: 'sex', name: 'Sexta-feira', short: 'SEX', dateFormatted: selectedWeekInfo.fridayFormatted },
    { key: 'sab', name: 'Sábado', short: 'SÁB', dateFormatted: selectedWeekInfo.saturdayFormatted },
    { key: 'dom', name: 'Domingo', short: 'DOM', dateFormatted: selectedWeekInfo.sundayFormatted },
  ];

  const handlePrevWeek = () => {
    setSelectedWeekNumber(prev => (prev > 1 ? prev - 1 : 52));
  };

  const handleNextWeek = () => {
    setSelectedWeekNumber(prev => (prev < 52 ? prev + 1 : 1));
  };

  const handleSetCurrentWeek = () => {
    setSelectedWeekNumber(currentISO.weekNumber);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const dayObj = daysList.find(d => d.key === dayOfWeek) || { name: 'Semanal' };

    onAddWeeklySchedule({
      title: title.trim(),
      description: description.trim() || 'Tarefa semanal',
      dayOfWeek,
      dayName: dayObj.name,
      category: 'fornecedores',
      status: 'pending',
      criticalRule: criticalRule.trim() || undefined,
      badgeText: badgeText.trim() || undefined,
      dueTime: dueTime.trim() || undefined,
    });

    setTitle('');
    setDescription('');
    setCriticalRule('');
    setIsAdding(false);
  };

  const handleInlineAddGuideline = (scheduleId: string) => {
    const text = inlineGuidelineInputs[scheduleId]?.trim();
    if (!text || !onAddWeeklyGuideline) return;
    onAddWeeklyGuideline(scheduleId, text);
    setInlineGuidelineInputs(prev => ({ ...prev, [scheduleId]: '' }));
    setActiveInlineFormId(null);
  };

  const daysToDisplay = useMemo(() => {
    if (filterDay !== 'all') {
      return daysList.filter(d => d.key === filterDay);
    }
    // In "all", always show Monday to Friday, and include Weekend if there's any task or HR expense
    return daysList.filter(d => {
      if (d.key !== 'sab' && d.key !== 'dom') return true;
      const hasHr = hrExpensesForWeek.some(item => getDayOfWeekKeyFromDate(item.paymentDate) === d.key);
      const hasTask = weeklySchedules.some(item => item.dayOfWeek === d.key);
      return hasHr || hasTask;
    });
  }, [filterDay, daysList, hrExpensesForWeek, weeklySchedules]);

  // Check if selected week is already closed or registered
  const existingClosureForSelectedWeek = useMemo(() => {
    return weeklyClosures.find(
      c => c.year === selectedYear && c.weekNumber === selectedWeekNumber
    );
  }, [weeklyClosures, selectedYear, selectedWeekNumber]);

  // Calculate the effective completed tasks specifically for this selected week
  const selectedWeekKey = `${selectedYear}_w${selectedWeekNumber}`;
  const effectiveCompletedIds = useMemo(() => {
    if (completedWeeklyByWeek && Array.isArray(completedWeeklyByWeek[selectedWeekKey])) {
      return completedWeeklyByWeek[selectedWeekKey];
    }
    if (existingClosureForSelectedWeek && Array.isArray(existingClosureForSelectedWeek.completedTaskIds)) {
      return existingClosureForSelectedWeek.completedTaskIds;
    }
    if (selectedWeekInfo.isCurrentWeek && Array.isArray(completedWeeklyIds)) {
      return completedWeeklyIds;
    }
    return [];
  }, [
    completedWeeklyByWeek,
    selectedWeekKey,
    existingClosureForSelectedWeek,
    selectedWeekInfo.isCurrentWeek,
    completedWeeklyIds,
  ]);

  // Is this week closed/locked?
  const isWeekClosed = existingClosureForSelectedWeek?.status === 'closed';

  const handleToggleTask = (itemId: string) => {
    if (isWeekClosed) {
      alert(
        `A Semana ${selectedWeekNumber}/${selectedYear} está fechada e bloqueada para alterações.\n\nPara marcar ou desmarcar tarefas desta semana, reabra o período clicando em "Reabrir Período".`
      );
      return;
    }
    onToggleWeeklyItem(itemId, selectedWeekNumber, selectedYear);
  };

  const handleResetChecklist = () => {
    if (isWeekClosed) {
      alert(`A Semana ${selectedWeekNumber}/${selectedYear} está fechada e bloqueada. Reabra o período para fazer alterações.`);
      return;
    }
    if (window.confirm(`Deseja resetar todas as tarefas concluídas da Semana ${selectedWeekNumber}/${selectedYear}?`)) {
      onResetWeeklyChecklist(selectedWeekNumber, selectedYear);
    }
  };

  const handleReopenPeriod = () => {
    if (window.confirm(`Deseja reabrir a Semana ${selectedWeekNumber}/${selectedYear} para permitir alteração e validação de tarefas?`)) {
      onReopenWeeklyClosure?.(selectedYear, selectedWeekNumber);
    }
  };

  const handleLockPeriod = () => {
    if (window.confirm(`Deseja fechar e bloquear a Semana ${selectedWeekNumber}/${selectedYear}? Novas alterações de tarefas serão impedidas.`)) {
      onLockWeeklyClosure?.(selectedYear, selectedWeekNumber);
    }
  };

  return (
    <div className="space-y-6">
      {/* Week Selector / Período de Pagamento Banner */}
      <div className="p-3.5 sm:p-5 lg:p-6 rounded-2xl bg-gradient-to-r from-[#141414] via-[#161918] to-[#141414] border border-teal-900/50 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className="text-[10px] sm:text-xs font-semibold px-2 sm:px-2.5 py-0.5 rounded-full bg-teal-950 text-teal-300 border border-teal-800/60 font-mono">
                📅 SEMANA DO ANO SENDO PAGA
              </span>
              {selectedWeekInfo.isCurrentWeek ? (
                <span className="text-[10px] sm:text-xs font-semibold px-2 sm:px-2.5 py-0.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-800/50 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Semana Vigente
                </span>
              ) : selectedWeekNumber < currentISO.weekNumber ? (
                <span className="text-[10px] sm:text-xs font-medium px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                  Sem. Anterior ({currentISO.weekNumber - selectedWeekNumber} atrás)
                </span>
              ) : (
                <span className="text-[10px] sm:text-xs font-medium px-2 py-0.5 rounded-full bg-sky-950/60 text-sky-300 border border-sky-800/50">
                  Sem. Futura (+{selectedWeekNumber - currentISO.weekNumber})
                </span>
              )}

              {existingClosureForSelectedWeek ? (
                <span className="text-[10px] sm:text-xs font-semibold px-2 sm:px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700/60 flex items-center gap-1">
                  <Check className="w-3 h-3 text-emerald-400" />
                  Semana Arquivada
                </span>
              ) : (
                <span className="text-[10px] sm:text-xs font-medium px-2 py-0.5 rounded-full bg-[#1e1e1e] text-zinc-400 border border-[#2e2e2e]">
                  Não arquivada
                </span>
              )}
            </div>

            <div className="mt-1.5 sm:mt-2 flex items-baseline gap-2 sm:gap-3">
              <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-white">
                Semana {selectedWeekInfo.weekNumber} <span className="text-teal-400 text-base sm:text-lg font-medium">de {selectedYear}</span>
              </h2>
            </div>

            <p className="text-[11px] sm:text-xs text-zinc-300 mt-1">
              <strong className="text-teal-300 font-medium">Período de Vencimento dos Fornecedores:</strong>{' '}
              <span className="font-mono text-white bg-[#1a1a1a] px-1.5 sm:px-2 py-0.5 rounded border border-[#2a2a2a] text-[11px] sm:text-xs">
                {selectedWeekInfo.mondayFormatted} até {selectedWeekInfo.sundayFormatted}
              </span>
            </p>
          </div>

          {/* Week Navigator Controls & Closure Action */}
          <div className="flex flex-wrap items-center gap-2 pt-1 sm:pt-0">
            <div className="flex items-center bg-[#181818] border border-[#2c2c2c] rounded-xl p-0.5 sm:p-1 shadow-xs">
              <button
                onClick={handlePrevWeek}
                className="p-1.5 text-zinc-300 hover:text-white hover:bg-[#262626] rounded-lg transition-colors"
                title="Semana Anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={selectedWeekNumber}
                onChange={e => setSelectedWeekNumber(Number(e.target.value))}
                className="bg-transparent text-xs font-bold text-teal-300 px-1.5 sm:px-2 py-1 focus:outline-none cursor-pointer max-w-[140px] sm:max-w-none truncate"
              >
                {allWeeks.map(w => (
                  <option key={w.weekNumber} value={w.weekNumber} className="bg-[#181818] text-white">
                    Sem. {w.weekNumber} ({w.formattedShortRange})
                  </option>
                ))}
              </select>

              <button
                onClick={handleNextWeek}
                className="p-1.5 text-zinc-300 hover:text-white hover:bg-[#262626] rounded-lg transition-colors"
                title="Próxima Semana"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {onOpenClosureModal && (
              <button
                onClick={() => onOpenClosureModal(selectedWeekNumber)}
                className="flex-1 sm:flex-none px-3 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5"
                title="Salvar ou atualizar o fechamento desta semana com anotações e status"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>
                  {existingClosureForSelectedWeek
                    ? `Salvar Sem. ${selectedWeekNumber}`
                    : `Fechar Sem. ${selectedWeekNumber}`}
                </span>
              </button>
            )}

            {onNavigateToClosures && (
              <button
                onClick={onNavigateToClosures}
                className="px-2.5 sm:px-3 py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-[#1a1a1a] hover:bg-[#222] border border-[#2e2e2e] rounded-xl transition-colors flex items-center gap-1"
                title="Ver histórico de semanas fechadas"
              >
                <Layers className="w-3.5 h-3.5 text-teal-400" />
                <span className="hidden sm:inline">Histórico</span>
              </button>
            )}

            {!selectedWeekInfo.isCurrentWeek && (
              <button
                onClick={handleSetCurrentWeek}
                className="px-2.5 py-2 text-xs font-semibold text-teal-300 hover:text-white bg-teal-950/60 hover:bg-teal-900/60 border border-teal-800/40 rounded-xl transition-colors"
              >
                Sem. Atual ({currentISO.weekNumber})
              </button>
            )}
          </div>
        </div>

        {/* Highlight Key Milestones for the Selected Week */}
        <div className="mt-3.5 pt-3.5 border-t border-teal-900/30 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 text-xs">
          <div className="p-2.5 sm:p-3 rounded-xl bg-[#111] border border-[#222]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-orange-400 flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>1. Envio para Aprovação (Diretoria)</span>
            </div>
            <div className="text-xs sm:text-sm font-semibold text-white mt-0.5 sm:mt-1">
              Quarta • {selectedWeekInfo.wednesdayFormatted}
            </div>
            <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
              Enviar relação consolidada de seg a dom até às 14:00.
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-[#111] border border-[#222]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-teal-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 shrink-0" />
              <span>2. Execução Bancária & Pagamentos</span>
            </div>
            <div className="text-xs sm:text-sm font-semibold text-white mt-0.5 sm:mt-1">
              Sexta • {selectedWeekInfo.fridayFormatted}
            </div>
            <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
              Lançamento e envio a aprovadores (Itaú 16h, Bradesco 17h).
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-[#111] border border-[#222] sm:col-span-2 lg:col-span-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
              <span>3. Abrangência dos Vencimentos</span>
            </div>
            <div className="text-xs sm:text-sm font-semibold text-zinc-200 mt-0.5 sm:mt-1">
              {selectedWeekInfo.mondayFormatted} a {selectedWeekInfo.sundayFormatted}
            </div>
            <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
              Todos os títulos de fornecedores que vencem nesta semana.
            </div>
          </div>
        </div>
      </div>

      {/* Existing Closure Status Banner for the Selected Week */}
      {existingClosureForSelectedWeek && (
        <div
          className={`p-4 sm:p-5 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md transition-all ${
            isWeekClosed
              ? 'bg-[#0f1d16] border-emerald-800/60'
              : 'bg-[#1a170f] border-amber-800/60'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`p-2.5 border rounded-xl mt-0.5 ${
                isWeekClosed
                  ? 'bg-emerald-950 border-emerald-700/60 text-emerald-400'
                  : 'bg-amber-950 border-amber-700/60 text-amber-400'
              }`}
            >
              {isWeekClosed ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-white">
                  Semana {selectedWeekInfo.weekNumber}/{selectedYear} —{' '}
                  {isWeekClosed ? 'Período Fechado & Bloqueado' : 'Fechamento em Aberto'}
                </span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-md font-semibold ${
                    isWeekClosed
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                      : 'bg-amber-950 text-amber-300 border border-amber-800/60'
                  }`}
                >
                  {isWeekClosed ? '🔒 FECHADA' : '📝 EM ANDAMENTO'}
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-zinc-900 text-zinc-300 border border-zinc-700">
                  {existingClosureForSelectedWeek.completedTasksCount}/{existingClosureForSelectedWeek.totalTasksCount} Tarefas (
                  {Math.round(
                    (existingClosureForSelectedWeek.completedTasksCount /
                      (existingClosureForSelectedWeek.totalTasksCount || 1)) *
                      100
                  )}
                  %)
                </span>
              </div>
              <p className="text-xs text-zinc-300 mt-1">
                Responsável pelo registro: <strong className="text-white">{existingClosureForSelectedWeek.closedBy}</strong>
                {isWeekClosed && (
                  <span className="ml-2 text-emerald-300/80 font-medium">
                    (Tarefas protegidas contra alterações acidentais)
                  </span>
                )}
              </p>
              {existingClosureForSelectedWeek.summaryNotes && (
                <p className="text-xs text-zinc-300 mt-1 bg-[#101010] p-2 rounded-lg border border-zinc-800 line-clamp-2">
                  &ldquo;{existingClosureForSelectedWeek.summaryNotes}&rdquo;
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-end md:self-center">
            {isWeekClosed ? (
              onReopenWeeklyClosure && (
                <button
                  onClick={handleReopenPeriod}
                  className="px-3.5 py-2 text-xs font-semibold bg-amber-950/80 hover:bg-amber-900 text-amber-200 border border-amber-700/70 rounded-xl transition-all shadow-xs flex items-center gap-1.5"
                  title="Reabrir período para permitir marcar/desmarcar tarefas desta semana"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Reabrir Período</span>
                </button>
              )
            ) : (
              onLockWeeklyClosure && (
                <button
                  onClick={handleLockPeriod}
                  className="px-3.5 py-2 text-xs font-semibold bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 border border-emerald-700/70 rounded-xl transition-all shadow-xs flex items-center gap-1.5"
                  title="Bloquear período contra alterações"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Fechar & Bloquear</span>
                </button>
              )
            )}

            {onNavigateToClosures && (
              <button
                onClick={onNavigateToClosures}
                className="px-3.5 py-2 text-xs font-semibold bg-[#1a1a1a] hover:bg-[#222] text-zinc-200 border border-[#333] rounded-xl transition-all flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5 text-teal-400" />
                <span>Histórico</span>
              </button>
            )}
            {onOpenClosureModal && (
              <button
                onClick={() => onOpenClosureModal(selectedWeekNumber)}
                className="px-3.5 py-2 text-xs font-semibold bg-[#1a1a1a] hover:bg-[#262626] text-white border border-[#333] rounded-xl transition-all flex items-center gap-1.5"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-teal-400" />
                <span>Editar Dados</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* HR Expenses for the Selected Week (e.g. 14/09/2026 - R$ 1.900,00 - Férias) */}
      <div className="p-5 rounded-2xl bg-[#141716] border border-teal-900/60 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-950 text-teal-400 border border-teal-800/60">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-white">
                  Despesas & Pagamentos de RH da Semana {selectedWeekInfo.weekNumber}
                </h3>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-teal-950 text-teal-300 border border-teal-800/60">
                  {hrExpensesForWeek.length} {hrExpensesForWeek.length === 1 ? 'lançamento' : 'lançamentos'}
                </span>
                {hrWeekTotalAmount > 0 && (
                  <span className="text-xs font-mono font-bold text-teal-400 bg-[#191919] px-2 py-0.5 rounded-md border border-[#2d2d2d]">
                    Total: {formatBRLCurrency(hrWeekTotalAmount)}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Valores de folha, férias, rescisões e benefícios previstos para pagamento entre{' '}
                <strong className="text-zinc-200">{selectedWeekInfo.mondayFormatted}</strong> e{' '}
                <strong className="text-zinc-200">{selectedWeekInfo.sundayFormatted}</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onNavigateToHrExpenses && (
              <button
                onClick={onNavigateToHrExpenses}
                className="px-3 py-1.5 text-xs font-semibold text-teal-300 hover:text-white bg-teal-950/80 hover:bg-teal-900 border border-teal-700/60 rounded-xl transition-colors flex items-center gap-1.5"
              >
                <span>Acessar Painel de RH</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {hrExpensesForWeek.length === 0 ? (
          <div className="p-3.5 rounded-xl bg-[#111] border border-[#222] text-xs text-zinc-400 flex items-center justify-between">
            <span>Nenhuma despesa de RH programada para a Semana {selectedWeekNumber} ({selectedWeekInfo.formattedShortRange}).</span>
            {onNavigateToHrExpenses && (
              <button
                onClick={onNavigateToHrExpenses}
                className="text-xs text-teal-400 hover:underline font-medium ml-2"
              >
                + Cadastrar Despesa de RH
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2 pt-1">
            {hrExpensesForWeek.map(item => {
              const dayKey = getDayOfWeekKeyFromDate(item.paymentDate);
              const dayNames: Record<string, string> = {
                seg: 'Segunda-feira',
                ter: 'Terça-feira',
                qua: 'Quarta-feira',
                qui: 'Quinta-feira',
                sex: 'Sexta-feira',
                sab: 'Sábado',
                dom: 'Domingo',
              };
              const dayName = dayNames[dayKey] || '';
              const isPaid = item.status === 'paid';

              const getTypeColor = (t: string) => {
                const lower = t.toLowerCase();
                if (lower.includes('férias')) return 'bg-amber-950/80 text-amber-300 border-amber-800/60';
                if (lower.includes('rescis')) return 'bg-rose-950/80 text-rose-300 border-rose-800/60';
                if (lower.includes('salário') || lower.includes('13')) return 'bg-emerald-950/80 text-emerald-300 border-emerald-800/60';
                return 'bg-teal-950/80 text-teal-300 border-teal-800/60';
              };

              return (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isPaid
                      ? 'bg-[#101412] border-emerald-950/70'
                      : 'bg-[#181818] border-[#292929] hover:border-[#383838]'
                  }`}
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Date */}
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-[#1f1f1f] text-white border border-[#333] flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-teal-400" />
                        <span>{formatDateToBR(item.paymentDate)}</span>
                        <span className="text-zinc-400 font-normal">({dayName})</span>
                      </span>

                      {/* Type Badge */}
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${getTypeColor(item.expenseType)}`}>
                        {item.expenseType}
                      </span>

                      {/* Status */}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                        isPaid
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-800/60'
                          : 'bg-amber-950 text-amber-300 border-amber-800/50'
                      }`}>
                        {isPaid ? <Check className="w-3 h-3 text-emerald-400" /> : <Clock className="w-3 h-3 text-amber-400" />}
                        <span>{isPaid ? 'PAGO' : 'A PAGAR'}</span>
                      </span>
                    </div>

                    <div className="text-xs text-zinc-300">
                      {item.employeeName && <strong className="text-white mr-1.5">{item.employeeName}:</strong>}
                      <span>{item.description || item.notes || 'Sem descrição adicional'}</span>
                    </div>

                    {item.bankAccount && (() => {
                      const norm = item.bankAccount.toLowerCase();
                      const isGravatai = norm.includes('13001312') || (norm.includes('gravata') && norm.includes('santander'));
                      const isGuarulhos = norm.includes('13028945') || (norm.includes('guarulhos') && norm.includes('santander'));

                      if (isGravatai) {
                        return (
                          <div className="text-[11px] flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/40 text-red-200 border border-red-800/40 font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                              <span>Santander Gravataí (RS)</span>
                              <span className="font-mono text-[10px] font-bold text-red-300 bg-red-900/60 px-1 rounded">
                                C/C: 13001312-5
                              </span>
                            </span>
                          </div>
                        );
                      }

                      if (isGuarulhos) {
                        return (
                          <div className="text-[11px] flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/40 text-red-200 border border-red-800/40 font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                              <span>Santander Guarulhos (SP)</span>
                              <span className="font-mono text-[10px] font-bold text-red-300 bg-red-900/60 px-1 rounded">
                                C/C: 13028945-8
                              </span>
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                          <Building className="w-3 h-3 text-zinc-500" />
                          <span>Débito em: <strong className="text-zinc-300">{item.bankAccount}</strong></span>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 border-[#252525] pt-2 sm:pt-0">
                    <div className="text-right">
                      <div className="text-[10px] text-zinc-400 font-medium uppercase">Valor</div>
                      <div className="text-base font-bold font-mono text-teal-400">
                        {formatBRLCurrency(item.amount)}
                      </div>
                    </div>

                    {onToggleHrExpenseStatus && (
                      <button
                        onClick={() => onToggleHrExpenseStatus(item.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors flex items-center gap-1 ${
                          isPaid
                            ? 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
                            : 'bg-emerald-950 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900'
                        }`}
                        title={isPaid ? 'Marcar como Pendente' : 'Marcar como Pago'}
                      >
                        <Check className="w-3 h-3" />
                        <span>{isPaid ? 'Reabrir' : 'Quitar'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Weekly Flow Header Card */}
      <div className="bg-[#141414] p-3.5 sm:p-5 lg:p-6 rounded-2xl border border-[#222] shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Tarefas da Semana {selectedWeekInfo.weekNumber}
              </h3>
              <span className="text-[11px] sm:text-xs px-2.5 py-0.5 rounded-full bg-teal-950/40 text-teal-300 border border-teal-900/40 font-mono font-medium">
                {effectiveCompletedIds.length} de {weeklySchedules.length} concluídas
              </span>
              {isWeekClosed && (
                <span className="text-[11px] sm:text-xs px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-800/60 font-semibold flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Bloqueado
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-[#888] mt-1 max-w-3xl">
              As tarefas e validações são independentes para cada semana. Marque as rotinas para {selectedWeekInfo.formattedShortRange}.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleResetChecklist}
              disabled={isWeekClosed}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl transition-colors border ${
                isWeekClosed
                  ? 'opacity-40 cursor-not-allowed bg-[#181818] border-[#222] text-zinc-500'
                  : 'text-[#aaa] hover:text-white bg-[#1c1c1c] hover:bg-[#242424] border-[#2a2a2a]'
              }`}
              title={isWeekClosed ? 'Semana fechada. Reabra o período para resetar.' : 'Resetar tarefas concluídas desta semana'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetar Sem. {selectedWeekNumber}</span>
            </button>

            <button
              onClick={() => setIsAdding(!isAdding)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-xl transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>+ Novo Compromisso</span>
            </button>
          </div>
        </div>

        {/* Day Pills Filter with smooth horizontal scroll */}
        <div className="mt-4 pt-3.5 border-t border-[#222] flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth">
          <button
            onClick={() => setFilterDay('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors shrink-0 whitespace-nowrap ${
              filterDay === 'all'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'bg-[#181818] text-[#888] hover:text-white hover:bg-[#222]'
            }`}
          >
            Semana Completa
          </button>
          {daysList.map(d => {
            const isToday = d.key === currentDayKey && selectedWeekInfo.isCurrentWeek;
            const isSelected = filterDay === d.key;
            const dayHrCount = hrExpensesForWeek.filter(item => getDayOfWeekKeyFromDate(item.paymentDate) === d.key).length;
            return (
              <button
                key={d.key}
                onClick={() => setFilterDay(d.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                  isSelected
                    ? 'bg-teal-600 text-white font-semibold shadow-xs'
                    : isToday
                    ? 'bg-[#1e1e1e] text-teal-400 border border-teal-900/40 hover:bg-[#252525]'
                    : 'bg-[#181818] text-[#888] hover:text-white hover:bg-[#222]'
                }`}
              >
                <span>{d.name}</span>
                {d.dateFormatted && (
                  <span className="text-[10px] opacity-75 font-mono">({d.dateFormatted.slice(0, 5)})</span>
                )}
                {dayHrCount > 0 && (
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-md bg-amber-950/80 text-amber-300 border border-amber-800/60">
                    RH: {dayHrCount}
                  </span>
                )}
                {isToday && <span className="w-1.5 h-1.5 rounded-full bg-teal-400"></span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Add Custom Schedule Form */}
      {isAdding && (
        <form
          onSubmit={handleAddSubmit}
          className="bg-[#141414] p-5 rounded-2xl border border-teal-900/40 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-teal-300">Novo Compromisso Semanal</h4>
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="text-xs text-[#666] hover:text-white"
            >
              ✕ Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1">Título do Compromisso *</label>
              <input
                type="text"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Ex: Auditoria de notas de débito"
                className="w-full px-3 py-2 text-xs bg-[#181818] border border-[#2a2a2a] rounded-lg text-white placeholder-[#666] focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Dia da Semana</label>
              <select
                value={dayOfWeek}
                onChange={e => setDayOfWeek(e.target.value as DayOfWeekKey)}
                className="w-full px-3 py-2 text-xs bg-[#181818] border border-[#2a2a2a] rounded-lg text-white focus:border-teal-500 focus:outline-none"
              >
                {daysList.map(d => (
                  <option key={d.key} value={d.key}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">Descrição</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Instruções de como executar..."
              rows={2}
              className="w-full px-3 py-2 text-xs bg-[#181818] border border-[#2a2a2a] rounded-lg text-white placeholder-[#666] focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Regra Crítica / Alerta</label>
              <input
                type="text"
                value={criticalRule}
                onChange={e => setCriticalRule(e.target.value)}
                placeholder="Ex: Prazo limite 14:00"
                className="w-full px-3 py-2 text-xs bg-[#181818] border border-[#2a2a2a] rounded-lg text-white placeholder-[#666] focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Horário Limite</label>
              <input
                type="text"
                value={dueTime}
                onChange={e => setDueTime(e.target.value)}
                placeholder="Ex: Até 14:00"
                className="w-full px-3 py-2 text-xs bg-[#181818] border border-[#2a2a2a] rounded-lg text-white placeholder-[#666] focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-3 py-1.5 text-xs text-[#888] hover:text-white rounded-lg font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium bg-teal-600 hover:bg-teal-500 text-white rounded-lg shadow-xs"
            >
              Salvar
            </button>
          </div>
        </form>
      )}

      {/* Visual Timeline / Pipeline Grid Grouped by Day */}
      <div className="space-y-8">
        {daysToDisplay.map(day => {
          const dayHrExpenses = hrExpensesForWeek.filter(
            item => getDayOfWeekKeyFromDate(item.paymentDate) === day.key
          );
          const dayTasks = weeklySchedules.filter(item => item.dayOfWeek === day.key);
          const isToday = day.key === currentDayKey && selectedWeekInfo.isCurrentWeek;
          const dayHrTotal = dayHrExpenses.reduce((sum, i) => sum + (i.amount || 0), 0);

          if (
            filterDay === 'all' &&
            dayTasks.length === 0 &&
            dayHrExpenses.length === 0 &&
            (day.key === 'sab' || day.key === 'dom')
          ) {
            return null;
          }

          return (
            <div key={day.key} className="space-y-3.5">
              {/* Day Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#252525]">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      isToday ? 'bg-teal-400 ring-4 ring-teal-400/20' : 'bg-zinc-600'
                    }`}
                  />
                  <h4 className="text-base font-bold text-white flex items-center gap-2">
                    <span>{day.name}</span>
                    {day.dateFormatted && (
                      <span className="text-xs font-mono font-semibold text-teal-300 bg-teal-950/80 px-2.5 py-0.5 rounded-md border border-teal-800/60">
                        {day.dateFormatted}
                      </span>
                    )}
                  </h4>
                  {isToday && (
                    <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-md bg-teal-950 text-teal-300 border border-teal-700/60">
                      HOJE
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {dayHrExpenses.length > 0 && (
                    <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-950/90 text-amber-300 border border-amber-800/70 flex items-center gap-1.5 shadow-xs">
                      <Users className="w-3.5 h-3.5 text-amber-400" />
                      <span>
                        RH: {dayHrExpenses.length} {dayHrExpenses.length === 1 ? 'pagamento' : 'pagamentos'} ({formatBRLCurrency(dayHrTotal)})
                      </span>
                    </span>
                  )}
                  <span className="text-xs text-zinc-400 font-mono">
                    {dayTasks.length} {dayTasks.length === 1 ? 'rotina' : 'rotinas'}
                  </span>
                </div>
              </div>

              {/* Linha dos Pagamentos de RH deste Dia */}
              {dayHrExpenses.length > 0 && (
                <div className="space-y-2.5">
                  {dayHrExpenses.map(hrItem => {
                    const isPaid = hrItem.status === 'paid';
                    const getTypeBadge = (type: string) => {
                      const lower = type.toLowerCase();
                      if (lower.includes('férias')) return 'bg-amber-950 text-amber-200 border-amber-700/70';
                      if (lower.includes('rescis')) return 'bg-rose-950 text-rose-200 border-rose-700/70';
                      if (lower.includes('salário') || lower.includes('13')) return 'bg-emerald-950 text-emerald-200 border-emerald-700/70';
                      return 'bg-amber-950 text-amber-300 border-amber-800/60';
                    };

                    return (
                      <div
                        key={hrItem.id}
                        className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                          isPaid
                            ? 'bg-gradient-to-r from-[#101412] to-[#121212] border-emerald-900/40 opacity-85'
                            : 'bg-gradient-to-r from-[#1b1610] via-[#171412] to-[#141414] border-amber-700/70 shadow-md ring-1 ring-amber-500/20'
                        }`}
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-950/90 text-amber-300 border border-amber-700/70 flex items-center gap-1">
                                <Users className="w-3.5 h-3.5 text-amber-400" />
                                <span>PAGAMENTO RH NO DIA</span>
                              </span>

                              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${getTypeBadge(hrItem.expenseType)}`}>
                                {hrItem.expenseType}
                              </span>

                              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#222] text-zinc-200 border border-[#333] flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-teal-400" />
                                <span>{formatDateToBR(hrItem.paymentDate)}</span>
                              </span>

                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                                  isPaid
                                    ? 'bg-emerald-950 text-emerald-300 border-emerald-800/60'
                                    : 'bg-amber-950 text-amber-300 border-amber-800/60'
                                }`}
                              >
                                {isPaid ? <Check className="w-3 h-3 text-emerald-400" /> : <Clock className="w-3 h-3 text-amber-400" />}
                                <span>{isPaid ? 'PAGO' : 'A PAGAR'}</span>
                              </span>
                            </div>

                            <div className="text-sm sm:text-base font-medium text-white flex items-center gap-2 flex-wrap">
                              {hrItem.employeeName && (
                                <span className="text-amber-200 font-semibold">{hrItem.employeeName}</span>
                              )}
                              {hrItem.employeeName && (hrItem.description || hrItem.notes) && <span className="text-zinc-500">•</span>}
                              <span className="text-zinc-300 text-xs sm:text-sm">
                                {hrItem.description || hrItem.notes || `Pagamento referente a ${hrItem.expenseType}`}
                              </span>
                            </div>

                            {hrItem.bankAccount && (() => {
                              const norm = hrItem.bankAccount.toLowerCase();
                              const isGravatai = norm.includes('13001312') || (norm.includes('gravata') && norm.includes('santander'));
                              const isGuarulhos = norm.includes('13028945') || (norm.includes('guarulhos') && norm.includes('santander'));

                              if (isGravatai) {
                                return (
                                  <div className="text-xs flex items-center gap-1.5 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-red-950/40 text-red-200 border border-red-800/40 font-medium">
                                      <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                      <span className="font-semibold text-white">Santander Gravataí (RS)</span>
                                      <span className="font-mono text-[11px] font-bold text-red-300 bg-red-900/60 px-1.5 py-0.2 rounded">
                                        C/C: 13001312-5
                                      </span>
                                    </span>
                                  </div>
                                );
                              }

                              if (isGuarulhos) {
                                return (
                                  <div className="text-xs flex items-center gap-1.5 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-red-950/40 text-red-200 border border-red-800/40 font-medium">
                                      <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                      <span className="font-semibold text-white">Santander Guarulhos (SP)</span>
                                      <span className="font-mono text-[11px] font-bold text-red-300 bg-red-900/60 px-1.5 py-0.2 rounded">
                                        C/C: 13028945-8
                                      </span>
                                    </span>
                                  </div>
                                );
                              }

                              return (
                                <div className="text-xs text-zinc-400 flex items-center gap-1.5">
                                  <Building className="w-3.5 h-3.5 text-zinc-500" />
                                  <span>Débito na conta: <strong className="text-zinc-200">{hrItem.bankAccount}</strong></span>
                                </div>
                              );
                            })()}
                          </div>

                          <div className="flex items-center justify-between md:justify-end gap-4 border-t md:border-t-0 border-[#2a241e] pt-2.5 md:pt-0">
                            <div className="text-left md:text-right">
                              <div className="text-[10px] uppercase tracking-wider text-amber-400/80 font-bold">Valor</div>
                              <div className="text-lg sm:text-2xl font-bold font-mono text-amber-300 tracking-tight">
                                {formatBRLCurrency(hrItem.amount)}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {onToggleHrExpenseStatus && (
                                <button
                                  onClick={() => onToggleHrExpenseStatus(hrItem.id)}
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all flex items-center gap-1.5 shadow-xs ${
                                    isPaid
                                      ? 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
                                      : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                                  }`}
                                  title={isPaid ? 'Marcar como Pendente' : 'Marcar como Pago no dia'}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isPaid ? 'Reabrir' : 'Quitar Pagamento'}</span>
                                </button>
                              )}

                              {onNavigateToHrExpenses && (
                                <button
                                  onClick={onNavigateToHrExpenses}
                                  className="p-1.5 text-zinc-400 hover:text-white bg-[#201c18] hover:bg-[#2c2620] border border-amber-900/40 rounded-xl transition-colors"
                                  title="Abrir no Painel de RH"
                                >
                                  <ArrowUpRight className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Rotinas Semanais deste Dia */}
              {dayTasks.length > 0 ? (
                <div className="grid grid-cols-1 gap-3.5">
                  {dayTasks.map(item => {
                    const isDone = effectiveCompletedIds.includes(item.id);
                    const isCritical = item.id === 'weekly-3' || item.id === 'weekly-5';
                    const isInlineFormOpen = activeInlineFormId === item.id;
                    const steps = item.actionableSteps || [];

                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 sm:p-5 rounded-2xl border transition-all duration-200 ${
                          isDone
                            ? 'bg-[#101010] border-[#1e1e1e] opacity-70'
                            : isToday
                            ? 'bg-[#161616] border-teal-700/80 ring-1 ring-teal-900/40 shadow-sm'
                            : isCritical
                            ? 'bg-[#151210] border-orange-900/40 hover:border-orange-800/60'
                            : 'bg-[#141414] border-[#222] hover:border-[#333]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 sm:gap-4">
                          <button
                            onClick={() => handleToggleTask(item.id)}
                            className={`p-1 -m-1 mt-0.5 shrink-0 transition-colors ${
                              isWeekClosed
                                ? 'cursor-not-allowed text-zinc-600'
                                : 'text-[#666] hover:text-teal-400 cursor-pointer'
                            }`}
                            title={
                              isWeekClosed
                                ? `Semana ${selectedWeekNumber} está fechada. Reabra o período para alterar.`
                                : isDone
                                ? 'Desmarcar tarefa'
                                : 'Marcar tarefa como concluída nesta semana'
                            }
                          >
                            {isDone ? (
                              <CheckCircle2 className="w-6 h-6 text-teal-400 fill-teal-950/40" />
                            ) : isWeekClosed ? (
                              <div className="w-6 h-6 rounded-full border border-zinc-700 flex items-center justify-center bg-[#181818] text-zinc-500">
                                <Lock className="w-3.5 h-3.5" />
                              </div>
                            ) : (
                              <Circle className="w-6 h-6 hover:stroke-teal-400" />
                            )}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
                              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                <span className="px-2 py-0.5 text-[11px] sm:text-xs font-mono font-medium rounded-md bg-[#1e1e1e] text-zinc-200 border border-[#2a2a2a]">
                                  {item.dayName}
                                </span>
                                {isToday && (
                                  <span className="px-2 py-0.5 text-[10px] sm:text-xs font-mono font-semibold rounded-md bg-teal-950/60 text-teal-300 border border-teal-800/50">
                                    HOJE
                                  </span>
                                )}
                                {item.badgeText && (
                                  <span className="px-2 py-0.5 text-[10px] sm:text-xs font-medium rounded-md bg-[#181818] text-[#888] border border-[#262626]">
                                    {item.badgeText}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                {item.dueTime && (
                                  <span className="text-[11px] sm:text-xs text-[#888] font-mono flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-teal-400" />
                                    {item.dueTime}
                                  </span>
                                )}
                                <button
                                  onClick={() => {
                                    if (window.confirm(`Deseja excluir o compromisso semanal "${item.title}"?`)) {
                                      onDeleteWeeklySchedule(item.id);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] sm:text-xs font-medium text-zinc-400 hover:text-rose-400 hover:bg-rose-950/30 border border-[#2a2a2a] hover:border-rose-900/50 rounded-lg transition-colors"
                                  title="Excluir compromisso semanal"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Excluir</span>
                                </button>
                              </div>
                            </div>

                            <h4 className={`text-sm sm:text-base font-semibold text-white mt-1.5 ${isDone ? 'line-through text-[#666]' : ''}`}>
                              {item.title}
                            </h4>

                            <p className="text-[11px] sm:text-sm text-[#aaa] mt-1 leading-relaxed">
                              {item.description}
                            </p>

                            {/* Orientações & Steps for Weekly Item */}
                            <div className="mt-3 p-3 rounded-xl bg-[#0e0e0e] border border-[#202020] space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="text-xs font-semibold uppercase tracking-wider text-teal-400/90 flex items-center gap-1.5">
                                  <FileCheck2 className="w-3.5 h-3.5 text-teal-400" />
                                  <span>Orientações & Diretrizes ({steps.length})</span>
                                </div>

                                {!isInlineFormOpen && onAddWeeklyGuideline && (
                                  <button
                                    onClick={() => {
                                      setActiveInlineFormId(item.id);
                                      setInlineGuidelineInputs(prev => ({ ...prev, [item.id]: '' }));
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-400 hover:text-teal-300 hover:underline"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>+ Adicionar Orientação</span>
                                  </button>
                                )}
                              </div>

                              {steps.length > 0 && (
                                <div className="space-y-1">
                                  {steps.map((step, sIdx) => (
                                    <div
                                      key={sIdx}
                                      className="group/step flex items-start gap-2 p-1.5 rounded-lg bg-[#141414] hover:bg-[#181818] border border-[#222]"
                                    >
                                      <ArrowRight className="w-3 h-3 text-teal-400 shrink-0 mt-0.5" />
                                      <span className="text-xs text-zinc-200 flex-1">{step}</span>
                                      {onRemoveWeeklyGuideline && (
                                        <button
                                          type="button"
                                          onClick={() => onRemoveWeeklyGuideline(item.id, sIdx)}
                                          className="opacity-0 group-hover/step:opacity-100 text-[#777] hover:text-rose-400 p-0.5 transition-opacity"
                                          title="Remover orientação"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {isInlineFormOpen && onAddWeeklyGuideline && (
                                <div className="pt-2 border-t border-[#1e1e1e] flex items-center gap-2">
                                  <input
                                    type="text"
                                    autoFocus
                                    value={inlineGuidelineInputs[item.id] || ''}
                                    onChange={e =>
                                      setInlineGuidelineInputs(prev => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={e => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleInlineAddGuideline(item.id);
                                      }
                                      if (e.key === 'Escape') setActiveInlineFormId(null);
                                    }}
                                    placeholder="Adicionar orientação para esta tarefa semanal..."
                                    className="flex-1 px-3 py-1.5 text-xs bg-[#161616] border border-teal-900/60 rounded-lg text-white placeholder-[#666] focus:border-teal-500 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleInlineAddGuideline(item.id)}
                                    disabled={!inlineGuidelineInputs[item.id]?.trim()}
                                    className="px-3 py-1.5 text-xs font-medium bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white rounded-lg"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setActiveInlineFormId(null)}
                                    className="px-2.5 py-1.5 text-xs text-[#888] hover:text-white"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </div>

                            {item.criticalRule && (
                              <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-orange-950/30 border border-orange-900/30 text-orange-200 text-xs font-medium">
                                <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" />
                                <span>{item.criticalRule}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                dayHrExpenses.length === 0 && (
                  <div className="p-4 rounded-xl bg-[#111] border border-[#1e1e1e] text-xs text-zinc-500 text-center">
                    Nenhum compromisso ou despesa de RH agendada para {day.name}.
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
