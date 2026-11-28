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
      {/* Dark Summary Banner + CTA */}
      <div className="rounded-3xl bg-[#0B0B0E] text-white p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-10 -top-12 w-64 h-48 rounded-full opacity-75 blur-2xl"
          style={{
            background: 'radial-gradient(circle, #EF1D3B 0%, transparent 70%)',
          }}
        />
        <div className="relative z-10 space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-white/65">
            Patrimônio nas Caixinhas
          </span>
          <div className="text-3xl sm:text-4xl font-extrabold tabular-nums">
            {formatBRL(totalSaved)}
          </div>
          <p className="text-xs text-white/70 tabular-nums">
            {totalTarget > 0 ? `Meta total somada: ${formatBRL(totalTarget)} • ` : ''}
            Sobra livre em {formatMonthLabel(monthKey)}:{' '}
            <strong className="text-white">{formatBRL(monthlyRealSurplus)}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => openEdit('new')}
          className="relative z-10 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#EF1D3B] hover:bg-[#D91632] text-white text-xs font-semibold shadow-md shadow-[#EF1D3B]/30 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nova Caixinha
        </button>
      </div>

      {/* Vault Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {vaults.map((vault) => {
          const pct =
            vault.targetAmount > 0
              ? Math.min(100, Math.round((vault.currentBalance / vault.targetAmount) * 100))
              : 0;

          return (
            <div
              key={vault.id}
              className="rounded-3xl bg-white border border-[#EAECEF] p-5 flex flex-col justify-between space-y-5 shadow-xs hover:shadow-md transition"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-10 h-10 rounded-2xl bg-[#F4F5F8] flex items-center justify-center text-xl shrink-0">
                      {vault.icon}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-[#111318] truncate">
                        {vault.name}
                      </h3>
                      {vault.notes && (
                        <p className="text-xs text-[#7A818E] truncate">{vault.notes}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(vault)}
                      className="p-1.5 rounded-lg hover:bg-[#F2F3F6] text-[#8C93A0] hover:text-[#111318] cursor-pointer"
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
                      className="p-1.5 rounded-lg hover:bg-[#FFF0F2] text-[#8C93A0] hover:text-[#EF1D3B] cursor-pointer"
                      title="Excluir"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="pt-1 tabular-nums">
                  <div className="text-2xl font-extrabold text-[#111318]">
                    {formatBRL(vault.currentBalance)}
                  </div>
                  {vault.targetAmount > 0 && (
                    <div className="flex items-center justify-between text-xs text-[#7A818E] mt-1">
                      <span>Meta: {formatBRL(vault.targetAmount)}</span>
                      <span className="font-bold text-[#111318]">{pct}%</span>
                    </div>
                  )}
                </div>

                {vault.targetAmount > 0 && (
                  <div className="w-full h-2 rounded-full bg-[#F1F3F6] overflow-hidden">
                    <div
                      className="h-full bg-[#EF1D3B] rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-3 border-t border-[#EEF0F4]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTxModalVault({ vault, mode: 'deposit' });
                      setTxAmountStr('');
                      setTxNote('');
                      setTxSourceId(realSalarySources[0]?.id || '');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#111318] hover:bg-[#222630] text-xs font-semibold text-white cursor-pointer"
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
                    className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-[#F2F3F6] hover:bg-[#E5E8EE] text-xs font-semibold text-[#3A3F4B] cursor-pointer"
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    Resgatar
                  </button>
                </div>

                {vault.history.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10.5px] font-bold text-[#98A0AE] uppercase tracking-wider block">
                      Últimas movimentações
                    </span>
                    {vault.history.slice(0, 2).map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between text-xs text-[#6E7480] tabular-nums"
                      >
                        <span className="truncate">{h.note}</span>
                        <span
                          className={
                            h.amount >= 0
                              ? 'text-emerald-600 font-semibold shrink-0'
                              : 'text-[#EF1D3B] font-semibold shrink-0'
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
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmTransaction}
            className="w-full max-w-md rounded-3xl bg-white border border-[#E5E8EE] shadow-2xl p-6 space-y-4 text-[#111318]"
          >
            <div className="flex items-center justify-between border-b border-[#EEF0F4] pb-3">
              <h3 className="text-base font-extrabold text-[#111318]">
                {txModalVault.mode === 'deposit' ? 'Guardar em' : 'Resgatar de'}{' '}
                {txModalVault.vault.icon} {txModalVault.vault.name}
              </h3>
              <button
                type="button"
                onClick={() => setTxModalVault(null)}
                className="text-[#8C93A0] hover:text-[#111318] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Valor (R$)
                </label>
                <input
                  autoFocus
                  required
                  type="text"
                  inputMode="decimal"
                  value={txAmountStr}
                  onChange={(e) => setTxAmountStr(e.target.value)}
                  placeholder="Ex: 500,00"
                  className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm font-semibold text-[#111318] outline-none focus:border-[#EF1D3B] tabular-nums"
                />
              </div>

              {txModalVault.mode === 'deposit' && (
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Lançar saída na tabela de qual salário em {formatMonthLabel(monthKey)}?
                  </label>
                  <select
                    value={txSourceId}
                    onChange={(e) => setTxSourceId(e.target.value)}
                    className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-2.5 py-2 text-xs font-medium text-[#111318]"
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
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  placeholder="Ex: Sobra Safenota / Hora extra HSC"
                  className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-xs text-[#111318]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF0F4]">
              <button
                type="button"
                onClick={() => setTxModalVault(null)}
                className="px-4 py-2 rounded-xl bg-[#F2F3F6] text-xs font-semibold text-[#3A3F4B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#EF1D3B] hover:bg-[#D91632] text-xs font-semibold text-white cursor-pointer"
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
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveVaultForm}
            className="w-full max-w-md rounded-3xl bg-white border border-[#E5E8EE] shadow-2xl p-6 space-y-4 text-[#111318]"
          >
            <div className="flex items-center justify-between border-b border-[#EEF0F4] pb-3">
              <h3 className="text-base font-extrabold text-[#111318]">
                {editModalVault === 'new' ? 'Nova Caixinha' : 'Editar Caixinha'}
              </h3>
              <button
                type="button"
                onClick={() => setEditModalVault(null)}
                className="text-[#8C93A0] hover:text-[#111318] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Ícone
                </label>
                <div className="flex gap-1.5">
                  {EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setVIcon(em)}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center text-base cursor-pointer ${
                        vIcon === em
                          ? 'bg-[#FFF0F2] border-[#EF1D3B]'
                          : 'bg-[#F6F7F9] border-[#E5E8EE]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Nome da Caixinha
                </label>
                <input
                  autoFocus
                  required
                  type="text"
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  placeholder="Ex: Guardar Viagem, Reserva PJ..."
                  className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm text-[#111318]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Meta (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={vTargetStr}
                    onChange={(e) => setVTargetStr(e.target.value)}
                    placeholder="Ex: 5.000,00"
                    className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm font-semibold text-[#111318] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Saldo já guardado (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={vBalanceStr}
                    onChange={(e) => setVBalanceStr(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-sm font-semibold text-[#111318] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Descrição curta
                </label>
                <input
                  type="text"
                  value={vNotes}
                  onChange={(e) => setVNotes(e.target.value)}
                  placeholder="Ex: CDB Liquidez Diária"
                  className="w-full rounded-xl bg-[#F6F7F9] border border-[#E2E5EC] px-3 py-2 text-xs text-[#111318]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF0F4]">
              <button
                type="button"
                onClick={() => setEditModalVault(null)}
                className="px-4 py-2 rounded-xl bg-[#F2F3F6] text-xs font-semibold text-[#3A3F4B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#EF1D3B] hover:bg-[#D91632] text-xs font-semibold text-white cursor-pointer"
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
