import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  AnnualOverviewResponse,
  ExpenseItem,
  ExpenseTag,
  FinanceSourceTable,
} from '../types/finance';
import { getSourceTotalIncome } from '../types/finance';
import { api } from '../lib/api';
import {
  EXPENSE_TAG_META,
  formatBRL,
  formatMonthLabel,
  SHORT_MONTH_NAMES,
} from '../lib/format';

interface Props {
  currentMonthKey: string;
  sources: FinanceSourceTable[];
  expenses: ExpenseItem[];
  onJumpToMonth: (monthKey: string) => void;
}

export function AnalyticsAndAnnualView({
  currentMonthKey,
  sources,
  expenses,
  onJumpToMonth,
}: Props) {
  const initialYear = Number(currentMonthKey.split('-')[0]) || new Date().getFullYear();
  const [year, setYear] = useState<number>(initialYear);
  const [annual, setAnnual] = useState<AnnualOverviewResponse | null>(null);
  const [hoveredTag, setHoveredTag] = useState<ExpenseTag | null>(null);

  useEffect(() => {
    void api.getAnnualOverview(year).then(setAnnual);
  }, [year, currentMonthKey, expenses.length, sources.length]);

  // 1. Donut Chart Data: Expenses by Tag in Current Month (excluding Renner invoice if Renner items are also listed? Let's show real salary + card breakdown cleanly: real bills by tag!)
  const rennerSourceIds = new Set(
    sources.filter((s) => s.kind === 'renner_card').map((s) => s.id)
  );

  // Sum by tag across current month (to avoid double counting Renner Invoice + bills inside Renner, if Renner bucket has bills we count real bills + remaining unallocated Renner invoice!)
  const tagTotals = new Map<ExpenseTag, number>();
  const rennerBillsTotal = expenses
    .filter((e) => rennerSourceIds.has(e.sourceId))
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);

  for (const exp of expenses) {
    let val = Number(exp.amount || 0);
    if (exp.isRennerInvoice && rennerBillsTotal > 0) {
      // Only attribute the unallocated portion + interest fee to "Cartão" so we don't double-count bills already detailed inside Renner!
      val = Math.max(0, val - rennerBillsTotal);
    }
    if (val <= 0) continue;
    const t = exp.tag || 'outros';
    tagTotals.set(t, (tagTotals.get(t) || 0) + val);
  }

  const tagSlices = Array.from(tagTotals.entries())
    .map(([tag, amount]) => ({
      tag,
      label: EXPENSE_TAG_META[tag]?.label || 'Outros',
      hex: EXPENSE_TAG_META[tag]?.hex || '#94a3b8',
      pillClass: EXPENSE_TAG_META[tag]?.pillClass || '',
      amount,
    }))
    .sort((a, b) => b.amount - a.amount);

  const totalTagAmount = tagSlices.reduce((acc, s) => acc + s.amount, 0);

  // Build SVG Donut segments (circumference of r=58 is 2 * PI * 58 ≈ 364.42)
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let accumulatedPct = 0;

  // 2. Bar Chart Data: Per-Source Income vs Expenses in Current Month
  const sourceBars = sources.map((src) => {
    const inc = getSourceTotalIncome(src);
    const out = expenses
      .filter((e) => e.sourceId === src.id)
      .reduce((acc, e) => acc + Number(e.amount || 0), 0);
    return {
      id: src.id,
      title: src.title,
      isRenner: src.kind === 'renner_card',
      income: inc,
      spent: out,
      left: inc - out,
    };
  });
  const maxSourceValue = Math.max(
    1,
    ...sourceBars.map((b) => Math.max(b.income, b.spent))
  );

  // 3. Annual 12-Month Chart & Table Totals
  const months = annual?.months || [];
  const maxAnnualBar = Math.max(
    1,
    ...months.map((m) => Math.max(m.realIncome, m.totalRealExpenses))
  );

  const annualSumIn = months.reduce((acc, m) => acc + m.realIncome, 0);
  const annualSumExtras = months.reduce((acc, m) => acc + m.extrasIncome, 0);
  const annualSumFixed = months.reduce((acc, m) => acc + m.fixedExpenses, 0);
  const annualSumInst = months.reduce((acc, m) => acc + m.installmentExpenses, 0);
  const annualSumSingle = months.reduce((acc, m) => acc + m.singleExpenses, 0);
  const annualSumOut = months.reduce((acc, m) => acc + m.totalRealExpenses, 0);
  const annualSumNet = months.reduce((acc, m) => acc + m.netSurplus, 0);

  return (
    <div className="space-y-10">
      {/* Top Row: Monthly Charts (Donut by Tag + Bars by Source) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Donut Chart: Gastos por Categoria */}
        <div className="lg:col-span-5 rounded-xl bg-[#202020] border border-[#2f2f2f] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Para onde vai o dinheiro ({formatMonthLabel(currentMonthKey)})
            </h3>
            <p className="text-xs text-[#8a8a86]">
              Distribuição das saídas por Tag / Categoria
            </p>
          </div>

          {tagSlices.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6e6e6e]">
              Cadastre despesas no mês para visualizar o gráfico por categoria.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-6 pt-1">
              <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                <svg className="w-40 h-40 -rotate-90" viewBox="0 0 140 140">
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="transparent"
                    stroke="#2a2a2a"
                    strokeWidth="18"
                  />
                  {tagSlices.map((slice) => {
                    const pct = totalTagAmount > 0 ? slice.amount / totalTagAmount : 0;
                    const dash = pct * circumference;
                    const offset = -accumulatedPct * circumference;
                    accumulatedPct += pct;
                    const isHovered = hoveredTag === slice.tag;

                    return (
                      <circle
                        key={slice.tag}
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="transparent"
                        stroke={slice.hex}
                        strokeWidth={isHovered ? 22 : 18}
                        strokeDasharray={`${dash} ${circumference}`}
                        strokeDashoffset={offset}
                        onMouseEnter={() => setHoveredTag(slice.tag)}
                        onMouseLeave={() => setHoveredTag(null)}
                        className="transition-all duration-200 cursor-pointer"
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                  <span className="text-[10px] text-[#8a8a86] uppercase">
                    {hoveredTag ? EXPENSE_TAG_META[hoveredTag].label : 'Total'}
                  </span>
                  <span className="text-xs font-bold text-white tabular-nums">
                    {formatBRL(
                      hoveredTag
                        ? tagTotals.get(hoveredTag) || 0
                        : totalTagAmount
                    )}
                  </span>
                </div>
              </div>

              {/* Legend */}
              <div className="flex-1 w-full space-y-2 text-xs">
                {tagSlices.map((slice) => {
                  const pct =
                    totalTagAmount > 0
                      ? Math.round((slice.amount / totalTagAmount) * 100)
                      : 0;
                  return (
                    <div
                      key={slice.tag}
                      onMouseEnter={() => setHoveredTag(slice.tag)}
                      onMouseLeave={() => setHoveredTag(null)}
                      className="flex items-center justify-between gap-2 py-0.5 cursor-default"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: slice.hex }}
                        />
                        <span className="text-[#d4d4d0] truncate">{slice.label}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="text-[#787774]">{pct}%</span>
                        <span className="font-medium text-white">
                          {formatBRL(slice.amount)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Horizontal Bars: Comprometimento por Fonte */}
        <div className="lg:col-span-7 rounded-xl bg-[#202020] border border-[#2f2f2f] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Recebimento vs. Gasto por Fonte ({formatMonthLabel(currentMonthKey)})
            </h3>
            <p className="text-xs text-[#8a8a86]">
              Quanto já foi comprometido em cada salário e no limite da Renner
            </p>
          </div>

          <div className="space-y-4 pt-1">
            {sourceBars.map((bar) => {
              const incWidth = Math.round((bar.income / maxSourceValue) * 100);
              const spentWidth = Math.round((bar.spent / maxSourceValue) * 100);
              const over = bar.left < -0.01;

              return (
                <div key={bar.id} className="space-y-1.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white">{bar.title}</span>
                    <span className="text-[#9b9a97]">
                      Gasto <strong className="text-[#ebebeb]">{formatBRL(bar.spent)}</strong> de{' '}
                      {formatBRL(bar.income)} •{' '}
                      <strong className={over ? 'text-rose-400' : 'text-emerald-400'}>
                        {over ? 'Faltam ' : 'Sobram '}
                        {formatBRL(Math.abs(bar.left))}
                      </strong>
                    </span>
                  </div>

                  <div className="space-y-1">
                    {/* Income capacity track */}
                    <div className="w-full h-2 rounded-sm bg-[#161616] overflow-hidden">
                      <div
                        className={`h-full ${
                          bar.isRenner ? 'bg-rose-500/40' : 'bg-[#2383e2]/50'
                        }`}
                        style={{ width: `${incWidth}%` }}
                      />
                    </div>
                    {/* Spent bar */}
                    <div className="w-full h-2 rounded-sm bg-[#161616] overflow-hidden">
                      <div
                        className={`h-full ${
                          over
                            ? 'bg-rose-500'
                            : bar.isRenner
                              ? 'bg-rose-400'
                              : 'bg-emerald-400'
                        }`}
                        style={{ width: `${Math.min(100, spentWidth)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Annual 12-Month Visual Chart + Notion Consolidated Table */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              Visão Anual Consolidada — {year}
            </h2>
            <p className="text-xs text-[#8a8a86]">
              Compare os 12 meses lado a lado e veja exatamente em qual mês suas parcelas acabam e sua sobra aumenta.
            </p>
          </div>

          {/* Year Switcher */}
          <div className="inline-flex items-center bg-[#202020] border border-[#2f2f2f] rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setYear((y) => y - 1)}
              className="p-1.5 rounded hover:bg-[#2a2a2a] text-[#9b9a97] hover:text-white cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-semibold text-white tabular-nums">
              Ano {year}
            </span>
            <button
              type="button"
              onClick={() => setYear((y) => y + 1)}
              className="p-1.5 rounded hover:bg-[#2a2a2a] text-[#9b9a97] hover:text-white cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 12-Month Bar Chart */}
        <div className="rounded-xl bg-[#202020] border border-[#2f2f2f] p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-[#9b9a97]">
            <span className="font-medium text-white">
              Evolução Mensal: Entradas vs. Saídas ({year})
            </span>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#2383e2]" />
                Entradas Reais
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" />
                Saídas nos Salários
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2 items-end h-44 pt-4 border-b border-[#2f2f2f]">
            {months.map((m, idx) => {
              const inH = Math.max(4, Math.round((m.realIncome / maxAnnualBar) * 140));
              const outH = Math.max(4, Math.round((m.totalRealExpenses / maxAnnualBar) * 140));
              const isCurrent = m.monthKey === currentMonthKey;

              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => onJumpToMonth(m.monthKey)}
                  title={`${SHORT_MONTH_NAMES[idx]}/${year} — Entrada: ${formatBRL(m.realIncome)} | Saída: ${formatBRL(m.totalRealExpenses)} | Sobra: ${formatBRL(m.netSurplus)}`}
                  className="group flex flex-col items-center justify-end h-full gap-1.5 cursor-pointer"
                >
                  <div className="flex items-end justify-center gap-1 w-full h-[140px]">
                    <div
                      className="w-2.5 sm:w-3.5 rounded-t bg-[#2383e2] group-hover:brightness-110 transition-all"
                      style={{ height: `${inH}px` }}
                    />
                    <div
                      className="w-2.5 sm:w-3.5 rounded-t bg-rose-400/90 group-hover:brightness-110 transition-all"
                      style={{ height: `${outH}px` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] pb-1.5 ${
                      isCurrent
                        ? 'text-white font-bold underline decoration-[#2383e2] underline-offset-4'
                        : 'text-[#8a8a86] group-hover:text-white'
                    }`}
                  >
                    {SHORT_MONTH_NAMES[idx]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 12-Month Notion Consolidated Table */}
        <div className="overflow-x-auto">
          <table className="w-full table-fixed min-w-[780px] border-collapse text-left text-[13px] tabular-nums">
            <thead>
              <tr className="border-y border-[#2f2f2f] text-[12px] text-[#9b9a97]">
                <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] w-[125px]">
                  Mês
                </th>
                <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                  Entradas Reais
                </th>
                <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                  Extras / Freelas
                </th>
                <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                  Contas Fixas
                </th>
                <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                  Parceladas
                </th>
                <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                  Avulsas
                </th>
                <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                  Total Saídas
                </th>
                <th className="py-2 px-2.5 font-normal text-right">
                  Sobra Livre
                </th>
              </tr>
            </thead>
            <tbody>
              {months.map((m, idx) => {
                const isCurrent = m.monthKey === currentMonthKey;
                return (
                  <tr
                    key={m.monthKey}
                    onClick={() => onJumpToMonth(m.monthKey)}
                    className={`border-b border-[#2a2a2a] hover:bg-[#222] cursor-pointer transition-colors ${
                      isCurrent ? 'bg-[#2383e2]/10' : ''
                    }`}
                  >
                    <td className="py-2 px-2.5 border-r border-[#2a2a2a] font-medium text-white flex items-center justify-between">
                      <span>
                        {SHORT_MONTH_NAMES[idx]} {year}
                      </span>
                      <ArrowUpRight className="w-3 h-3 text-[#666]" />
                    </td>
                    <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#ebebeb]">
                      {formatBRL(m.realIncome)}
                    </td>
                    <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#9b9a97]">
                      {m.extrasIncome > 0 ? formatBRL(m.extrasIncome) : '—'}
                    </td>
                    <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#ebebeb]">
                      {formatBRL(m.fixedExpenses)}
                    </td>
                    <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-violet-300">
                      {m.installmentExpenses > 0 ? formatBRL(m.installmentExpenses) : '—'}
                    </td>
                    <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#9b9a97]">
                      {m.singleExpenses > 0 ? formatBRL(m.singleExpenses) : '—'}
                    </td>
                    <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#ebebeb] font-medium">
                      {formatBRL(m.totalRealExpenses)}
                    </td>
                    <td
                      className={`py-2 px-2.5 text-right font-semibold ${
                        m.netSurplus >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatBRL(m.netSurplus)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#3a3a3a] font-semibold text-white bg-[#1d1d1d]">
                <td className="py-2.5 px-2.5 text-xs uppercase tracking-wider text-[#9b9a97]">
                  Soma {year}
                </td>
                <td className="py-2.5 px-2.5 text-right">{formatBRL(annualSumIn)}</td>
                <td className="py-2.5 px-2.5 text-right text-[#9b9a97]">
                  {formatBRL(annualSumExtras)}
                </td>
                <td className="py-2.5 px-2.5 text-right">{formatBRL(annualSumFixed)}</td>
                <td className="py-2.5 px-2.5 text-right text-violet-300">
                  {formatBRL(annualSumInst)}
                </td>
                <td className="py-2.5 px-2.5 text-right text-[#9b9a97]">
                  {formatBRL(annualSumSingle)}
                </td>
                <td className="py-2.5 px-2.5 text-right">{formatBRL(annualSumOut)}</td>
                <td
                  className={`py-2.5 px-2.5 text-right ${
                    annualSumNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatBRL(annualSumNet)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

