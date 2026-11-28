import { useState } from 'react';
import { Flame } from 'lucide-react';
import type {
  ExpenseItem,
  FinanceSourceTable,
  RennerSimulatorSettings,
} from '../types/finance';
import { getSourceTotalIncome } from '../types/finance';
import { formatBRL } from '../lib/format';

interface Props {
  sources: FinanceSourceTable[];
  expenses: ExpenseItem[];
  settings: RennerSimulatorSettings;
  onSaveSettings: (s: RennerSimulatorSettings) => Promise<void>;
  onApplyTargetToRennerSource: (newNetAvailable: number) => Promise<void>;
}

export function RennerSimulatorView({
  sources,
  expenses,
  settings,
  onSaveSettings,
  onApplyTargetToRennerSource,
}: Props) {
  const [monthlyCut, setMonthlyCut] = useState<number>(
    settings.monthlyReduction || 800
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const rennerSource = sources.find((s) => s.kind === 'renner_card');
  const cfg = rennerSource?.cardConfig || {
    baseLimit: 2400,
    extraLimit: 400,
    invoiceAmount: 2800,
    netAvailable: 2230,
  };

  const currentInvoice = cfg.invoiceAmount;
  const currentNet = cfg.netAvailable;
  const monthlyFee = Math.max(0, currentInvoice - currentNet);
  const feeRate = currentNet > 0 ? monthlyFee / currentNet : 570 / 2230;

  const realSources = sources.filter((s) => s.kind !== 'renner_card');
  const realIds = new Set(realSources.map((s) => s.id));
  const realIn = realSources.reduce((acc, s) => acc + getSourceTotalIncome(s), 0);
  const realOut = expenses
    .filter((e) => realIds.has(e.sourceId))
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const realSurplus = realIn - realOut;

  const step = Math.max(100, Math.min(currentNet || 2230, monthlyCut));
  const planRows: Array<{
    month: number;
    payDirectInPix: number;
    withdrawFromRenner: number;
    nextInvoice: number;
    feeCost: number;
    savedPerMonth: number;
  }> = [];

  let left = currentNet;
  let m = 1;
  while (left > 0 && m <= 24) {
    const cut = Math.min(left, step);
    left = Math.max(0, Math.round((left - cut) * 100) / 100);
    const fee = Math.round(left * feeRate * 100) / 100;
    const nextInv = Math.round((left + fee) * 100) / 100;
    planRows.push({
      month: m,
      payDirectInPix: cut,
      withdrawFromRenner: left,
      nextInvoice: nextInv,
      feeCost: fee,
      savedPerMonth: Math.max(0, Math.round((monthlyFee - fee) * 100) / 100),
    });
    m++;
  }

  return (
    <div className="space-y-6">
      {/* Obsidian + Crimson Hero Diagnostic Card */}
      <div className="rounded-3xl bg-[#0B0B0E] text-white p-6 sm:p-7 space-y-4 relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-12 -right-10 w-64 h-48 rounded-full opacity-80 blur-2xl"
          style={{
            background: 'radial-gradient(circle, #EF1D3B 0%, transparent 72%)',
          }}
        />
        <div className="relative z-10 space-y-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EF1D3B]/25 border border-[#EF1D3B]/40 text-xs font-semibold text-[#FF8598]">
            <Flame className="w-3.5 h-3.5" />
            Plano Anti-Juros Cartão Renner
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Fatura {formatBRL(currentInvoice)} → Líquido {formatBRL(currentNet)}{' '}
            <span className="text-[#FF6B81]">
              (-{formatBRL(monthlyFee)}/mês = -{formatBRL(monthlyFee * 12)}/ano)
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-white/75 max-w-2xl leading-relaxed">
            Sua sobra livre real nos salários neste mês é de{' '}
            <strong className="text-white">{formatBRL(realSurplus)}</strong>.
            Escolha abaixo quanto deixar de girar no cartão por mês para zerar as taxas:
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 pt-1">
          {[
            { label: 'Freelas Line + Einai (R$ 800/mês → 3 meses)', value: 800 },
            { label: 'Passo suave (R$ 450/mês → 5 meses)', value: 450 },
            {
              label: `Zerar de uma vez (${formatBRL(currentNet)})`,
              value: Math.max(100, currentNet),
            },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setMonthlyCut(preset.value);
                void onSaveSettings({ monthlyReduction: preset.value });
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                Math.abs(step - preset.value) < 1
                  ? 'bg-[#EF1D3B] border-[#EF1D3B] text-white shadow-sm shadow-[#EF1D3B]/30'
                  : 'bg-white/10 border-white/15 text-white/80 hover:bg-white/15 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Schedule Table */}
      <div className="rounded-3xl bg-white border border-[#EAECEF] p-6 shadow-xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13.5px] tabular-nums">
            <thead>
              <tr className="border-y border-[#EAECEF] bg-[#FAFBFC] text-[12px] font-semibold text-[#7A818E]">
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4]">Etapa</th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Pagar no PIX
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Usar da Renner
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Próxima Fatura
                </th>
                <th className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right">
                  Juros Pagos
                </th>
                <th className="py-2.5 px-2.5 text-right">Economia Mensal</th>
              </tr>
            </thead>
            <tbody>
              {planRows.map((r) => (
                <tr
                  key={r.month}
                  className="border-b border-[#EEF0F4] hover:bg-[#FAFBFD]"
                >
                  <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] font-bold text-[#111318]">
                    {r.month}º mês
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#111318] font-medium">
                    {formatBRL(r.payDirectInPix)}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#111318]">
                    {formatBRL(r.withdrawFromRenner)}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#111318] font-bold">
                    {formatBRL(r.nextInvoice)}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-[#EEF0F4] text-right text-[#EF1D3B] font-medium">
                    {formatBRL(r.feeCost)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right text-emerald-600 font-bold">
                    +{formatBRL(r.savedPerMonth)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {planRows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-[#6E7480]">
              {feedback ||
                `No 1º mês você usa apenas ${formatBRL(planRows[0].withdrawFromRenner)} do limite da Renner e reduz a próxima fatura para ${formatBRL(planRows[0].nextInvoice)}.`}
            </span>
            <button
              type="button"
              onClick={async () => {
                await onApplyTargetToRennerSource(planRows[0].withdrawFromRenner);
                setFeedback(
                  `✅ Meta aplicada! O limite líquido da tabela Cartão Renner foi ajustado para ${formatBRL(planRows[0].withdrawFromRenner)}.`
                );
              }}
              className="px-4 py-2 rounded-xl bg-[#EF1D3B] hover:bg-[#D91632] text-white text-xs font-semibold shadow-sm shadow-[#EF1D3B]/25 cursor-pointer"
            >
              Aplicar meta na tabela Renner
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
