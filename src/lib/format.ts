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
    pillClass: 'bg-sky-50 text-sky-700 border-sky-200',
    hex: '#0284c7',
  },
  cartao: {
    label: 'Cartão',
    pillClass: 'bg-[#FFF0F2] text-[#D91632] border-[#FECDD3]',
    hex: '#EF1D3B',
  },
  contas: {
    label: 'Contas Fixas',
    pillClass: 'bg-amber-50 text-amber-700 border-amber-200',
    hex: '#d97706',
  },
  mercado: {
    label: 'Mercado',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    hex: '#059669',
  },
  educacao: {
    label: 'Educação',
    pillClass: 'bg-violet-50 text-violet-700 border-violet-200',
    hex: '#7c3aed',
  },
  assinatura: {
    label: 'Assinatura',
    pillClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    hex: '#0891b2',
  },
  imposto_pj: {
    label: 'Imposto PJ',
    pillClass: 'bg-orange-50 text-orange-700 border-orange-200',
    hex: '#ea580c',
  },
  reserva: {
    label: 'Reserva',
    pillClass: 'bg-teal-50 text-teal-700 border-teal-200',
    hex: '#0d9488',
  },
  lazer: {
    label: 'Lazer',
    pillClass: 'bg-pink-50 text-pink-700 border-pink-200',
    hex: '#db2777',
  },
  outros: {
    label: 'Outros',
    pillClass: 'bg-[#F2F3F6] text-[#525866] border-[#E2E5EC]',
    hex: '#64748b',
  },
};

export const ALL_EXPENSE_TAGS = Object.keys(EXPENSE_TAG_META) as ExpenseTag[];
