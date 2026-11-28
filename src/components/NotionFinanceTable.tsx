import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  CheckSquare,
  Edit3,
  FileText,
  GripVertical,
  Hash,
  Layers,
  Link2,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Tag,
  Trash2,
  Zap,
} from 'lucide-react';
import type { ExpenseItem, ExpenseTag, FinanceSourceTable } from '../types/finance';
import {
  getSourceOvertimeOrExtrasTotal,
  getSourceTotalIncome,
} from '../types/finance';
import {
  ALL_EXPENSE_TAGS,
  EXPENSE_TAG_META,
  formatBRL,
  parseCurrencyInput,
} from '../lib/format';

interface Props {
  source: FinanceSourceTable;
  expenses: ExpenseItem[];
  totalUnfilteredCount: number;
  allSources: FinanceSourceTable[];
  draggedExpense: ExpenseItem | null;
  onDragStartExpense: (exp: ExpenseItem) => void;
  onDragEndExpense: () => void;
  onDropExpenseOnTable: (
    expenseId: string,
    targetSourceId: string,
    beforeExpenseId?: string | null
  ) => Promise<void>;
  onOpenIncomeModal: (focusExtra?: boolean) => void;
  onOpenNewExpenseModal: () => void;
  onOpenEditExpenseModal: (expense: ExpenseItem) => void;
  onQuickSaveExpense: (
    patch: Partial<ExpenseItem> & { sourceId: string; monthKey: string; name: string }
  ) => Promise<void>;
  onDeleteExpense: (expense: ExpenseItem, deleteFuture: boolean) => Promise<void>;
  onTransferExpense: (
    expenseId: string,
    targetSourceId: string,
    moveAmount: number
  ) => Promise<void>;
}

function InlineTextCell({
  value,
  placeholder,
  icon,
  strikethrough,
  hasSplitBadge,
  muted,
  onCommit,
}: {
  value: string;
  placeholder?: string;
  icon?: boolean;
  strikethrough?: boolean;
  hasSplitBadge?: boolean;
  muted?: boolean;
  onCommit: (next: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (draft !== value) onCommit(draft);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') {
            setDraft(value);
            setEditing(false);
          }
        }}
        placeholder={placeholder}
        className="w-full h-full bg-[#252525] px-2.5 py-2 text-[13.5px] text-[#ebebeb] outline-none ring-1 ring-[#2383e2]"
      />
    );
  }

  return (
    <div
      onClick={() => setEditing(true)}
      title={value || undefined}
      className="w-full h-full min-h-[38px] px-2.5 py-2 flex items-center gap-2 text-[13.5px] overflow-hidden cursor-text hover:bg-[#242424] transition-colors"
    >
      {icon && <FileText className="w-3.5 h-3.5 text-[#787774] shrink-0" />}
      {value.trim() !== '' ? (
        <span
          className={`truncate min-w-0 ${
            strikethrough
              ? 'line-through text-[#707070]'
              : muted
                ? 'text-[#9b9a97]'
                : 'text-[#ebebeb] font-medium'
          }`}
        >
          {value}
        </span>
      ) : (
        <span className="text-[#474747] text-xs truncate select-none">
          {placeholder || ''}
        </span>
      )}
      {hasSplitBadge && (
        <span title="Dividida com outra fonte" className="text-[#9b9a97] shrink-0">
          <Link2 className="w-3 h-3" />
        </span>
      )}
    </div>
  );
}

function InlineMoneyCell({
  value,
  strikethrough,
  onCommit,
}: {
  value: number;
  strikethrough?: boolean;
  onCommit: (next: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = () => {
    setEditing(false);
    const parsed = parseCurrencyInput(draft);
    if (Math.abs(parsed - value) >= 0.005) onCommit(parsed);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setEditing(false);
        }}
        placeholder="0,00"
        className="w-full h-full bg-[#252525] px-2.5 py-2 text-right text-[13.5px] text-white outline-none ring-1 ring-[#2383e2] tabular-nums"
      />
    );
  }

  return (
    <div
      onClick={() => {
        setDraft(value === 0 ? '' : String(value).replace('.', ','));
        setEditing(true);
      }}
      className={`w-full h-full min-h-[38px] px-2.5 py-2 flex items-center justify-end text-[13.5px] tabular-nums cursor-text hover:bg-[#242424] transition-colors ${
        strikethrough ? 'text-[#787774] line-through' : 'text-[#ebebeb]'
      }`}
    >
      {formatBRL(value)}
    </div>
  );
}

export function NotionFinanceTable({
  source,
  expenses,
  totalUnfilteredCount,
  allSources,
  draggedExpense,
  onDragStartExpense,
  onDragEndExpense,
  onDropExpenseOnTable,
  onOpenIncomeModal,
  onOpenNewExpenseModal,
  onOpenEditExpenseModal,
  onQuickSaveExpense,
  onDeleteExpense,
  onTransferExpense,
}: Props) {
  const [menuExpenseId, setMenuExpenseId] = useState<string | null>(null);
  const [tagPopoverExpenseId, setTagPopoverExpenseId] = useState<string | null>(null);
  const [targetSourceId, setTargetSourceId] = useState<string>('');
  const [splitValStr, setSplitValStr] = useState<string>('');

  // Drag-over visual state
  const [isTableDropTarget, setIsTableDropTarget] = useState(false);
  const [dropBeforeRowId, setDropBeforeRowId] = useState<string | null>(null);

  const totalIncome = getSourceTotalIncome(source);
  const extrasTotal = getSourceOvertimeOrExtrasTotal(source);
  const totalExpenses = expenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const balanceLeft = totalIncome - totalExpenses;

  const otherSources = allSources.filter((s) => s.id !== source.id);
  const isRenner = source.kind === 'renner_card';

  const canAcceptDrop =
    Boolean(draggedExpense) &&
    !(draggedExpense?.isRennerInvoice && isRenner);

  return (
    <section
      onDragOver={(e) => {
        if (!canAcceptDrop) return;
        e.preventDefault();
        setIsTableDropTarget(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsTableDropTarget(false);
          setDropBeforeRowId(null);
        }
      }}
      onDrop={async (e) => {
        if (!canAcceptDrop || !draggedExpense) return;
        e.preventDefault();
        setIsTableDropTarget(false);
        const beforeId = dropBeforeRowId;
        setDropBeforeRowId(null);
        await onDropExpenseOnTable(draggedExpense.id, source.id, beforeId);
        onDragEndExpense();
      }}
      className={`space-y-2.5 rounded-xl transition-all ${
        isTableDropTarget && draggedExpense?.sourceId !== source.id
          ? 'ring-2 ring-[#2383e2]/70 bg-[#2383e2]/[0.04] p-3 -m-3'
          : ''
      }`}
    >
      {/* Table Header: Title + Income Pill + Quick Overtime/Extra Trigger + New Expense Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[20px] font-bold text-white tracking-tight">
            {source.title}
          </h2>

          {/* Income / Limit Pill Right Next to Title */}
          <button
            type="button"
            onClick={() => onOpenIncomeModal(false)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#222222] hover:bg-[#2b2b2b] border border-[#333] text-xs text-[#d4d4d0] transition cursor-pointer tabular-nums"
            title="Clique para editar recebimento ou ver itens"
          >
            <span className="text-[#8e8d8a]">
              {isRenner ? 'Limite líquido:' : 'Recebimento:'}
            </span>
            <strong className="text-white font-semibold">
              {formatBRL(totalIncome)}
            </strong>
            {!isRenner && source.baseAmount > 0 && extrasTotal > 0 && (
              <span className="text-emerald-400 text-[11px]">
                (+{formatBRL(extrasTotal)} extra)
              </span>
            )}
            <Edit3 className="w-3 h-3 text-[#787774] ml-0.5" />
          </button>

          {!isRenner && (
            <button
              type="button"
              onClick={() => onOpenIncomeModal(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#9b9a97] hover:text-amber-300 hover:bg-[#242424] transition cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              {source.kind === 'freelas' ? '+ Freela' : '+ Hora Extra'}
            </button>
          )}
        </div>

        {/* Right Side: Balance Pill + Blue "Nova despesa" Button */}
        <div className="flex items-center gap-3 ml-auto">
          <span className="text-xs text-[#9b9a97] tabular-nums">
            {isRenner ? 'Livre no limite: ' : 'Sobra: '}
            <strong
              className={`font-semibold ${
                balanceLeft < -0.01
                  ? 'text-rose-400'
                  : balanceLeft > 0.01
                    ? 'text-emerald-400'
                    : 'text-[#ebebeb]'
              }`}
            >
              {formatBRL(balanceLeft)}
            </strong>
          </span>

          <button
            type="button"
            onClick={onOpenNewExpenseModal}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-white text-xs font-medium transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova despesa
          </button>
        </div>
      </div>

      {/* Organized Notion Table with Drag Handle & Tag Column */}
      <div className="overflow-x-auto md:overflow-visible">
        <table className="w-full table-fixed min-w-[740px] border-collapse text-left select-none">
          <colgroup>
            <col className="w-[26px]" />
            <col className="w-[23%]" />
            <col />
            <col className="w-[122px]" />
            <col className="w-[88px]" />
            <col className="w-[80px]" />
            <col className="w-[62px]" />
            <col className="w-[138px]" />
            <col className="w-[34px]" />
          </colgroup>

          <thead>
            <tr className="border-y border-[#2f2f2f] text-[12.5px] text-[#9b9a97]">
              <th className="py-2 px-1 font-normal" />
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#787774]">Aa</span>
                  Conta
                </span>
              </th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f]">
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#787774]" />
                  Comentário
                </span>
              </th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#787774]" />
                  Tag
                </span>
              </th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#787774]" />
                  Parcela
                </span>
              </th>
              <th className="py-2 px-2 font-normal border-r border-[#2f2f2f] text-center whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[#787774]" />
                  Venc.
                </span>
              </th>
              <th className="py-2 px-2 font-normal border-r border-[#2f2f2f] text-center whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <CheckSquare className="w-3.5 h-3.5 text-[#787774]" />
                  Pago
                </span>
              </th>
              <th className="py-2 px-2.5 font-normal text-right whitespace-nowrap">
                <span className="inline-flex items-center justify-end gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-[#787774]" />
                  Valor
                </span>
              </th>
              <th className="py-2 px-1 font-normal" />
            </tr>
          </thead>

          <tbody>
            {expenses.map((exp) => {
              const dueEarlierThanIncome =
                Boolean(exp.dueDay) &&
                !exp.paid &&
                !source.received &&
                Number(exp.dueDay) < Number(source.defaultDay);

              const tagMeta = EXPENSE_TAG_META[exp.tag] || EXPENSE_TAG_META.outros;
              const isDropBeforeThis = dropBeforeRowId === exp.id && draggedExpense?.id !== exp.id;

              return (
                <tr
                  key={exp.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', exp.id);
                    onDragStartExpense(exp);
                  }}
                  onDragEnd={() => {
                    setDropBeforeRowId(null);
                    setIsTableDropTarget(false);
                    onDragEndExpense();
                  }}
                  onDragOver={(e) => {
                    if (!canAcceptDrop) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setIsTableDropTarget(true);
                    setDropBeforeRowId(exp.id);
                  }}
                  className={`group border-b border-[#2a2a2a] hover:bg-[#1e1e1e] transition-colors ${
                    draggedExpense?.id === exp.id ? 'opacity-40' : ''
                  } ${isDropBeforeThis ? 'border-t-2 border-t-[#2383e2]' : ''}`}
                >
                  {/* 0. Notion Drag Handle */}
                  <td className="px-0.5 py-2 align-middle text-center cursor-grab active:cursor-grabbing">
                    <span
                      title="Arraste para reordenar ou mover para outra tabela"
                      className="opacity-0 group-hover:opacity-100 inline-flex items-center justify-center text-[#666] hover:text-[#b4b4b0] transition"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                  </td>

                  {/* 1. Conta */}
                  <td className="p-0 border-r border-[#2a2a2a] align-middle overflow-hidden">
                    <InlineTextCell
                      value={exp.name}
                      icon
                      strikethrough={exp.paid}
                      hasSplitBadge={Boolean(exp.splitGroupId)}
                      onCommit={(val) => {
                        if (!val.trim()) return;
                        void onQuickSaveExpense({ ...exp, name: val.trim() });
                      }}
                    />
                  </td>

                  {/* 2. Comentário */}
                  <td className="p-0 border-r border-[#2a2a2a] align-middle overflow-hidden">
                    <InlineTextCell
                      value={exp.comment}
                      placeholder="Adicionar nota..."
                      muted
                      onCommit={(val) =>
                        void onQuickSaveExpense({ ...exp, comment: val })
                      }
                    />
                  </td>

                  {/* 3. Tag Colorida Estilo Notion (1-click inline popover) */}
                  <td className="px-2 py-1.5 border-r border-[#2a2a2a] align-middle relative">
                    <button
                      type="button"
                      onClick={() =>
                        setTagPopoverExpenseId(
                          tagPopoverExpenseId === exp.id ? null : exp.id
                        )
                      }
                      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium truncate max-w-full cursor-pointer transition hover:brightness-110 ${tagMeta.pillClass}`}
                    >
                      {tagMeta.label}
                    </button>

                    {tagPopoverExpenseId === exp.id && (
                      <div className="absolute left-1 top-9 z-40 w-44 rounded-lg bg-[#252525] border border-[#383838] shadow-2xl p-1.5 space-y-0.5">
                        {ALL_EXPENSE_TAGS.map((t: ExpenseTag) => {
                          const m = EXPENSE_TAG_META[t];
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={async () => {
                                setTagPopoverExpenseId(null);
                                await onQuickSaveExpense({ ...exp, tag: t });
                              }}
                              className="w-full flex items-center justify-between px-2 py-1 rounded hover:bg-[#303030] text-left cursor-pointer"
                            >
                              <span
                                className={`px-1.5 py-0.2 rounded border text-[11px] ${m.pillClass}`}
                              >
                                {m.label}
                              </span>
                              {exp.tag === t && (
                                <Check className="w-3 h-3 text-[#ebebeb]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </td>

                  {/* 4. Parcela */}
                  <td className="px-2.5 py-2 border-r border-[#2a2a2a] align-middle whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenEditExpenseModal(exp)}
                      title="Clique para editar parcelamento ou detalhes"
                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium transition cursor-pointer tabular-nums ${
                        exp.recurrenceType === 'installment'
                          ? 'bg-violet-500/15 text-violet-300 hover:bg-violet-500/25'
                          : exp.recurrenceType === 'fixed'
                            ? 'bg-[#282828] text-[#b4b4b0] hover:bg-[#323232]'
                            : 'text-[#6e6e6e] hover:bg-[#262626] hover:text-[#b4b4b0]'
                      }`}
                    >
                      {exp.recurrenceType === 'installment' &&
                      exp.installmentCurrent &&
                      exp.installmentTotal
                        ? `${exp.installmentCurrent}/${exp.installmentTotal}`
                        : exp.recurrenceType === 'fixed'
                          ? 'Fixa'
                          : 'Única'}
                    </button>
                  </td>

                  {/* 5. Vencimento */}
                  <td className="px-2 py-2 border-r border-[#2a2a2a] align-middle text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenEditExpenseModal(exp)}
                      title={
                        dueEarlierThanIncome
                          ? `Atenção: vence dia ${exp.dueDay}, mas ${source.title} cai dia ${source.defaultDay}`
                          : 'Clique para alterar vencimento'
                      }
                      className={`text-xs tabular-nums cursor-pointer hover:underline ${
                        dueEarlierThanIncome
                          ? 'text-amber-400 font-medium'
                          : 'text-[#9b9a97]'
                      }`}
                    >
                      {exp.dueDay ? `Dia ${String(exp.dueDay).padStart(2, '0')}` : '—'}
                    </button>
                  </td>

                  {/* 6. Pago */}
                  <td className="px-2 py-2 border-r border-[#2a2a2a] align-middle text-center">
                    <button
                      type="button"
                      onClick={() =>
                        void onQuickSaveExpense({ ...exp, paid: !exp.paid })
                      }
                      className={`w-4 h-4 mx-auto rounded-[3px] border flex items-center justify-center transition cursor-pointer ${
                        exp.paid
                          ? 'bg-[#2383e2] border-[#2383e2] text-white'
                          : 'border-[#5a5a5a] hover:border-[#8a8a8a] bg-transparent'
                      }`}
                    >
                      {exp.paid && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>
                  </td>

                  {/* 7. Valor */}
                  <td className="p-0 align-middle whitespace-nowrap">
                    <InlineMoneyCell
                      value={exp.amount}
                      strikethrough={exp.paid}
                      onCommit={(val) =>
                        void onQuickSaveExpense({ ...exp, amount: val })
                      }
                    />
                  </td>

                  {/* 8. Row Menu */}
                  <td className="px-1 py-2 align-middle text-center relative">
                    <button
                      type="button"
                      onClick={() => {
                        if (menuExpenseId === exp.id) {
                          setMenuExpenseId(null);
                        } else {
                          setMenuExpenseId(exp.id);
                          setTargetSourceId(
                            otherSources.find(
                              (s) => !(exp.isRennerInvoice && s.kind === 'renner_card')
                            )?.id || ''
                          );
                          setSplitValStr(
                            exp.amount > 0 ? String(Math.round(exp.amount / 2)) : ''
                          );
                        }
                      }}
                      title="Mais ações"
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center justify-center p-1 rounded bg-[#262626] hover:bg-[#343434] text-[#9b9a97] hover:text-white transition cursor-pointer"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>

                    {menuExpenseId === exp.id && (
                      <div className="absolute right-0 top-9 z-40 w-64 rounded-lg bg-[#252525] border border-[#383838] shadow-2xl p-2.5 text-left text-xs space-y-2.5">
                        <div className="flex items-center justify-between pb-1.5 border-b border-[#333]">
                          <span className="font-medium text-white truncate">
                            {exp.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMenuExpenseId(null)}
                            className="text-[#9b9a97] hover:text-white cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuExpenseId(null);
                            onOpenEditExpenseModal(exp);
                          }}
                          className="w-full text-left py-1 px-2 rounded hover:bg-[#323232] text-[#ebebeb] cursor-pointer"
                        >
                          Editar detalhes / parcelas...
                        </button>

                        {otherSources.length > 0 && (
                          <div className="space-y-1.5 pt-1 border-t border-[#333]">
                            <span className="text-[11px] text-[#9b9a97] block">
                              Mover ou dividir conta:
                            </span>
                            <select
                              value={targetSourceId}
                              onChange={(e) => setTargetSourceId(e.target.value)}
                              className="w-full rounded bg-[#191919] border border-[#383838] px-2 py-1 text-xs text-white"
                            >
                              {otherSources
                                .filter(
                                  (s) => !(exp.isRennerInvoice && s.kind === 'renner_card')
                                )
                                .map((s) => (
                                  <option key={s.id} value={s.id}>
                                    Para: {s.title}
                                  </option>
                                ))}
                            </select>

                            <button
                              type="button"
                              onClick={async () => {
                                if (!targetSourceId) return;
                                await onTransferExpense(exp.id, targetSourceId, exp.amount);
                                setMenuExpenseId(null);
                              }}
                              className="w-full py-1 px-2 rounded bg-[#303030] hover:bg-[#3a3a3a] text-white font-medium cursor-pointer"
                            >
                              Mover 100% para lá
                            </button>

                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="number"
                                step="0.01"
                                value={splitValStr}
                                onChange={(e) => setSplitValStr(e.target.value)}
                                placeholder="R$ parte"
                                className="w-28 rounded bg-[#191919] border border-[#383838] px-2 py-1 text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const v = Number(splitValStr || 0);
                                  if (!targetSourceId || v <= 0) return;
                                  await onTransferExpense(exp.id, targetSourceId, v);
                                  setMenuExpenseId(null);
                                }}
                                className="flex-1 py-1 px-2 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-white font-medium cursor-pointer"
                              >
                                Dividir
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="pt-1 border-t border-[#333] space-y-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteExpense(exp, false);
                              setMenuExpenseId(null);
                            }}
                            className="w-full flex items-center gap-1.5 py-1 px-2 rounded text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Excluir neste mês
                          </button>

                          {exp.recurrenceType !== 'single' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteExpense(exp, true);
                                setMenuExpenseId(null);
                              }}
                              className="w-full flex items-center gap-1.5 py-1 px-2 rounded text-rose-300 hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Excluir desta e dos próximos meses
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}

            {expenses.length === 0 && totalUnfilteredCount > 0 && (
              <tr className="border-b border-[#2a2a2a]">
                <td colSpan={9} className="py-3 px-4 text-xs text-[#6e6e6e] italic">
                  Nenhuma conta desta tabela corresponde ao filtro ativo ({totalUnfilteredCount}{' '}
                  oculta{totalUnfilteredCount > 1 ? 's' : ''}).
                </td>
              </tr>
            )}

            {/* Notion "+ Nova despesa" Row (also acts as drop-to-end target!) */}
            <tr
              onClick={onOpenNewExpenseModal}
              onDragOver={(e) => {
                if (!canAcceptDrop) return;
                e.preventDefault();
                e.stopPropagation();
                setIsTableDropTarget(true);
                setDropBeforeRowId(null);
              }}
              className="border-b border-[#2a2a2a] hover:bg-[#202020] cursor-pointer transition-colors"
            >
              <td />
              <td colSpan={8} className="py-2 px-2.5 text-[13px] text-[#787774] hover:text-[#b4b4b0]">
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  {isTableDropTarget && draggedExpense?.sourceId !== source.id
                    ? `Soltar "${draggedExpense?.name}" aqui em ${source.title}`
                    : 'Nova despesa'}
                </span>
              </td>
            </tr>
          </tbody>

          {/* Clean Footer Summary */}
          <tfoot>
            <tr className="text-[13px] tabular-nums text-[#9b9a97]">
              <td />
              <td colSpan={4} className="py-2.5 px-2.5 whitespace-nowrap">
                <span>
                  Recebido:{' '}
                  <strong className="text-[#ebebeb] font-medium">
                    {formatBRL(totalIncome)}
                  </strong>
                </span>
              </td>
              <td colSpan={2} className="py-2.5 px-2 text-right whitespace-nowrap">
                <span className="text-[10.5px] uppercase tracking-wider text-[#787774]">
                  Total Saídas
                </span>
              </td>
              <td className="py-2.5 px-2.5 text-right font-semibold text-[#ebebeb] whitespace-nowrap">
                {formatBRL(totalExpenses)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
