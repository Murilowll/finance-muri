import { useState } from 'react';
import { CalendarRange, Check, Repeat, Sparkles, X } from 'lucide-react';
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
  shiftMonthKey,
} from '../lib/format';

interface Props {
  monthKey: string;
  sources: FinanceSourceTable[];
  defaultSourceId: string;
  editingExpense?: ExpenseItem | null;
  onClose: () => void;
  onSave: (
    payload: Partial<ExpenseItem> & {
      sourceId: string;
      monthKey: string;
      name: string;
    }
  ) => Promise<void>;
}

export function ExpensePopupModal({
  monthKey,
  sources,
  defaultSourceId,
  editingExpense,
  onClose,
  onSave,
}: Props) {
  const [sourceId, setSourceId] = useState(
    editingExpense?.sourceId || defaultSourceId
  );
  const [name, setName] = useState(editingExpense?.name || '');
  const [tag, setTag] = useState<ExpenseTag>(editingExpense?.tag || 'outros');
  const [amountStr, setAmountStr] = useState(
    editingExpense && editingExpense.amount > 0
      ? String(editingExpense.amount).replace('.', ',')
      : ''
  );
  const [dueDayStr, setDueDayStr] = useState(
    editingExpense?.dueDay ? String(editingExpense.dueDay) : '10'
  );
  const [comment, setComment] = useState(editingExpense?.comment || '');
  const [paid, setPaid] = useState(Boolean(editingExpense?.paid));

  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>(
    editingExpense?.recurrenceType || 'single'
  );
  const [installmentCurrent, setInstallmentCurrent] = useState(
    String(editingExpense?.installmentCurrent || 1)
  );
  const [installmentTotal, setInstallmentTotal] = useState(
    String(editingExpense?.installmentTotal || 6)
  );

  const curNum = Math.max(1, Number(installmentCurrent || 1));
  const totNum = Math.max(curNum, Number(installmentTotal || 2));
  const futureCount = Math.max(0, totNum - curNum);
  const lastMonthKey = shiftMonthKey(monthKey, futureCount);
  const parsedAmount = parseCurrencyInput(amountStr);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    await onSave({
      ...(editingExpense || {}),
      sourceId,
      monthKey,
      name: name.trim(),
      tag,
      comment: comment.trim(),
      amount: parsedAmount,
      dueDay: dueDayStr.trim()
        ? Math.min(31, Math.max(1, Number(dueDayStr)))
        : null,
      paid,
      recurrenceType,
      installmentCurrent: recurrenceType === 'installment' ? curNum : null,
      installmentTotal: recurrenceType === 'installment' ? totNum : null,
    });
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-3xl bg-white border border-[#E5E8EE] shadow-2xl p-6 space-y-4 text-[#111318] max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-[#EEF0F4] pb-3.5">
          <h3 className="text-base font-extrabold text-[#111318]">
            {editingExpense ? 'Editar Despesa' : 'Nova Despesa'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-[#F2F3F6] text-[#7A818E] hover:text-[#111318] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#525866] mb-1">
              Nome da conta
            </label>
            <input
              autoFocus
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Mercado Pago, PUCRS, Internet, Notebook..."
              className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm font-medium text-[#111318] outline-none focus:border-[#EF1D3B]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Valor neste mês (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="Ex: 350,00"
                className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm font-semibold text-[#111318] outline-none focus:border-[#EF1D3B] tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Dia Venc.
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={dueDayStr}
                onChange={(e) => setDueDayStr(e.target.value)}
                placeholder="10"
                className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm text-[#111318] outline-none focus:border-[#EF1D3B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#525866] mb-1.5">
              Tag / Categoria
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_EXPENSE_TAGS.map((t) => {
                const meta = EXPENSE_TAG_META[t];
                const active = tag === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTag(t)}
                    className={`px-2.5 py-1 rounded-lg border text-xs transition cursor-pointer ${
                      active
                        ? `${meta.pillClass} ring-2 ring-[#EF1D3B]/30 font-semibold`
                        : 'bg-[#F6F7F9] border-[#E5E8EE] text-[#6E7480] hover:text-[#111318]'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Comentário (opcional)
              </label>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Ex: Boleto / Cartão X"
                className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-xs text-[#111318] outline-none focus:border-[#EF1D3B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Pagar com qual entrada?
              </label>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-2.5 py-2 text-xs font-medium text-[#111318] outline-none focus:border-[#EF1D3B]"
              >
                {sources
                  .filter(
                    (s) => !(editingExpense?.isRennerInvoice && s.kind === 'renner_card')
                  )
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="block text-xs font-semibold text-[#525866]">
              Repetição / Parcelamento
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setRecurrenceType('single')}
                className={`py-2 px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  recurrenceType === 'single'
                    ? 'bg-[#FFF0F2] border-[#EF1D3B] text-[#EF1D3B]'
                    : 'bg-[#F6F7F9] border-[#E5E8EE] text-[#6E7480] hover:text-[#111318]'
                }`}
              >
                Única
              </button>

              <button
                type="button"
                onClick={() => setRecurrenceType('fixed')}
                className={`py-2 px-2 rounded-xl border text-xs font-semibold transition flex items-center justify-center gap-1 cursor-pointer ${
                  recurrenceType === 'fixed'
                    ? 'bg-[#FFF0F2] border-[#EF1D3B] text-[#EF1D3B]'
                    : 'bg-[#F6F7F9] border-[#E5E8EE] text-[#6E7480] hover:text-[#111318]'
                }`}
              >
                <Repeat className="w-3 h-3" />
                Fixa mensal
              </button>

              <button
                type="button"
                onClick={() => setRecurrenceType('installment')}
                className={`py-2 px-2 rounded-xl border text-xs font-semibold transition flex items-center justify-center gap-1 cursor-pointer ${
                  recurrenceType === 'installment'
                    ? 'bg-[#FFF0F2] border-[#EF1D3B] text-[#EF1D3B]'
                    : 'bg-[#F6F7F9] border-[#E5E8EE] text-[#6E7480] hover:text-[#111318]'
                }`}
              >
                <CalendarRange className="w-3 h-3" />
                Parcelada
              </button>
            </div>

            {recurrenceType === 'installment' && (
              <div className="rounded-2xl bg-[#F8F9FB] border border-[#EAECEF] p-3.5 space-y-2.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#525866] mb-1">
                      Parcela neste mês
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={installmentCurrent}
                      onChange={(e) => setInstallmentCurrent(e.target.value)}
                      className="w-full rounded-xl bg-white border border-[#E2E5EC] px-2.5 py-1.5 text-sm font-semibold text-[#111318]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#525866] mb-1">
                      Total de parcelas
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={installmentTotal}
                      onChange={(e) => setInstallmentTotal(e.target.value)}
                      className="w-full rounded-xl bg-white border border-[#E2E5EC] px-2.5 py-1.5 text-sm font-semibold text-[#111318]"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-[#525866] flex items-start gap-1.5 leading-relaxed">
                  <Sparkles className="w-3.5 h-3.5 text-[#EF1D3B] shrink-0 mt-0.5" />
                  <span>
                    {futureCount > 0 ? (
                      <>
                        Será lançada como <strong>{curNum}/{totNum}</strong> agora e replicada automaticamente nos próximos{' '}
                        <strong>{futureCount} meses</strong> (até <strong>{totNum}/{totNum}</strong> em{' '}
                        {formatMonthLabel(lastMonthKey)}
                        {parsedAmount > 0
                          ? ` • restante total: ${formatBRL(parsedAmount * (futureCount + 1))}`
                          : ''}
                        ).
                      </>
                    ) : (
                      <>
                        Última parcela (<strong>{curNum}/{totNum}</strong>) — encerrará neste mês!
                      </>
                    )}
                  </span>
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPaid((v) => !v)}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#3A3F4B] pt-1 cursor-pointer"
          >
            <span
              className={`w-4.5 h-4.5 rounded-[5px] border flex items-center justify-center ${
                paid
                  ? 'bg-[#EF1D3B] border-[#EF1D3B] text-white'
                  : 'border-[#C5CBD6] bg-white'
              }`}
            >
              {paid && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
            Já está paga neste mês
          </button>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF0F4]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#F2F3F6] hover:bg-[#E5E8EE] text-xs font-semibold text-[#3A3F4B] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#EF1D3B] hover:bg-[#D91632] text-xs font-semibold text-white shadow-sm shadow-[#EF1D3B]/25 cursor-pointer"
          >
            {editingExpense ? 'Salvar Alterações' : 'Cadastrar Despesa'}
          </button>
        </div>
      </form>
    </div>
  );
}
