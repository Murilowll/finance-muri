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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl bg-[#202020] border border-[#333] shadow-2xl p-5 space-y-4 text-[#ebebeb] max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-[#2f2f2f] pb-3">
          <h3 className="text-base font-semibold text-white">
            {editingExpense ? 'Editar Despesa' : 'Nova Despesa'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#2c2c2c] text-[#9b9a97] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          {/* Nome da Conta */}
          <div>
            <label className="block text-xs text-[#9b9a97] mb-1">Nome da conta</label>
            <input
              autoFocus
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Mercado Pago, PUCRS, Internet, Notebook..."
              className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-2 text-sm text-white outline-none focus:border-[#2383e2]"
            />
          </div>

          {/* Valor & Vencimento */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs text-[#9b9a97] mb-1">
                Valor neste mês (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="Ex: 350,00"
                className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-2 text-sm text-white outline-none focus:border-[#2383e2] tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs text-[#9b9a97] mb-1">Dia Venc.</label>
              <input
                type="number"
                min={1}
                max={31}
                value={dueDayStr}
                onChange={(e) => setDueDayStr(e.target.value)}
                placeholder="10"
                className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-2 text-sm text-white outline-none focus:border-[#2383e2]"
              />
            </div>
          </div>

          {/* Tag Colorida Estilo Notion */}
          <div>
            <label className="block text-xs text-[#9b9a97] mb-1.5">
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
                    className={`px-2 py-0.5 rounded border text-xs transition cursor-pointer ${
                      active
                        ? `${meta.pillClass} ring-1 ring-white/40 font-medium`
                        : 'bg-[#191919] border-[#303030] text-[#888] hover:text-[#cfcfcf]'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comentário & Fonte */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#9b9a97] mb-1">
                Comentário (opcional)
              </label>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Ex: Boleto / Cartão X"
                className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-1.5 text-xs text-white outline-none focus:border-[#2383e2]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#9b9a97] mb-1">
                Pagar com qual entrada?
              </label>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full rounded-md bg-[#191919] border border-[#363636] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#2383e2]"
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

          {/* Recurrence / Installment Selector */}
          <div className="space-y-2.5 pt-1">
            <label className="block text-xs text-[#9b9a97]">
              Repetição / Parcelamento
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setRecurrenceType('single')}
                className={`py-2 px-2 rounded-md border text-xs font-medium transition cursor-pointer ${
                  recurrenceType === 'single'
                    ? 'bg-[#2383e2]/20 border-[#2383e2] text-white'
                    : 'bg-[#191919] border-[#333] text-[#9b9a97] hover:text-white'
                }`}
              >
                Única (só este mês)
              </button>

              <button
                type="button"
                onClick={() => setRecurrenceType('fixed')}
                className={`py-2 px-2 rounded-md border text-xs font-medium transition flex items-center justify-center gap-1 cursor-pointer ${
                  recurrenceType === 'fixed'
                    ? 'bg-[#2383e2]/20 border-[#2383e2] text-white'
                    : 'bg-[#191919] border-[#333] text-[#9b9a97] hover:text-white'
                }`}
              >
                <Repeat className="w-3 h-3" />
                Fixa mensal
              </button>

              <button
                type="button"
                onClick={() => setRecurrenceType('installment')}
                className={`py-2 px-2 rounded-md border text-xs font-medium transition flex items-center justify-center gap-1 cursor-pointer ${
                  recurrenceType === 'installment'
                    ? 'bg-[#2383e2]/20 border-[#2383e2] text-white'
                    : 'bg-[#191919] border-[#333] text-[#9b9a97] hover:text-white'
                }`}
              >
                <CalendarRange className="w-3 h-3" />
                Parcelada
              </button>
            </div>

            {recurrenceType === 'installment' && (
              <div className="rounded-lg bg-[#191919] border border-[#2f2f2f] p-3 space-y-2.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#9b9a97] mb-1">
                      Parcela neste mês
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={installmentCurrent}
                      onChange={(e) => setInstallmentCurrent(e.target.value)}
                      className="w-full rounded bg-[#222] border border-[#363636] px-2.5 py-1.5 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#9b9a97] mb-1">
                      Total de parcelas
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={installmentTotal}
                      onChange={(e) => setInstallmentTotal(e.target.value)}
                      className="w-full rounded bg-[#222] border border-[#363636] px-2.5 py-1.5 text-sm text-white"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-[#b4b4b0] flex items-start gap-1.5 leading-relaxed">
                  <Sparkles className="w-3.5 h-3.5 text-[#2383e2] shrink-0 mt-0.5" />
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

          {/* Paid Checkbox */}
          <button
            type="button"
            onClick={() => setPaid((v) => !v)}
            className="inline-flex items-center gap-2 text-xs text-[#cfcfcf] pt-1 cursor-pointer"
          >
            <span
              className={`w-4 h-4 rounded-[3px] border flex items-center justify-center ${
                paid ? 'bg-[#2383e2] border-[#2383e2] text-white' : 'border-[#5a5a5a]'
              }`}
            >
              {paid && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
            Já está paga neste mês
          </button>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#2f2f2f]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded bg-[#2c2c2c] hover:bg-[#363636] text-xs text-[#cfcfcf] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-xs font-medium text-white cursor-pointer"
          >
            {editingExpense ? 'Salvar Alterações' : 'Cadastrar Despesa'}
          </button>
        </div>
      </form>
    </div>
  );
}
