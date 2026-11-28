import { useState } from 'react';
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
      <div className="rounded-lg bg-[#202020] border border-[#2f2f2f] p-4 space-y-2 text-sm">
        <div className="font-semibold text-white">
          💡 Giro Cartão Renner: Fatura {formatBRL(currentInvoice)} → Líquido{' '}
          {formatBRL(currentNet)} (Juros atuais:{' '}
          <span className="text-rose-400">{formatBRL(monthlyFee)}/mês</span> ={' '}
          {formatBRL(monthlyFee * 12)}/ano)
        </div>
        <p className="text-[#9b9a97] text-xs leading-relaxed">
          Sua sobra livre real nos salários neste mês é de{' '}
          <strong className="text-[#ebebeb]">{formatBRL(realSurplus)}</strong>. Escolha quanto deixar de usar do limite da Renner por mês:
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-2">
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
              className={`px-3 py-1.5 rounded text-xs font-medium border transition cursor-pointer ${
                Math.abs(step - preset.value) < 1
                  ? 'bg-[#2383e2] border-[#2383e2] text-white'
                  : 'bg-[#191919] border-[#333] text-[#b4b4b0] hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13.5px] tabular-nums">
          <thead>
            <tr className="border-y border-[#2f2f2f] text-[12.5px] text-[#9b9a97]">
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f]">Etapa</th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                Pagar no PIX
              </th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                Usar da Renner
              </th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                Próxima Fatura
              </th>
              <th className="py-2 px-2.5 font-normal border-r border-[#2f2f2f] text-right">
                Juros Pagos
              </th>
              <th className="py-2 px-2.5 font-normal text-right">Economia Mensal</th>
            </tr>
          </thead>
          <tbody>
            {planRows.map((r) => (
              <tr key={r.month} className="border-b border-[#2a2a2a] hover:bg-[#1e1e1e]">
                <td className="py-2 px-2.5 border-r border-[#2a2a2a] font-medium text-white">
                  {r.month}º mês
                </td>
                <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#ebebeb]">
                  {formatBRL(r.payDirectInPix)}
                </td>
                <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#ebebeb]">
                  {formatBRL(r.withdrawFromRenner)}
                </td>
                <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-[#ebebeb]">
                  {formatBRL(r.nextInvoice)}
                </td>
                <td className="py-2 px-2.5 border-r border-[#2a2a2a] text-right text-rose-400">
                  {formatBRL(r.feeCost)}
                </td>
                <td className="py-2 px-2.5 text-right text-emerald-400 font-medium">
                  +{formatBRL(r.savedPerMonth)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {planRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[#9b9a97]">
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
            className="px-3 py-1.5 rounded bg-[#2383e2] hover:bg-[#1d70c2] text-white text-xs font-medium cursor-pointer"
          >
            Aplicar meta na tabela Renner
          </button>
        </div>
      )}
    </div>
  );
}
