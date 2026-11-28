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
        className="w-full h-full bg-[#FFF5F7] px-2.5 py-2 text-[13.5px] text-[#111318] outline-none ring-1 ring-[#EF1D3B]"
      />
    );
  }

  return (
    <div
      onClick={() => setEditing(true)}
      title={value || undefined}
      className="w-full h-full min-h-[40px] px-2.5 py-2 flex items-center gap-2 text-[13.5px] overflow-hidden cursor-text hover:bg-[#F8F9FB] transition-colors"
    >
      {icon && <FileText className="w-3.5 h-3.5 text-[#98A0AE] shrink-0" />}
      {value.trim() !== '' ? (
        <span
          className={`truncate min-w-0 ${
            strikethrough
              ? 'line-through text-[#98A0AE]'
              : muted
                ? 'text-[#6E7480]'
                : 'text-[#111318] font-semibold'
          }`}
        >
          {value}
        </span>
      ) : (
        <span className="text-[#B4BAC6] text-xs truncate select-none">
          {placeholder || ''}
        </span>
      )}
      {hasSplitBadge && (
        <span title="Dividida com outra fonte" className="text-[#EF1D3B] shrink-0">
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
        className="w-full h-full bg-[#FFF5F7] px-2.5 py-2 text-right text-[13.5px] text-[#111318] font-semibold outline-none ring-1 ring-[#EF1D3B] tabular-nums"
      />
    );
  }

  return (
    <div
      onClick={() => {
        setDraft(value === 0 ? '' : String(value).replace('.', ','));
        setEditing(true);
      }}
      className={`w-full h-full min-h-[40px] px-2.5 py-2 flex items-center justify-end text-[13.5px] font-semibold tabular-nums cursor-text hover:bg-[#F8F9FB] transition-colors ${
        strikethrough ? 'text-[#98A0AE] line-through' : 'text-[#111318]'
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
      className={`rounded-3xl bg-white border p-5 sm:p-6 shadow-xs space-y-4 transition-all ${
        isTableDropTarget && draggedExpense?.sourceId !== source.id
          ? 'ring-2 ring-[#EF1D3B] border-[#EF1D3B]/40 bg-[#FFF9FA]'
          : 'border-[#EAECEF]'
      }`}
    >
      {/* Table Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#111318] tracking-tight">
            {source.title}
          </h2>

          <button
            type="button"
            onClick={() => onOpenIncomeModal(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#F4F5F8] hover:bg-[#EAECEF] border border-[#E5E8EE] text-xs text-[#4A505C] transition cursor-pointer tabular-nums"
            title="Clique para editar recebimento ou ver itens"
          >
            <span className="text-[#7A818E]">
              {isRenner ? 'Limite líquido:' : 'Recebimento:'}
            </span>
            <strong className="text-[#111318] font-bold">
              {formatBRL(totalIncome)}
            </strong>
            {!isRenner && source.baseAmount > 0 && extrasTotal > 0 && (
              <span className="text-emerald-600 font-semibold text-[11px]">
                (+{formatBRL(extrasTotal)} extra)
              </span>
            )}
            <Edit3 className="w-3 h-3 text-[#8C93A0] ml-0.5" />
          </button>

          {!isRenner && (
            <button
              type="button"
              onClick={() => onOpenIncomeModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold text-[#EF1D3B] bg-[#FFF0F2] hover:bg-[#FFE2E6] transition cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              {source.kind === 'freelas' ? '+ Freela' : '+ Hora Extra'}
            </button>
          )}
        </div>

        {/* Right Side: Balance + Crimson CTA */}
        <div className="flex items-center gap-3 ml-auto">
          <span className="text-xs text-[#6E7480] tabular-nums bg-[#F7F8FA] px-3 py-1.5 rounded-xl border border-[#EAECEF]">
            {isRenner ? 'Livre no limite: ' : 'Sobra: '}
            <strong
              className={`font-bold ${
                balanceLeft < -0.01
                  ? 'text-[#EF1D3B]'
                  : balanceLeft > 0.01
                    ? 'text-emerald-600'
                    : 'text-[#111318]'
              }`}
            >
              {formatBRL(balanceLeft)}
            </strong>
          </span>

          <button
            type="button"
            onClick={onOpenNewExpenseModal}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#EF1D3B] hover:bg-[#D91632] text-white text-xs font-semibold shadow-sm shadow-[#EF1D3B]/20 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova despesa
          </button>
        </div>
      </div>

      {/* Table Grid */}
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
            <tr className="border-y border-[#EAECEF] text-[12px] font-semibold text-[#7A818E] bg-[#FAFBFC]">
              <th className="py-2.5 px-1" />
              <th className="py-2.5 px-2.5 border-r border-[#EEF0F4]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#98A0AE]">Aa</span>
                  Conta
                </span>
              </th>
              <th className="py-2.5 px-2.5 border-r border-[#EEF0F4]">
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#98A0AE]" />
                  Comentário
                </span>
              </th>
              <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#98A0AE]" />
                  Tag
                </span>
              </th>
              <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#98A0AE]" />
                  Parcela
                </span>
              </th>
              <th className="py-2.5 px-2 border-r border-[#EEF0F4] text-center whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[#98A0AE]" />
                  Venc.
                </span>
              </th>
              <th className="py-2.5 px-2 border-r border-[#EEF0F4] text-center whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <CheckSquare className="w-3.5 h-3.5 text-[#98A0AE]" />
                  Pago
                </span>
              </th>
              <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                <span className="inline-flex items-center justify-end gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-[#98A0AE]" />
                  Valor
                </span>
              </th>
              <th className="py-2.5 px-1" />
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
              const isDropBeforeThis =
                dropBeforeRowId === exp.id && draggedExpense?.id !== exp.id;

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
                  className={`group border-b border-[#EEF0F4] hover:bg-[#FAFBFD] transition-colors ${
                    draggedExpense?.id === exp.id ? 'opacity-40' : ''
                  } ${isDropBeforeThis ? 'border-t-2 border-t-[#EF1D3B]' : ''}`}
                >
                  {/* Drag Handle */}
                  <td className="px-0.5 py-2 align-middle text-center cursor-grab active:cursor-grabbing">
                    <span
                      title="Arraste para reordenar ou soltar em outra tabela"
                      className="opacity-0 group-hover:opacity-100 inline-flex items-center justify-center text-[#B0B7C3] hover:text-[#525866] transition"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                  </td>

                  {/* Conta */}
                  <td className="p-0 border-r border-[#EEF0F4] align-middle overflow-hidden">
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

                  {/* Comentário */}
                  <td className="p-0 border-r border-[#EEF0F4] align-middle overflow-hidden">
                    <InlineTextCell
                      value={exp.comment}
                      placeholder="Adicionar nota..."
                      muted
                      onCommit={(val) =>
                        void onQuickSaveExpense({ ...exp, comment: val })
                      }
                    />
                  </td>

                  {/* Tag */}
                  <td className="px-2 py-1.5 border-r border-[#EEF0F4] align-middle relative">
                    <button
                      type="button"
                      onClick={() =>
                        setTagPopoverExpenseId(
                          tagPopoverExpenseId === exp.id ? null : exp.id
                        )
                      }
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold truncate max-w-full cursor-pointer transition hover:brightness-95 ${tagMeta.pillClass}`}
                    >
                      {tagMeta.label}
                    </button>

                    {tagPopoverExpenseId === exp.id && (
                      <div className="absolute left-1 top-10 z-40 w-44 rounded-2xl bg-white border border-[#E2E5EC] shadow-xl p-1.5 space-y-0.5">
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
                              className="w-full flex items-center justify-between px-2 py-1.5 rounded-xl hover:bg-[#F5F6F8] text-left cursor-pointer"
                            >
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${m.pillClass}`}
                              >
                                {m.label}
                              </span>
                              {exp.tag === t && (
                                <Check className="w-3.5 h-3.5 text-[#EF1D3B]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </td>

                  {/* Parcela */}
                  <td className="px-2.5 py-2 border-r border-[#EEF0F4] align-middle whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenEditExpenseModal(exp)}
                      title="Clique para editar parcelamento ou detalhes"
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold transition cursor-pointer tabular-nums ${
                        exp.recurrenceType === 'installment'
                          ? 'bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100'
                          : exp.recurrenceType === 'fixed'
                            ? 'bg-[#F2F3F6] text-[#3A3F4B] hover:bg-[#E6E8EE]'
                            : 'text-[#8C93A0] hover:bg-[#F2F3F6] hover:text-[#3A3F4B]'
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

                  {/* Vencimento */}
                  <td className="px-2 py-2 border-r border-[#EEF0F4] align-middle text-center whitespace-nowrap">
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
                          ? 'text-amber-600 font-bold'
                          : 'text-[#6E7480]'
                      }`}
                    >
                      {exp.dueDay ? `Dia ${String(exp.dueDay).padStart(2, '0')}` : '—'}
                    </button>
                  </td>

                  {/* Pago */}
                  <td className="px-2 py-2 border-r border-[#EEF0F4] align-middle text-center">
                    <button
                      type="button"
                      onClick={() =>
                        void onQuickSaveExpense({ ...exp, paid: !exp.paid })
                      }
                      className={`w-4.5 h-4.5 mx-auto rounded-[5px] border flex items-center justify-center transition cursor-pointer ${
                        exp.paid
                          ? 'bg-[#EF1D3B] border-[#EF1D3B] text-white shadow-xs shadow-[#EF1D3B]/30'
                          : 'border-[#C5CBD6] hover:border-[#EF1D3B] bg-white'
                      }`}
                    >
                      {exp.paid && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>
                  </td>

                  {/* Valor */}
                  <td className="p-0 align-middle whitespace-nowrap">
                    <InlineMoneyCell
                      value={exp.amount}
                      strikethrough={exp.paid}
                      onCommit={(val) =>
                        void onQuickSaveExpense({ ...exp, amount: val })
                      }
                    />
                  </td>

                  {/* Row Menu */}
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
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center justify-center p-1 rounded-lg bg-[#F2F3F6] hover:bg-[#E5E8EE] text-[#525866] transition cursor-pointer"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>

                    {menuExpenseId === exp.id && (
                      <div className="absolute right-0 top-10 z-40 w-64 rounded-2xl bg-white border border-[#E2E5EC] shadow-2xl p-3 text-left text-xs space-y-2.5">
                        <div className="flex items-center justify-between pb-1.5 border-b border-[#EEF0F4]">
                          <span className="font-bold text-[#111318] truncate">
                            {exp.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMenuExpenseId(null)}
                            className="text-[#8C93A0] hover:text-[#111318] cursor-pointer"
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
                          className="w-full text-left py-1.5 px-2 rounded-lg hover:bg-[#F5F6F8] text-[#111318] font-medium cursor-pointer"
                        >
                          Editar detalhes / parcelas...
                        </button>

                        {otherSources.length > 0 && (
                          <div className="space-y-1.5 pt-1.5 border-t border-[#EEF0F4]">
                            <span className="text-[11px] text-[#7A818E] block">
                              Mover ou dividir conta:
                            </span>
                            <select
                              value={targetSourceId}
                              onChange={(e) => setTargetSourceId(e.target.value)}
                              className="w-full rounded-lg bg-[#F6F7F9] border border-[#E2E5EC] px-2 py-1.5 text-xs text-[#111318]"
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
                              className="w-full py-1.5 px-2 rounded-lg bg-[#111318] hover:bg-[#222630] text-white font-semibold cursor-pointer"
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
                                className="w-28 rounded-lg bg-[#F6F7F9] border border-[#E2E5EC] px-2 py-1.5 text-xs text-[#111318]"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const v = Number(splitValStr || 0);
                                  if (!targetSourceId || v <= 0) return;
                                  await onTransferExpense(exp.id, targetSourceId, v);
                                  setMenuExpenseId(null);
                                }}
                                className="flex-1 py-1.5 px-2 rounded-lg bg-[#EF1D3B] hover:bg-[#D91632] text-white font-semibold cursor-pointer"
                              >
                                Dividir
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="pt-1.5 border-t border-[#EEF0F4] space-y-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteExpense(exp, false);
                              setMenuExpenseId(null);
                            }}
                            className="w-full flex items-center gap-1.5 py-1.5 px-2 rounded-lg text-[#EF1D3B] hover:bg-[#FFF0F2] font-medium cursor-pointer"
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
                              className="w-full flex items-center gap-1.5 py-1.5 px-2 rounded-lg text-rose-700 hover:bg-[#FFF0F2] font-medium cursor-pointer"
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
              <tr className="border-b border-[#EEF0F4]">
                <td colSpan={9} className="py-3 px-4 text-xs text-[#8C93A0] italic">
                  Nenhuma conta desta tabela corresponde ao filtro ativo ({totalUnfilteredCount}{' '}
                  oculta{totalUnfilteredCount > 1 ? 's' : ''}).
                </td>
              </tr>
            )}

            {/* "+ Nova despesa" Row */}
            <tr
              onClick={onOpenNewExpenseModal}
              onDragOver={(e) => {
                if (!canAcceptDrop) return;
                e.preventDefault();
                e.stopPropagation();
                setIsTableDropTarget(true);
                setDropBeforeRowId(null);
              }}
              className="border-b border-[#EEF0F4] hover:bg-[#F8F9FB] cursor-pointer transition-colors"
            >
              <td />
              <td
                colSpan={8}
                className="py-2.5 px-2.5 text-[13px] font-medium text-[#7A818E] hover:text-[#EF1D3B]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  {isTableDropTarget && draggedExpense?.sourceId !== source.id
                    ? `Soltar "${draggedExpense?.name}" aqui em ${source.title}`
                    : 'Adicionar nova despesa'}
                </span>
              </td>
            </tr>
          </tbody>

          {/* Footer Summary */}
          <tfoot>
            <tr className="text-[13px] tabular-nums text-[#6E7480]">
              <td />
              <td colSpan={4} className="pt-3 pb-1 px-2.5 whitespace-nowrap">
                <span>
                  Recebido:{' '}
                  <strong className="text-[#111318] font-bold">
                    {formatBRL(totalIncome)}
                  </strong>
                </span>
              </td>
              <td colSpan={2} className="pt-3 pb-1 px-2 text-right whitespace-nowrap">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#8C93A0]">
                  Total Saídas
                </span>
              </td>
              <td className="pt-3 pb-1 px-2.5 text-right font-extrabold text-[#111318] whitespace-nowrap">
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
