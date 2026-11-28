import express from 'express';
import cors from 'cors';
import {
  cloneRecurringFromMonth,
  deleteExpense,
  deleteSource,
  deleteVault,
  exportFullDatabase,
  getAnnualOverview,
  getCurrentDefaultMonthKey,
  getMonthWorkspace,
  recordVaultTransaction,
  reorderOrDropExpense,
  saveSimulatorSettings,
  transferOrSplitExpense,
  upsertExpense,
  upsertSource,
  upsertVault,
} from './db.ts';

const app = express();
const PORT = Number(process.env.API_PORT || 3456);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/months/:monthKey', (req, res) => {
  try {
    const monthKey = req.params.monthKey || getCurrentDefaultMonthKey();
    res.json(getMonthWorkspace(monthKey));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/annual/:year', (req, res) => {
  try {
    const year = Number(req.params.year) || new Date().getFullYear();
    res.json(getAnnualOverview(year));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/months/:monthKey/clone', (req, res) => {
  try {
    const toMonthKey = req.params.monthKey;
    const { fromMonthKey, overwrite } = req.body as { fromMonthKey: string; overwrite?: boolean };
    cloneRecurringFromMonth(fromMonthKey, toMonthKey, Boolean(overwrite));
    res.json(getMonthWorkspace(toMonthKey));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/sources', (req, res) => {
  try {
    res.json(upsertSource(req.body));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/sources/:id', (req, res) => {
  try {
    res.json(upsertSource({ ...req.body, id: req.params.id }));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/sources/:id', (req, res) => {
  try {
    deleteSource(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/expenses', (req, res) => {
  try {
    res.json(upsertExpense(req.body));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/expenses/:id', (req, res) => {
  try {
    res.json(upsertExpense({ ...req.body, id: req.params.id }));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/expenses/:id/reorder', (req, res) => {
  try {
    const { targetSourceId, beforeExpenseId } = req.body as {
      targetSourceId: string;
      beforeExpenseId?: string | null;
    };
    reorderOrDropExpense({
      expenseId: req.params.id,
      targetSourceId,
      beforeExpenseId: beforeExpenseId ?? null,
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/expenses/:id/transfer', (req, res) => {
  try {
    const { targetSourceId, moveAmount } = req.body as {
      targetSourceId: string;
      moveAmount: number;
    };
    transferOrSplitExpense({
      expenseId: req.params.id,
      targetSourceId,
      moveAmount: Number(moveAmount),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/expenses/:id', (req, res) => {
  try {
    const deleteSeries = req.query.future !== 'false';
    deleteExpense(req.params.id, deleteSeries);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults', (req, res) => {
  try {
    res.json(upsertVault(req.body));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:id', (req, res) => {
  try {
    res.json(upsertVault({ ...req.body, id: req.params.id }));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults/:id/transactions', (req, res) => {
  try {
    const saved = recordVaultTransaction({
      ...req.body,
      vaultId: req.params.id,
    });
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/vaults/:id', (req, res) => {
  try {
    deleteVault(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/simulator', (req, res) => {
  try {
    res.json(saveSimulatorSettings(req.body));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/export', (_req, res) => {
  try {
    res.json(exportFullDatabase());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Servidor Financeiro V3.5 rodando em http://localhost:${PORT}`);
});
