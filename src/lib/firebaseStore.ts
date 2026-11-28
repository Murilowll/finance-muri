import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { firestoreDb } from './firebase';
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
} from '../types/finance';
import {
  getSourceOvertimeOrExtrasTotal,
  getSourceTotalIncome,
} from '../types/finance';
import { shiftMonthKey } from './format';

const MONTHS_COL = 'financia_months';
const META_COL = 'financia_meta';
const GLOBAL_DOC_ID = 'global';

interface StoredMonthDoc {
  monthKey: string;
  sources: FinanceSourceTable[];
  expenses: ExpenseItem[];
  updatedAt: string;
}

interface StoredGlobalDoc {
  initializedMonths: string[];
  vaults: SavingsVault[];
  simulatorSettings: RennerSimulatorSettings;
  vaultsSeeded: boolean;
  updatedAt: string;
}

function makeId(): string {
  return crypto.randomUUID();
}

function inferDefaultTag(name: string, isRennerInvoice?: boolean): ExpenseTag {
  if (isRennerInvoice) return 'cartao';
  const low = name.toLowerCase();
  if (low.includes('aluguel') || low.includes('condom')) return 'moradia';
  if (
    low.includes('renner') ||
    low.includes('cartão') ||
    low.includes('cartao') ||
    low.includes('fatura')
  )
    return 'cartao';
  if (
    low.includes('luz') ||
    low.includes('energia') ||
    low.includes('água') ||
    low.includes('agua') ||
    low.includes('internet') ||
    low.includes('celular')
  )
    return 'contas';
  if (low.includes('mercado') || low.includes('ifood')) return 'mercado';
  if (low.includes('puc') || low.includes('faculdade') || low.includes('curso'))
    return 'educacao';
  if (low.includes('das') || low.includes('imposto') || low.includes('contador'))
    return 'imposto_pj';
  if (
    low.includes('guardar') ||
    low.includes('reserva') ||
    low.includes('caixinha')
  )
    return 'reserva';
  return 'outros';
}

function buildInitialVaults(): SavingsVault[] {
  return [
    {
      id: makeId(),
      name: 'Reserva de Emergência',
      icon: '🛡️',
      targetAmount: 15000,
      currentBalance: 0,
      color: 'emerald',
      notes: 'Colchão de segurança para imprevistos',
      history: [],
      sortOrder: 1,
    },
    {
      id: makeId(),
      name: 'Fundo Quitar Giro Renner',
      icon: '💳',
      targetAmount: 2230,
      currentBalance: 0,
      color: 'rose',
      notes: 'Juntar R$ 2.230 para parar de pagar os R$ 570/mês de juros',
      history: [],
      sortOrder: 2,
    },
    {
      id: makeId(),
      name: 'Viagem / Objetivos',
      icon: '✈️',
      targetAmount: 5000,
      currentBalance: 0,
      color: 'blue',
      notes: 'Lazer e metas pessoais',
      history: [],
      sortOrder: 3,
    },
  ];
}

function buildFirstMonthSeed(monthKey: string): StoredMonthDoc {
  const hscId = makeId();
  const safenotaId = makeId();
  const freelasId = makeId();
  const rennerId = makeId();

  const initialFreelas: ExtraEntryItem[] = [
    {
      id: makeId(),
      label: 'Freela Line',
      amount: 400,
      day: 15,
      isRecurring: true,
    },
    {
      id: makeId(),
      label: 'Freela Einai',
      amount: 400,
      day: 20,
      isRecurring: true,
    },
  ];

  const sources: FinanceSourceTable[] = [
    {
      id: hscId,
      seriesKey: 'hsc',
      monthKey,
      title: 'Salário HSC',
      kind: 'pj',
      baseAmount: 4500,
      defaultDay: 10,
      received: false,
      entries: [],
      isRecurring: true,
      sortOrder: 1,
    },
    {
      id: safenotaId,
      seriesKey: 'safenota',
      monthKey,
      title: 'Salário Safenota',
      kind: 'clt',
      baseAmount: 4900,
      defaultDay: 5,
      received: false,
      entries: [],
      isRecurring: true,
      sortOrder: 2,
    },
    {
      id: freelasId,
      seriesKey: 'freelas',
      monthKey,
      title: 'Freelas',
      kind: 'freelas',
      baseAmount: 0,
      defaultDay: 15,
      received: false,
      entries: initialFreelas,
      isRecurring: true,
      sortOrder: 3,
    },
    {
      id: rennerId,
      seriesKey: 'renner',
      monthKey,
      title: 'Cartão Renner (Limite)',
      kind: 'renner_card',
      baseAmount: 2230,
      defaultDay: 10,
      received: false,
      entries: [],
      cardConfig: {
        baseLimit: 2400,
        extraLimit: 400,
        invoiceAmount: 2800,
        netAvailable: 2230,
      },
      isRecurring: true,
      sortOrder: 4,
    },
  ];

  const expenses: ExpenseItem[] = [
    {
      id: makeId(),
      sourceId: hscId,
      monthKey,
      name: 'Aluguel',
      comment: 'Moradia mensal',
      tag: 'moradia',
      amount: 1400,
      dueDay: 10,
      paid: false,
      recurrenceType: 'fixed',
      seriesId: makeId(),
      isRennerInvoice: false,
      sortOrder: 1,
    },
    {
      id: makeId(),
      sourceId: hscId,
      monthKey,
      name: 'Fatura Cartão Renner',
      comment:
        'Libera R$ 2.230 líquidos (R$ 2.400 + R$ 400 chorinho - R$ 570 juros)',
      tag: 'cartao',
      amount: 2800,
      dueDay: 10,
      paid: false,
      recurrenceType: 'fixed',
      seriesId: makeId(),
      isRennerInvoice: true,
      sortOrder: 2,
    },
  ];

  return {
    monthKey,
    sources,
    expenses,
    updatedAt: new Date().toISOString(),
  };
}

function buildClonedMonthFromTemplate(
  template: StoredMonthDoc,
  toMonthKey: string
): StoredMonthDoc {
  const oldToNewSourceId = new Map<string, string>();
  const sources: FinanceSourceTable[] = template.sources
    .filter((s) => s.isRecurring)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((src) => {
      const newId = makeId();
      oldToNewSourceId.set(src.id, newId);
      return {
        ...src,
        id: newId,
        monthKey: toMonthKey,
        received: false,
        entries: (src.entries || [])
          .filter((e) => e.isRecurring)
          .map((e) => ({ ...e, id: makeId() })),
      };
    });

  const [fromY, fromM] = template.monthKey.split('-').map(Number);
  const [toY, toM] = toMonthKey.split('-').map(Number);
  const monthDiff = (toY - fromY) * 12 + (toM - fromM);

  const expenses: ExpenseItem[] = [];
  for (const exp of [...template.expenses].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const targetSourceId = oldToNewSourceId.get(exp.sourceId);
    if (!targetSourceId) continue;

    if (exp.recurrenceType === 'fixed') {
      expenses.push({
        ...exp,
        id: makeId(),
        sourceId: targetSourceId,
        monthKey: toMonthKey,
        paid: false,
        seriesId: exp.seriesId || makeId(),
      });
    } else if (
      exp.recurrenceType === 'installment' &&
      monthDiff > 0 &&
      exp.installmentCurrent &&
      exp.installmentTotal
    ) {
      const nextNum = exp.installmentCurrent + monthDiff;
      if (nextNum >= 1 && nextNum <= exp.installmentTotal) {
        expenses.push({
          ...exp,
          id: makeId(),
          sourceId: targetSourceId,
          monthKey: toMonthKey,
          paid: false,
          installmentCurrent: nextNum,
          seriesId: exp.seriesId || makeId(),
          splitGroupId: null,
        });
      }
    }
  }

  return {
    monthKey: toMonthKey,
    sources,
    expenses,
    updatedAt: new Date().toISOString(),
  };
}

async function getOrInitGlobalMeta(): Promise<StoredGlobalDoc> {
  const ref = doc(firestoreDb, META_COL, GLOBAL_DOC_ID);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const data = snap.data() as StoredGlobalDoc;
    return {
      initializedMonths: data.initializedMonths || [],
      vaults: (data.vaults || []).sort((a, b) => a.sortOrder - b.sortOrder),
      simulatorSettings: data.simulatorSettings || { monthlyReduction: 800 },
      vaultsSeeded: Boolean(data.vaultsSeeded),
      updatedAt: data.updatedAt || new Date().toISOString(),
    };
  }

  const fresh: StoredGlobalDoc = {
    initializedMonths: [],
    vaults: buildInitialVaults(),
    simulatorSettings: { monthlyReduction: 800 },
    vaultsSeeded: true,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(ref, fresh);
  return fresh;
}

async function saveGlobalMeta(meta: StoredGlobalDoc): Promise<void> {
  const ref = doc(firestoreDb, META_COL, GLOBAL_DOC_ID);
  await setDoc(ref, {
    ...meta,
    initializedMonths: Array.from(new Set(meta.initializedMonths)).sort(),
    updatedAt: new Date().toISOString(),
  });
}

async function ensureMonthDoc(
  monthKey: string,
  meta?: StoredGlobalDoc
): Promise<{ monthDoc: StoredMonthDoc; metaDoc: StoredGlobalDoc }> {
  const metaDoc = meta || (await getOrInitGlobalMeta());
  const mRef = doc(firestoreDb, MONTHS_COL, monthKey);
  const mSnap = await getDoc(mRef);

  if (mSnap.exists()) {
    const existing = mSnap.data() as StoredMonthDoc;
    if (!metaDoc.initializedMonths.includes(monthKey)) {
      metaDoc.initializedMonths.push(monthKey);
      await saveGlobalMeta(metaDoc);
    }
    return {
      monthDoc: {
        monthKey,
        sources: (existing.sources || []).sort((a, b) => a.sortOrder - b.sortOrder),
        expenses: (existing.expenses || []).sort((a, b) => a.sortOrder - b.sortOrder),
        updatedAt: existing.updatedAt,
      },
      metaDoc,
    };
  }

  // Find closest prior initialized month, or earliest initialized month
  const sortedMonths = [...metaDoc.initializedMonths].sort();
  const templateKey =
    [...sortedMonths].reverse().find((k) => k < monthKey) || sortedMonths[0];

  let createdMonth: StoredMonthDoc;
  if (templateKey) {
    const tplSnap = await getDoc(doc(firestoreDb, MONTHS_COL, templateKey));
    if (tplSnap.exists()) {
      createdMonth = buildClonedMonthFromTemplate(
        tplSnap.data() as StoredMonthDoc,
        monthKey
      );
    } else {
      createdMonth = buildFirstMonthSeed(monthKey);
    }
  } else {
    createdMonth = buildFirstMonthSeed(monthKey);
  }

  await setDoc(mRef, createdMonth);
  metaDoc.initializedMonths = Array.from(
    new Set([...metaDoc.initializedMonths, monthKey])
  ).sort();
  await saveGlobalMeta(metaDoc);

  return { monthDoc: createdMonth, metaDoc };
}

async function saveMonthDoc(monthDoc: StoredMonthDoc): Promise<void> {
  const mRef = doc(firestoreDb, MONTHS_COL, monthDoc.monthKey);
  await setDoc(mRef, {
    ...monthDoc,
    sources: [...monthDoc.sources].sort((a, b) => a.sortOrder - b.sortOrder),
    expenses: [...monthDoc.expenses].sort((a, b) => a.sortOrder - b.sortOrder),
    updatedAt: new Date().toISOString(),
  });
}

export const firebaseStore = {
  async getMonth(monthKey: string): Promise<MonthWorkspaceResponse> {
    const { monthDoc, metaDoc } = await ensureMonthDoc(monthKey);
    return {
      monthKey,
      availableMonths: metaDoc.initializedMonths,
      sources: monthDoc.sources,
      expenses: monthDoc.expenses,
      vaults: metaDoc.vaults,
      simulatorSettings: metaDoc.simulatorSettings,
    };
  },

  async cloneMonth(
    toMonthKey: string,
    fromMonthKey: string,
    overwrite = true
  ): Promise<MonthWorkspaceResponse> {
    const metaDoc = await getOrInitGlobalMeta();
    const { monthDoc: fromDoc } = await ensureMonthDoc(fromMonthKey, metaDoc);
    if (!overwrite) {
      const existingSnap = await getDoc(doc(firestoreDb, MONTHS_COL, toMonthKey));
      if (existingSnap.exists()) {
        return this.getMonth(toMonthKey);
      }
    }
    const cloned = buildClonedMonthFromTemplate(fromDoc, toMonthKey);
    await saveMonthDoc(cloned);
    if (!metaDoc.initializedMonths.includes(toMonthKey)) {
      metaDoc.initializedMonths.push(toMonthKey);
      await saveGlobalMeta(metaDoc);
    }
    return {
      monthKey: toMonthKey,
      availableMonths: metaDoc.initializedMonths,
      sources: cloned.sources,
      expenses: cloned.expenses,
      vaults: metaDoc.vaults,
      simulatorSettings: metaDoc.simulatorSettings,
    };
  },

  async saveSource(
    payload: Partial<FinanceSourceTable> & { monthKey: string; title: string }
  ): Promise<FinanceSourceTable> {
    const { monthDoc } = await ensureMonthDoc(payload.monthKey);
    const id = payload.id || makeId();
    const existing = monthDoc.sources.find((s) => s.id === id);

    const kind = payload.kind ?? existing?.kind ?? 'custom';
    const cardConfig = payload.cardConfig ?? existing?.cardConfig;
    const baseAmount =
      kind === 'renner_card' && cardConfig
        ? Number(cardConfig.netAvailable)
        : Number(payload.baseAmount ?? existing?.baseAmount ?? 0);

    const saved: FinanceSourceTable = {
      id,
      seriesKey: payload.seriesKey || existing?.seriesKey || makeId(),
      monthKey: payload.monthKey,
      title: payload.title.trim(),
      kind,
      baseAmount,
      defaultDay: Number(payload.defaultDay ?? existing?.defaultDay ?? 10),
      received: Boolean(payload.received ?? existing?.received ?? false),
      entries: payload.entries ?? existing?.entries ?? [],
      cardConfig,
      isRecurring: payload.isRecurring ?? existing?.isRecurring ?? true,
      sortOrder:
        payload.sortOrder ??
        existing?.sortOrder ??
        monthDoc.sources.length + 1,
    };

    const nextSources = existing
      ? monthDoc.sources.map((s) => (s.id === id ? saved : s))
      : [...monthDoc.sources, saved];

    let nextExpenses = monthDoc.expenses;
    if (kind === 'renner_card' && cardConfig) {
      const invCount = nextExpenses.filter((e) => e.isRennerInvoice).length;
      if (invCount === 1) {
        nextExpenses = nextExpenses.map((e) =>
          e.isRennerInvoice
            ? { ...e, amount: Number(cardConfig.invoiceAmount) }
            : e
        );
      }
    }

    await saveMonthDoc({
      ...monthDoc,
      sources: nextSources,
      expenses: nextExpenses,
    });
    return saved;
  },

  async deleteSource(monthKey: string, sourceId: string): Promise<{ ok: boolean }> {
    const { monthDoc } = await ensureMonthDoc(monthKey);
    await saveMonthDoc({
      ...monthDoc,
      sources: monthDoc.sources.filter((s) => s.id !== sourceId),
      expenses: monthDoc.expenses.filter((e) => e.sourceId !== sourceId),
    });
    return { ok: true };
  },

  async saveExpense(
    payload: Partial<ExpenseItem> & {
      sourceId: string;
      monthKey: string;
      name: string;
    }
  ): Promise<ExpenseItem> {
    const metaDoc = await getOrInitGlobalMeta();
    const { monthDoc } = await ensureMonthDoc(payload.monthKey, metaDoc);

    const id = payload.id || makeId();
    const existing = monthDoc.expenses.find((e) => e.id === id);

    const recurrenceType: RecurrenceType =
      payload.recurrenceType ?? existing?.recurrenceType ?? 'single';

    const instCur =
      recurrenceType === 'installment'
        ? Math.max(
            1,
            Number(payload.installmentCurrent ?? existing?.installmentCurrent ?? 1)
          )
        : null;
    const instTot =
      recurrenceType === 'installment'
        ? Math.max(
            instCur || 1,
            Number(payload.installmentTotal ?? existing?.installmentTotal ?? 2)
          )
        : null;

    const seriesId =
      recurrenceType === 'single'
        ? null
        : payload.seriesId || existing?.seriesId || makeId();

    const maxSort = monthDoc.expenses
      .filter((e) => e.sourceId === payload.sourceId)
      .reduce((m, e) => Math.max(m, e.sortOrder || 0), 0);

    const isRennerInvoice = Boolean(
      payload.isRennerInvoice ??
        existing?.isRennerInvoice ??
        payload.name.trim().toLowerCase().includes('fatura cartão renner')
    );

    const saved: ExpenseItem = {
      id,
      sourceId: payload.sourceId,
      monthKey: payload.monthKey,
      name: payload.name.trim(),
      comment: payload.comment ?? existing?.comment ?? '',
      tag:
        payload.tag ??
        existing?.tag ??
        inferDefaultTag(payload.name, isRennerInvoice),
      amount: Number(payload.amount ?? existing?.amount ?? 0),
      dueDay:
        payload.dueDay !== undefined ? payload.dueDay : existing?.dueDay ?? null,
      paid: Boolean(payload.paid ?? existing?.paid ?? false),
      recurrenceType,
      installmentCurrent: instCur,
      installmentTotal: instTot,
      seriesId,
      isRennerInvoice,
      splitGroupId:
        payload.splitGroupId !== undefined
          ? payload.splitGroupId
          : existing?.splitGroupId ?? null,
      vaultId:
        payload.vaultId !== undefined
          ? payload.vaultId
          : existing?.vaultId ?? null,
      sortOrder: payload.sortOrder ?? existing?.sortOrder ?? maxSort + 1,
    };

    const nextExpenses = existing
      ? monthDoc.expenses.map((e) => (e.id === id ? saved : e))
      : [...monthDoc.expenses, saved];

    await saveMonthDoc({
      ...monthDoc,
      expenses: nextExpenses,
    });

    // Automatic Replication of Future Installments / Fixed Updates across Firestore months!
    const srcObj = monthDoc.sources.find((s) => s.id === payload.sourceId);
    if (srcObj && recurrenceType === 'installment' && instCur && instTot && seriesId) {
      const remainingFuture = instTot - instCur;
      const validFutureMonths = new Set<string>();
      for (let offset = 1; offset <= remainingFuture; offset++) {
        validFutureMonths.add(shiftMonthKey(payload.monthKey, offset));
      }

      // Clean excess future installments if total was lowered
      for (const initM of metaDoc.initializedMonths) {
        if (initM > payload.monthKey && !validFutureMonths.has(initM)) {
          const snap = await getDoc(doc(firestoreDb, MONTHS_COL, initM));
          if (snap.exists()) {
            const fDoc = snap.data() as StoredMonthDoc;
            const filtered = fDoc.expenses.filter(
              (e) => !(e.seriesId === seriesId && !e.paid)
            );
            if (filtered.length !== fDoc.expenses.length) {
              await saveMonthDoc({ ...fDoc, expenses: filtered });
            }
          }
        }
      }

      // Project/update each future installment month
      for (let offset = 1; offset <= remainingFuture; offset++) {
        const targetMonth = shiftMonthKey(payload.monthKey, offset);
        const targetInstNum = instCur + offset;
        const { monthDoc: futDoc } = await ensureMonthDoc(targetMonth, metaDoc);

        let targetSource = futDoc.sources.find(
          (s) => s.seriesKey === srcObj.seriesKey
        );
        let futSources = futDoc.sources;
        if (!targetSource) {
          targetSource = {
            ...srcObj,
            id: makeId(),
            monthKey: targetMonth,
            received: false,
            entries: srcObj.entries.filter((e) => e.isRecurring),
          };
          futSources = [...futSources, targetSource];
        }

        const existingFut = futDoc.expenses.find((e) => e.seriesId === seriesId);
        let futExpenses = futDoc.expenses;

        if (existingFut) {
          if (!existingFut.paid) {
            futExpenses = futExpenses.map((e) =>
              e.id === existingFut.id
                ? {
                    ...e,
                    sourceId: targetSource!.id,
                    name: saved.name,
                    comment: saved.comment,
                    tag: saved.tag,
                    amount: saved.amount,
                    dueDay: saved.dueDay,
                    recurrenceType: 'installment',
                    installmentCurrent: targetInstNum,
                    installmentTotal: instTot,
                  }
                : e
            );
          }
        } else {
          const maxFutSort = futExpenses
            .filter((e) => e.sourceId === targetSource!.id)
            .reduce((m, e) => Math.max(m, e.sortOrder || 0), 0);

          futExpenses = [
            ...futExpenses,
            {
              id: makeId(),
              sourceId: targetSource.id,
              monthKey: targetMonth,
              name: saved.name,
              comment: saved.comment,
              tag: saved.tag,
              amount: saved.amount,
              dueDay: saved.dueDay,
              paid: false,
              recurrenceType: 'installment',
              installmentCurrent: targetInstNum,
              installmentTotal: instTot,
              seriesId,
              isRennerInvoice: false,
              sortOrder: maxFutSort + 1,
            },
          ];
        }

        await saveMonthDoc({
          ...futDoc,
          sources: futSources,
          expenses: futExpenses,
        });
      }
    } else if (srcObj && recurrenceType === 'fixed' && seriesId) {
      // Sync future initialized unpaid fixed bills in the same series
      for (const initM of metaDoc.initializedMonths) {
        if (initM > payload.monthKey) {
          const snap = await getDoc(doc(firestoreDb, MONTHS_COL, initM));
          if (snap.exists()) {
            const fDoc = snap.data() as StoredMonthDoc;
            let touched = false;
            const updatedExps = fDoc.expenses.map((e) => {
              if (e.seriesId === seriesId && !e.paid) {
                touched = true;
                return {
                  ...e,
                  name: saved.name,
                  comment: saved.comment,
                  tag: saved.tag,
                  amount: saved.amount,
                  dueDay: saved.dueDay,
                };
              }
              return e;
            });
            if (touched) {
              await saveMonthDoc({ ...fDoc, expenses: updatedExps });
            }
          }
        }
      }
    }

    return saved;
  },

  async reorderExpense(
    monthKey: string,
    expenseId: string,
    targetSourceId: string,
    beforeExpenseId?: string | null
  ): Promise<{ ok: boolean }> {
    const { monthDoc } = await ensureMonthDoc(monthKey);
    const exp = monthDoc.expenses.find((e) => e.id === expenseId);
    const targetSrc = monthDoc.sources.find((s) => s.id === targetSourceId);
    if (!exp || !targetSrc) return { ok: true };

    if (exp.isRennerInvoice && targetSrc.kind === 'renner_card') {
      return { ok: true };
    }

    const updatedExp = { ...exp, sourceId: targetSourceId };
    const otherSourceExps = monthDoc.expenses.filter(
      (e) => e.sourceId !== targetSourceId && e.id !== expenseId
    );
    const targetExps = monthDoc.expenses
      .filter((e) => e.sourceId === targetSourceId && e.id !== expenseId)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    if (beforeExpenseId) {
      const idx = targetExps.findIndex((e) => e.id === beforeExpenseId);
      if (idx >= 0) targetExps.splice(idx, 0, updatedExp);
      else targetExps.push(updatedExp);
    } else {
      targetExps.push(updatedExp);
    }

    const reindexedTarget = targetExps.map((e, i) => ({
      ...e,
      sortOrder: i + 1,
    }));

    await saveMonthDoc({
      ...monthDoc,
      expenses: [...otherSourceExps, ...reindexedTarget],
    });
    return { ok: true };
  },

  async transferExpense(
    monthKey: string,
    expenseId: string,
    targetSourceId: string,
    moveAmount: number
  ): Promise<{ ok: boolean }> {
    const { monthDoc } = await ensureMonthDoc(monthKey);
    const exp = monthDoc.expenses.find((e) => e.id === expenseId);
    if (!exp) return { ok: true };

    const amountToMove = Math.min(exp.amount, Math.max(0, Number(moveAmount)));
    const remaining = Math.max(
      0,
      Math.round((exp.amount - amountToMove) * 100) / 100
    );

    if (remaining < 0.01) {
      return this.reorderExpense(monthKey, expenseId, targetSourceId, null);
    }

    const splitGroupId = exp.splitGroupId || makeId();
    const maxTargetSort = monthDoc.expenses
      .filter((e) => e.sourceId === targetSourceId)
      .reduce((m, e) => Math.max(m, e.sortOrder || 0), 0);

    const newSlice: ExpenseItem = {
      ...exp,
      id: makeId(),
      sourceId: targetSourceId,
      amount: amountToMove,
      comment: exp.comment || 'Conta dividida',
      splitGroupId,
      sortOrder: maxTargetSort + 1,
    };

    const nextExpenses = monthDoc.expenses.map((e) =>
      e.id === exp.id ? { ...e, amount: remaining, splitGroupId } : e
    );

    await saveMonthDoc({
      ...monthDoc,
      expenses: [...nextExpenses, newSlice],
    });
    return { ok: true };
  },

  async deleteExpense(
    monthKey: string,
    expenseId: string,
    deleteFutureSeries = true
  ): Promise<{ ok: boolean }> {
    const metaDoc = await getOrInitGlobalMeta();
    const { monthDoc } = await ensureMonthDoc(monthKey, metaDoc);
    const target = monthDoc.expenses.find((e) => e.id === expenseId);
    if (!target) return { ok: true };

    await saveMonthDoc({
      ...monthDoc,
      expenses: monthDoc.expenses.filter((e) => e.id !== expenseId),
    });

    if (deleteFutureSeries && target.seriesId) {
      for (const initM of metaDoc.initializedMonths) {
        if (initM > monthKey) {
          const snap = await getDoc(doc(firestoreDb, MONTHS_COL, initM));
          if (snap.exists()) {
            const fDoc = snap.data() as StoredMonthDoc;
            const filtered = fDoc.expenses.filter(
              (e) => !(e.seriesId === target.seriesId && !e.paid)
            );
            if (filtered.length !== fDoc.expenses.length) {
              await saveMonthDoc({ ...fDoc, expenses: filtered });
            }
          }
        }
      }
    }

    return { ok: true };
  },

  async saveVault(
    payload: Partial<SavingsVault> & { name: string }
  ): Promise<SavingsVault> {
    const metaDoc = await getOrInitGlobalMeta();
    const id = payload.id || makeId();
    const existing = metaDoc.vaults.find((v) => v.id === id);

    const saved: SavingsVault = {
      id,
      name: payload.name.trim(),
      icon: payload.icon ?? existing?.icon ?? '🐷',
      targetAmount: Number(payload.targetAmount ?? existing?.targetAmount ?? 0),
      currentBalance: Number(
        payload.currentBalance ?? existing?.currentBalance ?? 0
      ),
      color: payload.color ?? existing?.color ?? 'emerald',
      notes: payload.notes ?? existing?.notes ?? '',
      history: payload.history ?? existing?.history ?? [],
      sortOrder:
        payload.sortOrder ?? existing?.sortOrder ?? metaDoc.vaults.length + 1,
    };

    metaDoc.vaults = existing
      ? metaDoc.vaults.map((v) => (v.id === id ? saved : v))
      : [...metaDoc.vaults, saved];

    await saveGlobalMeta(metaDoc);
    return saved;
  },

  async addVaultTransaction(params: {
    vaultId: string;
    monthKey: string;
    amount: number;
    note?: string;
    deductFromSourceId?: string | null;
  }): Promise<SavingsVault> {
    const metaDoc = await getOrInitGlobalMeta();
    const vault = metaDoc.vaults.find((v) => v.id === params.vaultId);
    if (!vault) throw new Error('Caixinha não encontrada');

    const delta = Number(params.amount || 0);
    const newBalance = Math.max(
      0,
      Math.round((vault.currentBalance + delta) * 100) / 100
    );
    const tx: VaultContribution = {
      id: makeId(),
      monthKey: params.monthKey,
      amount: delta,
      note: params.note?.trim() || (delta >= 0 ? 'Aporte mensal' : 'Resgate'),
      createdAt: new Date().toISOString(),
    };

    const updatedVault: SavingsVault = {
      ...vault,
      currentBalance: newBalance,
      history: [tx, ...(vault.history || [])].slice(0, 50),
    };

    metaDoc.vaults = metaDoc.vaults.map((v) =>
      v.id === vault.id ? updatedVault : v
    );
    await saveGlobalMeta(metaDoc);

    if (delta > 0 && params.deductFromSourceId) {
      await this.saveExpense({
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

    return updatedVault;
  },

  async deleteVault(id: string): Promise<{ ok: boolean }> {
    const metaDoc = await getOrInitGlobalMeta();
    metaDoc.vaults = metaDoc.vaults.filter((v) => v.id !== id);
    await saveGlobalMeta(metaDoc);
    return { ok: true };
  },

  async saveSimulatorSettings(
    settings: RennerSimulatorSettings
  ): Promise<RennerSimulatorSettings> {
    const metaDoc = await getOrInitGlobalMeta();
    metaDoc.simulatorSettings = settings;
    await saveGlobalMeta(metaDoc);
    return settings;
  },

  async getAnnualOverview(year: number): Promise<AnnualOverviewResponse> {
    const metaDoc = await getOrInitGlobalMeta();
    const allSnaps = await getDocs(collection(firestoreDb, MONTHS_COL));
    const docsByMonth = new Map<string, StoredMonthDoc>();
    allSnaps.forEach((d) => {
      const val = d.data() as StoredMonthDoc;
      if (val?.monthKey) docsByMonth.set(val.monthKey, val);
    });

    const sortedInit = Array.from(docsByMonth.keys()).sort();
    const months: AnnualMonthSummary[] = [];

    for (let m = 1; m <= 12; m++) {
      const mk = `${year}-${String(m).padStart(2, '0')}`;
      const saved = docsByMonth.get(mk);

      if (saved) {
        const realSources = saved.sources.filter((s) => s.kind !== 'renner_card');
        const rennerIds = new Set(
          saved.sources.filter((s) => s.kind === 'renner_card').map((s) => s.id)
        );
        const realIds = new Set(realSources.map((s) => s.id));

        const realIncome = realSources.reduce(
          (acc, s) => acc + getSourceTotalIncome(s),
          0
        );
        const extrasIncome = realSources.reduce(
          (acc, s) => acc + getSourceOvertimeOrExtrasTotal(s),
          0
        );

        const realExps = saved.expenses.filter((e) => realIds.has(e.sourceId));
        const fixedExpenses = realExps
          .filter((e) => e.recurrenceType === 'fixed')
          .reduce((acc, e) => acc + e.amount, 0);
        const installmentExpenses = realExps
          .filter((e) => e.recurrenceType === 'installment')
          .reduce((acc, e) => acc + e.amount, 0);
        const singleExpenses = realExps
          .filter((e) => e.recurrenceType === 'single')
          .reduce((acc, e) => acc + e.amount, 0);
        const totalRealExpenses =
          fixedExpenses + installmentExpenses + singleExpenses;

        const rennerUsed = saved.expenses
          .filter((e) => rennerIds.has(e.sourceId))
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
        const priorKey =
          [...sortedInit].reverse().find((k) => k < mk) ||
          sortedInit[0] ||
          metaDoc.initializedMonths[0];
        const tpl = priorKey ? docsByMonth.get(priorKey) : undefined;

        if (!tpl) {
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

        const [tY, tM] = tpl.monthKey.split('-').map(Number);
        const diff = (year - tY) * 12 + (m - tM);

        const realSources = tpl.sources.filter(
          (s) => s.isRecurring && s.kind !== 'renner_card'
        );
        const rennerIds = new Set(
          tpl.sources
            .filter((s) => s.isRecurring && s.kind === 'renner_card')
            .map((s) => s.id)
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

        for (const e of tpl.expenses) {
          const onReal = realIds.has(e.sourceId);
          const onRenner = rennerIds.has(e.sourceId);

          if (e.recurrenceType === 'fixed') {
            if (onReal) fixedExpenses += e.amount;
            if (onRenner) rennerUsed += e.amount;
          } else if (
            e.recurrenceType === 'installment' &&
            diff > 0 &&
            e.installmentCurrent &&
            e.installmentTotal
          ) {
            const pNum = e.installmentCurrent + diff;
            if (pNum >= 1 && pNum <= e.installmentTotal) {
              if (onReal) installmentExpenses += e.amount;
              if (onRenner) rennerUsed += e.amount;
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
  },

  async exportAll(): Promise<Record<string, unknown>> {
    const metaDoc = await getOrInitGlobalMeta();
    const allSnaps = await getDocs(collection(firestoreDb, MONTHS_COL));
    const monthsData: StoredMonthDoc[] = [];
    allSnaps.forEach((d) => monthsData.push(d.data() as StoredMonthDoc));
    monthsData.sort((a, b) => a.monthKey.localeCompare(b.monthKey));

    return {
      exportedAt: new Date().toISOString(),
      provider: 'firebase-firestore',
      projectId: 'financia-muri',
      meta: metaDoc,
      months: monthsData,
    };
  },

  async importBackupJson(rawPayload: Record<string, unknown>): Promise<void> {
    const batch = writeBatch(firestoreDb);
    const nowIso = new Date().toISOString();

    // Case 1: Exported from Firebase format (`months` array + `meta`)
    if (Array.isArray(rawPayload.months)) {
      const monthsArr = rawPayload.months as StoredMonthDoc[];
      const monthKeys: string[] = [];
      for (const mDoc of monthsArr) {
        if (!mDoc?.monthKey) continue;
        monthKeys.push(mDoc.monthKey);
        batch.set(doc(firestoreDb, MONTHS_COL, mDoc.monthKey), {
          ...mDoc,
          updatedAt: nowIso,
        });
      }
      const importedMeta = (rawPayload.meta as Partial<StoredGlobalDoc>) || {};
      batch.set(doc(firestoreDb, META_COL, GLOBAL_DOC_ID), {
        initializedMonths: Array.from(new Set(monthKeys)).sort(),
        vaults: importedMeta.vaults || buildInitialVaults(),
        simulatorSettings: importedMeta.simulatorSettings || {
          monthlyReduction: 800,
        },
        vaultsSeeded: true,
        updatedAt: nowIso,
      });
      await batch.commit();
      return;
    }

    // Case 2: Exported from local SQLite format (`sources` flat array + `expenses` flat array + `vaults`)
    if (Array.isArray(rawPayload.sources)) {
      const allSources = rawPayload.sources as FinanceSourceTable[];
      const allExpenses = (rawPayload.expenses as ExpenseItem[]) || [];
      const monthKeys = Array.from(
        new Set(allSources.map((s) => s.monthKey))
      ).sort();

      for (const mk of monthKeys) {
        batch.set(doc(firestoreDb, MONTHS_COL, mk), {
          monthKey: mk,
          sources: allSources.filter((s) => s.monthKey === mk),
          expenses: allExpenses.filter((e) => e.monthKey === mk),
          updatedAt: nowIso,
        });
      }

      batch.set(doc(firestoreDb, META_COL, GLOBAL_DOC_ID), {
        initializedMonths: monthKeys,
        vaults:
          (rawPayload.vaults as SavingsVault[]) || buildInitialVaults(),
        simulatorSettings: (rawPayload.simulatorSettings as RennerSimulatorSettings) || {
          monthlyReduction: 800,
        },
        vaultsSeeded: true,
        updatedAt: nowIso,
      });
      await batch.commit();
    }
  },
};

