import type { ExpenseTag } from '../types/finance';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatBRL(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return brlFormatter.format(num);
}

export function parseCurrencyInput(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[R$\s]/g, '').trim();
  if (!cleaned) return 0;
  if (cleaned.includes(',')) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const SHORT_MONTH_NAMES = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  const monthName = MONTH_NAMES[monthIdx] || monthStr;
  return `${monthName} ${yearStr}`;
}

export function formatShortMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  return `${SHORT_MONTH_NAMES[monthIdx] || monthStr}/${yearStr.slice(2)}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const d = new Date(Number(yearStr), Number(monthStr) - 1 + delta, 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export const EXPENSE_TAG_META: Record<
  ExpenseTag,
  { label: string; pillClass: string; hex: string }
> = {
  moradia: {
    label: 'Moradia',
    pillClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    hex: '#38bdf8',
  },
  cartao: {
    label: 'Cartão',
    pillClass: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    hex: '#fb7185',
  },
  contas: {
    label: 'Contas Fixas',
    pillClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    hex: '#fbbf24',
  },
  mercado: {
    label: 'Mercado',
    pillClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    hex: '#34d399',
  },
  educacao: {
    label: 'Educação',
    pillClass: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
    hex: '#a78bfa',
  },
  assinatura: {
    label: 'Assinatura',
    pillClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
    hex: '#22d3ee',
  },
  imposto_pj: {
    label: 'Imposto PJ',
    pillClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    hex: '#fb923c',
  },
  reserva: {
    label: 'Reserva',
    pillClass: 'bg-teal-500/15 text-teal-300 border-teal-500/25',
    hex: '#2dd4bf',
  },
  lazer: {
    label: 'Lazer',
    pillClass: 'bg-pink-500/15 text-pink-300 border-pink-500/25',
    hex: '#f472b6',
  },
  outros: {
    label: 'Outros',
    pillClass: 'bg-[#2c2c2c] text-[#b4b4b0] border-[#3d3d3d]',
    hex: '#94a3b8',
  },
};

export const ALL_EXPENSE_TAGS = Object.keys(EXPENSE_TAG_META) as ExpenseTag[];
