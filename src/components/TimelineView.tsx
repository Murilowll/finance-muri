import { Check } from 'lucide-react';
import type { ExpenseItem, FinanceSourceTable } from '../types/finance';
import { getSourceTotalIncome } from '../types/finance';
import { formatBRL } from '../lib/format';

interface Props {
  sources: FinanceSourceTable[];
  expenses: ExpenseItem[];
  onTogglePaid: (exp: ExpenseItem) => Promise<void>;
}

interface TimelineEntry {
  id: string;
  day: number;
  kind: 'in' | 'out';
  label: string;
  comment?: string;
  installmentBadge?: string;
  sourceName: string;
  isCardRevolving: boolean;
  amount: number;
  paid?: boolean;
  expenseRef?: ExpenseItem;
}

export function TimelineView({ sources, expenses, onTogglePaid }: Props) {
  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const items: TimelineEntry[] = [];

  for (const src of sources) {
    const isCard = src.kind === 'renner_card';
    if (isCard) {
      items.push({
        id: `src-${src.id}`,
        day: src.defaultDay,
        kind: 'in',
        label: src.title,
        comment: 'Limite líquido liberado p/ contas',
        sourceName: src.title,
        isCardRevolving: true,
        amount: getSourceTotalIncome(src),
      });
    } else {
      if (src.baseAmount > 0) {
        items.push({
          id: `src-base-${src.id}`,
          day: src.defaultDay,
          kind: 'in',
          label: src.title,
          comment: 'Entrada base',
          sourceName: src.title,
          isCardRevolving: false,
          amount: src.baseAmount,
        });
      }
      for (const extra of src.entries || []) {
        items.push({
          id: `src-ext-${extra.id}`,
          day: extra.day || src.defaultDay,
          kind: 'in',
          label: extra.label,
          comment: extra.isRecurring ? 'Entrada recorrente' : 'Extra / Hora extra do mês',
          sourceName: src.title,
          isCardRevolving: false,
          amount: extra.amount,
        });
      }
    }
  }

  for (const exp of expenses) {
    const src = sourceMap.get(exp.sourceId);
    if (!src) continue;
    items.push({
      id: exp.id,
      day: exp.dueDay || src.defaultDay,
      kind: 'out',
      label: exp.name,
      comment: exp.comment,
      installmentBadge:
        exp.recurrenceType === 'installment' &&
        exp.installmentCurrent &&
        exp.installmentTotal
          ? `${exp.installmentCurrent}/${exp.installmentTotal}`
          : undefined,
      sourceName: src.title,
      isCardRevolving: src.kind === 'renner_card',
      amount: exp.amount,
      paid: exp.paid,
      expenseRef: exp,
    });
  }

  items.sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    if (a.kind !== b.kind) return a.kind === 'in' ? -1 : 1;
    return 0;
  });

  let runningCash = 0;

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xl font-bold text-white">Ordem das Datas no Mês</h2>
        <span className="text-xs text-[#787774]">
          Sequência cronológica de recebimentos vs. vencimentos na conta
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full table-fixed min-w-[720px] border-collapse text-left text-[13.5px] tabular-nums">
          <thead>
            <tr className="border-y border-[#2f2f2f] text-[12.5px] text-[#9b9a97]">
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] w-[84px]">Dia</th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f]">Conta / Entrada</th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] w-[180px]">Fonte</th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] w-[135px] text-right">Entrada</th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] w-[135px] text-right">Saída</th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] w-[66px] text-center">Pago</th>
              <th className="py-2 px-2.5 font-normal w-[145px] text-right">Saldo Conta</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              if (!it.isCardRevolving) {
                if (it.kind === 'in') runningCash += it.amount;
                else runningCash -= it.amount;
              }
              return (
                <tr key={it.id} className="border-b border-[#2a2a2a] hover:bg-[#1e1e1e]">
                  <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-[#9b9a97]">
                    Dia {String(it.day).padStart(2, '0')}
                  </td>
                  <td className="py-2 px-2.5 border-r border-[#2a2a2a]">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-medium ${
                          it.paid ? 'line-through text-[#787774]' : 'text-[#ebebeb]'
                        }`}
                      >
                        {it.label}
                      </span>
                      {it.installmentBadge && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">
                          {it.installmentBadge}
                        </span>
                      )}
                      {it.comment && (
                        <span className="text-xs text-[#787774] truncate">{it.comment}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-[#9b9a97]">
                    {it.sourceName}
                  </td>
                  <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-emerald-400">
                    {it.kind === 'in' ? formatBRL(it.amount) : ''}
                  </td>
                  <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#ebebeb]">
                    {it.kind === 'out' ? formatBRL(it.amount) : ''}
                  </td>
                  <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-center">
                    {it.kind === 'out' && it.expenseRef ? (
                      <button
                        type="button"
                        onClick={() => void onTogglePaid(it.expenseRef!)}
                        className={`w-4 h-4 mx-auto rounded-[3px] border flex items-center justify-center cursor-pointer ${
                          it.paid
                            ? 'bg-[#2383e2] border-[#2383e2] text-white'
                            : 'border-[#5a5a5a]'
                        }`}
                      >
                        {it.paid && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>
                    ) : (
                      <span className="text-[#555]">—</span>
                    )}
                  </td>
                  <td className="py-2 px-2.5 text-right">
                    {it.isCardRevolving ? (
                      <span className="text-xs text-[#787774]">Limite cartão</span>
                    ) : (
                      <span
                        className={
                          runningCash < -0.01 ? 'text-rose-400 font-semibold' : 'text-[#ebebeb]'
                        }
                      >
                        {formatBRL(runningCash)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
