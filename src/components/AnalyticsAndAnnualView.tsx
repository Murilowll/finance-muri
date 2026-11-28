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
  const initialYear =
    Number(currentMonthKey.split('-')[0]) || new Date().getFullYear();
  const [year, setYear] = useState<number>(initialYear);
  const [annual, setAnnual] = useState<AnnualOverviewResponse | null>(null);
  const [hoveredTag, setHoveredTag] = useState<ExpenseTag | null>(null);

  useEffect(() => {
    void api.getAnnualOverview(year).then(setAnnual);
  }, [year, currentMonthKey, expenses.length, sources.length]);

  const rennerSourceIds = new Set(
    sources.filter((s) => s.kind === 'renner_card').map((s) => s.id)
  );

  const tagTotals = new Map<ExpenseTag, number>();
  const rennerBillsTotal = expenses
    .filter((e) => rennerSourceIds.has(e.sourceId))
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);

  for (const exp of expenses) {
    let val = Number(exp.amount || 0);
    if (exp.isRennerInvoice && rennerBillsTotal > 0) {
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
      hex: EXPENSE_TAG_META[tag]?.hex || '#64748b',
      amount,
    }))
    .sort((a, b) => b.amount - a.amount);

  const totalTagAmount = tagSlices.reduce((acc, s) => acc + s.amount, 0);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let accumulatedPct = 0;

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
    <div className="space-y-8">
      {/* Top Row: Monthly Donut + Source Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-3xl bg-white border border-[#EAECEF] p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[#111318]">
              Gastos por Tag ({formatMonthLabel(currentMonthKey)})
            </h3>
            <p className="text-xs text-[#7A818E]">
              Distribuição das suas saídas por categoria
            </p>
          </div>

          {tagSlices.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8C93A0]">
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
                    stroke="#F1F3F6"
                    strokeWidth="18"
                  />
                  {tagSlices.map((slice) => {
                    const pct =
                      totalTagAmount > 0 ? slice.amount / totalTagAmount : 0;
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
                  <span className="text-[10px] font-bold text-[#8C93A0] uppercase">
                    {hoveredTag ? EXPENSE_TAG_META[hoveredTag].label : 'Total'}
                  </span>
                  <span className="text-xs font-extrabold text-[#111318] tabular-nums">
                    {formatBRL(
                      hoveredTag
                        ? tagTotals.get(hoveredTag) || 0
                        : totalTagAmount
                    )}
                  </span>
                </div>
              </div>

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
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.hex }}
                        />
                        <span className="text-[#3A3F4B] font-medium truncate">
                          {slice.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="text-[#8C93A0]">{pct}%</span>
                        <span className="font-bold text-[#111318]">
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

        <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EAECEF] p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[#111318]">
              Recebimento vs. Gasto por Fonte ({formatMonthLabel(currentMonthKey)})
            </h3>
            <p className="text-xs text-[#7A818E]">
              Comprometimento de cada entrada e do limite líquido da Renner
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
                    <span className="font-bold text-[#111318]">{bar.title}</span>
                    <span className="text-[#6E7480]">
                      Gasto{' '}
                      <strong className="text-[#111318]">
                        {formatBRL(bar.spent)}
                      </strong>{' '}
                      de {formatBRL(bar.income)} •{' '}
                      <strong
                        className={
                          over ? 'text-[#EF1D3B]' : 'text-emerald-600'
                        }
                      >
                        {over ? 'Faltam ' : 'Sobram '}
                        {formatBRL(Math.abs(bar.left))}
                      </strong>
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="w-full h-2 rounded-full bg-[#F1F3F6] overflow-hidden">
                      <div
                        className="h-full bg-[#D5D9E2] rounded-full"
                        style={{ width: `${incWidth}%` }}
                      />
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F1F3F6] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          over
                            ? 'bg-[#EF1D3B]'
                            : bar.isRenner
                              ? 'bg-[#FF6B81]'
                              : 'bg-[#111318]'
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

      {/* Annual 12-Month Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#111318]">
              Visão Anual Consolidada — {year}
            </h2>
            <p className="text-xs text-[#7A818E]">
              Veja os 12 meses lado a lado e identifique quando suas parcelas terminam.
            </p>
          </div>

          <div className="inline-flex items-center bg-white border border-[#EAECEF] rounded-2xl p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setYear((y) => y - 1)}
              className="p-1.5 rounded-xl hover:bg-[#F2F3F6] text-[#6E7480] hover:text-[#111318] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-bold text-[#111318] tabular-nums">
              Ano {year}
            </span>
            <button
              type="button"
              onClick={() => setYear((y) => y + 1)}
              className="p-1.5 rounded-xl hover:bg-[#F2F3F6] text-[#6E7480] hover:text-[#111318] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 12-Month Bar Chart */}
        <div className="rounded-3xl bg-white border border-[#EAECEF] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between text-xs text-[#6E7480]">
            <span className="font-bold text-[#111318]">
              Entradas Reais vs. Saídas ({year})
            </span>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#111318]" />
                Entradas
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EF1D3B]" />
                Saídas
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2 items-end h-44 pt-4 border-b border-[#EEF0F4]">
            {months.map((m, idx) => {
              const inH = Math.max(
                4,
                Math.round((m.realIncome / maxAnnualBar) * 140)
              );
              const outH = Math.max(
                4,
                Math.round((m.totalRealExpenses / maxAnnualBar) * 140)
              );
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
                      className="w-2.5 sm:w-3.5 rounded-t-md bg-[#111318] group-hover:opacity-80 transition-all"
                      style={{ height: `${inH}px` }}
                    />
                    <div
                      className="w-2.5 sm:w-3.5 rounded-t-md bg-[#EF1D3B] group-hover:opacity-80 transition-all"
                      style={{ height: `${outH}px` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] pb-1.5 ${
                      isCurrent
                        ? 'text-[#EF1D3B] font-extrabold'
                        : 'text-[#7A818E] group-hover:text-[#111318]'
                    }`}
                  >
                    {SHORT_MONTH_NAMES[idx]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 12-Month Consolidated White Table */}
        <div className="rounded-3xl bg-white border border-[#EAECEF] p-5 shadow-xs overflow-x-auto">
          <table className="w-full table-fixed min-w-[780px] border-collapse text-left text-[13px] tabular-nums">
            <thead>
              <tr className="border-y border-[#EAECEF] bg-[#FAFBFC] text-[12px] font-semibold text-[#7A818E]">
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] w-[125px]">
                  Mês
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Entradas Reais
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Extras / Freelas
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Contas Fixas
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Parceladas
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Avulsas
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Total Saídas
                </th>
                <th className="py-2.5 px-2.5 text-right">Sobra Livre</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m, idx) => {
                const isCurrent = m.monthKey === currentMonthKey;
                return (
                  <tr
                    key={m.monthKey}
                    onClick={() => onJumpToMonth(m.monthKey)}
                    className={`border-b border-[#EEF0F4] hover:bg-[#F8F9FB] cursor-pointer transition-colors ${
                      isCurrent ? 'bg-[#FFF5F7]' : ''
                    }`}
                  >
                    <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] font-bold text-[#111318] flex items-center justify-between">
                      <span className={isCurrent ? 'text-[#EF1D3B]' : ''}>
                        {SHORT_MONTH_NAMES[idx]} {year}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#98A0AE]" />
                    </td>
                    <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#111318] font-medium">
                      {formatBRL(m.realIncome)}
                    </td>
                    <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#6E7480]">
                      {m.extrasIncome > 0 ? formatBRL(m.extrasIncome) : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#111318]">
                      {formatBRL(m.fixedExpenses)}
                    </td>
                    <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-violet-700 font-medium">
                      {m.installmentExpenses > 0
                        ? formatBRL(m.installmentExpenses)
                        : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#6E7480]">
                      {m.singleExpenses > 0 ? formatBRL(m.singleExpenses) : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#111318] font-bold">
                      {formatBRL(m.totalRealExpenses)}
                    </td>
                    <td
                      className={`py-2.5 px-2.5 text-right font-extrabold ${
                        m.netSurplus >= 0
                          ? 'text-emerald-600'
                          : 'text-[#EF1D3B]'
                      }`}
                    >
                      {formatBRL(m.netSurplus)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#EAECEF] font-extrabold text-[#111318] bg-[#FAFBFC]">
                <td className="py-3 px-2.5 text-xs uppercase tracking-wider text-[#6E7480]">
                  Soma {year}
                </td>
                <td className="py-3 px-2.5 text-right">
                  {formatBRL(annualSumIn)}
                </td>
                <td className="py-3 px-2.5 text-right text-[#6E7480]">
                  {formatBRL(annualSumExtras)}
                </td>
                <td className="py-3 px-2.5 text-right">
                  {formatBRL(annualSumFixed)}
                </td>
                <td className="py-3 px-2.5 text-right text-violet-700">
                  {formatBRL(annualSumInst)}
                </td>
                <td className="py-3 px-2.5 text-right text-[#6E7480]">
                  {formatBRL(annualSumSingle)}
                </td>
                <td className="py-3 px-2.5 text-right">
                  {formatBRL(annualSumOut)}
                </td>
                <td
                  className={`py-3 px-2.5 text-right ${
                    annualSumNet >= 0 ? 'text-emerald-600' : 'text-[#EF1D3B]'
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
