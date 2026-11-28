import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Edit3, Plus, Trash2, X } from 'lucide-react';
import type { FinanceSourceTable, SavingsVault } from '../types/finance';
import { formatBRL, formatMonthLabel, parseCurrencyInput } from '../lib/format';

interface Props {
  monthKey: string;
  vaults: SavingsVault[];
  sources: FinanceSourceTable[];
  monthlyRealSurplus: number;
  onSaveVault: (vault: Partial<SavingsVault> & { name: string }) => Promise<void>;
  onAddTransaction: (params: {
    vaultId: string;
    monthKey: string;
    amount: number;
    note?: string;
    deductFromSourceId?: string | null;
  }) => Promise<void>;
  onDeleteVault: (id: string) => Promise<void>;
}

const EMOJI_CHOICES = ['🛡️', '💳', '✈️', '🏠', '🚗', '💻', '📈', '🐷'];

export function VaultsView({
  monthKey,
  vaults,
  sources,
  monthlyRealSurplus,
  onSaveVault,
  onAddTransaction,
  onDeleteVault,
}: Props) {
  const [txModalVault, setTxModalVault] = useState<{
    vault: SavingsVault;
    mode: 'deposit' | 'withdraw';
  } | null>(null);
  const [txAmountStr, setTxAmountStr] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txSourceId, setTxSourceId] = useState<string>('');

  const [editModalVault, setEditModalVault] = useState<SavingsVault | 'new' | null>(null);
  const [vName, setVName] = useState('');
  const [vIcon, setVIcon] = useState('🐷');
  const [vTargetStr, setVTargetStr] = useState('');
  const [vBalanceStr, setVBalanceStr] = useState('');
  const [vNotes, setVNotes] = useState('');

  const totalSaved = vaults.reduce((acc, v) => acc + Number(v.currentBalance || 0), 0);
  const totalTarget = vaults.reduce((acc, v) => acc + Number(v.targetAmount || 0), 0);
  const realSalarySources = sources.filter((s) => s.kind !== 'renner_card');

  const openEdit = (v: SavingsVault | 'new') => {
    setEditModalVault(v);
    if (v === 'new') {
      setVName('');
      setVIcon('🐷');
      setVTargetStr('');
      setVBalanceStr('0');
      setVNotes('');
    } else {
      setVName(v.name);
      setVIcon(v.icon);
      setVTargetStr(v.targetAmount > 0 ? String(v.targetAmount).replace('.', ',') : '');
      setVBalanceStr(v.currentBalance > 0 ? String(v.currentBalance).replace('.', ',') : '0');
      setVNotes(v.notes || '');
    }
  };

  const handleSaveVaultForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim()) return;
    await onSaveVault({
      ...(editModalVault !== 'new' && editModalVault ? editModalVault : {}),
      name: vName.trim(),
      icon: vIcon,
      targetAmount: parseCurrencyInput(vTargetStr),
      currentBalance: parseCurrencyInput(vBalanceStr),
      notes: vNotes.trim(),
    });
    setEditModalVault(null);
  };

  const handleConfirmTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModalVault) return;
    const val = parseCurrencyInput(txAmountStr);
    if (val <= 0) return;

    await onAddTransaction({
      vaultId: txModalVault.vault.id,
      monthKey,
      amount: txModalVault.mode === 'deposit' ? val : -val,
      note: txNote.trim() || undefined,
      deductFromSourceId:
        txModalVault.mode === 'deposit' && txSourceId ? txSourceId : null,
    });
    setTxModalVault(null);
    setTxAmountStr('');
    setTxNote('');
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white">Caixinhas & Reservas</h2>
          <p className="text-xs text-[#9b9a97]">
            Total guardado nas caixinhas:{' '}
            <strong className="text-emerald-400">{formatBRL(totalSaved)}</strong>
            {totalTarget > 0 ? ` de ${formatBRL(totalTarget)} em metas` : ''} • Sobra livre em{' '}
            {formatMonthLabel(monthKey)}:{' '}
            <strong className="text-white">{formatBRL(monthlyRealSurplus)}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => openEdit('new')}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-white text-xs font-medium cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Nova Caixinha
        </button>
      </div>

      {/* Notion-style Gallery Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {vaults.map((vault) => {
          const pct =
            vault.targetAmount > 0
              ? Math.min(100, Math.round((vault.currentBalance / vault.targetAmount) * 100))
              : 0;

          return (
            <div
              key={vault.id}
              className="rounded-xl bg-[#202020] border border-[#2f2f2f] p-4 flex flex-col justify-between space-y-4 hover:border-[#3d3d3d] transition"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl">{vault.icon}</span>
                    <h3 className="font-semibold text-sm text-white truncate">
                      {vault.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(vault)}
                      className="p-1 rounded hover:bg-[#2c2c2c] text-[#787774] hover:text-white cursor-pointer"
                      title="Editar caixinha"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Excluir a caixinha "${vault.name}"?`)) {
                          void onDeleteVault(vault.id);
                        }
                      }}
                      className="p-1 rounded hover:bg-rose-950/40 text-[#787774] hover:text-rose-400 cursor-pointer"
                      title="Excluir"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {vault.notes && (
                  <p className="text-xs text-[#8a8a86] line-clamp-2">{vault.notes}</p>
                )}

                <div className="pt-1 tabular-nums">
                  <div className="text-xl font-bold text-white">
                    {formatBRL(vault.currentBalance)}
                  </div>
                  {vault.targetAmount > 0 && (
                    <div className="flex items-center justify-between text-[11px] text-[#9b9a97] mt-1">
                      <span>Meta: {formatBRL(vault.targetAmount)}</span>
                      <span>{pct}%</span>
                    </div>
                  )}
                </div>

                {vault.targetAmount > 0 && (
                  <div className="w-full h-1.5 rounded-full bg-[#151515] overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="space-y-2.5 pt-2 border-t border-[#2b2b2b]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTxModalVault({ vault, mode: 'deposit' });
                      setTxAmountStr('');
                      setTxNote('');
                      setTxSourceId(realSalarySources[0]?.id || '');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded bg-[#282828] hover:bg-[#333] text-xs font-medium text-emerald-400 cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxModalVault({ vault, mode: 'withdraw' });
                      setTxAmountStr('');
                      setTxNote('');
                      setTxSourceId('');
                    }}
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded bg-[#242424] hover:bg-[#2e2e2e] text-xs text-[#9b9a97] hover:text-white cursor-pointer"
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    Resgatar
                  </button>
                </div>

                {vault.history.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <span className="text-[10.5px] text-[#6e6e6e] uppercase tracking-wider block">
                      Últimas movimentações
                    </span>
                    {vault.history.slice(0, 2).map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between text-[11px] text-[#9b9a97] tabular-nums"
                      >
                        <span className="truncate">{h.note}</span>
                        <span
                          className={
                            h.amount >= 0 ? 'text-emerald-400 shrink-0' : 'text-rose-400 shrink-0'
                          }
                        >
                          {h.amount >= 0 ? '+' : ''}
                          {formatBRL(h.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Guardar / Resgatar */}
      {txModalVault && (
        <div
          onClick={() => setTxModalVault(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmTransaction}
            className="w-full max-w-md rounded-xl bg-[#202020] border border-[#333] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#2f2f2f] pb-3">
              <h3 className="text-base font-semibold text-white">
                {txModalVault.mode === 'deposit' ? 'Guardar em' : 'Resgatar de'}{' '}
                {txModalVault.vault.icon} {txModalVault.vault.name}
              </h3>
              <button
                type="button"
                onClick={() => setTxModalVault(null)}
                className="text-[#9b9a97] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#9b9a97] mb-1">Valor (R$)</label>
                <input
                  autoFocus
                  required
                  type="text"
                  inputMode="decimal"
                  value={txAmountStr}
                  onChange={(e) => setTxAmountStr(e.target.value)}
                  placeholder="Ex: 500,00"
                  className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-2 text-sm text-white outline-none focus:border-[#2383e2] tabular-nums"
                />
              </div>

              {txModalVault.mode === 'deposit' && (
                <div>
                  <label className="block text-xs text-[#9b9a97] mb-1">
                    Lançar saída na tabela de qual salário em {formatMonthLabel(monthKey)}?
                  </label>
                  <select
                    value={txSourceId}
                    onChange={(e) => setTxSourceId(e.target.value)}
                    className="w-full rounded-md bg-[#191919] border border-[#363636] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="">Não lançar na tabela do mês (apenas somar no saldo)</option>
                    {realSalarySources.map((s) => (
                      <option key={s.id} value={s.id}>
                        Descontar de: {s.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs text-[#9b9a97] mb-1">Observação (opcional)</label>
                <input
                  type="text"
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  placeholder="Ex: Sobra Safenota / Hora extra HSC"
                  className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#2f2f2f]">
              <button
                type="button"
                onClick={() => setTxModalVault(null)}
                className="px-3 py-1.5 rounded bg-[#2c2c2c] text-xs text-[#cfcfcf] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-xs font-medium text-white cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Nova / Editar Caixinha */}
      {editModalVault && (
        <div
          onClick={() => setEditModalVault(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveVaultForm}
            className="w-full max-w-md rounded-xl bg-[#202020] border border-[#333] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#2f2f2f] pb-3">
              <h3 className="text-base font-semibold text-white">
                {editModalVault === 'new' ? 'Nova Caixinha' : 'Editar Caixinha'}
              </h3>
              <button
                type="button"
                onClick={() => setEditModalVault(null)}
                className="text-[#9b9a97] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#9b9a97] mb-1">Ícone</label>
                <div className="flex gap-1.5">
                  {EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setVIcon(em)}
                      className={`w-8 h-8 rounded border flex items-center justify-center text-base cursor-pointer ${
                        vIcon === em
                          ? 'bg-[#2c2c2c] border-[#2383e2]'
                          : 'bg-[#191919] border-[#333]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#9b9a97] mb-1">Nome da Caixinha</label>
                <input
                  autoFocus
                  required
                  type="text"
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  placeholder="Ex: Guardar Viagem, Reserva PJ..."
                  className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9b9a97] mb-1">Meta (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={vTargetStr}
                    onChange={(e) => setVTargetStr(e.target.value)}
                    placeholder="Ex: 5.000,00"
                    className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-2 text-sm text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9b9a97] mb-1">Saldo já guardado (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={vBalanceStr}
                    onChange={(e) => setVBalanceStr(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-2 text-sm text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#9b9a97] mb-1">Descrição curta</label>
                <input
                  type="text"
                  value={vNotes}
                  onChange={(e) => setVNotes(e.target.value)}
                  placeholder="Ex: CDB Liquidez Diária"
                  className="w-full rounded-md bg-[#191919] border border-[#363636] px-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#2f2f2f]">
              <button
                type="button"
                onClick={() => setEditModalVault(null)}
                className="px-3 py-1.5 rounded bg-[#2c2c2c] text-xs text-[#cfcfcf] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-xs font-medium text-white cursor-pointer"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

