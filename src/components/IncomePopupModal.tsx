import { useState } from 'react';
import { Check, Plus, Trash2, X, Zap } from 'lucide-react';
import type { ExtraEntryItem, FinanceSourceTable } from '../types/finance';
import { formatBRL, parseCurrencyInput } from '../lib/format';

interface Props {
  source: FinanceSourceTable;
  focusExtraOnOpen?: boolean;
  onClose: () => void;
  onSave: (
    patch: Partial<FinanceSourceTable> & { monthKey: string; title: string }
  ) => Promise<void>;
  onDeleteSource?: () => Promise<void>;
}

export function IncomePopupModal({
  source,
  focusExtraOnOpen,
  onClose,
  onSave,
  onDeleteSource,
}: Props) {
  const isRenner = source.kind === 'renner_card';

  const [title, setTitle] = useState(source.title);
  const [baseAmountStr, setBaseAmountStr] = useState(
    source.baseAmount > 0 ? String(source.baseAmount).replace('.', ',') : ''
  );
  const [defaultDay, setDefaultDay] = useState(String(source.defaultDay));
  const [received, setReceived] = useState(source.received);
  const [entries, setEntries] = useState<ExtraEntryItem[]>(source.entries || []);

  const [baseLimit, setBaseLimit] = useState(
    String(source.cardConfig?.baseLimit ?? 2400)
  );
  const [extraLimit, setExtraLimit] = useState(
    String(source.cardConfig?.extraLimit ?? 400)
  );
  const [invoiceAmount, setInvoiceAmount] = useState(
    String(source.cardConfig?.invoiceAmount ?? 2800)
  );
  const [netAvailable, setNetAvailable] = useState(
    String(source.cardConfig?.netAvailable ?? 2230)
  );

  const [calcMode, setCalcMode] = useState<'direct' | 'hours'>('direct');
  const [newLabel, setNewLabel] = useState(
    source.kind === 'pj' ? 'Hora Extra' : ''
  );
  const [newAmountStr, setNewAmountStr] = useState('');
  const [newHours, setNewHours] = useState('');
  const [newRate, setNewRate] = useState('50');
  const [newRecurring, setNewRecurring] = useState(false);

  const addEntryItem = () => {
    const computedAmount =
      calcMode === 'hours'
        ? Math.round(
            Number(newHours || 0) * parseCurrencyInput(newRate) * 100
          ) / 100
        : parseCurrencyInput(newAmountStr);

    if (computedAmount <= 0) return;

    const labelText =
      newLabel.trim() ||
      (source.kind === 'pj' ? 'Hora Extra' : 'Entrada Extra');

    const item: ExtraEntryItem = {
      id: crypto.randomUUID(),
      label:
        calcMode === 'hours' && Number(newHours) > 0
          ? `${labelText} (${newHours}h)`
          : labelText,
      amount: computedAmount,
      hours: calcMode === 'hours' ? Number(newHours) : undefined,
      hourlyRate: calcMode === 'hours' ? parseCurrencyInput(newRate) : undefined,
      day: Number(defaultDay || 10),
      isRecurring: newRecurring,
    };

    setEntries((prev) => [...prev, item]);
    setNewLabel(source.kind === 'pj' ? 'Hora Extra' : '');
    setNewAmountStr('');
    setNewHours('');
    setNewRecurring(false);
  };

  const removeEntryItem = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const baseVal = parseCurrencyInput(baseAmountStr);
  const extrasSum = entries.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const previewTotal = isRenner ? Number(netAvailable || 0) : baseVal + extrasSum;

  const handleSave = async () => {
    const finalEntries = [...entries];
    const pendingExtraAmt =
      calcMode === 'hours'
        ? Math.round(
            Number(newHours || 0) * parseCurrencyInput(newRate) * 100
          ) / 100
        : parseCurrencyInput(newAmountStr);

    if (pendingExtraAmt > 0) {
      const lbl =
        newLabel.trim() ||
        (source.kind === 'pj' ? 'Hora Extra' : 'Entrada Extra');
      finalEntries.push({
        id: crypto.randomUUID(),
        label:
          calcMode === 'hours' && Number(newHours) > 0
            ? `${lbl} (${newHours}h)`
            : lbl,
        amount: pendingExtraAmt,
        day: Number(defaultDay || 10),
        isRecurring: newRecurring,
      });
    }

    await onSave({
      ...source,
      title: title.trim() || source.title,
      baseAmount: isRenner ? Number(netAvailable || 0) : baseVal,
      defaultDay: Math.min(31, Math.max(1, Number(defaultDay || 10))),
      received,
      entries: finalEntries,
      cardConfig: isRenner
        ? {
            baseLimit: Number(baseLimit || 0),
            extraLimit: Number(extraLimit || 0),
            invoiceAmount: Number(invoiceAmount || 0),
            netAvailable: Number(netAvailable || 0),
          }
        : undefined,
    });
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl bg-white border border-[#E5E8EE] shadow-2xl p-6 space-y-5 text-[#111318] max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-[#EEF0F4] pb-3.5">
          <div>
            <h3 className="text-base font-extrabold text-[#111318]">
              {isRenner
                ? 'Configurar Limite Cartão Renner'
                : `Recebimento & Extras — ${source.title}`}
            </h3>
            <p className="text-xs text-[#7A818E]">
              {isRenner
                ? 'Defina quanto libera limpo no cartão após taxas para pagar outras contas.'
                : 'Edite o valor fixo ou catalogue horas extras e entradas adicionais deste mês.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-[#F2F3F6] text-[#7A818E] hover:text-[#111318] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isRenner ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Nome da Tabela
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm text-[#111318] outline-none focus:border-[#EF1D3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Salário Fixo Base (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={baseAmountStr}
                  onChange={(e) => setBaseAmountStr(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm font-semibold text-[#111318] outline-none focus:border-[#EF1D3B] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Dia que cai
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={defaultDay}
                  onChange={(e) => setDefaultDay(e.target.value)}
                  className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm text-[#111318] outline-none focus:border-[#EF1D3B]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReceived((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#3A3F4B] cursor-pointer"
            >
              <span
                className={`w-4.5 h-4.5 rounded-[5px] border flex items-center justify-center ${
                  received
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-[#C5CBD6] bg-white'
                }`}
              >
                {received && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              Dinheiro deste mês já caiu na conta
            </button>

            {/* Overtime / Freela Catalog */}
            <div className="rounded-2xl bg-[#F8F9FB] border border-[#EAECEF] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#111318] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#EF1D3B]" />
                  {source.kind === 'freelas'
                    ? 'Itens de Freela neste mês'
                    : 'Catálogo de Horas Extras / Adicionais'}
                </span>

                <div className="flex items-center gap-1 text-[11px] bg-white p-0.5 rounded-lg border border-[#E2E5EC]">
                  <button
                    type="button"
                    onClick={() => setCalcMode('direct')}
                    className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                      calcMode === 'direct'
                        ? 'bg-[#111318] text-white'
                        : 'text-[#6E7480]'
                    }`}
                  >
                    Valor R$
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalcMode('hours')}
                    className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                      calcMode === 'hours'
                        ? 'bg-[#111318] text-white'
                        : 'text-[#6E7480]'
                    }`}
                  >
                    Horas × R$/h
                  </button>
                </div>
              </div>

              {entries.length > 0 && (
                <div className="space-y-1.5">
                  {entries.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl bg-white border border-[#EAECEF] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-[#111318] truncate">
                          {item.label}
                        </span>
                        {item.isRecurring && (
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#F2F3F6] text-[#6E7480] font-medium">
                            Fixo mensal
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold text-emerald-600 tabular-nums">
                          +{formatBRL(item.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeEntryItem(item.id)}
                          className="text-[#98A0AE] hover:text-[#EF1D3B] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-[#EAECEF]">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    autoFocus={Boolean(focusExtraOnOpen)}
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder={
                      source.kind === 'freelas'
                        ? 'Nome do freela (ex: Projeto X)'
                        : 'Descrição (ex: HE Sábado / Deploy)'
                    }
                    className="sm:col-span-6 rounded-xl bg-white border border-[#E2E5EC] px-3 py-2 text-xs text-[#111318] outline-none focus:border-[#EF1D3B]"
                  />

                  {calcMode === 'direct' ? (
                    <input
                      type="text"
                      inputMode="decimal"
                      value={newAmountStr}
                      onChange={(e) => setNewAmountStr(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addEntryItem();
                        }
                      }}
                      placeholder="Valor R$ (ex: 450)"
                      className="sm:col-span-4 rounded-xl bg-white border border-[#E2E5EC] px-3 py-2 text-xs text-[#111318] outline-none focus:border-[#EF1D3B] tabular-nums"
                    />
                  ) : (
                    <>
                      <input
                        type="number"
                        step="0.5"
                        value={newHours}
                        onChange={(e) => setNewHours(e.target.value)}
                        placeholder="Horas"
                        className="sm:col-span-2 rounded-xl bg-white border border-[#E2E5EC] px-2 py-2 text-xs text-[#111318] outline-none focus:border-[#EF1D3B]"
                      />
                      <input
                        type="text"
                        value={newRate}
                        onChange={(e) => setNewRate(e.target.value)}
                        placeholder="R$/h"
                        className="sm:col-span-2 rounded-xl bg-white border border-[#E2E5EC] px-2 py-2 text-xs text-[#111318] outline-none focus:border-[#EF1D3B]"
                      />
                    </>
                  )}

                  <button
                    type="button"
                    onClick={addEntryItem}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#111318] hover:bg-[#222630] text-xs font-semibold text-white py-2 px-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Incluir
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#6E7480] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newRecurring}
                    onChange={(e) => setNewRecurring(e.target.checked)}
                    className="rounded border-[#C5CBD6]"
                  />
                  Repetir todo mês (deixe desmarcado para hora extra ou freela pontual)
                </label>
              </div>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Limite Oficial (R$)
              </label>
              <input
                type="number"
                value={baseLimit}
                onChange={(e) => setBaseLimit(e.target.value)}
                className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm text-[#111318]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Chorinho Extra (R$)
              </label>
              <input
                type="number"
                value={extraLimit}
                onChange={(e) => setExtraLimit(e.target.value)}
                className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm text-[#111318]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Valor da Fatura (R$)
              </label>
              <input
                type="number"
                value={invoiceAmount}
                onChange={(e) => setInvoiceAmount(e.target.value)}
                className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm text-[#111318]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-emerald-700 mb-1">
                Líquido Disponível p/ Contas (R$)
              </label>
              <input
                type="number"
                value={netAvailable}
                onChange={(e) => setNetAvailable(e.target.value)}
                className="w-full rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-sm text-emerald-800 font-bold"
              />
            </div>
            <div className="col-span-2 text-xs text-[#6E7480] pt-1">
              Juros/taxas do giro:{' '}
              <strong className="text-[#EF1D3B]">
                {formatBRL(
                  Math.max(0, Number(invoiceAmount || 0) - Number(netAvailable || 0))
                )}
              </strong>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-[#EEF0F4]">
          <div className="text-xs text-[#6E7480]">
            Total disponível no mês:{' '}
            <strong className="text-[#111318] text-sm font-extrabold">
              {formatBRL(previewTotal)}
            </strong>
          </div>

          <div className="flex items-center gap-2">
            {onDeleteSource && !isRenner && (
              <button
                type="button"
                onClick={onDeleteSource}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-[#EF1D3B] hover:bg-[#FFF0F2] cursor-pointer"
              >
                Excluir tabela
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#F2F3F6] hover:bg-[#E5E8EE] text-xs font-semibold text-[#3A3F4B] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 rounded-xl bg-[#EF1D3B] hover:bg-[#D91632] text-xs font-semibold text-white shadow-sm shadow-[#EF1D3B]/25 cursor-pointer"
            >
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
