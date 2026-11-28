import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AnnualMonthSummary,
  AnnualOverviewResponse,
  ExpenseItem,
  ExpenseTag,
  ExtraEntryItem,
  FinanceSourceTable,
  MonthWorkspaceResponse,
  RecurrenceType,
  RennerSimulatorSettings,
  SavingsVault,
  VaultContribution,
} from '../src/types/finance.ts';
import { getSourceOvertimeOrExtrasTotal, getSourceTotalIncome } from '../src/types/finance.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'money_murilo.sqlite');
const JSON_BACKUP_PATH = path.join(DATA_DIR, 'backup_automatico.json');

const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS v3_sources (
    id TEXT PRIMARY KEY,
    series_key TEXT NOT NULL,
    month_key TEXT NOT NULL,
    title TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'custom',
    base_amount REAL NOT NULL DEFAULT 0,
    default_day INTEGER NOT NULL DEFAULT 5,
    received INTEGER NOT NULL DEFAULT 0,
    entries_json TEXT NOT NULL DEFAULT '[]',
    card_config_json TEXT,
    is_recurring INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_v3_sources_month ON v3_sources(month_key);
  CREATE INDEX IF NOT EXISTS idx_v3_sources_series ON v3_sources(series_key, month_key);

  CREATE TABLE IF NOT EXISTS v3_expenses (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL,
    month_key TEXT NOT NULL,
    name TEXT NOT NULL,
    comment TEXT NOT NULL DEFAULT '',
    tag TEXT NOT NULL DEFAULT 'outros',
    amount REAL NOT NULL DEFAULT 0,
    due_day INTEGER,
    paid INTEGER NOT NULL DEFAULT 0,
    recurrence_type TEXT NOT NULL DEFAULT 'single',
    installment_current INTEGER,
    installment_total INTEGER,
    series_id TEXT,
    is_renner_invoice INTEGER NOT NULL DEFAULT 0,
    split_group_id TEXT,
    vault_id TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (source_id) REFERENCES v3_sources(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_v3_expenses_month ON v3_expenses(month_key);
  CREATE INDEX IF NOT EXISTS idx_v3_expenses_source ON v3_expenses(source_id);
  CREATE INDEX IF NOT EXISTS idx_v3_expenses_series ON v3_expenses(series_id);

  CREATE TABLE IF NOT EXISTS v3_vaults (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT '🐷',
    target_amount REAL NOT NULL DEFAULT 0,
    current_balance REAL NOT NULL DEFAULT 0,
    color TEXT NOT NULL DEFAULT 'emerald',
    notes TEXT NOT NULL DEFAULT '',
    history_json TEXT NOT NULL DEFAULT '[]',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL
  );
`);

// Safe column migrations for existing v3_expenses rows
const expCols = db.prepare('PRAGMA table_info(v3_expenses)').all() as Array<{ name: string }>;
const expColNames = new Set(expCols.map((c) => c.name));
if (!expColNames.has('tag')) {
  db.exec("ALTER TABLE v3_expenses ADD COLUMN tag TEXT NOT NULL DEFAULT 'outros';");
  // Auto-tag existing Aluguel & Renner Invoice nicely!
  db.exec("UPDATE v3_expenses SET tag = 'moradia' WHERE LOWER(name) LIKE '%aluguel%';");
  db.exec("UPDATE v3_expenses SET tag = 'cartao' WHERE is_renner_invoice = 1 OR LOWER(name) LIKE '%renner%';");
}
if (!expColNames.has('vault_id')) {
  db.exec('ALTER TABLE v3_expenses ADD COLUMN vault_id TEXT;');
}

function inferDefaultTag(name: string, isRennerInvoice?: boolean): ExpenseTag {
  if (isRennerInvoice) return 'cartao';
  const low = name.toLowerCase();
  if (low.includes('aluguel') || low.includes('condom')) return 'moradia';
  if (low.includes('renner') || low.includes('cartão') || low.includes('cartao') || low.includes('fatura'))
    return 'cartao';
  if (low.includes('luz') || low.includes('energia') || low.includes('água') || low.includes('agua') || low.includes('internet') || low.includes('celular'))
    return 'contas';
  if (low.includes('mercado') || low.includes('ifood')) return 'mercado';
  if (low.includes('puc') || low.includes('faculdade') || low.includes('curso')) return 'educacao';
  if (low.includes('das') || low.includes('imposto') || low.includes('contador')) return 'imposto_pj';
  if (low.includes('guardar') || low.includes('reserva') || low.includes('caixinha')) return 'reserva';
  return 'outros';
}

function mapSource(r: Record<string, unknown>): FinanceSourceTable {
  return {
    id: String(r.id),
    seriesKey: String(r.series_key),
    monthKey: String(r.month_key),
    title: String(r.title),
    kind: (r.kind as FinanceSourceTable['kind']) || 'custom',
    baseAmount: Number(r.base_amount || 0),
    defaultDay: Number(r.default_day || 5),
    received: Boolean(r.received),
    entries: r.entries_json ? (JSON.parse(String(r.entries_json)) as ExtraEntryItem[]) : [],
    cardConfig: r.card_config_json ? JSON.parse(String(r.card_config_json)) : undefined,
    isRecurring: Boolean(r.is_recurring),
    sortOrder: Number(r.sort_order || 0),
  };
}

function mapExpense(r: Record<string, unknown>): ExpenseItem {
  return {
    id: String(r.id),
    sourceId: String(r.source_id),
    monthKey: String(r.month_key),
    name: String(r.name || ''),
    comment: String(r.comment || ''),
    tag: (r.tag as ExpenseTag) || 'outros',
    amount: Number(r.amount || 0),
    dueDay: r.due_day !== null && r.due_day !== undefined ? Number(r.due_day) : null,
    paid: Boolean(r.paid),
    recurrenceType: (r.recurrence_type as RecurrenceType) || 'single',
    installmentCurrent:
      r.installment_current !== null && r.installment_current !== undefined
        ? Number(r.installment_current)
        : null,
    installmentTotal:
      r.installment_total !== null && r.installment_total !== undefined
        ? Number(r.installment_total)
        : null,
    seriesId: r.series_id ? String(r.series_id) : null,
    isRennerInvoice: Boolean(r.is_renner_invoice),
    splitGroupId: r.split_group_id ? String(r.split_group_id) : null,
    vaultId: r.vault_id ? String(r.vault_id) : null,
    sortOrder: Number(r.sort_order || 0),
  };
}

function mapVault(r: Record<string, unknown>): SavingsVault {
  return {
    id: String(r.id),
    name: String(r.name),
    icon: String(r.icon || '🐷'),
    targetAmount: Number(r.target_amount || 0),
    currentBalance: Number(r.current_balance || 0),
    color: String(r.color || 'emerald'),
    notes: String(r.notes || ''),
    history: r.history_json ? (JSON.parse(String(r.history_json)) as VaultContribution[]) : [],
    sortOrder: Number(r.sort_order || 0),
  };
}

export function shiftMonth(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getCurrentDefaultMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function seedVaultsIfEmpty(): void {
  const row = db.prepare('SELECT COUNT(*) as total FROM v3_vaults').get() as { total: number };
  if (row.total > 0) return;

  const initializedFlag = db
    .prepare("SELECT value_json FROM settings WHERE key = 'vaults_seeded'")
    .get() as { value_json?: string } | undefined;
  if (initializedFlag) return;

  const insert = db.prepare(`
    INSERT INTO v3_vaults (id, name, icon, target_amount, current_balance, color, notes, history_json, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?)
  `);

  insert.run(
    crypto.randomUUID(),
    'Reserva de Emergência',
    '🛡️',
    15000,
    0,
    'emerald',
    'Colchão de segurança para imprevistos',
    1
  );

  insert.run(
    crypto.randomUUID(),
    'Fundo Quitar Giro Renner',
    '💳',
    2230,
    0,
    'rose',
    'Juntar R$ 2.230 para parar de pagar os R$ 570/mês de juros',
    2
  );

  insert.run(
    crypto.randomUUID(),
    'Viagem / Objetivos',
    '✈️',
    5000,
    0,
    'blue',
    'Lazer e metas pessoais',
    3
  );

  db.prepare("INSERT INTO settings (key, value_json) VALUES ('vaults_seeded', 'true')").run();
}

export function ensureMonthInitialized(monthKey: string): void {
  seedVaultsIfEmpty();

  const countRow = db
    .prepare('SELECT COUNT(*) as total FROM v3_sources WHERE month_key = ?')
    .get(monthKey) as { total: number };

  if (countRow.total > 0) return;

  const prevRow = db
    .prepare(
      'SELECT DISTINCT month_key FROM v3_sources WHERE month_key < ? ORDER BY month_key DESC LIMIT 1'
    )
    .get(monthKey) as { month_key?: string } | undefined;

  const fallbackRow = !prevRow?.month_key
    ? (db
        .prepare('SELECT DISTINCT month_key FROM v3_sources ORDER BY month_key ASC LIMIT 1')
        .get() as { month_key?: string } | undefined)
    : undefined;

  const templateMonth = prevRow?.month_key || fallbackRow?.month_key;
  if (templateMonth) {
    cloneRecurringFromMonth(templateMonth, monthKey, false);
    return;
  }

  const hscId = crypto.randomUUID();
  const safenotaId = crypto.randomUUID();
  const freelasId = crypto.randomUUID();
  const rennerId = crypto.randomUUID();

  const insertSource = db.prepare(`
    INSERT INTO v3_sources (
      id, series_key, month_key, title, kind, base_amount,
      default_day, received, entries_json, card_config_json, is_recurring, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertSource.run(hscId, 'hsc', monthKey, 'Salário HSC', 'pj', 4500, 10, 0, '[]', null, 1, 1);
  insertSource.run(safenotaId, 'safenota', monthKey, 'Salário Safenota', 'clt', 4900, 5, 0, '[]', null, 1, 2);

  const initialFreelas: ExtraEntryItem[] = [
    { id: crypto.randomUUID(), label: 'Freela Line', amount: 400, day: 15, isRecurring: true },
    { id: crypto.randomUUID(), label: 'Freela Einai', amount: 400, day: 20, isRecurring: true },
  ];
  insertSource.run(freelasId, 'freelas', monthKey, 'Freelas', 'freelas', 0, 15, 0, JSON.stringify(initialFreelas), null, 1, 3);

  insertSource.run(
    rennerId,
    'renner',
    monthKey,
    'Cartão Renner (Limite)',
    'renner_card',
    2230,
    10,
    0,
    '[]',
    JSON.stringify({ baseLimit: 2400, extraLimit: 400, invoiceAmount: 2800, netAvailable: 2230 }),
    1,
    4
  );

  const insertExpense = db.prepare(`
    INSERT INTO v3_expenses (
      id, source_id, month_key, name, comment, tag, amount, due_day,
      paid, recurrence_type, installment_current, installment_total,
      series_id, is_renner_invoice, split_group_id, vault_id, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);

  insertExpense.run(
    crypto.randomUUID(),
    hscId,
    monthKey,
    'Aluguel',
    'Moradia mensal',
    'moradia',
    1400,
    10,
    0,
    'fixed',
    null,
    null,
    crypto.randomUUID(),
    0,
    null,
    1
  );

  insertExpense.run(
    crypto.randomUUID(),
    hscId,
    monthKey,
    'Fatura Cartão Renner',
    'Libera R$ 2.230 líquidos (R$ 2.400 + R$ 400 chorinho - R$ 570 juros)',
    'cartao',
    2800,
    10,
    0,
    'fixed',
    null,
    null,
    crypto.randomUUID(),
    1,
    null,
    2
  );

  writeJsonBackup();
}

export function cloneRecurringFromMonth(
  fromMonthKey: string,
  toMonthKey: string,
  overwrite = false
): void {
  if (overwrite) {
    db.prepare('DELETE FROM v3_expenses WHERE month_key = ?').run(toMonthKey);
    db.prepare('DELETE FROM v3_sources WHERE month_key = ?').run(toMonthKey);
  } else {
    const existing = db
      .prepare('SELECT COUNT(*) as total FROM v3_sources WHERE month_key = ?')
      .get(toMonthKey) as { total: number };
    if (existing.total > 0) return;
  }

  const templateSources = db
    .prepare('SELECT * FROM v3_sources WHERE month_key = ? AND is_recurring = 1 ORDER BY sort_order ASC')
    .all(fromMonthKey)
    .map((r) => mapSource(r as Record<string, unknown>));

  const oldToNewSourceId = new Map<string, string>();
  const insertSource = db.prepare(`
    INSERT INTO v3_sources (
      id, series_key, month_key, title, kind, base_amount,
      default_day, received, entries_json, card_config_json, is_recurring, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const src of templateSources) {
    const newId = crypto.randomUUID();
    oldToNewSourceId.set(src.id, newId);
    const recurringEntries = (src.entries || [])
      .filter((e) => e.isRecurring)
      .map((e) => ({ ...e, id: crypto.randomUUID() }));

    insertSource.run(
      newId,
      src.seriesKey,
      toMonthKey,
      src.title,
      src.kind,
      src.baseAmount,
      src.defaultDay,
      0,
      JSON.stringify(recurringEntries),
      src.cardConfig ? JSON.stringify(src.cardConfig) : null,
      1,
      src.sortOrder
    );
  }

  const templateExpenses = db
    .prepare('SELECT * FROM v3_expenses WHERE month_key = ? ORDER BY sort_order ASC')
    .all(fromMonthKey)
    .map((r) => mapExpense(r as Record<string, unknown>));

  const insertExpense = db.prepare(`
    INSERT INTO v3_expenses (
      id, source_id, month_key, name, comment, tag, amount, due_day,
      paid, recurrence_type, installment_current, installment_total,
      series_id, is_renner_invoice, split_group_id, vault_id, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const [fromY, fromM] = fromMonthKey.split('-').map(Number);
  const [toY, toM] = toMonthKey.split('-').map(Number);
  const monthDiff = (toY - fromY) * 12 + (toM - fromM);

  for (const exp of templateExpenses) {
    const targetSourceId = oldToNewSourceId.get(exp.sourceId);
    if (!targetSourceId) continue;

    if (exp.recurrenceType === 'fixed') {
      if (exp.seriesId) {
        const dup = db
          .prepare('SELECT id FROM v3_expenses WHERE month_key = ? AND series_id = ? LIMIT 1')
          .get(toMonthKey, exp.seriesId);
        if (dup) continue;
      }
      insertExpense.run(
        crypto.randomUUID(),
        targetSourceId,
        toMonthKey,
        exp.name,
        exp.comment,
        exp.tag,
        exp.amount,
        exp.dueDay ?? null,
        0,
        'fixed',
        null,
        null,
        exp.seriesId || crypto.randomUUID(),
        exp.isRennerInvoice ? 1 : 0,
        exp.splitGroupId ?? null,
        exp.vaultId ?? null,
        exp.sortOrder
      );
    } else if (
      exp.recurrenceType === 'installment' &&
      monthDiff > 0 &&
      exp.installmentCurrent &&
      exp.installmentTotal
    ) {
      const nextInst = exp.installmentCurrent + monthDiff;
      if (nextInst >= 1 && nextInst <= exp.installmentTotal) {
        if (exp.seriesId) {
          const dup = db
            .prepare('SELECT id FROM v3_expenses WHERE month_key = ? AND series_id = ? LIMIT 1')
            .get(toMonthKey, exp.seriesId);
          if (dup) continue;
        }
        insertExpense.run(
          crypto.randomUUID(),
          targetSourceId,
          toMonthKey,
          exp.name,
          exp.comment,
          exp.tag,
          exp.amount,
          exp.dueDay ?? null,
          0,
          'installment',
          nextInst,
          exp.installmentTotal,
          exp.seriesId || crypto.randomUUID(),
          0,
          null,
          null,
          exp.sortOrder
        );
      }
    }
  }

  writeJsonBackup();
}

export function getMonthWorkspace(monthKey: string): MonthWorkspaceResponse {
  ensureMonthInitialized(monthKey);

  const sources = db
    .prepare('SELECT * FROM v3_sources WHERE month_key = ? ORDER BY sort_order ASC')
    .all(monthKey)
    .map((r) => mapSource(r as Record<string, unknown>));

  const expenses = db
    .prepare('SELECT * FROM v3_expenses WHERE month_key = ? ORDER BY sort_order ASC')
    .all(monthKey)
    .map((r) => mapExpense(r as Record<string, unknown>));

  const vaults = db
    .prepare('SELECT * FROM v3_vaults ORDER BY sort_order ASC')
    .all()
    .map((r) => mapVault(r as Record<string, unknown>));

  const monthsRows = db
    .prepare('SELECT DISTINCT month_key FROM v3_sources ORDER BY month_key ASC')
    .all() as Array<{ month_key: string }>;

  return {
    monthKey,
    availableMonths: monthsRows.map((m) => m.month_key),
    sources,
    expenses,
    vaults,
    simulatorSettings: getSimulatorSettings(),
  };
}

/**
 * Computes a complete 12-month overview for `year` (YYYY-01 .. YYYY-12).
 * Uses saved DB data for initialized months and smart non-destructive projection for unvisited months!
 */
export function getAnnualOverview(year: number): AnnualOverviewResponse {
  ensureMonthInitialized(getCurrentDefaultMonthKey());

  const allInitializedMonths = new Set(
    (
      db.prepare('SELECT DISTINCT month_key FROM v3_sources').all() as Array<{ month_key: string }>
    ).map((r) => r.month_key)
  );

  // Latest initialized month to use as projection baseline for uninitialized months
  const sortedInit = Array.from(allInitializedMonths).sort();
  const months: AnnualMonthSummary[] = [];

  for (let m = 1; m <= 12; m++) {
    const mk = `${year}-${String(m).padStart(2, '0')}`;
    if (allInitializedMonths.has(mk)) {
      const sources = db
        .prepare('SELECT * FROM v3_sources WHERE month_key = ?')
        .all(mk)
        .map((r) => mapSource(r as Record<string, unknown>));
      const expenses = db
        .prepare('SELECT * FROM v3_expenses WHERE month_key = ?')
        .all(mk)
        .map((r) => mapExpense(r as Record<string, unknown>));

      const realSources = sources.filter((s) => s.kind !== 'renner_card');
      const rennerSources = new Set(
        sources.filter((s) => s.kind === 'renner_card').map((s) => s.id)
      );
      const realIds = new Set(realSources.map((s) => s.id));

      const realIncome = realSources.reduce((acc, s) => acc + getSourceTotalIncome(s), 0);
      const extrasIncome = realSources.reduce(
        (acc, s) => acc + getSourceOvertimeOrExtrasTotal(s),
        0
      );

      const realExps = expenses.filter((e) => realIds.has(e.sourceId));
      const fixedExpenses = realExps
        .filter((e) => e.recurrenceType === 'fixed')
        .reduce((acc, e) => acc + e.amount, 0);
      const installmentExpenses = realExps
        .filter((e) => e.recurrenceType === 'installment')
        .reduce((acc, e) => acc + e.amount, 0);
      const singleExpenses = realExps
        .filter((e) => e.recurrenceType === 'single')
        .reduce((acc, e) => acc + e.amount, 0);

      const totalRealExpenses = fixedExpenses + installmentExpenses + singleExpenses;
      const rennerUsed = expenses
        .filter((e) => rennerSources.has(e.sourceId))
        .reduce((acc, e) => acc + e.amount, 0);

      months.push({
        monthKey: mk,
        isInitialized: true,
        realIncome,
        extrasIncome,
        fixedExpenses,
        installmentExpenses,
        singleExpenses,
        totalRealExpenses,
        netSurplus: realIncome - totalRealExpenses,
        rennerUsed,
      });
    } else {
      // Non-destructive projection from closest prior initialized month (or earliest if mk is before all)
      const priorTemplate =
        [...sortedInit].reverse().find((x) => x < mk) || sortedInit[0];

      if (!priorTemplate) {
        months.push({
          monthKey: mk,
          isInitialized: false,
          realIncome: 0,
          extrasIncome: 0,
          fixedExpenses: 0,
          installmentExpenses: 0,
          singleExpenses: 0,
          totalRealExpenses: 0,
          netSurplus: 0,
          rennerUsed: 0,
        });
        continue;
      }

      const tplSources = db
        .prepare('SELECT * FROM v3_sources WHERE month_key = ? AND is_recurring = 1')
        .all(priorTemplate)
        .map((r) => mapSource(r as Record<string, unknown>));

      const tplExpenses = db
        .prepare('SELECT * FROM v3_expenses WHERE month_key = ?')
        .all(priorTemplate)
        .map((r) => mapExpense(r as Record<string, unknown>));

      const [tY, tM] = priorTemplate.split('-').map(Number);
      const diff = (year - tY) * 12 + (m - tM);

      const realSources = tplSources.filter((s) => s.kind !== 'renner_card');
      const rennerIds = new Set(
        tplSources.filter((s) => s.kind === 'renner_card').map((s) => s.id)
      );
      const realIds = new Set(realSources.map((s) => s.id));

      let realIncome = 0;
      let extrasIncome = 0;
      for (const s of realSources) {
        const recExtras = (s.entries || [])
          .filter((e) => e.isRecurring)
          .reduce((acc, e) => acc + e.amount, 0);
        realIncome += s.baseAmount + recExtras;
        extrasIncome += recExtras;
      }

      let fixedExpenses = 0;
      let installmentExpenses = 0;
      let rennerUsed = 0;

      for (const e of tplExpenses) {
        const isOnReal = realIds.has(e.sourceId);
        const isOnRenner = rennerIds.has(e.sourceId);

        if (e.recurrenceType === 'fixed') {
          if (isOnReal) fixedExpenses += e.amount;
          if (isOnRenner) rennerUsed += e.amount;
        } else if (
          e.recurrenceType === 'installment' &&
          diff > 0 &&
          e.installmentCurrent &&
          e.installmentTotal
        ) {
          const projectedNum = e.installmentCurrent + diff;
          if (projectedNum >= 1 && projectedNum <= e.installmentTotal) {
            if (isOnReal) installmentExpenses += e.amount;
            if (isOnRenner) rennerUsed += e.amount;
          }
        }
      }

      const totalRealExpenses = fixedExpenses + installmentExpenses;
      months.push({
        monthKey: mk,
        isInitialized: false,
        realIncome,
        extrasIncome,
        fixedExpenses,
        installmentExpenses,
        singleExpenses: 0,
        totalRealExpenses,
        netSurplus: realIncome - totalRealExpenses,
        rennerUsed,
      });
    }
  }

  return { year, months };
}

export function upsertSource(
  payload: Partial<FinanceSourceTable> & { monthKey: string; title: string }
): FinanceSourceTable {
  const id = payload.id || crypto.randomUUID();
  const existingRaw = db.prepare('SELECT * FROM v3_sources WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  const existing = existingRaw ? mapSource(existingRaw) : undefined;

  const seriesKey = payload.seriesKey || existing?.seriesKey || crypto.randomUUID();
  const kind = payload.kind ?? existing?.kind ?? 'custom';
  const cardConfig = payload.cardConfig ?? existing?.cardConfig;
  const baseAmount =
    kind === 'renner_card' && cardConfig
      ? Number(cardConfig.netAvailable)
      : Number(payload.baseAmount ?? existing?.baseAmount ?? 0);
  const entries = payload.entries ?? existing?.entries ?? [];
  const sortOrder = payload.sortOrder ?? existing?.sortOrder ?? 99;

  db.prepare(`
    INSERT INTO v3_sources (
      id, series_key, month_key, title, kind, base_amount,
      default_day, received, entries_json, card_config_json, is_recurring, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      kind = excluded.kind,
      base_amount = excluded.base_amount,
      default_day = excluded.default_day,
      received = excluded.received,
      entries_json = excluded.entries_json,
      card_config_json = excluded.card_config_json,
      is_recurring = excluded.is_recurring,
      sort_order = excluded.sort_order
  `).run(
    id,
    seriesKey,
    payload.monthKey,
    payload.title.trim(),
    kind,
    baseAmount,
    Number(payload.defaultDay ?? existing?.defaultDay ?? 10),
    (payload.received ?? existing?.received ?? false) ? 1 : 0,
    JSON.stringify(entries),
    cardConfig ? JSON.stringify(cardConfig) : null,
    (payload.isRecurring ?? existing?.isRecurring ?? true) ? 1 : 0,
    sortOrder
  );

  if (kind === 'renner_card' && cardConfig) {
    const invRows = db
      .prepare('SELECT id FROM v3_expenses WHERE month_key = ? AND is_renner_invoice = 1')
      .all(payload.monthKey) as Array<{ id: string }>;
    if (invRows.length === 1) {
      db.prepare('UPDATE v3_expenses SET amount = ? WHERE id = ?').run(
        Number(cardConfig.invoiceAmount),
        invRows[0].id
      );
    }
  }

  writeJsonBackup();
  const saved = db.prepare('SELECT * FROM v3_sources WHERE id = ?').get(id) as Record<string, unknown>;
  return mapSource(saved);
}

export function deleteSource(id: string): void {
  db.prepare('DELETE FROM v3_expenses WHERE source_id = ?').run(id);
  db.prepare('DELETE FROM v3_sources WHERE id = ?').run(id);
  writeJsonBackup();
}

export function upsertExpense(
  payload: Partial<ExpenseItem> & { sourceId: string; monthKey: string; name: string }
): ExpenseItem {
  const id = payload.id || crypto.randomUUID();
  const existingRaw = db.prepare('SELECT * FROM v3_expenses WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  const existing = existingRaw ? mapExpense(existingRaw) : undefined;

  const recurrenceType: RecurrenceType =
    payload.recurrenceType ?? existing?.recurrenceType ?? 'single';

  const instCur =
    recurrenceType === 'installment'
      ? Math.max(1, Number(payload.installmentCurrent ?? existing?.installmentCurrent ?? 1))
      : null;
  const instTot =
    recurrenceType === 'installment'
      ? Math.max(instCur || 1, Number(payload.installmentTotal ?? existing?.installmentTotal ?? 2))
      : null;

  const seriesId =
    recurrenceType === 'single'
      ? null
      : payload.seriesId || existing?.seriesId || crypto.randomUUID();

  let sortOrder = payload.sortOrder ?? existing?.sortOrder;
  if (sortOrder === undefined) {
    const maxObj = db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM v3_expenses WHERE source_id = ?')
      .get(payload.sourceId) as { m: number };
    sortOrder = maxObj.m + 1;
  }

  const isRennerInvoice = Boolean(
    payload.isRennerInvoice ??
      existing?.isRennerInvoice ??
      payload.name.trim().toLowerCase().includes('fatura cartão renner')
  );
  const tag: ExpenseTag =
    payload.tag ?? existing?.tag ?? inferDefaultTag(payload.name, isRennerInvoice);
  const amount = Number(payload.amount ?? existing?.amount ?? 0);
  const comment = payload.comment ?? existing?.comment ?? '';
  const dueDay =
    payload.dueDay !== undefined ? payload.dueDay : existing?.dueDay ?? null;

  db.prepare(`
    INSERT INTO v3_expenses (
      id, source_id, month_key, name, comment, tag, amount, due_day,
      paid, recurrence_type, installment_current, installment_total,
      series_id, is_renner_invoice, split_group_id, vault_id, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      source_id = excluded.source_id,
      name = excluded.name,
      comment = excluded.comment,
      tag = excluded.tag,
      amount = excluded.amount,
      due_day = excluded.due_day,
      paid = excluded.paid,
      recurrence_type = excluded.recurrence_type,
      installment_current = excluded.installment_current,
      installment_total = excluded.installment_total,
      series_id = excluded.series_id,
      is_renner_invoice = excluded.is_renner_invoice,
      split_group_id = excluded.split_group_id,
      vault_id = excluded.vault_id,
      sort_order = excluded.sort_order
  `).run(
    id,
    payload.sourceId,
    payload.monthKey,
    payload.name.trim(),
    comment,
    tag,
    amount,
    dueDay,
    (payload.paid ?? existing?.paid ?? false) ? 1 : 0,
    recurrenceType,
    instCur,
    instTot,
    seriesId,
    isRennerInvoice ? 1 : 0,
    payload.splitGroupId !== undefined ? payload.splitGroupId : existing?.splitGroupId ?? null,
    payload.vaultId !== undefined ? payload.vaultId : existing?.vaultId ?? null,
    sortOrder
  );

  const srcObjRaw = db.prepare('SELECT * FROM v3_sources WHERE id = ?').get(payload.sourceId) as
    | Record<string, unknown>
    | undefined;
  const srcObj = srcObjRaw ? mapSource(srcObjRaw) : undefined;

  if (srcObj && recurrenceType === 'installment' && instCur && instTot && seriesId) {
    const remainingFutureMonths = instTot - instCur;

    const allFutureInSeries = db
      .prepare('SELECT * FROM v3_expenses WHERE series_id = ? AND month_key > ?')
      .all(seriesId, payload.monthKey)
      .map((r) => mapExpense(r as Record<string, unknown>));

    const validFutureMonthKeys = new Set<string>();
    for (let offset = 1; offset <= remainingFutureMonths; offset++) {
      validFutureMonthKeys.add(shiftMonth(payload.monthKey, offset));
    }

    for (const fut of allFutureInSeries) {
      if (!validFutureMonthKeys.has(fut.monthKey) && !fut.paid) {
        db.prepare('DELETE FROM v3_expenses WHERE id = ?').run(fut.id);
      }
    }

    for (let offset = 1; offset <= remainingFutureMonths; offset++) {
      const targetMonth = shiftMonth(payload.monthKey, offset);
      const targetInstallmentNum = instCur + offset;

      ensureMonthInitialized(targetMonth);

      let targetSource = db
        .prepare('SELECT id FROM v3_sources WHERE month_key = ? AND series_key = ? LIMIT 1')
        .get(targetMonth, srcObj.seriesKey) as { id?: string } | undefined;

      if (!targetSource?.id) {
        const createdSrc = upsertSource({
          seriesKey: srcObj.seriesKey,
          monthKey: targetMonth,
          title: srcObj.title,
          kind: srcObj.kind,
          baseAmount: srcObj.baseAmount,
          defaultDay: srcObj.defaultDay,
          entries: srcObj.entries.filter((e) => e.isRecurring),
          cardConfig: srcObj.cardConfig,
          isRecurring: srcObj.isRecurring,
          sortOrder: srcObj.sortOrder,
        });
        targetSource = { id: createdSrc.id };
      }

      const existingFuture = db
        .prepare('SELECT * FROM v3_expenses WHERE month_key = ? AND series_id = ? LIMIT 1')
        .get(targetMonth, seriesId) as Record<string, unknown> | undefined;

      if (existingFuture) {
        const mappedFut = mapExpense(existingFuture);
        if (!mappedFut.paid) {
          db.prepare(`
            UPDATE v3_expenses
            SET source_id = ?, name = ?, comment = ?, tag = ?, amount = ?, due_day = ?,
                recurrence_type = 'installment', installment_current = ?, installment_total = ?
            WHERE id = ?
          `).run(
            targetSource.id,
            payload.name.trim(),
            comment,
            tag,
            amount,
            dueDay,
            targetInstallmentNum,
            instTot,
            mappedFut.id
          );
        }
      } else {
        const maxFutureSort = db
          .prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM v3_expenses WHERE source_id = ?')
          .get(targetSource.id) as { m: number };

        db.prepare(`
          INSERT INTO v3_expenses (
            id, source_id, month_key, name, comment, tag, amount, due_day,
            paid, recurrence_type, installment_current, installment_total,
            series_id, is_renner_invoice, split_group_id, vault_id, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'installment', ?, ?, ?, 0, NULL, NULL, ?)
        `).run(
          crypto.randomUUID(),
          targetSource.id,
          targetMonth,
          payload.name.trim(),
          comment,
          tag,
          amount,
          dueDay,
          targetInstallmentNum,
          instTot,
          seriesId,
          maxFutureSort.m + 1
        );
      }
    }
  } else if (srcObj && recurrenceType === 'fixed' && seriesId) {
    const existingFutureFixed = db
      .prepare('SELECT * FROM v3_expenses WHERE series_id = ? AND month_key > ?')
      .all(seriesId, payload.monthKey)
      .map((r) => mapExpense(r as Record<string, unknown>));

    for (const fut of existingFutureFixed) {
      if (!fut.paid) {
        db.prepare(`
          UPDATE v3_expenses
          SET name = ?, comment = ?, tag = ?, amount = ?, due_day = ?
          WHERE id = ?
        `).run(payload.name.trim(), comment, tag, amount, dueDay, fut.id);
      }
    }
  }

  writeJsonBackup();
  const saved = db.prepare('SELECT * FROM v3_expenses WHERE id = ?').get(id) as Record<string, unknown>;
  return mapExpense(saved);
}

/**
 * Drag-and-drop handler: moves an expense to `targetSourceId` and sets ordered position among rows!
 */
export function reorderOrDropExpense(params: {
  expenseId: string;
  targetSourceId: string;
  beforeExpenseId?: string | null;
}): void {
  const expRaw = db.prepare('SELECT * FROM v3_expenses WHERE id = ?').get(params.expenseId) as
    | Record<string, unknown>
    | undefined;
  if (!expRaw) return;
  const exp = mapExpense(expRaw);

  const targetSrcRaw = db
    .prepare('SELECT * FROM v3_sources WHERE id = ?')
    .get(params.targetSourceId) as Record<string, unknown> | undefined;
  if (!targetSrcRaw) return;
  const targetSrc = mapSource(targetSrcRaw);

  // Prevent dropping Renner Invoice into Renner Revolving Card bucket
  if (exp.isRennerInvoice && targetSrc.kind === 'renner_card') {
    return;
  }

  db.prepare('UPDATE v3_expenses SET source_id = ? WHERE id = ?').run(
    params.targetSourceId,
    exp.id
  );

  const siblings = db
    .prepare('SELECT id FROM v3_expenses WHERE source_id = ? ORDER BY sort_order ASC')
    .all(params.targetSourceId) as Array<{ id: string }>;

  const filteredIds = siblings.map((s) => s.id).filter((id) => id !== exp.id);
  if (params.beforeExpenseId) {
    const idx = filteredIds.indexOf(params.beforeExpenseId);
    if (idx >= 0) {
      filteredIds.splice(idx, 0, exp.id);
    } else {
      filteredIds.push(exp.id);
    }
  } else {
    filteredIds.push(exp.id);
  }

  const updateOrder = db.prepare('UPDATE v3_expenses SET sort_order = ? WHERE id = ?');
  filteredIds.forEach((id, index) => {
    updateOrder.run(index + 1, id);
  });

  writeJsonBackup();
}

export function transferOrSplitExpense(params: {
  expenseId: string;
  targetSourceId: string;
  moveAmount: number;
}): void {
  const raw = db.prepare('SELECT * FROM v3_expenses WHERE id = ?').get(params.expenseId) as
    | Record<string, unknown>
    | undefined;
  if (!raw) return;
  const exp = mapExpense(raw);

  const amountToMove = Math.min(exp.amount, Math.max(0, Number(params.moveAmount)));
  const remaining = Math.max(0, Math.round((exp.amount - amountToMove) * 100) / 100);
  const isFullMove = remaining < 0.01;

  if (isFullMove) {
    reorderOrDropExpense({
      expenseId: exp.id,
      targetSourceId: params.targetSourceId,
      beforeExpenseId: null,
    });
  } else {
    const splitGroupId = exp.splitGroupId || crypto.randomUUID();
    db.prepare('UPDATE v3_expenses SET amount = ?, split_group_id = ? WHERE id = ?').run(
      remaining,
      splitGroupId,
      exp.id
    );
    upsertExpense({
      sourceId: params.targetSourceId,
      monthKey: exp.monthKey,
      name: exp.name,
      comment: exp.comment || 'Conta dividida',
      tag: exp.tag,
      amount: amountToMove,
      dueDay: exp.dueDay,
      paid: exp.paid,
      recurrenceType: exp.recurrenceType,
      installmentCurrent: exp.installmentCurrent,
      installmentTotal: exp.installmentTotal,
      isRennerInvoice: exp.isRennerInvoice,
      splitGroupId,
    });
  }

  writeJsonBackup();
}

export function deleteExpense(id: string, deleteFutureSeries = true): void {
  const raw = db.prepare('SELECT * FROM v3_expenses WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!raw) return;
  const exp = mapExpense(raw);

  db.prepare('DELETE FROM v3_expenses WHERE id = ?').run(id);

  if (deleteFutureSeries && exp.seriesId) {
    db.prepare(
      'DELETE FROM v3_expenses WHERE series_id = ? AND month_key > ? AND paid = 0'
    ).run(exp.seriesId, exp.monthKey);
  }
  writeJsonBackup();
}

/**
 * Vaults (Caixinhas / Reservas) CRUD + Contribution integrated with monthly salary tables!
 */
export function upsertVault(
  payload: Partial<SavingsVault> & { name: string }
): SavingsVault {
  const id = payload.id || crypto.randomUUID();
  const existingRaw = db.prepare('SELECT * FROM v3_vaults WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  const existing = existingRaw ? mapVault(existingRaw) : undefined;

  const sortOrder = payload.sortOrder ?? existing?.sortOrder ?? 99;
  const history = payload.history ?? existing?.history ?? [];

  db.prepare(`
    INSERT INTO v3_vaults (
      id, name, icon, target_amount, current_balance, color, notes, history_json, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      icon = excluded.icon,
      target_amount = excluded.target_amount,
      current_balance = excluded.current_balance,
      color = excluded.color,
      notes = excluded.notes,
      history_json = excluded.history_json,
      sort_order = excluded.sort_order
  `).run(
    id,
    payload.name.trim(),
    payload.icon ?? existing?.icon ?? '🐷',
    Number(payload.targetAmount ?? existing?.targetAmount ?? 0),
    Number(payload.currentBalance ?? existing?.currentBalance ?? 0),
    payload.color ?? existing?.color ?? 'emerald',
    payload.notes ?? existing?.notes ?? '',
    JSON.stringify(history),
    sortOrder
  );

  writeJsonBackup();
  const saved = db.prepare('SELECT * FROM v3_vaults WHERE id = ?').get(id) as Record<string, unknown>;
  return mapVault(saved);
}

export function recordVaultTransaction(params: {
  vaultId: string;
  monthKey: string;
  amount: number; // positive = deposit, negative = withdraw
  note?: string;
  deductFromSourceId?: string | null; // Optional: creates a "Guardar: [Vault]" row in that salary table!
}): SavingsVault {
  const raw = db.prepare('SELECT * FROM v3_vaults WHERE id = ?').get(params.vaultId) as
    | Record<string, unknown>
    | undefined;
  if (!raw) throw new Error('Caixinha não encontrada');
  const vault = mapVault(raw);

  const delta = Number(params.amount || 0);
  const newBalance = Math.max(0, Math.round((vault.currentBalance + delta) * 100) / 100);
  const entry: VaultContribution = {
    id: crypto.randomUUID(),
    monthKey: params.monthKey,
    amount: delta,
    note: params.note?.trim() || (delta >= 0 ? 'Aporte mensal' : 'Resgate'),
    createdAt: new Date().toISOString(),
  };

  const updatedHistory = [entry, ...vault.history].slice(0, 50);

  const savedVault = upsertVault({
    ...vault,
    currentBalance: newBalance,
    history: updatedHistory,
  });

  // Optionally create a matching row in the selected salary table so it reflects in the monthly Sobra!
  if (delta > 0 && params.deductFromSourceId) {
    upsertExpense({
      sourceId: params.deductFromSourceId,
      monthKey: params.monthKey,
      name: `Guardar: ${vault.name}`,
      comment: params.note?.trim() || 'Aporte para caixinha',
      tag: 'reserva',
      amount: delta,
      paid: true,
      recurrenceType: 'single',
      vaultId: vault.id,
    });
  }

  return savedVault;
}

export function deleteVault(id: string): void {
  db.prepare('DELETE FROM v3_vaults WHERE id = ?').run(id);
  writeJsonBackup();
}

export function getSimulatorSettings(): RennerSimulatorSettings {
  const row = db
    .prepare('SELECT value_json FROM settings WHERE key = ?')
    .get('renner_simulator_v3') as { value_json?: string } | undefined;
  if (!row?.value_json) return { monthlyReduction: 800 };
  return JSON.parse(row.value_json) as RennerSimulatorSettings;
}

export function saveSimulatorSettings(settings: RennerSimulatorSettings): RennerSimulatorSettings {
  db.prepare(`
    INSERT INTO settings (key, value_json)
    VALUES ('renner_simulator_v3', ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json
  `).run(JSON.stringify(settings));
  writeJsonBackup();
  return settings;
}

export function exportFullDatabase(): Record<string, unknown> {
  const sources = db
    .prepare('SELECT * FROM v3_sources ORDER BY month_key ASC, sort_order ASC')
    .all()
    .map((r) => mapSource(r as Record<string, unknown>));
  const expenses = db
    .prepare('SELECT * FROM v3_expenses ORDER BY month_key ASC, sort_order ASC')
    .all()
    .map((r) => mapExpense(r as Record<string, unknown>));
  const vaults = db
    .prepare('SELECT * FROM v3_vaults ORDER BY sort_order ASC')
    .all()
    .map((r) => mapVault(r as Record<string, unknown>));
  return {
    exportedAt: new Date().toISOString(),
    dbPath: DB_PATH,
    sources,
    expenses,
    vaults,
    simulatorSettings: getSimulatorSettings(),
  };
}

function writeJsonBackup(): void {
  try {
    fs.writeFileSync(JSON_BACKUP_PATH, JSON.stringify(exportFullDatabase(), null, 2), 'utf-8');
  } catch {
    // Non-blocking
  }
}
