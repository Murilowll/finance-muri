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

  // Renner card fields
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

  // Quick form to catalog Hora Extra / Freela Extra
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
        ? Math.round(Number(newHours || 0) * parseCurrencyInput(newRate) * 100) / 100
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
    // If user typed a value in the quick extra input and clicked Save directly without clicking "+ Incluir", include it automatically!
    let finalEntries = [...entries];
    const pendingExtraAmt =
      calcMode === 'hours'
        ? Math.round(Number(newHours || 0) * parseCurrencyInput(newRate) * 100) / 100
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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl bg-[#202020] border border-[#333] shadow-2xl p-5 space-y-5 text-[#ebebeb] max-h-[90vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2f2f2f] pb-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              {isRenner
                ? 'Configurar Limite Cartão Renner'
                : `Recebimento & Extras — ${source.title}`}
            </h3>
            <p className="text-xs text-[#9b9a97]">
              {isRenner
                ? 'Defina quanto libera limpo no cartão após taxas para pagar outras contas.'
                : 'Edite o valor fixo ou catalogue horas extras e entradas adicionais deste mês.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#2c2c2c] text-[#9b9a97] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Basic Source Settings */}
        {!isRenner ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-xs text-[#9b9a97] mb-1">Nome da Tabela</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-md bg-[#191919] border border-[#363636] px-2.5 py-1.5 text-sm text-white outline-none focus:border-[#2383e2]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#9b9a97] mb-1">
                  Salário Fixo Base (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={baseAmountStr}
                  onChange={(e) => setBaseAmountStr(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-md bg-[#191919] border border-[#363636] px-2.5 py-1.5 text-sm text-white outline-none focus:border-[#2383e2] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs text-[#9b9a97] mb-1">Dia que cai</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={defaultDay}
                  onChange={(e) => setDefaultDay(e.target.value)}
                  className="w-full rounded-md bg-[#191919] border border-[#363636] px-2.5 py-1.5 text-sm text-white outline-none focus:border-[#2383e2]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReceived((v) => !v)}
              className="inline-flex items-center gap-2 text-xs text-[#cfcfcf] cursor-pointer"
            >
              <span
                className={`w-4 h-4 rounded-[3px] border flex items-center justify-center ${
                  received
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-[#5a5a5a]'
                }`}
              >
                {received && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              Dinheiro deste mês já caiu na conta
            </button>

            {/* Catalog of Overtime / Freela Items */}
            <div className="rounded-lg bg-[#191919] border border-[#2f2f2f] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  {source.kind === 'freelas'
                    ? 'Itens de Freela neste mês'
                    : 'Catálogo de Horas Extras / Adicionais'}
                </span>

                <div className="flex items-center gap-1 text-[11px] bg-[#222] p-0.5 rounded border border-[#333]">
                  <button
                    type="button"
                    onClick={() => setCalcMode('direct')}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      calcMode === 'direct' ? 'bg-[#333] text-white' : 'text-[#888]'
                    }`}
                  >
                    Valor R$
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalcMode('hours')}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      calcMode === 'hours' ? 'bg-[#333] text-white' : 'text-[#888]'
                    }`}
                  >
                    Horas × R$/h
                  </button>
                </div>
              </div>

              {/* Existing Cataloged Items */}
              {entries.length > 0 && (
                <div className="space-y-1.5">
                  {entries.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded bg-[#222] border border-[#2e2e2e] px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-[#ebebeb] truncate">
                          {item.label}
                        </span>
                        {item.isRecurring && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2d2d2d] text-[#9b9a97]">
                            Fixo mensal
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-medium text-emerald-400 tabular-nums">
                          +{formatBRL(item.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeEntryItem(item.id)}
                          className="text-[#787774] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add New Overtime / Extra Item */}
              <div className="space-y-2 pt-1 border-t border-[#2a2a2a]">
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
                    className="sm:col-span-6 rounded bg-[#222] border border-[#363636] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#2383e2]"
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
                      className="sm:col-span-4 rounded bg-[#222] border border-[#363636] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#2383e2] tabular-nums"
                    />
                  ) : (
                    <>
                      <input
                        type="number"
                        step="0.5"
                        value={newHours}
                        onChange={(e) => setNewHours(e.target.value)}
                        placeholder="Horas"
                        className="sm:col-span-2 rounded bg-[#222] border border-[#363636] px-2 py-1.5 text-xs text-white outline-none focus:border-[#2383e2]"
                      />
                      <input
                        type="text"
                        value={newRate}
                        onChange={(e) => setNewRate(e.target.value)}
                        placeholder="R$/h"
                        className="sm:col-span-2 rounded bg-[#222] border border-[#363636] px-2 py-1.5 text-xs text-white outline-none focus:border-[#2383e2]"
                      />
                    </>
                  )}

                  <button
                    type="button"
                    onClick={addEntryItem}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded bg-[#2c2c2c] hover:bg-[#383838] text-xs font-medium text-white py-1.5 px-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Incluir
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9b9a97] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newRecurring}
                    onChange={(e) => setNewRecurring(e.target.checked)}
                    className="rounded border-[#444] bg-[#191919]"
                  />
                  Repetir todo mês (deixe desmarcado para hora extra ou freela pontual)
                </label>
              </div>
            </div>
          </>
        ) : (
          /* Renner Card Settings */
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#9b9a97] mb-1">Limite Oficial (R$)</label>
              <input
                type="number"
                value={baseLimit}
                onChange={(e) => setBaseLimit(e.target.value)}
                className="w-full rounded-md bg-[#191919] border border-[#363636] px-2.5 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9b9a97] mb-1">Chorinho Extra (R$)</label>
              <input
                type="number"
                value={extraLimit}
                onChange={(e) => setExtraLimit(e.target.value)}
                className="w-full rounded-md bg-[#191919] border border-[#363636] px-2.5 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9b9a97] mb-1">Valor da Fatura (R$)</label>
              <input
                type="number"
                value={invoiceAmount}
                onChange={(e) => setInvoiceAmount(e.target.value)}
                className="w-full rounded-md bg-[#191919] border border-[#363636] px-2.5 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-emerald-400 mb-1">
                Líquido Disponível p/ Contas (R$)
              </label>
              <input
                type="number"
                value={netAvailable}
                onChange={(e) => setNetAvailable(e.target.value)}
                className="w-full rounded-md bg-[#191919] border border-emerald-500/40 px-2.5 py-1.5 text-sm text-emerald-300 font-semibold"
              />
            </div>
            <div className="col-span-2 text-xs text-[#9b9a97] pt-1">
              Juros/taxas do giro:{' '}
              <strong className="text-rose-400">
                {formatBRL(Math.max(0, Number(invoiceAmount || 0) - Number(netAvailable || 0)))}
              </strong>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-2 border-t border-[#2f2f2f]">
          <div className="text-xs text-[#9b9a97]">
            Total disponível no mês:{' '}
            <strong className="text-white text-sm">{formatBRL(previewTotal)}</strong>
          </div>

          <div className="flex items-center gap-2">
            {onDeleteSource && !isRenner && (
              <button
                type="button"
                onClick={onDeleteSource}
                className="px-3 py-1.5 rounded text-xs text-rose-400 hover:bg-rose-950/40 cursor-pointer"
              >
                Excluir tabela
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-[#2c2c2c] hover:bg-[#363636] text-xs text-[#cfcfcf] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-xs font-medium text-white cursor-pointer"
            >
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

