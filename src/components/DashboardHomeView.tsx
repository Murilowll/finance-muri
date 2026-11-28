import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronRight,
  CreditCard,
  Flame,
  PiggyBank,
  Table2,
  Wallet,
} from 'lucide-react';
import type {
  ExpenseItem,
  FinanceSourceTable,
  SavingsVault,
} from '../types/finance';
import {
  getSourceOvertimeOrExtrasTotal,
  getSourceTotalIncome,
} from '../types/finance';
import { EXPENSE_TAG_META, formatBRL, formatMonthLabel } from '../lib/format';

interface Props {
  monthKey: string;
  sources: FinanceSourceTable[];
  expenses: ExpenseItem[];
  vaults: SavingsVault[];
  onOpenNewExpense: () => void;
  onOpenOvertimeOrIncome: (source: FinanceSourceTable) => void;
  onNavigateTab: (
    tab: 'tables' | 'analytics' | 'vaults' | 'timeline' | 'renner'
  ) => void;
  onTogglePaid: (exp: ExpenseItem) => Promise<void>;
}

export function DashboardHomeView({
  monthKey,
  sources,
  expenses,
  vaults,
  onOpenNewExpense,
  onOpenOvertimeOrIncome,
  onNavigateTab,
  onTogglePaid,
}: Props) {
  const realSources = sources.filter((s) => s.kind !== 'renner_card');
  const realIds = new Set(realSources.map((s) => s.id));
  const rennerSource = sources.find((s) => s.kind === 'renner_card');

  const realIn = realSources.reduce((acc, s) => acc + getSourceTotalIncome(s), 0);
  const realOut = expenses
    .filter((e) => realIds.has(e.sourceId))
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const realSurplus = realIn - realOut;

  const rennerTotal = rennerSource ? getSourceTotalIncome(rennerSource) : 0;
  const rennerUsed = rennerSource
    ? expenses
        .filter((e) => e.sourceId === rennerSource.id)
        .reduce((acc, e) => acc + Number(e.amount || 0), 0)
    : 0;
  const rennerFree = rennerTotal - rennerUsed;

  const totalVaults = vaults.reduce(
    (acc, v) => acc + Number(v.currentBalance || 0),
    0
  );

  const pendingExpenses = expenses
    .filter((e) => !e.paid)
    .sort((a, b) => (a.dueDay || 99) - (b.dueDay || 99));

  const paidCount = expenses.filter((e) => e.paid).length;
  const hscSource =
    sources.find((s) => s.kind === 'pj') || realSources[0];

  const sourceMap = new Map(sources.map((s) => [s.id, s]));

  return (
    <div className="space-y-7">
      {/* Top Grid: Signature Black/Crimson Hero Card + Right Summary Metric Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Obsidian + Crimson Silk Hero Card (Directly inspired by reference image) */}
        <div className="xl:col-span-8 relative overflow-hidden rounded-[28px] bg-[#0B0B0E] text-white p-6 sm:p-7 shadow-xl shadow-black/10 flex flex-col justify-between min-h-[275px]">
          {/* Abstract Crimson Ribbon / Glow Effect in Top-Right */}
          <div
            aria-hidden
            className="pointer-events-none absolute -top-16 -right-12 w-80 h-64 rounded-full opacity-90 blur-2xl"
            style={{
              background:
                'radial-gradient(circle at 65% 35%, #FF2A4B 0%, #C80E2B 42%, rgba(11,11,14,0) 75%)',
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute top-4 right-8 w-52 h-32 rounded-[100%] rotate-[-18deg] opacity-65 blur-md"
            style={{
              background:
                'linear-gradient(135deg, #FF4D6A 0%, #B80824 60%, transparent 100%)',
            }}
          />

          {/* Top Balance Info */}
          <div className="relative z-10 space-y-2">
            <span className="text-sm font-medium text-white/75 block">
              Sobra Livre em {formatMonthLabel(monthKey)}
            </span>
            <div className="text-4xl sm:text-[44px] font-extrabold tracking-tight tabular-nums leading-none">
              {formatBRL(realSurplus)}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-white/70 tabular-nums">
              <span>
                Entradas reais: <strong className="text-white">{formatBRL(realIn)}</strong>
              </span>
              <span>•</span>
              <span>
                Saídas nos salários:{' '}
                <strong className="text-white">{formatBRL(realOut)}</strong>
              </span>
            </div>
          </div>

          {/* 3 Action Tiles at Bottom of Hero Card (White / Ruby Glass / Dark Glass) */}
          <div className="relative z-10 grid grid-cols-3 gap-3 pt-6">
            <button
              type="button"
              onClick={onOpenNewExpense}
              className="group rounded-2xl bg-white hover:bg-[#F7F8FA] text-[#111318] p-3.5 sm:p-4 text-left transition shadow-sm cursor-pointer flex flex-col justify-between min-h-[84px]"
            >
              <ArrowUpRight className="w-5 h-5 text-[#111318] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              <span className="text-xs sm:text-sm font-semibold">
                Nova despesa
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (hscSource) onOpenOvertimeOrIncome(hscSource);
              }}
              className="group rounded-2xl bg-[#EF1D3B]/25 hover:bg-[#EF1D3B]/35 border border-[#EF1D3B]/35 text-white p-3.5 sm:p-4 text-left transition backdrop-blur-md cursor-pointer flex flex-col justify-between min-h-[84px]"
            >
              <ArrowDownLeft className="w-5 h-5 text-[#FF6B81] group-hover: scale-105 transition-transform" />
              <span className="text-xs sm:text-sm font-semibold">
                + Hora Extra
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('vaults')}
              className="group rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-white p-3.5 sm:p-4 text-left transition backdrop-blur-md cursor-pointer flex flex-col justify-between min-h-[84px]"
            >
              <ArrowLeftRight className="w-5 h-5 text-white/80" />
              <span className="text-xs sm:text-sm font-semibold">
                Caixinhas
              </span>
            </button>
          </div>
        </div>

        {/* Right Side Widget: Fontes & Giro Renner */}
        <div className="xl:col-span-4 rounded-[28px] bg-white border border-[#EAECEF] p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#8C93A0]">
              Resumo por Entrada
            </span>
            <div className="text-2xl font-extrabold text-[#111318] tabular-nums">
              {sources.length} fontes ativas
            </div>
          </div>

          {/* Mini Vertical Bars + Breakdown */}
          <div className="space-y-3">
            {sources.map((src) => {
              const inc = getSourceTotalIncome(src);
              const spent = expenses
                .filter((e) => e.sourceId === src.id)
                .reduce((acc, e) => acc + Number(e.amount || 0), 0);
              const pct = inc > 0 ? Math.min(100, Math.round((spent / inc) * 100)) : 0;
              const left = inc - spent;
              const isCard = src.kind === 'renner_card';

              return (
                <div key={src.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-[#1E222B] truncate">
                      {src.title}
                    </span>
                    <span
                      className={`font-semibold ${
                        left < -0.01 ? 'text-[#EF1D3B]' : 'text-[#111318]'
                      }`}
                    >
                      {formatBRL(left)}{' '}
                      <span className="font-normal text-[#8C93A0]">livres</span>
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#F1F3F6] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        left < -0.01
                          ? 'bg-[#EF1D3B]'
                          : isCard
                            ? 'bg-[#FF6B81]'
                            : 'bg-[#111318]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('tables')}
            className="w-full py-2.5 px-4 rounded-xl bg-[#F4F5F8] hover:bg-[#EAECEF] text-xs font-semibold text-[#111318] flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            Abrir todas as tabelas
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Middle Section: "Ações / Atalhos" Feature Tiles (Inspired by reference cards) */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-[#111318]">Acesso Rápido</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('tables')}
            className="group rounded-3xl bg-white border border-[#EAECEF] hover:border-[#D5D9E2] p-5 text-left transition shadow-xs hover:shadow-md cursor-pointer flex flex-col justify-between min-h-[148px]"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-[#111318]">
                Tabelas de Contas
              </span>
              <div className="w-9 h-9 rounded-2xl bg-[#FFF0F2] text-[#EF1D3B] flex items-center justify-center group-hover:scale-105 transition-transform">
                <Table2 className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-0.5 tabular-nums">
              <div className="text-lg font-extrabold text-[#111318]">
                {paidCount}/{expenses.length} pagas
              </div>
              <p className="text-xs text-[#7A818E]">
                Alocar despesas por salário
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('renner')}
            className="group rounded-3xl bg-white border border-[#EAECEF] hover:border-[#FECDD3] p-5 text-left transition shadow-xs hover:shadow-md cursor-pointer flex flex-col justify-between min-h-[148px]"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-[#111318]">
                Giro Cartão Renner
              </span>
              <div className="w-9 h-9 rounded-2xl bg-[#EF1D3B] text-white flex items-center justify-center shadow-sm shadow-[#EF1D3B]/30 group-hover:scale-105 transition-transform">
                <CreditCard className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-0.5 tabular-nums">
              <div className="text-lg font-extrabold text-[#111318]">
                {formatBRL(rennerFree)} livres
              </div>
              <p className="text-xs text-[#EF1D3B] font-medium flex items-center gap-1">
                <Flame className="w-3 h-3" />
                Ver plano anti-juros
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('vaults')}
            className="group rounded-3xl bg-white border border-[#EAECEF] hover:border-[#D5D9E2] p-5 text-left transition shadow-xs hover:shadow-md cursor-pointer flex flex-col justify-between min-h-[148px]"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-[#111318]">Caixinhas</span>
              <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                <PiggyBank className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-0.5 tabular-nums">
              <div className="text-lg font-extrabold text-emerald-600">
                {formatBRL(totalVaults)}
              </div>
              <p className="text-xs text-[#7A818E]">
                Acumulado em {vaults.length} metas
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('timeline')}
            className="group rounded-3xl bg-white border border-[#EAECEF] hover:border-[#D5D9E2] p-5 text-left transition shadow-xs hover:shadow-md cursor-pointer flex flex-col justify-between min-h-[148px]"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-[#111318]">
                Cronograma
              </span>
              <div className="w-9 h-9 rounded-2xl bg-[#F2F3F6] text-[#111318] flex items-center justify-center group-hover:scale-105 transition-transform">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-0.5 tabular-nums">
              <div className="text-lg font-extrabold text-[#111318]">
                {pendingExpenses.length} pendentes
              </div>
              <p className="text-xs text-[#7A818E]">
                Ordem de vencimentos do mês
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Bottom Section: Contas Pendentes + Entradas Detalhadas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Próximos Pagamentos Pendentes */}
        <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EAECEF] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigateTab('tables')}
              className="inline-flex items-center gap-1 text-base font-bold text-[#111318] hover:text-[#EF1D3B] transition cursor-pointer"
            >
              Contas a pagar neste mês
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-xs font-medium text-[#7A818E]">
              {pendingExpenses.length} em aberto
            </span>
          </div>

          {pendingExpenses.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#7A818E]">
              🎉 Tudo pago neste mês! Nenhuma conta pendente.
            </div>
          ) : (
            <div className="divide-y divide-[#F0F2F5]">
              {pendingExpenses.slice(0, 6).map((exp) => {
                const src = sourceMap.get(exp.sourceId);
                const tagMeta = EXPENSE_TAG_META[exp.tag] || EXPENSE_TAG_META.outros;
                return (
                  <div
                    key={exp.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => void onTogglePaid(exp)}
                        title="Marcar como paga"
                        className="w-5 h-5 rounded-md border border-[#CBD0DA] hover:border-[#EF1D3B] flex items-center justify-center text-transparent hover:text-[#EF1D3B] transition cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#111318] truncate">
                            {exp.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium shrink-0 ${tagMeta.pillClass}`}
                          >
                            {tagMeta.label}
                          </span>
                          {exp.recurrenceType === 'installment' &&
                            exp.installmentCurrent &&
                            exp.installmentTotal && (
                              <span className="text-[11px] font-semibold text-violet-600 bg-violet-50 px-1.5 py-0.5 rounded shrink-0">
                                {exp.installmentCurrent}/{exp.installmentTotal}
                              </span>
                            )}
                        </div>
                        <div className="text-xs text-[#7A818E] truncate">
                          {src?.title || 'Fonte'}
                          {exp.dueDay
                            ? ` • Vence dia ${String(exp.dueDay).padStart(2, '0')}`
                            : ''}
                          {exp.comment ? ` • ${exp.comment}` : ''}
                        </div>
                      </div>
                    </div>

                    <span className="text-sm font-bold text-[#111318] tabular-nums shrink-0">
                      {formatBRL(exp.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Entradas & Horas Extras do Mês */}
        <div className="lg:col-span-5 rounded-3xl bg-white border border-[#EAECEF] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#111318]">
              Entradas de {formatMonthLabel(monthKey)}
            </h3>
            <Wallet className="w-4 h-4 text-[#8C93A0]" />
          </div>

          <div className="space-y-3">
            {realSources.map((src) => {
              const total = getSourceTotalIncome(src);
              const extras = getSourceOvertimeOrExtrasTotal(src);
              return (
                <div
                  key={src.id}
                  onClick={() => onOpenOvertimeOrIncome(src)}
                  className="rounded-2xl bg-[#F7F8FA] hover:bg-[#F0F2F6] border border-[#EAECEF] p-3.5 flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#111318] truncate">
                      {src.title}
                    </div>
                    <div className="text-xs text-[#7A818E]">
                      Cai dia {String(src.defaultDay).padStart(2, '0')}
                      {extras > 0 && src.baseAmount > 0
                        ? ` • Inclui +${formatBRL(extras)} extra`
                        : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-sm font-extrabold text-[#111318]">
                      {formatBRL(total)}
                    </div>
                    <span className="text-[11px] text-[#EF1D3B] font-medium">
                      Editar / +Extra
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

