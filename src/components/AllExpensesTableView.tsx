import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  Check,
  CheckSquare,
  FileText,
  Hash,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Search,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ExpenseItem,
  ExpenseTag,
  FinanceSourceTable,
  RecurrenceType,
} from '../types/finance';
import {
  ALL_EXPENSE_TAGS,
  EXPENSE_TAG_META,
  formatBRL,
  formatMonthLabel,
  parseCurrencyInput,
} from '../lib/format';

interface Props {
  monthKey: string;
  sources: FinanceSourceTable[];
  expenses: ExpenseItem[];
  onOpenNewExpense: (preferredSourceId?: string) => void;
  onOpenEditExpense: (expense: ExpenseItem) => void;
  onSaveExpense: (
    patch: Partial<ExpenseItem> & { sourceId: string; monthKey: string; name: string }
  ) => Promise<void>;
  onChangeExpenseSource: (
    expenseId: string,
    targetSourceId: string
  ) => Promise<void>;
  onDeleteExpense: (expense: ExpenseItem, deleteFuture: boolean) => Promise<void>;
}

type TypeFilter = 'all' | RecurrenceType;
type PaidFilter = 'all' | 'pending' | 'paid';
type SortField = 'dueDay' | 'amount' | 'name';

function InlineTextCell({
  value,
  placeholder,
  icon,
  strikethrough,
  muted,
  onCommit,
}: {
  value: string;
  placeholder?: string;
  icon?: boolean;
  strikethrough?: boolean;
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
      className="w-full h-full min-h-[42px] px-2.5 py-2 flex items-center gap-2 text-[13.5px] overflow-hidden cursor-text hover:bg-[#F8F9FB] transition-colors"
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
      className={`w-full h-full min-h-[42px] px-2.5 py-2 flex items-center justify-end text-[13.5px] font-semibold tabular-nums cursor-text hover:bg-[#F8F9FB] transition-colors ${
        strikethrough ? 'text-[#98A0AE] line-through' : 'text-[#111318]'
      }`}
    >
      {formatBRL(value)}
    </div>
  );
}

export function AllExpensesTableView({
  monthKey,
  sources,
  expenses,
  onOpenNewExpense,
  onOpenEditExpense,
  onSaveExpense,
  onChangeExpenseSource,
  onDeleteExpense,
}: Props) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [paidFilter, setPaidFilter] = useState<PaidFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<ExpenseTag | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('dueDay');
  const [sortAsc, setSortAsc] = useState(true);

  const [tagPopoverId, setTagPopoverId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);

  const filtered = expenses
    .filter((exp) => {
      if (typeFilter !== 'all' && exp.recurrenceType !== typeFilter) return false;
      if (paidFilter === 'pending' && exp.paid) return false;
      if (paidFilter === 'paid' && !exp.paid) return false;
      if (sourceFilter !== 'all' && exp.sourceId !== sourceFilter) return false;
      if (tagFilter !== 'all' && exp.tag !== tagFilter) return false;
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const match =
          exp.name.toLowerCase().includes(q) ||
          exp.comment.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortField === 'dueDay') {
        cmp = (a.dueDay || 99) - (b.dueDay || 99);
      } else if (sortField === 'amount') {
        cmp = a.amount - b.amount;
      } else {
        cmp = a.name.localeCompare(b.name, 'pt-BR');
      }
      return sortAsc ? cmp : -cmp;
    });

  const totalFiltered = filtered.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const pendingFiltered = filtered
    .filter((e) => !e.paid)
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);

  const fixedCount = expenses.filter((e) => e.recurrenceType === 'fixed').length;
  const installmentCount = expenses.filter(
    (e) => e.recurrenceType === 'installment'
  ).length;
  const singleCount = expenses.filter((e) => e.recurrenceType === 'single').length;

  const hasFilters =
    typeFilter !== 'all' ||
    paidFilter !== 'all' ||
    sourceFilter !== 'all' ||
    tagFilter !== 'all' ||
    searchQuery.trim() !== '';

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(field !== 'amount');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#111318]">
            Todas as Contas — {formatMonthLabel(monthKey)}
          </h2>
          <p className="text-xs text-[#7A818E]">
            Visão unificada de todas as despesas do mês: filtre por tipo, edite valores e troque em qual salário cada conta fica direto na linha.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenNewExpense(sourceFilter !== 'all' ? sourceFilter : undefined)
          }
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#EF1D3B] hover:bg-[#D91632] text-white text-xs font-semibold shadow-md shadow-[#EF1D3B]/25 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Nova conta
        </button>
      </div>

      {/* Filters Card */}
      <div className="rounded-3xl bg-white border border-[#EAECEF] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Type Filter Pills (Todas / Fixas / Parceladas / Avulsas) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `Todas (${expenses.length})`],
                ['fixed', `Fixas (${fixedCount})`],
                ['installment', `Parceladas (${installmentCount})`],
                ['single', `Únicas (${singleCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  typeFilter === key
                    ? 'bg-[#EF1D3B] text-white shadow-xs shadow-[#EF1D3B]/25'
                    : 'bg-[#F4F5F8] text-[#525866] hover:text-[#111318] hover:bg-[#EAECEF]'
                }`}
              >
                {label}
              </button>
            ))}

            <span className="h-4 w-px bg-[#E5E8EE] mx-1 hidden sm:inline-block" />

            {/* Paid Status Filter */}
            {(
              [
                ['all', 'Status: Todos'],
                ['pending', 'Só pendentes'],
                ['paid', 'Pagas'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPaidFilter(key)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  paidFilter === key
                    ? 'bg-[#111318] text-white'
                    : 'text-[#6E7480] hover:text-[#111318] hover:bg-[#F4F5F8]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-[#8C93A0] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar conta ou comentário..."
              className="w-full rounded-xl bg-[#F4F5F8] border border-[#E5E8EE] pl-8 pr-3 py-1.5 text-xs text-[#111318] placeholder-[#8C93A0] outline-none focus:border-[#EF1D3B]"
            />
          </div>
        </div>

        {/* Second Filter Row: By Source/Salary + By Tag + Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0F2F6]">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-xl bg-[#F4F5F8] border border-[#E5E8EE] px-3 py-1.5 text-xs font-medium text-[#3A3F4B] outline-none"
            >
              <option value="all">Todos os salários / fontes</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  Fonte: {s.title}
                </option>
              ))}
            </select>

            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value as ExpenseTag | 'all')}
              className="rounded-xl bg-[#F4F5F8] border border-[#E5E8EE] px-3 py-1.5 text-xs font-medium text-[#3A3F4B] outline-none"
            >
              <option value="all">Todas as tags</option>
              {ALL_EXPENSE_TAGS.map((t) => (
                <option key={t} value={t}>
                  Tag: {EXPENSE_TAG_META[t].label}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setPaidFilter('all');
                  setSourceFilter('all');
                  setTagFilter('all');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#EF1D3B] hover:underline cursor-pointer"
              >
                <X className="w-3 h-3" />
                Limpar filtros
              </button>
            )}
          </div>

          <div className="flex items-center gap-4 text-xs text-[#6E7480] tabular-nums">
            <span>
              Exibindo <strong className="text-[#111318]">{filtered.length}</strong> conta(s)
            </span>
            <span>
              A pagar:{' '}
              <strong className="text-[#EF1D3B]">{formatBRL(pendingFiltered)}</strong>
            </span>
            <span>
              Soma:{' '}
              <strong className="text-[#111318]">{formatBRL(totalFiltered)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Unified Master Table */}
      <div className="rounded-3xl bg-white border border-[#EAECEF] p-5 sm:p-6 shadow-xs">
        <div className="overflow-x-auto md:overflow-visible">
          <table className="w-full table-fixed min-w-[820px] border-collapse text-left select-none">
            <colgroup>
              <col className="w-[21%]" />
              <col className="w-[180px]" />
              <col />
              <col className="w-[116px]" />
              <col className="w-[86px]" />
              <col className="w-[82px]" />
              <col className="w-[58px]" />
              <col className="w-[134px]" />
              <col className="w-[34px]" />
            </colgroup>

            <thead>
              <tr className="border-y border-[#EAECEF] text-[12px] font-semibold text-[#7A818E] bg-[#FAFBFC]">
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4]">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1.5 hover:text-[#111318] cursor-pointer"
                  >
                    <span className="text-[11px] font-bold text-[#98A0AE]">Aa</span>
                    Conta
                    <ArrowUpDown className="w-3 h-3 text-[#B0B7C3]" />
                  </button>
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-[#98A0AE]" />
                    Salário / Fonte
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
                  <button
                    type="button"
                    onClick={() => toggleSort('dueDay')}
                    className="inline-flex items-center gap-1 hover:text-[#111318] cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#98A0AE]" />
                    Venc.
                  </button>
                </th>
                <th className="py-2.5 px-2 border-r border-[#EEF0F4] text-center whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">
                    <CheckSquare className="w-3.5 h-3.5 text-[#98A0AE]" />
                    Pago
                  </span>
                </th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-[#111318] cursor-pointer ml-auto"
                  >
                    <Hash className="w-3.5 h-3.5 text-[#98A0AE]" />
                    Valor
                    <ArrowUpDown className="w-3 h-3 text-[#B0B7C3]" />
                  </button>
                </th>
                <th className="py-2.5 px-1" />
              </tr>
            </thead>

            <tbody>
              {filtered.length === 0 ? (
                <tr className="border-b border-[#EEF0F4]">
                  <td colSpan={9} className="py-8 text-center text-xs text-[#8C93A0]">
                    Nenhuma conta encontrada para este filtro.
                  </td>
                </tr>
              ) : (
                filtered.map((exp) => {
                  const tagMeta =
                    EXPENSE_TAG_META[exp.tag] || EXPENSE_TAG_META.outros;

                  return (
                    <tr
                      key={exp.id}
                      className="group border-b border-[#EEF0F4] hover:bg-[#FAFBFD] transition-colors"
                    >
                      {/* 1. Nome da Conta (Inline Editable) */}
                      <td className="p-0 border-r border-[#EEF0F4] align-middle overflow-hidden">
                        <InlineTextCell
                          value={exp.name}
                          icon
                          strikethrough={exp.paid}
                          onCommit={(val) => {
                            if (!val.trim()) return;
                            void onSaveExpense({ ...exp, name: val.trim() });
                          }}
                        />
                      </td>

                      {/* 2. Salário / Fonte (Direct 1-Click Select in Row!) */}
                      <td className="px-2 py-1.5 border-r border-[#EEF0F4] align-middle">
                        <select
                          value={exp.sourceId}
                          onChange={(e) =>
                            void onChangeExpenseSource(exp.id, e.target.value)
                          }
                          className="w-full rounded-lg bg-[#F4F5F8] hover:bg-[#EAECEF] border border-[#E5E8EE] px-2 py-1 text-xs font-semibold text-[#111318] outline-none focus:border-[#EF1D3B] cursor-pointer truncate"
                        >
                          {sources
                            .filter(
                              (s) =>
                                !(exp.isRennerInvoice && s.kind === 'renner_card')
                            )
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.title}
                              </option>
                            ))}
                        </select>
                      </td>

                      {/* 3. Comentário (Inline Editable) */}
                      <td className="p-0 border-r border-[#EEF0F4] align-middle overflow-hidden">
                        <InlineTextCell
                          value={exp.comment}
                          placeholder="Adicionar nota..."
                          muted
                          onCommit={(val) =>
                            void onSaveExpense({ ...exp, comment: val })
                          }
                        />
                      </td>

                      {/* 4. Tag */}
                      <td className="px-2 py-1.5 border-r border-[#EEF0F4] align-middle relative">
                        <button
                          type="button"
                          onClick={() =>
                            setTagPopoverId(
                              tagPopoverId === exp.id ? null : exp.id
                            )
                          }
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold truncate max-w-full cursor-pointer transition hover:brightness-95 ${tagMeta.pillClass}`}
                        >
                          {tagMeta.label}
                        </button>

                        {tagPopoverId === exp.id && (
                          <div className="absolute left-1 top-10 z-40 w-44 rounded-2xl bg-white border border-[#E2E5EC] shadow-xl p-1.5 space-y-0.5">
                            {ALL_EXPENSE_TAGS.map((t: ExpenseTag) => {
                              const m = EXPENSE_TAG_META[t];
                              return (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={async () => {
                                    setTagPopoverId(null);
                                    await onSaveExpense({ ...exp, tag: t });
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

                      {/* 5. Parcela / Tipo */}
                      <td className="px-2.5 py-2 border-r border-[#EEF0F4] align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenEditExpense(exp)}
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

                      {/* 6. Vencimento */}
                      <td className="px-2 py-2 border-r border-[#EEF0F4] align-middle text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenEditExpense(exp)}
                          className="text-xs text-[#6E7480] tabular-nums hover:text-[#111318] hover:underline cursor-pointer"
                        >
                          {exp.dueDay
                            ? `Dia ${String(exp.dueDay).padStart(2, '0')}`
                            : '—'}
                        </button>
                      </td>

                      {/* 7. Pago */}
                      <td className="px-2 py-2 border-r border-[#EEF0F4] align-middle text-center">
                        <button
                          type="button"
                          onClick={() =>
                            void onSaveExpense({ ...exp, paid: !exp.paid })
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

                      {/* 8. Valor (Inline Editable) */}
                      <td className="p-0 align-middle whitespace-nowrap">
                        <InlineMoneyCell
                          value={exp.amount}
                          strikethrough={exp.paid}
                          onCommit={(val) =>
                            void onSaveExpense({ ...exp, amount: val })
                          }
                        />
                      </td>

                      {/* 9. Menu */}
                      <td className="px-1 py-2 align-middle text-center relative">
                        <button
                          type="button"
                          onClick={() =>
                            setMenuId(menuId === exp.id ? null : exp.id)
                          }
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center justify-center p-1 rounded-lg bg-[#F2F3F6] hover:bg-[#E5E8EE] text-[#525866] transition cursor-pointer"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>

                        {menuId === exp.id && (
                          <div className="absolute right-0 top-10 z-40 w-56 rounded-2xl bg-white border border-[#E2E5EC] shadow-2xl p-2.5 text-left text-xs space-y-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setMenuId(null);
                                onOpenEditExpense(exp);
                              }}
                              className="w-full text-left py-1.5 px-2 rounded-lg hover:bg-[#F5F6F8] text-[#111318] font-medium cursor-pointer"
                            >
                              Editar detalhes / parcelas...
                            </button>

                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteExpense(exp, false);
                                setMenuId(null);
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
                                  setMenuId(null);
                                }}
                                className="w-full flex items-center gap-1.5 py-1.5 px-2 rounded-lg text-rose-700 hover:bg-[#FFF0F2] font-medium cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Excluir desta e futuras
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}

              {/* Quick Add Row */}
              <tr
                onClick={() =>
                  onOpenNewExpense(
                    sourceFilter !== 'all' ? sourceFilter : undefined
                  )
                }
                className="border-b border-[#EEF0F4] hover:bg-[#F8F9FB] cursor-pointer transition-colors"
              >
                <td
                  colSpan={9}
                  className="py-2.5 px-2.5 text-[13px] font-medium text-[#7A818E] hover:text-[#EF1D3B]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" />
                    Cadastrar nova conta
                  </span>
                </td>
              </tr>
            </tbody>

            <tfoot>
              <tr className="text-[13.5px] tabular-nums">
                <td
                  colSpan={7}
                  className="pt-3.5 pb-1 px-2 text-right whitespace-nowrap"
                >
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#8C93A0]">
                    Total listado
                  </span>
                </td>
                <td className="pt-3.5 pb-1 px-2.5 text-right font-extrabold text-[#111318] whitespace-nowrap">
                  {formatBRL(totalFiltered)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

