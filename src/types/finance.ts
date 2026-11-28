export type SourceKind = 'pj' | 'clt' | 'freelas' | 'renner_card' | 'custom';

export type ExpenseTag =
  | 'moradia'
  | 'cartao'
  | 'contas'
  | 'mercado'
  | 'educacao'
  | 'assinatura'
  | 'imposto_pj'
  | 'reserva'
  | 'lazer'
  | 'outros';

export interface CardRevolvingConfig {
  baseLimit: number;
  extraLimit: number;
  invoiceAmount: number;
  netAvailable: number;
}

export interface ExtraEntryItem {
  id: string;
  label: string;
  amount: number;
  hours?: number;
  hourlyRate?: number;
  day?: number;
  isRecurring: boolean;
}

export interface FinanceSourceTable {
  id: string;
  seriesKey: string;
  monthKey: string; // YYYY-MM
  title: string;
  kind: SourceKind;
  baseAmount: number;
  defaultDay: number;
  received: boolean;
  entries: ExtraEntryItem[];
  cardConfig?: CardRevolvingConfig;
  isRecurring: boolean;
  sortOrder: number;
}

export type RecurrenceType = 'single' | 'fixed' | 'installment';

export interface ExpenseItem {
  id: string;
  sourceId: string;
  monthKey: string;
  name: string;
  comment: string;
  tag: ExpenseTag;
  amount: number;
  dueDay: number | null;
  paid: boolean;
  recurrenceType: RecurrenceType;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  seriesId?: string | null;
  isRennerInvoice?: boolean;
  splitGroupId?: string | null;
  vaultId?: string | null;
  sortOrder: number;
}

export interface VaultContribution {
  id: string;
  monthKey: string;
  amount: number; // positivo = depósito, negativo = resgate
  note: string;
  createdAt: string;
}

export interface SavingsVault {
  id: string;
  name: string;          // Ex: "Reserva de Emergência", "Guardar Viagem", "Quitar Giro Renner"
  icon: string;          // Emoji estilo Notion: "🛡️", "✈️", "💳"
  targetAmount: number;  // Meta em R$
  currentBalance: number;// Saldo acumulado atual
  color: string;         // 'emerald' | 'blue' | 'violet' | 'amber' | 'rose'
  notes: string;
  history: VaultContribution[];
  sortOrder: number;
}

export interface AnnualMonthSummary {
  monthKey: string;      // YYYY-MM
  isInitialized: boolean;// Se o mês já foi aberto/salvo ou é projeção automática
  realIncome: number;    // Salários + Freelas reais
  extrasIncome: number;  // Horas extras + freelas do mês
  fixedExpenses: number; // Saídas fixas nos salários
  installmentExpenses: number; // Saídas parceladas nos salários
  singleExpenses: number;// Saídas únicas nos salários
  totalRealExpenses: number;
  netSurplus: number;    // Sobra real do mês
  rennerUsed: number;    // Gasto dentro do cartão Renner
}

export interface AnnualOverviewResponse {
  year: number;
  months: AnnualMonthSummary[];
}

export interface RennerSimulatorSettings {
  monthlyReduction: number;
}

export interface MonthWorkspaceResponse {
  monthKey: string;
  availableMonths: string[];
  sources: FinanceSourceTable[];
  expenses: ExpenseItem[];
  vaults: SavingsVault[];
  simulatorSettings: RennerSimulatorSettings;
}

export function getSourceTotalIncome(source: FinanceSourceTable): number {
  if (source.kind === 'renner_card' && source.cardConfig) {
    return Number(source.cardConfig.netAvailable || 0);
  }
  const extrasSum = (source.entries || []).reduce(
    (acc, item) => acc + Number(item.amount || 0),
    0
  );
  return Number(source.baseAmount || 0) + extrasSum;
}

export function getSourceOvertimeOrExtrasTotal(source: FinanceSourceTable): number {
  return (source.entries || []).reduce((acc, item) => acc + Number(item.amount || 0), 0);
}
