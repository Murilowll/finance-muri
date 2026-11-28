import { doc, getDocFromServer } from 'firebase/firestore';
import { firestoreDb } from './firebase';
import { firebaseStore } from './firebaseStore';
import type {
  AnnualOverviewResponse,
  ExpenseItem,
  FinanceSourceTable,
  MonthWorkspaceResponse,
  RennerSimulatorSettings,
  SavingsVault,
} from '../types/finance';

export type CloudSyncState = 'checking' | 'connected' | 'setup_needed';

let cloudState: CloudSyncState = 'checking';
let listeners: Array<(state: CloudSyncState, detail?: string) => void> = [];
let lastErrorDetail: string | undefined;

function notifyCloudState(next: CloudSyncState, detail?: string) {
  cloudState = next;
  lastErrorDetail = detail;
  for (const fn of listeners) fn(next, detail);
}

export function subscribeCloudSyncState(
  fn: (state: CloudSyncState, detail?: string) => void
): () => void {
  listeners.push(fn);
  fn(cloudState, lastErrorDetail);
  return () => {
    listeners = listeners.filter((x) => x !== fn);
  };
}

async function fetchLocalJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<T>;
}

/**
 * Verifies if Cloud Firestore is active on `financia-muri`.
 * If active & empty, migrates any existing local SQLite data automatically!
 * If Firestore hasn't been created in the Firebase Console yet, falls back gracefully without hanging.
 */
export async function checkAndSyncFirestore(forceRecheck = false): Promise<boolean> {
  if (!forceRecheck && cloudState === 'connected') return true;
  if (!forceRecheck && cloudState === 'setup_needed') return false;

  try {
    const metaRef = doc(firestoreDb, 'financia_meta', 'global');
    const snap = await Promise.race([
      getDocFromServer(metaRef),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('FIRESTORE_TIMEOUT')), 3500)
      ),
    ]);

    if (!snap.exists()) {
      // First time connecting to active Firestore! Migrate existing local SQLite bills if available
      try {
        const res = await fetch('/api/export');
        if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
          const localPayload = (await res.json()) as Record<string, unknown>;
          if (Array.isArray(localPayload.sources) && localPayload.sources.length > 0) {
            await firebaseStore.importBackupJson(localPayload);
          }
        }
      } catch {
        // Running on static cloud hosting without local SQLite server — normal!
      }
    }

    notifyCloudState('connected');
    return true;
  } catch (err) {
    const msg = (err as Error).message || String(err);
    notifyCloudState('setup_needed', msg);
    return false;
  }
}

export const api = {
  async retryCloudConnection(): Promise<boolean> {
    return checkAndSyncFirestore(true);
  },

  async getMonth(monthKey: string): Promise<MonthWorkspaceResponse> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.getMonth(monthKey);
    return fetchLocalJson(`/api/months/${encodeURIComponent(monthKey)}`);
  },

  async getAnnualOverview(year: number): Promise<AnnualOverviewResponse> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.getAnnualOverview(year);
    return fetchLocalJson(`/api/annual/${encodeURIComponent(String(year))}`);
  },

  async cloneMonth(
    toMonthKey: string,
    fromMonthKey: string,
    overwrite = true
  ): Promise<MonthWorkspaceResponse> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) {
      return firebaseStore.cloneMonth(toMonthKey, fromMonthKey, overwrite);
    }
    return fetchLocalJson(`/api/months/${encodeURIComponent(toMonthKey)}/clone`, {
      method: 'POST',
      body: JSON.stringify({ fromMonthKey, overwrite }),
    });
  },

  async saveSource(
    source: Partial<FinanceSourceTable> & { monthKey: string; title: string }
  ): Promise<FinanceSourceTable> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.saveSource(source);
    if (source.id) {
      return fetchLocalJson(`/api/sources/${encodeURIComponent(source.id)}`, {
        method: 'PUT',
        body: JSON.stringify(source),
      });
    }
    return fetchLocalJson('/api/sources', {
      method: 'POST',
      body: JSON.stringify(source),
    });
  },

  async deleteSource(monthKey: string, id: string): Promise<{ ok: boolean }> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.deleteSource(monthKey, id);
    return fetchLocalJson(`/api/sources/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async saveExpense(
    expense: Partial<ExpenseItem> & {
      sourceId: string;
      monthKey: string;
      name: string;
    }
  ): Promise<ExpenseItem> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.saveExpense(expense);
    if (expense.id) {
      return fetchLocalJson(`/api/expenses/${encodeURIComponent(expense.id)}`, {
        method: 'PUT',
        body: JSON.stringify(expense),
      });
    }
    return fetchLocalJson('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(expense),
    });
  },

  async reorderExpense(
    monthKey: string,
    expenseId: string,
    targetSourceId: string,
    beforeExpenseId?: string | null
  ): Promise<{ ok: boolean }> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) {
      return firebaseStore.reorderExpense(
        monthKey,
        expenseId,
        targetSourceId,
        beforeExpenseId
      );
    }
    return fetchLocalJson(`/api/expenses/${encodeURIComponent(expenseId)}/reorder`, {
      method: 'POST',
      body: JSON.stringify({ targetSourceId, beforeExpenseId: beforeExpenseId ?? null }),
    });
  },

  async transferExpense(
    monthKey: string,
    expenseId: string,
    targetSourceId: string,
    moveAmount: number
  ): Promise<{ ok: boolean }> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) {
      return firebaseStore.transferExpense(
        monthKey,
        expenseId,
        targetSourceId,
        moveAmount
      );
    }
    return fetchLocalJson(`/api/expenses/${encodeURIComponent(expenseId)}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ targetSourceId, moveAmount }),
    });
  },

  async deleteExpense(
    monthKey: string,
    id: string,
    deleteFutureSeries = true
  ): Promise<{ ok: boolean }> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) {
      return firebaseStore.deleteExpense(monthKey, id, deleteFutureSeries);
    }
    return fetchLocalJson(
      `/api/expenses/${encodeURIComponent(id)}?future=${deleteFutureSeries ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
  },

  async saveVault(
    vault: Partial<SavingsVault> & { name: string }
  ): Promise<SavingsVault> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.saveVault(vault);
    if (vault.id) {
      return fetchLocalJson(`/api/vaults/${encodeURIComponent(vault.id)}`, {
        method: 'PUT',
        body: JSON.stringify(vault),
      });
    }
    return fetchLocalJson('/api/vaults', {
      method: 'POST',
      body: JSON.stringify(vault),
    });
  },

  async addVaultTransaction(params: {
    vaultId: string;
    monthKey: string;
    amount: number;
    note?: string;
    deductFromSourceId?: string | null;
  }): Promise<SavingsVault> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.addVaultTransaction(params);
    return fetchLocalJson(`/api/vaults/${encodeURIComponent(params.vaultId)}/transactions`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async deleteVault(id: string): Promise<{ ok: boolean }> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.deleteVault(id);
    return fetchLocalJson(`/api/vaults/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async saveSimulatorSettings(
    settings: RennerSimulatorSettings
  ): Promise<RennerSimulatorSettings> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.saveSimulatorSettings(settings);
    return fetchLocalJson('/api/simulator', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  async exportAll(): Promise<Record<string, unknown>> {
    const useCloud = await checkAndSyncFirestore();
    if (useCloud) return firebaseStore.exportAll();
    return fetchLocalJson('/api/export');
  },

  async importBackup(payload: Record<string, unknown>): Promise<void> {
    const useCloud = await checkAndSyncFirestore(true);
    if (!useCloud) {
      throw new Error(
        'Ative primeiro o Firestore Database no Console do Firebase para importar direto para a nuvem.'
      );
    }
    return firebaseStore.importBackupJson(payload);
  },
};
