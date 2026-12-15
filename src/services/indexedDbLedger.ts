import { normalizeLedgerSnapshot, parseBackupJson } from '../lib/financeMath';
import type { LedgerSnapshot, LegacyLocalBundle, PendingSyncOperation, UserProfile } from '../types/finance';

const DB_NAME = 'kwartako_ledger_db';
const DB_VERSION = 1;
const SNAPSHOTS_STORE = 'snapshots';
const PENDING_OPS_STORE = 'pending_ops';
const META_STORE = 'meta';

const LEGACY_IDB_NAME = 'peso_ledger_db';
const LEGACY_FALLBACK_KEY = 'peso_ledger_fallback_v1';
const LEGACY_CLIENT_LEDGER_KEY = 'kwartako_client_ledger';
const LEGACY_CLIENT_SESSION_KEY = 'kwartako_client_session';

const FALLBACK_SNAPSHOT_PREFIX = 'kwartako_idb_fallback_snap_';
const FALLBACK_SESSION_KEY = 'kwartako_workspace_session';

interface SnapshotRow {
  userId: string;
  snapshot: LedgerSnapshot;
  updatedAt: string;
}

interface MetaRow {
  key: string;
  value: unknown;
}

function openLedgerDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
        db.createObjectStore(SNAPSHOTS_STORE, { keyPath: 'userId' });
      }
      if (!db.objectStoreNames.contains(PENDING_OPS_STORE)) {
        const opsStore = db.createObjectStore(PENDING_OPS_STORE, { keyPath: 'opId' });
        opsStore.createIndex('userId', 'userId', { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open KwartaKo IndexedDB'));
  });
}

export async function loadLedgerSnapshot(userId: string): Promise<LedgerSnapshot | null> {
  try {
    const db = await openLedgerDb();
    const row = await new Promise<SnapshotRow | undefined>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS_STORE, 'readonly');
      const req = tx.objectStore(SNAPSHOTS_STORE).get(userId);
      req.onsuccess = () => resolve(req.result as SnapshotRow | undefined);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
    if (row?.snapshot) {
      return normalizeLedgerSnapshot(row.snapshot);
    }
  } catch {
    // Fallback to localStorage mirror if IndexedDB is blocked
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${FALLBACK_SNAPSHOT_PREFIX}${userId}`);
      if (raw) {
        return normalizeLedgerSnapshot(JSON.parse(raw));
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Persists the complete ledger snapshot into IndexedDB and resolves ONLY after
 * `transaction.oncomplete` has committed durably to disk.
 */
export async function saveLedgerSnapshot(userId: string, snapshot: LedgerSnapshot): Promise<void> {
  const safe = normalizeLedgerSnapshot(snapshot);
  const row: SnapshotRow = {
    userId,
    snapshot: safe,
    updatedAt: new Date().toISOString(),
  };

  let savedToIdb = false;
  try {
    const db = await openLedgerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite');
      tx.objectStore(SNAPSHOTS_STORE).put(row);
      tx.oncomplete = () => {
        db.close();
        savedToIdb = true;
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to save snapshot to IndexedDB'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      };
    });
  } catch (err) {
    if (typeof localStorage === 'undefined') {
      throw err;
    }
  }

  // Always keep lightweight fallback mirror if possible (non-fatal if quota exceeded when IDB succeeded)
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${FALLBACK_SNAPSHOT_PREFIX}${userId}`, JSON.stringify(safe));
    }
  } catch (err) {
    if (!savedToIdb) throw err;
  }
}

export async function loadPendingOps(userId: string): Promise<PendingSyncOperation[]> {
  try {
    const db = await openLedgerDb();
    const ops = await new Promise<PendingSyncOperation[]>((resolve, reject) => {
      const tx = db.transaction(PENDING_OPS_STORE, 'readonly');
      const index = tx.objectStore(PENDING_OPS_STORE).index('userId');
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const items = (req.result as PendingSyncOperation[] | undefined) ?? [];
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
    return ops;
  } catch {
    return [];
  }
}

export async function savePendingOpsBatch(ops: PendingSyncOperation[]): Promise<void> {
  if (ops.length === 0) return;
  const db = await openLedgerDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PENDING_OPS_STORE, 'readwrite');
    const store = tx.objectStore(PENDING_OPS_STORE);
    for (const op of ops) {
      store.put(op);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to queue pending operations'));
    };
  });
}

export async function removePendingOps(opIds: string[]): Promise<void> {
  if (opIds.length === 0) return;
  try {
    const db = await openLedgerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PENDING_OPS_STORE, 'readwrite');
      const store = tx.objectStore(PENDING_OPS_STORE);
      for (const id of opIds) {
        store.delete(id);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // ignore
  }
}

export async function clearPendingOpsForUser(userId: string): Promise<void> {
  const existing = await loadPendingOps(userId);
  if (existing.length === 0) return;
  await removePendingOps(existing.map((o) => o.opId));
}

export async function getMetaFlag<T = unknown>(key: string): Promise<T | null> {
  try {
    const db = await openLedgerDb();
    const row = await new Promise<MetaRow | undefined>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get(key);
      req.onsuccess = () => resolve(req.result as MetaRow | undefined);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
    if (row !== undefined) return row.value as T;
  } catch {
    // ignore
  }
  return null;
}

export async function setMetaFlag(key: string, value: unknown): Promise<void> {
  try {
    const db = await openLedgerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put({ key, value } satisfies MetaRow);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // ignore
  }
}

export interface WorkspaceSessionRecord {
  user: UserProfile;
  sessionId: string;
  mode: 'local' | 'firebase';
  updatedAt: string;
}

export async function getActiveWorkspaceSession(): Promise<WorkspaceSessionRecord | null> {
  const fromIdb = await getMetaFlag<WorkspaceSessionRecord>('active_session');
  if (fromIdb?.user?.id) return fromIdb;

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(FALLBACK_SESSION_KEY) || localStorage.getItem(LEGACY_CLIENT_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WorkspaceSessionRecord>;
        if (parsed?.user?.id) {
          return {
            user: parsed.user,
            sessionId: parsed.sessionId || `ses_${parsed.user.id}`,
            mode: parsed.mode || 'local',
            updatedAt: parsed.updatedAt || new Date().toISOString(),
          };
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export async function saveActiveWorkspaceSession(
  user: UserProfile,
  mode: 'local' | 'firebase',
  sessionId?: string
): Promise<WorkspaceSessionRecord> {
  const record: WorkspaceSessionRecord = {
    user,
    sessionId: sessionId || `ses_${user.id}`,
    mode,
    updatedAt: new Date().toISOString(),
  };
  await setMetaFlag('active_session', record);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FALLBACK_SESSION_KEY, JSON.stringify(record));
    }
  } catch {
    // ignore
  }
  return record;
}

export async function clearActiveWorkspaceSession(): Promise<void> {
  await setMetaFlag('active_session', null);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(FALLBACK_SESSION_KEY);
      localStorage.removeItem(LEGACY_CLIENT_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

export async function listAllSavedSnapshotUserIds(): Promise<string[]> {
  try {
    const db = await openLedgerDb();
    return await new Promise<string[]>((resolve) => {
      const tx = db.transaction(SNAPSHOTS_STORE, 'readonly');
      const req = tx.objectStore(SNAPSHOTS_STORE).getAllKeys();
      req.onsuccess = () => {
        resolve(((req.result as IDBValidKey[]) ?? []).map(String));
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return [];
  }
}

function readAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve) => {
    if (!db.objectStoreNames.contains(storeName)) {
      resolve([]);
      return;
    }
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => resolve([]);
  });
}

function hasBundleContent(b: LegacyLocalBundle | LedgerSnapshot): boolean {
  if ('serverSeq' in b) {
    return (
      b.transactions.length > 0 ||
      b.deliveries.length > 0 ||
      b.futureExpenses.length > 0 ||
      b.transfers.length > 0 ||
      b.adjustments.length > 0 ||
      b.repayments.length > 0 ||
      b.accounts.some((a) => a.balanceCentavos !== 0 || a.version > 1) ||
      b.liabilities.some((l) => l.originalPrincipalCentavos > 0 || l.outstandingCentavos > 0 || l.version > 1) ||
      b.categories.some((c) => !c.isDefault) ||
      b.platforms.some((p) => !p.isDefault) ||
      b.preferences.monthlyBudgetCentavos != null
    );
  }
  return (
    b.transactions.length > 0 ||
    b.deliveries.length > 0 ||
    b.futureExpenses.length > 0 ||
    (b.transfers?.length ?? 0) > 0 ||
    (b.adjustments?.length ?? 0) > 0 ||
    (b.repayments?.length ?? 0) > 0 ||
    (b.accounts?.some((a) => a.balanceCentavos !== 0) ?? false) ||
    (b.liabilities?.some((l) => l.originalPrincipalCentavos > 0 || l.outstandingCentavos > 0) ?? false) ||
    b.categories.some((c) => !c.isDefault) ||
    b.preferences.monthlyBudgetCentavos != null
  );
}

/**
 * Strictly read-only inspection of any previously saved local client ledger (`kwartako_client_ledger`)
 * or legacy PesoLedger stores (`peso_ledger_db` / `peso_ledger_fallback_v1`) so existing user records
 * are automatically preserved and migrated without data loss.
 */
export async function inspectAllExistingLocalRecords(): Promise<{
  clientLedgerSnapshot: LedgerSnapshot | null;
  legacyBundle: LegacyLocalBundle | null;
}> {
  let clientLedgerSnapshot: LedgerSnapshot | null = null;
  try {
    if (typeof localStorage !== 'undefined') {
      const rawClient = localStorage.getItem(LEGACY_CLIENT_LEDGER_KEY);
      if (rawClient) {
        const parsed = normalizeLedgerSnapshot(JSON.parse(rawClient));
        if (hasBundleContent(parsed)) {
          clientLedgerSnapshot = parsed;
        }
      }
    }
  } catch {
    // ignore malformed storage
  }

  let legacyBundle: LegacyLocalBundle | null = null;
  if (typeof indexedDB !== 'undefined') {
    try {
      const dbList = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : null;
      const hasLegacyDb = dbList ? dbList.some((d) => d.name === LEGACY_IDB_NAME) : false;
      if (hasLegacyDb) {
        const db = await new Promise<IDBDatabase | null>((resolve) => {
          const req = indexedDB.open(LEGACY_IDB_NAME);
          let createdEmpty = false;
          req.onupgradeneeded = () => {
            createdEmpty = true;
            req.transaction?.abort();
          };
          req.onsuccess = () => {
            if (createdEmpty) {
              req.result.close();
              resolve(null);
            } else {
              resolve(req.result);
            }
          };
          req.onerror = () => resolve(null);
        });
        if (db) {
          try {
            const [transactions, deliveries, futureExpenses, categories, prefRows] = await Promise.all([
              readAllFromStore<Record<string, unknown>>(db, 'transactions'),
              readAllFromStore<Record<string, unknown>>(db, 'deliveries'),
              readAllFromStore<Record<string, unknown>>(db, 'futureExpenses'),
              readAllFromStore<Record<string, unknown>>(db, 'categories'),
              readAllFromStore<{ key: string; value: unknown }>(db, 'preferences'),
            ]);
            db.close();
            const themePref = prefRows.find((p) => p.key === 'theme')?.value ?? 'light';
            const budgetPref = prefRows.find((p) => p.key === 'monthlyBudgetCentavos')?.value ?? null;
            const parsed = parseBackupJson(
              JSON.stringify({
                version: 1,
                exportedAt: new Date().toISOString(),
                transactions,
                deliveries,
                futureExpenses,
                categories,
                preferences: { theme: themePref, monthlyBudgetCentavos: budgetPref },
              })
            );
            if (hasBundleContent(parsed)) {
              legacyBundle = { ...parsed, sourceName: 'indexeddb' };
            }
          } catch {
            db.close();
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (!legacyBundle) {
    try {
      if (typeof localStorage !== 'undefined') {
        const rawFallback = localStorage.getItem(LEGACY_FALLBACK_KEY);
        if (rawFallback) {
          const parsedObj = JSON.parse(rawFallback) as Record<string, unknown>;
          const normalized = parseBackupJson(JSON.stringify({ ...parsedObj, version: 1 }));
          if (hasBundleContent(normalized)) {
            legacyBundle = { ...normalized, sourceName: 'localstorage' };
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return { clientLedgerSnapshot, legacyBundle };
}
