import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  Download,
  ExternalLink,
  Flame,
  LogIn,
  LogOut,
  PiggyBank,
  Plus,
  Search,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ExpenseItem,
  ExpenseTag,
  FinanceSourceTable,
  MonthWorkspaceResponse,
  RennerSimulatorSettings,
  SavingsVault,
} from './types/finance';
import { getSourceTotalIncome } from './types/finance';
import {
  api,
  subscribeCloudSyncState,
  type CloudSyncState,
} from './lib/api';
import {
  loginWithGoogle,
  logoutFirebase,
  subscribeAuthUser,
} from './lib/firebase';
import {
  ALL_EXPENSE_TAGS,
  EXPENSE_TAG_META,
  formatBRL,
  formatMonthLabel,
  getCurrentMonthKey,
  shiftMonthKey,
} from './lib/format';
import { NotionFinanceTable } from './components/NotionFinanceTable';
import { IncomePopupModal } from './components/IncomePopupModal';
import { ExpensePopupModal } from './components/ExpensePopupModal';
import { TimelineView } from './components/TimelineView';
import { RennerSimulatorView } from './components/RennerSimulatorView';
import { VaultsView } from './components/VaultsView';
import { AnalyticsAndAnnualView } from './components/AnalyticsAndAnnualView';

type ViewMode = 'tables' | 'analytics' | 'vaults' | 'timeline' | 'renner';
type StatusFilter = 'all' | 'pending' | 'paid' | 'installment' | 'due_soon';

export function App() {
  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey());
  const [workspace, setWorkspace] = useState<MonthWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>('checking');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('tables');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Quick Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [tagFilter, setTagFilter] = useState<ExpenseTag | 'all'>('all');

  // Drag & Drop State across tables
  const [draggedExpense, setDraggedExpense] = useState<ExpenseItem | null>(null);

  // Pop-up modal states
  const [incomeModalState, setIncomeModalState] = useState<{
    source: FinanceSourceTable;
    focusExtra: boolean;
  } | null>(null);

  const [expenseModalState, setExpenseModalState] = useState<{
    defaultSourceId: string;
    editingExpense?: ExpenseItem | null;
  } | null>(null);

  useEffect(() => {
    const unsubAuth = subscribeAuthUser((u) => setAuthUser(u));
    const unsubCloud = subscribeCloudSyncState((st, detail) => {
      setCloudSyncState(st);
      if (st === 'connected') setCloudError(null);
      else if (detail) setCloudError(detail);
    });
    return () => {
      unsubAuth();
      unsubCloud();
    };
  }, []);

  const loadWorkspace = useCallback(async (targetMonth: string) => {
    setLoading(true);
    try {
      setCloudError(null);
      const res = await api.getMonth(targetMonth);
      setWorkspace(res);
    } catch (err) {
      const msg = (err as Error).message || String(err);
      setCloudError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace(monthKey);
  }, [monthKey, loadWorkspace, authUser]);

  const handleSaveSource = async (
    patch: Partial<FinanceSourceTable> & { monthKey: string; title: string }
  ) => {
    await api.saveSource(patch);
    await loadWorkspace(monthKey);
  };

  const handleDeleteSource = async (id: string) => {
    await api.deleteSource(monthKey, id);
    setIncomeModalState(null);
    await loadWorkspace(monthKey);
  };

  const handleSaveExpense = async (
    patch: Partial<ExpenseItem> & { sourceId: string; monthKey: string; name: string }
  ) => {
    await api.saveExpense(patch);
    await loadWorkspace(monthKey);
  };

  const handleDeleteExpense = async (exp: ExpenseItem, deleteFuture: boolean) => {
    await api.deleteExpense(monthKey, exp.id, deleteFuture);
    await loadWorkspace(monthKey);
  };

  const handleDropExpenseOnTable = async (
    expenseId: string,
    targetSourceId: string,
    beforeExpenseId?: string | null
  ) => {
    await api.reorderExpense(monthKey, expenseId, targetSourceId, beforeExpenseId);
    await loadWorkspace(monthKey);
  };

  const handleTransferExpense = async (
    expenseId: string,
    targetSourceId: string,
    moveAmount: number
  ) => {
    await api.transferExpense(monthKey, expenseId, targetSourceId, moveAmount);
    await loadWorkspace(monthKey);
  };

  const handleSaveVault = async (vault: Partial<SavingsVault> & { name: string }) => {
    await api.saveVault(vault);
    await loadWorkspace(monthKey);
  };

  const handleAddVaultTransaction = async (params: {
    vaultId: string;
    monthKey: string;
    amount: number;
    note?: string;
    deductFromSourceId?: string | null;
  }) => {
    await api.addVaultTransaction(params);
    await loadWorkspace(monthKey);
  };

  const handleDeleteVault = async (id: string) => {
    await api.deleteVault(id);
    await loadWorkspace(monthKey);
  };

  const handleAddSourceTable = async () => {
    const title = window.prompt('Nome da nova fonte/tabela (ex: Reserva, Freela Projeto X):');
    if (!title || !title.trim()) return;
    await api.saveSource({
      monthKey,
      title: title.trim(),
      kind: 'custom',
      baseAmount: 0,
      defaultDay: 15,
      isRecurring: true,
    });
    await loadWorkspace(monthKey);
  };

  const handleExportBackup = async () => {
    const payload = await api.exportAll();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financas-murilo-${monthKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await api.importBackup(parsed);
      await loadWorkspace(monthKey);
      window.alert('✅ Backup importado e salvo no Firebase com sucesso!');
    } catch (err) {
      window.alert(`Erro ao importar JSON: ${(err as Error).message}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await loginWithGoogle();
    } catch (err) {
      const msg = (err as Error).message || '';
      if (
        msg.includes('configuration-not-found') ||
        msg.includes('operation-not-allowed')
      ) {
        window.alert(
          'Para usar o Login Google, ative o provedor "Google" em Authentication → Sign-in method no Console do Firebase (financia-muri).'
        );
      } else {
        window.alert(`Aviso no login: ${msg}`);
      }
    }
  };

  const handleSaveSimulator = async (s: RennerSimulatorSettings) => {
    const saved = await api.saveSimulatorSettings(s);
    setWorkspace((prev) => (prev ? { ...prev, simulatorSettings: saved } : prev));
  };

  const handleApplyRennerTarget = async (newNetAvailable: number) => {
    if (!workspace) return;
    const renner = workspace.sources.find((s) => s.kind === 'renner_card');
    if (!renner || !renner.cardConfig) return;
    await api.saveSource({
      ...renner,
      baseAmount: newNetAvailable,
      cardConfig: {
        ...renner.cardConfig,
        netAvailable: newNetAvailable,
      },
    });
    await loadWorkspace(monthKey);
  };

  const sources = workspace?.sources || [];
  const expenses = workspace?.expenses || [];
  const vaults = workspace?.vaults || [];

  // Global summary (excluding Renner revolving credit from real income)
  const realSources = sources.filter((s) => s.kind !== 'renner_card');
  const realIds = new Set(realSources.map((s) => s.id));
  const rennerSource = sources.find((s) => s.kind === 'renner_card');

  const realIn = realSources.reduce((acc, s) => acc + getSourceTotalIncome(s), 0);
  const realOut = expenses
    .filter((e) => realIds.has(e.sourceId))
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const realNet = realIn - realOut;

  const rennerFree = rennerSource
    ? getSourceTotalIncome(rennerSource) -
      expenses
        .filter((e) => e.sourceId === rennerSource.id)
        .reduce((acc, e) => acc + Number(e.amount || 0), 0)
    : 0;

  const totalSavedInVaults = vaults.reduce(
    (acc, v) => acc + Number(v.currentBalance || 0),
    0
  );

  // Filter function for table expenses
  const todayDay = new Date().getDate();
  const matchesFilter = (exp: ExpenseItem): boolean => {
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const matchText =
        exp.name.toLowerCase().includes(q) || exp.comment.toLowerCase().includes(q);
      if (!matchText) return false;
    }
    if (tagFilter !== 'all' && exp.tag !== tagFilter) {
      return false;
    }
    if (statusFilter === 'pending' && exp.paid) return false;
    if (statusFilter === 'paid' && !exp.paid) return false;
    if (statusFilter === 'installment' && exp.recurrenceType !== 'installment')
      return false;
    if (statusFilter === 'due_soon') {
      if (exp.paid || !exp.dueDay) return false;
      const diff = exp.dueDay - todayDay;
      if (diff < -2 || diff > 5) return false;
    }
    return true;
  };

  const hasActiveFilter =
    searchQuery.trim() !== '' || statusFilter !== 'all' || tagFilter !== 'all';

  return (
    <div className="min-h-screen bg-[#191919] text-[#ebebeb]">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-10 space-y-7">
        {/* Clean Notion Page Header */}
        <header className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold text-white tracking-tight">
                Controle Financeiro
              </h1>
              {cloudSyncState === 'connected' ? (
                <span
                  title="Sincronizado com Cloud Firestore (financia-muri)"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-400"
                >
                  <CloudCheck className="w-3.5 h-3.5" />
                  Firebase Nuvem
                </span>
              ) : cloudSyncState === 'setup_needed' ? (
                <span
                  title="Ative o Firestore no Console para sincronizar na nuvem"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-300"
                >
                  <AlertTriangle className="w-3 h-3" />
                  Modo Local (ativar Firestore)
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center bg-[#202020] border border-[#2f2f2f] rounded-md p-0.5">
                <button
                  type="button"
                  onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                  className="p-1.5 rounded hover:bg-[#2a2a2a] text-[#9b9a97] hover:text-white cursor-pointer"
                  title="Mês anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 text-xs font-medium text-white min-w-[125px] text-center">
                  {formatMonthLabel(monthKey)}
                </span>
                <button
                  type="button"
                  onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                  className="p-1.5 rounded hover:bg-[#2a2a2a] text-[#9b9a97] hover:text-white cursor-pointer"
                  title="Próximo mês"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportBackupFile}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Importar / Restaurar JSON para o Firebase"
                className="p-1.5 rounded hover:bg-[#262626] text-[#9b9a97] hover:text-white transition cursor-pointer"
              >
                <Upload className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleExportBackup}
                title="Baixar backup JSON"
                className="p-1.5 rounded hover:bg-[#262626] text-[#9b9a97] hover:text-white transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>

              {authUser ? (
                <button
                  type="button"
                  onClick={() => void logoutFirebase()}
                  title={`Conectado como ${authUser.email || 'Google'} — clique para sair`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#222] hover:bg-[#2c2c2c] border border-[#333] text-xs text-[#cfcfcf] cursor-pointer"
                >
                  <span className="truncate max-w-[110px]">
                    {authUser.displayName?.split(' ')[0] || authUser.email}
                  </span>
                  <LogOut className="w-3.5 h-3.5 text-[#888]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  title="Entrar com Google (opcional)"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#222] hover:bg-[#2c2c2c] border border-[#333] text-xs text-[#9b9a97] hover:text-white cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Google</span>
                </button>
              )}
            </div>
          </div>

          {/* Helpful Setup Callout ONLY if Firestore DB hasn't been created in Console yet */}
          {cloudSyncState === 'setup_needed' && (
            <div className="rounded-xl bg-[#221e17] border border-amber-500/35 p-4 space-y-2.5 text-xs text-amber-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-sm text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Falta apenas 1 clique no Console do Firebase ("financia-muri")
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setLoading(true);
                    const ok = await api.retryCloudConnection();
                    if (ok) {
                      await loadWorkspace(monthKey);
                    } else {
                      setLoading(false);
                    }
                  }}
                  className="px-3 py-1 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-white font-medium cursor-pointer"
                >
                  Já ativei, sincronizar agora
                </button>
              </div>
              <p className="text-[#d4d0c8] leading-relaxed">
                Enquanto isso seus dados continuam salvos localmente sem perder nada! Para ativar a gravação na nuvem:
              </p>
              <ol className="list-decimal list-inside space-y-1 text-[#b8b4ac]">
                <li>
                  Abra{' '}
                  <a
                    href="https://console.firebase.google.com/project/financia-muri/firestore"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-medium text-white inline-flex items-center gap-1"
                  >
                    Firestore Database do projeto financia-muri
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  Clique em <strong>Criar banco de dados</strong> → escolha a localização (ex: São Paulo) → selecione <strong>Iniciar no modo de teste</strong> → Criar.
                </li>
                <li>
                  Volte aqui e clique em <strong>Já ativei, sincronizar agora</strong>: todas as contas e parcelas que você já cadastrou hoje subirão automaticamente para o Firebase!
                </li>
              </ol>
              {cloudError && cloudError !== 'FIRESTORE_TIMEOUT' && (
                <p className="text-[11px] text-amber-300/70">Status: {cloudError}</p>
              )}
            </div>
          )}

          {/* Quiet Summary Strip */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px] text-[#9b9a97] tabular-nums">
            <span>
              Recebimentos Reais:{' '}
              <strong className="text-[#ebebeb] font-medium">{formatBRL(realIn)}</strong>
            </span>
            <span>
              Saídas nos Salários:{' '}
              <strong className="text-[#ebebeb] font-medium">{formatBRL(realOut)}</strong>
            </span>
            <span>
              Sobra Livre:{' '}
              <strong
                className={`font-semibold ${
                  realNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatBRL(realNet)}
              </strong>
            </span>
            {rennerSource && (
              <span>
                Livre no Limite Renner:{' '}
                <strong
                  className={`font-medium ${
                    rennerFree >= 0 ? 'text-[#ebebeb]' : 'text-rose-400'
                  }`}
                >
                  {formatBRL(rennerFree)}
                </strong>
              </span>
            )}
            <button
              type="button"
              onClick={() => setViewMode('vaults')}
              className="hover:text-white transition cursor-pointer"
            >
              Guardado nas Caixinhas:{' '}
              <strong className="text-teal-400 font-medium">
                {formatBRL(totalSavedInVaults)}
              </strong>
            </button>
          </div>

          {/* Notion View Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2f2f2f]">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('tables')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium border-b-2 transition cursor-pointer ${
                  viewMode === 'tables'
                    ? 'border-white text-white'
                    : 'border-transparent text-[#787774] hover:text-[#ebebeb]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Tabelas
              </button>

              <button
                type="button"
                onClick={() => setViewMode('analytics')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium border-b-2 transition cursor-pointer ${
                  viewMode === 'analytics'
                    ? 'border-white text-white'
                    : 'border-transparent text-[#787774] hover:text-[#ebebeb]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#2383e2]" />
                Gráficos & Anual
              </button>

              <button
                type="button"
                onClick={() => setViewMode('vaults')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium border-b-2 transition cursor-pointer ${
                  viewMode === 'vaults'
                    ? 'border-white text-white'
                    : 'border-transparent text-[#787774] hover:text-[#ebebeb]'
                }`}
              >
                <PiggyBank className="w-3.5 h-3.5 text-emerald-400" />
                Caixinhas
              </button>

              <button
                type="button"
                onClick={() => setViewMode('timeline')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium border-b-2 transition cursor-pointer ${
                  viewMode === 'timeline'
                    ? 'border-white text-white'
                    : 'border-transparent text-[#787774] hover:text-[#ebebeb]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Ordem das Datas
              </button>

              <button
                type="button"
                onClick={() => setViewMode('renner')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium border-b-2 transition cursor-pointer ${
                  viewMode === 'renner'
                    ? 'border-white text-white'
                    : 'border-transparent text-[#787774] hover:text-[#ebebeb]'
                }`}
              >
                <Flame className="w-3.5 h-3.5 text-rose-400" />
                Plano Renner
              </button>
            </div>

            {viewMode === 'tables' && (
              <button
                type="button"
                onClick={handleAddSourceTable}
                className="inline-flex items-center gap-1 text-xs text-[#787774] hover:text-[#ebebeb] pb-1 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova tabela
              </button>
            )}
          </div>

          {/* Notion Quick Filter & Search Bar */}
          {viewMode === 'tables' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', 'Todas'],
                    ['pending', 'Só pendentes'],
                    ['paid', 'Pagas'],
                    ['installment', 'Parceladas'],
                    ['due_soon', 'Vencendo logo'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`px-2.5 py-1 rounded-md text-xs transition cursor-pointer ${
                      statusFilter === key
                        ? 'bg-[#2c2c2c] text-white font-medium border border-[#3f3f3f]'
                        : 'text-[#8a8a86] hover:text-[#ebebeb] hover:bg-[#222]'
                    }`}
                  >
                    {label}
                  </button>
                ))}

                <select
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value as ExpenseTag | 'all')}
                  className="ml-1 rounded-md bg-[#202020] border border-[#2f2f2f] px-2.5 py-1 text-xs text-[#cfcfcf] outline-none"
                >
                  <option value="all">Todas as tags</option>
                  {ALL_EXPENSE_TAGS.map((t) => (
                    <option key={t} value={t}>
                      Tag: {EXPENSE_TAG_META[t].label}
                    </option>
                  ))}
                </select>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                      setTagFilter('all');
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-[#2383e2] hover:underline cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    Limpar filtros
                  </button>
                )}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#6e6e6e] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar conta ou nota..."
                  className="w-full rounded-md bg-[#202020] border border-[#2f2f2f] pl-8 pr-3 py-1 text-xs text-white placeholder-[#6e6e6e] outline-none focus:border-[#2383e2]"
                />
              </div>
            </div>
          )}
        </header>

        {/* Body */}
        {loading && !workspace ? (
          <div className="py-12 text-sm text-[#787774]">
            Sincronizando com o Firebase...
          </div>
        ) : viewMode === 'tables' ? (
          <div className="space-y-12">
            {sources.map((src) => {
              const rawSourceExpenses = expenses.filter((e) => e.sourceId === src.id);
              const visibleExpenses = rawSourceExpenses.filter(matchesFilter);

              return (
                <NotionFinanceTable
                  key={src.id}
                  source={src}
                  expenses={visibleExpenses}
                  totalUnfilteredCount={rawSourceExpenses.length}
                  allSources={sources}
                  draggedExpense={draggedExpense}
                  onDragStartExpense={setDraggedExpense}
                  onDragEndExpense={() => setDraggedExpense(null)}
                  onDropExpenseOnTable={handleDropExpenseOnTable}
                  onOpenIncomeModal={(focusExtra = false) =>
                    setIncomeModalState({ source: src, focusExtra })
                  }
                  onOpenNewExpenseModal={() =>
                    setExpenseModalState({ defaultSourceId: src.id, editingExpense: null })
                  }
                  onOpenEditExpenseModal={(exp) =>
                    setExpenseModalState({ defaultSourceId: src.id, editingExpense: exp })
                  }
                  onQuickSaveExpense={handleSaveExpense}
                  onDeleteExpense={handleDeleteExpense}
                  onTransferExpense={handleTransferExpense}
                />
              );
            })}
          </div>
        ) : viewMode === 'analytics' ? (
          <AnalyticsAndAnnualView
            currentMonthKey={monthKey}
            sources={sources}
            expenses={expenses}
            onJumpToMonth={(targetMonth) => {
              setMonthKey(targetMonth);
              setViewMode('tables');
            }}
          />
        ) : viewMode === 'vaults' ? (
          <VaultsView
            monthKey={monthKey}
            vaults={vaults}
            sources={sources}
            monthlyRealSurplus={realNet}
            onSaveVault={handleSaveVault}
            onAddTransaction={handleAddVaultTransaction}
            onDeleteVault={handleDeleteVault}
          />
        ) : viewMode === 'timeline' ? (
          <TimelineView
            sources={sources}
            expenses={expenses}
            onTogglePaid={async (exp) => {
              await handleSaveExpense({ ...exp, paid: !exp.paid });
            }}
          />
        ) : (
          <RennerSimulatorView
            sources={sources}
            expenses={expenses}
            settings={workspace?.simulatorSettings || { monthlyReduction: 800 }}
            onSaveSettings={handleSaveSimulator}
            onApplyTargetToRennerSource={handleApplyRennerTarget}
          />
        )}
      </div>

      {/* Pop-up: Recebimento & Catálogo de Hora Extra / Freelas */}
      {incomeModalState && (
        <IncomePopupModal
          source={incomeModalState.source}
          focusExtraOnOpen={incomeModalState.focusExtra}
          onClose={() => setIncomeModalState(null)}
          onSave={handleSaveSource}
          onDeleteSource={
            sources.length > 1
              ? async () => {
                  if (
                    window.confirm(
                      `Excluir a tabela "${incomeModalState.source.title}" deste mês?`
                    )
                  ) {
                    await handleDeleteSource(incomeModalState.source.id);
                  }
                }
              : undefined
          }
        />
      )}

      {/* Pop-up: Cadastrar / Editar Despesa & Parcelas */}
      {expenseModalState && (
        <ExpensePopupModal
          monthKey={monthKey}
          sources={sources}
          defaultSourceId={expenseModalState.defaultSourceId}
          editingExpense={expenseModalState.editingExpense}
          onClose={() => setExpenseModalState(null)}
          onSave={handleSaveExpense}
        />
      )}
    </div>
  );
}

export default App;
