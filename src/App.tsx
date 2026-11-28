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
  Home,
  LogIn,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
import { DashboardHomeView } from './components/DashboardHomeView';
import { NotionFinanceTable } from './components/NotionFinanceTable';
import { IncomePopupModal } from './components/IncomePopupModal';
import { ExpensePopupModal } from './components/ExpensePopupModal';
import { TimelineView } from './components/TimelineView';
import { RennerSimulatorView } from './components/RennerSimulatorView';
import { VaultsView } from './components/VaultsView';
import { AnalyticsAndAnnualView } from './components/AnalyticsAndAnnualView';

type ViewMode =
  | 'overview'
  | 'tables'
  | 'vaults'
  | 'analytics'
  | 'timeline'
  | 'renner';
type StatusFilter = 'all' | 'pending' | 'paid' | 'installment' | 'due_soon';

export function App() {
  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey());
  const [workspace, setWorkspace] = useState<MonthWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>('checking');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('overview');

  // Sidebar state (desktop collapsible + mobile drawer)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [tagFilter, setTagFilter] = useState<ExpenseTag | 'all'>('all');

  // Drag & Drop
  const [draggedExpense, setDraggedExpense] = useState<ExpenseItem | null>(null);

  // Modals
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
      const res = await api.getMonth(targetMonth);
      setWorkspace(res);
    } catch (err) {
      setCloudError((err as Error).message || String(err));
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

  const realSources = sources.filter((s) => s.kind !== 'renner_card');
  const realIds = new Set(realSources.map((s) => s.id));

  const realIn = realSources.reduce((acc, s) => acc + getSourceTotalIncome(s), 0);
  const realOut = expenses
    .filter((e) => realIds.has(e.sourceId))
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const realNet = realIn - realOut;

  const unpaidCount = expenses.filter((e) => !e.paid).length;

  const todayDay = new Date().getDate();
  const matchesFilter = (exp: ExpenseItem): boolean => {
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const matchText =
        exp.name.toLowerCase().includes(q) || exp.comment.toLowerCase().includes(q);
      if (!matchText) return false;
    }
    if (tagFilter !== 'all' && exp.tag !== tagFilter) return false;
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

  const navItems: Array<{
    key: ViewMode;
    label: string;
    icon: typeof Home;
    badgeDot?: boolean;
  }> = [
    { key: 'overview', label: 'Visão Geral', icon: Home },
    {
      key: 'tables',
      label: 'Tabelas & Contas',
      icon: Table2,
      badgeDot: unpaidCount > 0,
    },
    { key: 'vaults', label: 'Caixinhas', icon: PiggyBank },
    { key: 'analytics', label: 'Métricas & Anual', icon: BarChart3 },
    { key: 'timeline', label: 'Cronograma', icon: Calendar },
    { key: 'renner', label: 'Plano Renner', icon: Flame },
  ];

  const openQuickNewExpense = () => {
    const firstSource = sources[0]?.id || '';
    if (!firstSource) return;
    setExpenseModalState({ defaultSourceId: firstSource, editingExpense: null });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col justify-between h-full p-5 select-none">
      <div className="space-y-5">
        {/* Brand Logo (PAY HOT Inspired) */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-[#EF1D3B] flex items-center justify-center text-white shadow-sm shadow-[#EF1D3B]/30">
              <Flame className="w-4 h-4 fill-current" />
            </div>
            {!sidebarCollapsed && (
              <span className="text-[19px] font-black italic tracking-tight text-[#111318]">
                FINANCE<span className="text-[#EF1D3B]">MURI</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 rounded-lg text-[#7A818E] hover:text-[#111318]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Big Crimson Primary CTA Button */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            openQuickNewExpense();
          }}
          title="Cadastrar nova despesa"
          className="w-full py-3 px-4 rounded-2xl bg-[#EF1D3B] hover:bg-[#D91632] text-white font-semibold text-sm shadow-md shadow-[#EF1D3B]/25 flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          {!sidebarCollapsed && <span>Nova despesa</span>}
        </button>

        {/* Menu Navigation Items */}
        <nav className="space-y-1.5 pt-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = viewMode === item.key;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setViewMode(item.key);
                  setMobileMenuOpen(false);
                }}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 p-1.5 rounded-2xl transition cursor-pointer ${
                  active
                    ? 'bg-[#F2F3F6] text-[#EF1D3B] font-bold'
                    : 'hover:bg-[#F7F8FA] text-[#22252B] font-medium'
                } ${sidebarCollapsed ? 'justify-center' : 'pr-3.5'}`}
              >
                <div
                  className={`relative w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition ${
                    active
                      ? 'bg-[#EF1D3B] text-white shadow-sm shadow-[#EF1D3B]/30'
                      : 'bg-[#F2F3F6] text-[#7A818E]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.badgeDot && !active && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#EF1D3B] ring-2 ring-white" />
                  )}
                </div>

                {!sidebarCollapsed && (
                  <span className="text-[13.5px] truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Utility Links (Export, Import, Cloud & Auth) */}
      <div className="space-y-2 pt-4 border-t border-[#EEF0F4]">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleImportBackupFile}
          className="hidden"
        />

        {!sidebarCollapsed ? (
          <>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#F4F5F8] hover:bg-[#EAECEF] text-xs font-semibold text-[#3A3F4B] transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#F4F5F8] hover:bg-[#EAECEF] text-xs font-semibold text-[#3A3F4B] transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importar
              </button>
            </div>

            <div className="flex items-center justify-between px-1 pt-1 text-xs">
              {cloudSyncState === 'connected' ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                  <CloudCheck className="w-3.5 h-3.5" />
                  Firebase Nuvem
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Modo Local
                </span>
              )}

              {authUser ? (
                <button
                  type="button"
                  onClick={() => void logoutFirebase()}
                  className="inline-flex items-center gap-1 text-[#6E7480] hover:text-[#111318] cursor-pointer"
                >
                  Sair
                  <LogOut className="w-3 h-3" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="inline-flex items-center gap-1 text-[#6E7480] hover:text-[#111318] font-medium cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Google
                </button>
              )}
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={handleExportBackup}
            title="Exportar backup JSON"
            className="w-full p-2 rounded-xl hover:bg-[#F2F3F6] text-[#6E7480] flex justify-center cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#111318] flex">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 bg-white border-r border-[#EAECEF] sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'w-[84px]' : 'w-[264px]'
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs lg:hidden"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-[272px] h-full bg-white shadow-2xl"
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Matching Reference Photo Pill Bar) */}
        <header className="sticky top-0 z-30 bg-[#F5F6F8]/90 backdrop-blur-md px-4 sm:px-8 py-4">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {/* Mobile menu trigger */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-white border border-[#EAECEF] text-[#111318]"
              >
                <Menu className="w-4 h-4" />
              </button>

              {/* Desktop sidebar collapse toggle (like |<- in reference photo) */}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                title={sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}
                className="hidden lg:inline-flex p-2 rounded-xl hover:bg-white text-[#6E7480] hover:text-[#111318] transition cursor-pointer"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>

              {/* Month Switcher Pill */}
              <div className="inline-flex items-center bg-white border border-[#EAECEF] rounded-2xl p-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                  className="p-1.5 rounded-xl hover:bg-[#F2F3F6] text-[#6E7480] hover:text-[#111318] cursor-pointer"
                  title="Mês anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 text-xs sm:text-sm font-bold text-[#111318] min-w-[130px] text-center">
                  {formatMonthLabel(monthKey)}
                </span>
                <button
                  type="button"
                  onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                  className="p-1.5 rounded-xl hover:bg-[#F2F3F6] text-[#6E7480] hover:text-[#111318] cursor-pointer"
                  title="Próximo mês"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right Top Balance Pill Bar (Directly inspired by reference photo) */}
            <div className="inline-flex items-center gap-3 bg-[#EDEFF3] rounded-2xl p-1.5 pl-2.5 border border-[#E3E6EC]">
              <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-xs font-extrabold text-[#111318] shadow-2xs">
                R$
              </div>
              <div className="pr-1 tabular-nums">
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7A818E] leading-none">
                  Disponível
                </span>
                <div className="text-xs sm:text-sm font-extrabold text-[#111318] leading-tight mt-0.5">
                  {formatBRL(realNet)}{' '}
                  <span className="hidden sm:inline font-medium text-[#7A818E] text-xs">
                    de {formatBRL(realIn)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('vaults')}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAFBFD] text-xs font-bold text-[#111318] shadow-2xs transition cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 sm:px-8 pb-14 pt-2">
          <div className="max-w-6xl mx-auto space-y-6">
            {/* Firebase Setup Banner if Firestore rules still blocked */}
            {cloudSyncState === 'setup_needed' && (
              <div className="rounded-3xl bg-white border border-amber-300 p-5 space-y-2.5 text-xs shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-sm text-amber-700">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                    Libere as Regras (Rules) do Firestore no projeto "financia-muri"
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
                    className="px-3.5 py-1.5 rounded-xl bg-[#EF1D3B] hover:bg-[#D91632] text-white font-semibold cursor-pointer"
                  >
                    Já publiquei a regra, sincronizar agora
                  </button>
                </div>
                <p className="text-[#525866]">
                  Enquanto a regra estiver com <code>if false</code>, seus dados continuam salvos localmente. Na aba{' '}
                  <a
                    href="https://console.firebase.google.com/project/financia-muri/firestore/rules"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-semibold text-[#111318] inline-flex items-center gap-1"
                  >
                    Firestore → Rules
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  , troque <code>allow read, write: if false;</code> por{' '}
                  <code>allow read, write: if true;</code> e clique em <strong>Publish</strong>.
                </p>
                {cloudError && cloudError !== 'FIRESTORE_TIMEOUT' && (
                  <p className="text-[11px] text-[#8C93A0]">Detalhe: {cloudError}</p>
                )}
              </div>
            )}

            {loading && !workspace ? (
              <div className="py-16 text-center text-sm text-[#7A818E]">
                Carregando seu painel financeiro...
              </div>
            ) : viewMode === 'overview' ? (
              <DashboardHomeView
                monthKey={monthKey}
                sources={sources}
                expenses={expenses}
                vaults={vaults}
                onOpenNewExpense={openQuickNewExpense}
                onOpenOvertimeOrIncome={(src) =>
                  setIncomeModalState({ source: src, focusExtra: true })
                }
                onNavigateTab={(tab) => setViewMode(tab)}
                onTogglePaid={async (exp) => {
                  await handleSaveExpense({ ...exp, paid: !exp.paid });
                }}
              />
            ) : viewMode === 'tables' ? (
              <div className="space-y-6">
                {/* Tables Top Toolbar & Filters */}
                <div className="rounded-3xl bg-white border border-[#EAECEF] p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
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
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          statusFilter === key
                            ? 'bg-[#111318] text-white'
                            : 'text-[#6E7480] hover:text-[#111318] hover:bg-[#F2F3F6]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}

                    <select
                      value={tagFilter}
                      onChange={(e) =>
                        setTagFilter(e.target.value as ExpenseTag | 'all')
                      }
                      className="ml-1 rounded-xl bg-[#F4F5F8] border border-[#E5E8EE] px-2.5 py-1.5 text-xs font-medium text-[#3A3F4B] outline-none"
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
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#EF1D3B] hover:underline cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Limpar
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-56">
                      <Search className="w-3.5 h-3.5 text-[#8C93A0] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar conta ou nota..."
                        className="w-full rounded-xl bg-[#F4F5F8] border border-[#E5E8EE] pl-8 pr-3 py-1.5 text-xs text-[#111318] placeholder-[#8C93A0] outline-none focus:border-[#EF1D3B]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleAddSourceTable}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F4F5F8] hover:bg-[#EAECEF] text-xs font-semibold text-[#111318] shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Nova tabela
                    </button>
                  </div>
                </div>

                {/* Stacked Source Tables */}
                <div className="space-y-6">
                  {sources.map((src) => {
                    const rawSourceExpenses = expenses.filter(
                      (e) => e.sourceId === src.id
                    );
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
                          setExpenseModalState({
                            defaultSourceId: src.id,
                            editingExpense: null,
                          })
                        }
                        onOpenEditExpenseModal={(exp) =>
                          setExpenseModalState({
                            defaultSourceId: src.id,
                            editingExpense: exp,
                          })
                        }
                        onQuickSaveExpense={handleSaveExpense}
                        onDeleteExpense={handleDeleteExpense}
                        onTransferExpense={handleTransferExpense}
                      />
                    );
                  })}
                </div>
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
        </main>
      </div>

      {/* Modals */}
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
