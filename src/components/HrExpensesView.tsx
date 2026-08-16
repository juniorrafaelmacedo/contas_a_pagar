import React, { useState, useMemo } from 'react';
import {
  Users,
  Plus,
  Calendar,
  DollarSign,
  CheckCircle2,
  Clock,
  ArrowRight,
  Trash2,
  Edit2,
  Filter,
  Search,
  AlertCircle,
  Building,
  Check,
  X,
  Sparkles,
  ChevronRight,
  TrendingUp,
  Tag,
  ArrowUpRight,
} from 'lucide-react';
import { HrExpenseItem, BankAccountItem } from '../types';
import {
  getISOWeekNumber,
  getISOWeekFromDate,
  getWeekPeriodInfo,
  formatBRLCurrency,
  formatDateToBR,
  parseDateString,
  getDayOfWeekKeyFromDate,
} from '../utils/weekUtils';

interface HrExpensesViewProps {
  hrExpenses: HrExpenseItem[];
  bankAccounts?: BankAccountItem[];
  onAddHrExpense: (item: Omit<HrExpenseItem, 'id' | 'createdAt'>) => void;
  onUpdateHrExpense: (id: string, updated: Partial<HrExpenseItem>) => void;
  onRemoveHrExpense: (id: string) => void;
  onToggleHrExpenseStatus: (id: string) => void;
  onClearAllHrExpenses?: () => void;
  onNavigateToWeek?: (weekNumber: number, year: number) => void;
}

const COMMON_EXPENSE_TYPES = [
  'Férias',
  'Rescisão Trabalhista',
  'Salário Mensal',
  'Adiantamento Salarial',
  '13º Salário (1ª Parcela)',
  '13º Salário (2ª Parcela)',
  'Vale Transporte & Benefícios',
  'Vale Alimentação / Refeição',
  'Benefícios / Plano de Saúde',
  'Encargos Folha (FGTS / INSS / IRRF)',
  'Exames Ocupacionais / ASO',
  'Pró-Labore & Sócios',
  'Premiação / Gratificação',
  'Outros',
];

export interface KnownHrBankAccount {
  id: 'santander-gravatai' | 'santander-guarulhos';
  bank: string;
  unit: string;
  accountNumber: string;
  formattedValue: string;
  badgeLabel: string;
}

export const SANTANDER_GRAVATAI: KnownHrBankAccount = {
  id: 'santander-gravatai',
  bank: 'Banco Santander',
  unit: 'Unidade Gravataí (RS)',
  accountNumber: '13001312-5',
  formattedValue: 'Banco Santander - Unidade Gravataí (RS) • C/C: 13001312-5',
  badgeLabel: 'Gravataí (RS)',
};

export const SANTANDER_GUARULHOS: KnownHrBankAccount = {
  id: 'santander-guarulhos',
  bank: 'Banco Santander',
  unit: 'Unidade Guarulhos (SP)',
  accountNumber: '13028945-8',
  formattedValue: 'Banco Santander - Unidade Guarulhos (SP) • C/C: 13028945-8',
  badgeLabel: 'Guarulhos (SP)',
};

export const matchPredefinedAccount = (
  accountStr?: string
): 'santander-gravatai' | 'santander-guarulhos' | 'custom' => {
  if (!accountStr) return 'santander-gravatai';
  const norm = accountStr.toLowerCase();
  if (norm.includes('13001312') || (norm.includes('gravata') && norm.includes('santander'))) {
    return 'santander-gravatai';
  }
  if (norm.includes('13028945') || (norm.includes('guarulhos') && norm.includes('santander'))) {
    return 'santander-guarulhos';
  }
  return 'custom';
};

export const HrExpensesView: React.FC<HrExpensesViewProps> = ({
  hrExpenses,
  bankAccounts = [],
  onAddHrExpense,
  onUpdateHrExpense,
  onRemoveHrExpense,
  onToggleHrExpenseStatus,
  onClearAllHrExpenses,
  onNavigateToWeek,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [bankFilter, setBankFilter] = useState<'all' | 'santander-gravatai' | 'santander-guarulhos' | 'other'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<HrExpenseItem | null>(null);

  // Form State
  const [paymentDate, setPaymentDate] = useState('2026-09-14');
  const [amountStr, setAmountStr] = useState('1900.00');
  const [expenseType, setExpenseType] = useState('Férias');
  const [customType, setCustomType] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedBankMode, setSelectedBankMode] = useState<'santander-gravatai' | 'santander-guarulhos' | 'custom'>('santander-gravatai');
  const [bankAccount, setBankAccount] = useState(SANTANDER_GRAVATAI.formattedValue);
  const [status, setStatus] = useState<'pending' | 'scheduled' | 'paid'>('pending');
  const [notes, setNotes] = useState('');

  // Current ISO week for reference
  const currentISO = useMemo(() => getISOWeekNumber(new Date()), []);

  // Calculated preview of week for current modal date input
  const dateWeekPreview = useMemo(() => {
    if (!paymentDate) return null;
    const week = getISOWeekFromDate(paymentDate);
    if (!week) return null;
    const period = getWeekPeriodInfo(week.weekNumber, week.year);
    const dayKey = getDayOfWeekKeyFromDate(paymentDate);
    const dayNames: Record<string, string> = {
      seg: 'Segunda-feira',
      ter: 'Terça-feira',
      qua: 'Quarta-feira',
      qui: 'Quinta-feira',
      sex: 'Sexta-feira',
      sab: 'Sábado',
      dom: 'Domingo',
    };
    return {
      weekNumber: week.weekNumber,
      year: week.year,
      dayName: dayNames[dayKey] || '',
      periodRange: period.formattedRange,
      formattedDate: formatDateToBR(paymentDate),
    };
  }, [paymentDate]);

  const openAddModal = (presetDate?: string, presetType?: string, presetBank?: 'santander-gravatai' | 'santander-guarulhos') => {
    setEditingExpense(null);
    setPaymentDate(presetDate || new Date().toISOString().split('T')[0]);
    setAmountStr('');
    setExpenseType(presetType || 'Férias');
    setCustomType('');
    setEmployeeName('');
    setDescription('');
    const initialBankMode = presetBank || 'santander-gravatai';
    setSelectedBankMode(initialBankMode);
    setBankAccount(
      initialBankMode === 'santander-gravatai'
        ? SANTANDER_GRAVATAI.formattedValue
        : SANTANDER_GUARULHOS.formattedValue
    );
    setStatus('pending');
    setNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (item: HrExpenseItem) => {
    setEditingExpense(item);
    setPaymentDate(item.paymentDate);
    setAmountStr(String(item.amount));
    if (COMMON_EXPENSE_TYPES.includes(item.expenseType)) {
      setExpenseType(item.expenseType);
      setCustomType('');
    } else {
      setExpenseType('Outros');
      setCustomType(item.expenseType);
    }
    setEmployeeName(item.employeeName || '');
    setDescription(item.description || '');

    const matchedBank = matchPredefinedAccount(item.bankAccount);
    setSelectedBankMode(matchedBank);
    if (matchedBank === 'santander-gravatai') {
      setBankAccount(SANTANDER_GRAVATAI.formattedValue);
    } else if (matchedBank === 'santander-guarulhos') {
      setBankAccount(SANTANDER_GUARULHOS.formattedValue);
    } else {
      setBankAccount(item.bankAccount || '');
    }

    setStatus(item.status as any);
    setNotes(item.notes || '');
    setIsModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalAmount = parseFloat(amountStr.replace(',', '.')) || 0;
    if (finalAmount <= 0) {
      alert('Por favor, informe um valor monetário válido maior que zero.');
      return;
    }
    if (!paymentDate) {
      alert('Por favor, informe a data de pagamento da despesa.');
      return;
    }

    const finalType = expenseType === 'Outros' && customType.trim() ? customType.trim() : expenseType;

    let finalBankAccount = bankAccount.trim();
    if (selectedBankMode === 'santander-gravatai') {
      finalBankAccount = SANTANDER_GRAVATAI.formattedValue;
    } else if (selectedBankMode === 'santander-guarulhos') {
      finalBankAccount = SANTANDER_GUARULHOS.formattedValue;
    }

    if (editingExpense) {
      onUpdateHrExpense(editingExpense.id, {
        paymentDate,
        amount: finalAmount,
        expenseType: finalType,
        employeeName: employeeName.trim() || undefined,
        description: description.trim() || undefined,
        bankAccount: finalBankAccount || undefined,
        status,
        notes: notes.trim() || undefined,
        paidAt: status === 'paid' ? editingExpense.paidAt || new Date().toISOString() : undefined,
      });
    } else {
      onAddHrExpense({
        paymentDate,
        amount: finalAmount,
        expenseType: finalType,
        employeeName: employeeName.trim() || undefined,
        description: description.trim() || undefined,
        bankAccount: finalBankAccount || undefined,
        status,
        notes: notes.trim() || undefined,
      });
    }

    setIsModalOpen(false);
  };

  // Filtered expenses
  const filteredExpenses = useMemo(() => {
    return (hrExpenses || []).filter(item => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesType = item.expenseType?.toLowerCase().includes(q);
        const matchesDesc = item.description?.toLowerCase().includes(q);
        const matchesEmp = item.employeeName?.toLowerCase().includes(q);
        const matchesDate = item.paymentDate?.includes(q) || formatDateToBR(item.paymentDate).includes(q);
        const matchesBank = item.bankAccount?.toLowerCase().includes(q);
        if (!matchesType && !matchesDesc && !matchesEmp && !matchesDate && !matchesBank) {
          return false;
        }
      }
      // Status
      if (statusFilter !== 'all') {
        if (statusFilter === 'pending' && item.status === 'paid') return false;
        if (statusFilter === 'paid' && item.status !== 'paid') return false;
      }
      // Type
      if (typeFilter !== 'all') {
        if (item.expenseType !== typeFilter) return false;
      }
      // Bank filter
      if (bankFilter !== 'all') {
        const acc = item.bankAccount?.toLowerCase() || '';
        if (bankFilter === 'santander-gravatai') {
          if (!acc.includes('13001312') && !(acc.includes('gravata') && acc.includes('santander'))) return false;
        } else if (bankFilter === 'santander-guarulhos') {
          if (!acc.includes('13028945') && !(acc.includes('guarulhos') && acc.includes('santander'))) return false;
        } else if (bankFilter === 'other') {
          if (
            acc.includes('13001312') ||
            (acc.includes('gravata') && acc.includes('santander')) ||
            acc.includes('13028945') ||
            (acc.includes('guarulhos') && acc.includes('santander'))
          ) {
            return false;
          }
        }
      }
      return true;
    }).sort((a, b) => {
      // Sort by paymentDate ascending
      return a.paymentDate.localeCompare(b.paymentDate);
    });
  }, [hrExpenses, searchQuery, statusFilter, typeFilter, bankFilter]);

  // Totals calculations
  const stats = useMemo(() => {
    const list = hrExpenses || [];
    const totalAmount = list.reduce((sum, item) => sum + (item.amount || 0), 0);
    const pendingList = list.filter(i => i.status !== 'paid');
    const pendingAmount = pendingList.reduce((sum, item) => sum + (item.amount || 0), 0);
    const paidList = list.filter(i => i.status === 'paid');
    const paidAmount = paidList.reduce((sum, item) => sum + (item.amount || 0), 0);

    // Current week total
    const currentWeekExpenses = list.filter(i => {
      const w = getISOWeekFromDate(i.paymentDate);
      return w && w.weekNumber === currentISO.weekNumber && w.year === currentISO.year;
    });
    const currentWeekAmount = currentWeekExpenses.reduce((sum, item) => sum + (item.amount || 0), 0);

    return {
      totalCount: list.length,
      totalAmount,
      pendingCount: pendingList.length,
      pendingAmount,
      paidCount: paidList.length,
      paidAmount,
      currentWeekCount: currentWeekExpenses.length,
      currentWeekAmount,
    };
  }, [hrExpenses, currentISO]);

  const getTypeBadgeColor = (typeStr: string) => {
    const lower = typeStr.toLowerCase();
    if (lower.includes('férias')) return 'bg-amber-950/70 text-amber-300 border-amber-800/60';
    if (lower.includes('rescis')) return 'bg-rose-950/70 text-rose-300 border-rose-800/60';
    if (lower.includes('salário') || lower.includes('13')) return 'bg-emerald-950/70 text-emerald-300 border-emerald-800/60';
    if (lower.includes('transporte') || lower.includes('aliment')) return 'bg-sky-950/70 text-sky-300 border-sky-800/60';
    if (lower.includes('encargo') || lower.includes('fgts') || lower.includes('inss')) return 'bg-purple-950/70 text-purple-300 border-purple-800/60';
    return 'bg-teal-950/70 text-teal-300 border-teal-800/60';
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-[#141414] via-[#161d19] to-[#141414] border border-teal-900/60 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-teal-950 text-teal-300 border border-teal-800/60 font-mono flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-teal-400" />
                CONTROLE DE DESPESAS DE RH
              </span>
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-zinc-900 text-zinc-300 border border-zinc-700">
                Integração Automática com Programação Semanal
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-2">
              Despesas & Pagamentos de RH
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 mt-1 max-w-3xl">
              Cadastre pagamentos de férias, rescisões, salários, adiantamentos e benefícios informando a data de pagamento, valor e referente. Cada lançamento é <strong className="text-teal-400">vinculado automaticamente à semana correspondente</strong> na Programação Semanal da Tesouraria.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hrExpenses.length > 0 && onClearAllHrExpenses && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Deseja zerar todos os lançamentos de Despesas de RH para preenchimento posterior?')) {
                    onClearAllHrExpenses();
                  }
                }}
                className="px-3.5 py-2.5 text-xs font-semibold text-zinc-400 hover:text-rose-300 bg-[#1e1e1e] hover:bg-rose-950/40 border border-[#333] hover:border-rose-900/50 rounded-xl transition-all flex items-center gap-1.5"
                title="Zerar todas as despesas de RH"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Zerar Despesas RH</span>
              </button>
            )}
            <button
              onClick={() => openAddModal()}
              className="px-4 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-500 rounded-xl shadow-md transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Despesa de RH</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-[#151515] border border-[#262626] shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-400">Total de RH Cadastrado</span>
            <span className="p-1.5 rounded-lg bg-teal-950/60 text-teal-400 border border-teal-900/40">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-white font-mono">
            {formatBRLCurrency(stats.totalAmount)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {stats.totalCount} {stats.totalCount === 1 ? 'lançamento registrado' : 'lançamentos registrados'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#151515] border border-amber-900/30 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300">Pendentes / A Pagar</span>
            <span className="p-1.5 rounded-lg bg-amber-950/60 text-amber-400 border border-amber-900/40">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-amber-400 font-mono">
            {formatBRLCurrency(stats.pendingAmount)}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5">
            {stats.pendingCount} pendência(s) aguardando quitação
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#151515] border border-emerald-900/30 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-300">Já Pagos / Conciliados</span>
            <span className="p-1.5 rounded-lg bg-emerald-950/60 text-emerald-400 border border-emerald-900/40">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-emerald-400 font-mono">
            {formatBRLCurrency(stats.paidAmount)}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5">
            {stats.paidCount} pagamento(s) executado(s)
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#151515] border border-sky-900/40 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-300">
              Semana Vigente ({currentISO.weekNumber})
            </span>
            <button
              onClick={() => onNavigateToWeek?.(currentISO.weekNumber, currentISO.year)}
              className="p-1 rounded-md bg-sky-950 text-sky-400 hover:text-white border border-sky-800/60 transition-colors text-[10px] flex items-center gap-1 font-semibold"
              title="Abrir Semana Atual na Programação Semanal"
            >
              <span>Ver Semana</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="mt-2 text-xl font-bold text-sky-400 font-mono">
            {formatBRLCurrency(stats.currentWeekAmount)}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5">
            {stats.currentWeekCount} despesa(s) prevista(s) nesta semana
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-[#151515] border border-[#262626] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Status buttons */}
          <div className="flex items-center bg-[#1c1c1c] p-1 rounded-xl border border-[#2c2c2c]">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                statusFilter === 'all'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Todos ({hrExpenses.length})
            </button>
            <button
              onClick={() => setStatusFilter('pending')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                statusFilter === 'pending'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-amber-400'
              }`}
            >
              Pendentes ({stats.pendingCount})
            </button>
            <button
              onClick={() => setStatusFilter('paid')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                statusFilter === 'paid'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-emerald-400'
              }`}
            >
              Pagos ({stats.paidCount})
            </button>
          </div>

          {/* Type dropdown */}
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            className="bg-[#1c1c1c] text-xs font-medium text-zinc-300 border border-[#2c2c2c] rounded-xl px-3 py-1.5 focus:outline-none focus:border-teal-500"
          >
            <option value="all">Todos os Tipos de RH</option>
            {COMMON_EXPENSE_TYPES.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          {/* Bank Account Filter */}
          <select
            value={bankFilter}
            onChange={e => setBankFilter(e.target.value as any)}
            className="bg-[#1c1c1c] text-xs font-medium text-zinc-300 border border-[#2c2c2c] rounded-xl px-3 py-1.5 focus:outline-none focus:border-teal-500"
          >
            <option value="all">Todas as Contas Bancárias</option>
            <option value="santander-gravatai">Santander - Gravataí (RS) [13001312-5]</option>
            <option value="santander-guarulhos">Santander - Guarulhos (SP) [13028945-8]</option>
            <option value="other">Outras Contas</option>
          </select>
        </div>

        {/* Search */}
        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-zinc-500" />
          <input
            type="text"
            placeholder="Buscar por colaborador, tipo, valor..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-[#191919] border border-[#2e2e2e] rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:border-teal-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2 text-xs text-zinc-500 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Main List of HR Expenses */}
      {filteredExpenses.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-[#141414] border border-[#222] space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-950/60 text-teal-400 border border-teal-800/40 flex items-center justify-center mx-auto">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-white">Nenhuma despesa de RH encontrada</h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            {searchQuery || statusFilter !== 'all' || typeFilter !== 'all'
              ? 'Nenhum lançamento corresponde aos filtros selecionados. Tente limpar os filtros ou realizar outra busca.'
              : 'Comece adicionando uma despesa como Férias (ex: 14/09/2026 - R$ 1.900,00), rescisão ou adiantamento.'}
          </p>
          <button
            onClick={() => openAddModal()}
            className="px-4 py-2 text-xs font-bold text-teal-300 bg-teal-950 hover:bg-teal-900 border border-teal-700/60 rounded-xl transition-all inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Cadastrar Primeira Despesa</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredExpenses.map(item => {
            const weekInfo = getISOWeekFromDate(item.paymentDate);
            const period = weekInfo ? getWeekPeriodInfo(weekInfo.weekNumber, weekInfo.year) : null;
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

            return (
              <div
                key={item.id}
                className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                  isPaid
                    ? 'bg-[#131715] border-emerald-950/60 hover:border-emerald-800/40'
                    : 'bg-[#151515] border-[#262626] hover:border-[#383838]'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left info */}
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Expense Type Badge */}
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border ${getTypeBadgeColor(item.expenseType)}`}>
                        {item.expenseType}
                      </span>

                      {/* Payment Date Badge */}
                      <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg bg-[#1e1e1e] text-white border border-[#2f2f2f] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-teal-400" />
                        <span>Data de Pagamento: {formatDateToBR(item.paymentDate)}</span>
                        <span className="text-zinc-400">({dayName})</span>
                      </span>

                      {/* Week info button */}
                      {weekInfo && (
                        <button
                          onClick={() => onNavigateToWeek?.(weekInfo.weekNumber, weekInfo.year)}
                          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-teal-950 text-teal-300 border border-teal-800/60 hover:bg-teal-900 transition-colors flex items-center gap-1"
                          title="Clique para abrir e ver esta semana na Programação Semanal"
                        >
                          <span>Semana {weekInfo.weekNumber}/{weekInfo.year}</span>
                          <ArrowRight className="w-3 h-3 text-teal-400" />
                        </button>
                      )}

                      {/* Status indicator */}
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                        isPaid
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-800/60'
                          : 'bg-amber-950/70 text-amber-300 border-amber-800/50'
                      }`}>
                        {isPaid ? <Check className="w-3 h-3 text-emerald-400" /> : <Clock className="w-3 h-3 text-amber-400" />}
                        <span>{isPaid ? 'PAGO / CONCILIADO' : 'PENDENTE'}</span>
                      </span>
                    </div>

                    {/* Main Description & Employee */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {item.employeeName && (
                          <span className="text-sm font-bold text-white flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-zinc-400" />
                            {item.employeeName}
                          </span>
                        )}
                        {item.description && (
                          <span className="text-xs text-zinc-300">
                            {item.employeeName ? `• ${item.description}` : item.description}
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="text-[11px] text-zinc-400 italic">
                          Obs: {item.notes}
                        </p>
                      )}
                    </div>

                    {/* Bank / Metadata Footer */}
                    <div className="flex items-center gap-3 text-xs text-zinc-400 flex-wrap pt-1">
                      {item.bankAccount && (() => {
                        const norm = item.bankAccount.toLowerCase();
                        const isGravatai = norm.includes('13001312') || (norm.includes('gravata') && norm.includes('santander'));
                        const isGuarulhos = norm.includes('13028945') || (norm.includes('guarulhos') && norm.includes('santander'));

                        if (isGravatai) {
                          return (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-950/40 text-red-200 border border-red-800/50 text-xs">
                              <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                              <span className="font-semibold text-white">Santander Gravataí (RS)</span>
                              <span className="font-mono text-[11px] font-bold text-red-200 bg-red-900/60 px-1.5 py-0.5 rounded border border-red-700/60">
                                C/C: 13001312-5
                              </span>
                            </span>
                          );
                        }

                        if (isGuarulhos) {
                          return (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-950/40 text-red-200 border border-red-800/50 text-xs">
                              <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                              <span className="font-semibold text-white">Santander Guarulhos (SP)</span>
                              <span className="font-mono text-[11px] font-bold text-red-200 bg-red-900/60 px-1.5 py-0.5 rounded border border-red-700/60">
                                C/C: 13028945-8
                              </span>
                            </span>
                          );
                        }

                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#202020] text-zinc-300 border border-[#333] text-xs">
                            <Building className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                            <span>Conta: <strong className="text-white">{item.bankAccount}</strong></span>
                          </span>
                        );
                      })()}
                      {period && (
                        <span className="text-zinc-500 font-mono text-[11px]">
                          Período da Semana: {period.formattedRange}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right: Value and Actions */}
                  <div className="flex lg:flex-col items-end justify-between lg:justify-center gap-3 border-t lg:border-t-0 lg:border-l border-[#242424] pt-3 lg:pt-0 lg:pl-5">
                    <div className="text-right">
                      <div className="text-xs text-zinc-400 font-medium">Valor a Pagar</div>
                      <div className="text-xl sm:text-2xl font-bold font-mono text-teal-400">
                        {formatBRLCurrency(item.amount)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onToggleHrExpenseStatus(item.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors flex items-center gap-1.5 ${
                          isPaid
                            ? 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
                            : 'bg-emerald-950 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900'
                        }`}
                        title={isPaid ? 'Marcar como Pendente' : 'Marcar como Pago'}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isPaid ? 'Reabrir' : 'Quitar'}</span>
                      </button>

                      <button
                        onClick={() => openEditModal(item)}
                        className="p-1.5 text-zinc-400 hover:text-white hover:bg-[#252525] rounded-lg border border-transparent hover:border-[#383838] transition-colors"
                        title="Editar lançamento"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          if (window.confirm(`Deseja remover o lançamento de ${item.expenseType} no valor de ${formatBRLCurrency(item.amount)}?`)) {
                            onRemoveHrExpense(item.id);
                          }
                        }}
                        className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg border border-transparent hover:border-rose-900/40 transition-colors"
                        title="Excluir lançamento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="bg-[#151515] border border-[#2a2a2a] rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#242424] flex items-center justify-between bg-[#191919]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-teal-950 text-teal-400 border border-teal-800/50">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {editingExpense ? 'Editar Despesa de RH' : 'Cadastrar Nova Despesa de RH'}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Preencha a data de pagamento, o valor e o tipo referente.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleFormSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Data de Pagamento */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Data de Pagamento (Ex: 14/09/2026) <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 absolute left-3 top-3 text-zinc-500" />
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={e => setPaymentDate(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 text-sm bg-[#1b1b1b] border border-[#303030] rounded-xl text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                {/* Automatic week calculation display */}
                {dateWeekPreview && (
                  <div className="mt-2 p-2.5 rounded-xl bg-teal-950/40 border border-teal-900/40 text-xs flex items-center justify-between gap-2">
                    <span className="text-teal-300 font-medium">
                      📅 Vinculado à <strong className="text-white">Semana {dateWeekPreview.weekNumber}/{dateWeekPreview.year}</strong> ({dateWeekPreview.dayName})
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      {dateWeekPreview.periodRange}
                    </span>
                  </div>
                )}
              </div>

              {/* Valor (R$) */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Valor a Pagar (R$) <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-teal-400 font-mono">
                    R$
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 1900,00"
                    value={amountStr}
                    onChange={e => setAmountStr(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 text-sm font-mono font-bold bg-[#1b1b1b] border border-[#303030] rounded-xl text-white placeholder-zinc-600 focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Tipo de Despesa / Referente */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Tipo de Despesa / Referente (Ex: Férias, Rescisão) <span className="text-rose-400">*</span>
                </label>
                <select
                  value={expenseType}
                  onChange={e => setExpenseType(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#1b1b1b] border border-[#303030] rounded-xl text-white focus:outline-none focus:border-teal-500"
                >
                  {COMMON_EXPENSE_TYPES.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>

                {expenseType === 'Outros' && (
                  <input
                    type="text"
                    required
                    placeholder="Especifique o tipo de despesa de RH..."
                    value={customType}
                    onChange={e => setCustomType(e.target.value)}
                    className="mt-2 w-full px-3 py-2 text-xs bg-[#1b1b1b] border border-[#303030] rounded-xl text-white focus:outline-none focus:border-teal-500"
                  />
                )}
              </div>

              {/* Colaborador / Beneficiário */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Colaborador ou Equipe (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: João Silva (Férias), Equipe Produção Gravataí"
                  value={employeeName}
                  onChange={e => setEmployeeName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#1b1b1b] border border-[#303030] rounded-xl text-white placeholder-zinc-600 focus:outline-none focus:border-teal-500"
                />
              </div>

              {/* Conta Bancária Debitada */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-zinc-300">
                    Conta Bancária Debitada <span className="text-rose-400">*</span>
                  </label>
                  <span className="text-[11px] text-zinc-400">
                    Selecione a Unidade Santander
                  </span>
                </div>

                {/* Santander Quick Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Card 1: Santander Gravataí (RS) */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBankMode('santander-gravatai');
                      setBankAccount(SANTANDER_GRAVATAI.formattedValue);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-2.5 ${
                      selectedBankMode === 'santander-gravatai'
                        ? 'bg-red-950/40 border-red-500 shadow-md ring-1 ring-red-500/60'
                        : 'bg-[#181818] border-[#2c2c2c] hover:border-zinc-500 hover:bg-[#1e1e1e]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-red-600 flex items-center justify-center text-white font-black text-[11px] shadow-xs">
                          S
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white leading-tight">
                            Banco Santander
                          </div>
                          <div className="text-[11px] font-medium text-red-300">
                            Unidade Gravataí (RS)
                          </div>
                        </div>
                      </div>
                      {selectedBankMode === 'santander-gravatai' && (
                        <span className="p-0.5 rounded-full bg-red-500 text-white shadow-xs">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>

                    <div className="pt-1.5 border-t border-red-900/30 flex items-center justify-between">
                      <span className="text-[10px] text-zinc-400">Nº da Conta:</span>
                      <span className="font-mono text-xs font-bold text-red-200 bg-red-950/90 px-2 py-0.5 rounded-md border border-red-800/70">
                        13001312-5
                      </span>
                    </div>
                  </button>

                  {/* Card 2: Santander Guarulhos (SP) */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBankMode('santander-guarulhos');
                      setBankAccount(SANTANDER_GUARULHOS.formattedValue);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-2.5 ${
                      selectedBankMode === 'santander-guarulhos'
                        ? 'bg-red-950/40 border-red-500 shadow-md ring-1 ring-red-500/60'
                        : 'bg-[#181818] border-[#2c2c2c] hover:border-zinc-500 hover:bg-[#1e1e1e]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-red-600 flex items-center justify-center text-white font-black text-[11px] shadow-xs">
                          S
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white leading-tight">
                            Banco Santander
                          </div>
                          <div className="text-[11px] font-medium text-red-300">
                            Unidade Guarulhos (SP)
                          </div>
                        </div>
                      </div>
                      {selectedBankMode === 'santander-guarulhos' && (
                        <span className="p-0.5 rounded-full bg-red-500 text-white shadow-xs">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>

                    <div className="pt-1.5 border-t border-red-900/30 flex items-center justify-between">
                      <span className="text-[10px] text-zinc-400">Nº da Conta:</span>
                      <span className="font-mono text-xs font-bold text-red-200 bg-red-950/90 px-2 py-0.5 rounded-md border border-red-800/70">
                        13028945-8
                      </span>
                    </div>
                  </button>
                </div>

                {/* Active Selection Details Banner */}
                {selectedBankMode === 'santander-gravatai' && (
                  <div className="p-2.5 rounded-xl bg-red-950/30 border border-red-900/50 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Building className="w-4 h-4 text-red-400 shrink-0" />
                      <span className="text-zinc-300">
                        Débito: <strong className="text-white">Banco Santander - Unidade Gravataí (RS)</strong>
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-red-300 bg-red-900/40 px-2 py-0.5 rounded border border-red-800/60">
                      C/C: 13001312-5
                    </span>
                  </div>
                )}

                {selectedBankMode === 'santander-guarulhos' && (
                  <div className="p-2.5 rounded-xl bg-red-950/30 border border-red-900/50 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Building className="w-4 h-4 text-red-400 shrink-0" />
                      <span className="text-zinc-300">
                        Débito: <strong className="text-white">Banco Santander - Unidade Guarulhos (SP)</strong>
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-red-300 bg-red-900/40 px-2 py-0.5 rounded border border-red-800/60">
                      C/C: 13028945-8
                    </span>
                  </div>
                )}

                {/* Option for custom / other banks */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedBankMode === 'custom') {
                        setSelectedBankMode('santander-gravatai');
                        setBankAccount(SANTANDER_GRAVATAI.formattedValue);
                      } else {
                        setSelectedBankMode('custom');
                        setBankAccount('');
                      }
                    }}
                    className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 transition-colors"
                  >
                    <span>{selectedBankMode === 'custom' ? '← Voltar para seleção Santander' : '+ Utilizar outra conta bancária ou personalizada'}</span>
                  </button>

                  {selectedBankMode === 'custom' && (
                    <div className="mt-2 space-y-2 p-3 bg-[#181818] border border-[#303030] rounded-xl">
                      {bankAccounts.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                            Outras contas cadastradas no sistema:
                          </label>
                          <select
                            onChange={e => {
                              if (e.target.value) {
                                setBankAccount(e.target.value);
                              }
                            }}
                            className="w-full px-3 py-1.5 text-xs bg-[#121212] border border-[#2c2c2c] rounded-lg text-white"
                          >
                            <option value="">Selecione uma conta cadastrada...</option>
                            {bankAccounts.map(b => (
                              <option
                                key={b.id}
                                value={`${b.bank} - ${b.unit}${b.accountNumber ? ` • C/C: ${b.accountNumber}` : ''}`}
                              >
                                {b.bank} - {b.unit} {b.accountNumber ? `(Conta: ${b.accountNumber})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                          Conta bancária debitada (Personalizada):
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: Banco Itaú - Agência 0123 C/C 45678-9"
                          value={bankAccount}
                          onChange={e => setBankAccount(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-[#121212] border border-[#2c2c2c] rounded-lg text-white placeholder-zinc-600 focus:outline-none focus:border-teal-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Status Atual
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('pending')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                      status === 'pending'
                        ? 'bg-amber-950 text-amber-300 border-amber-600'
                        : 'bg-[#1b1b1b] text-zinc-400 border-[#303030]'
                    }`}
                  >
                    Pendente
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('scheduled')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                      status === 'scheduled'
                        ? 'bg-sky-950 text-sky-300 border-sky-600'
                        : 'bg-[#1b1b1b] text-zinc-400 border-[#303030]'
                    }`}
                  >
                    Agendado
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('paid')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                      status === 'paid'
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-600'
                        : 'bg-[#1b1b1b] text-zinc-400 border-[#303030]'
                    }`}
                  >
                    Pago
                  </button>
                </div>
              </div>

              {/* Observações */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Observações / Detalhes Adicionais
                </label>
                <textarea
                  rows={2}
                  placeholder="Informações adicionais, número de recibo, autorização do RH..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#1b1b1b] border border-[#303030] rounded-xl text-white placeholder-zinc-600 focus:outline-none focus:border-teal-500"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-[#242424] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-[#1f1f1f] hover:bg-[#282828] rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-500 rounded-xl shadow-md transition-all flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingExpense ? 'Salvar Alterações' : 'Salvar Despesa de RH'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
