import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  buildDefaultAccounts,
  buildDefaultCategories,
  buildDefaultLiabilities,
  buildDefaultPlatforms,
  normalizeLedgerSnapshot,
} from '../lib/financeMath';
import {
  db,
  handleFirestoreError,
  isFirestoreOfflineOrNetworkError,
  isFirestorePermissionError,
  OperationType,
} from '../lib/firebase';
import {
  applyLedgerOperations,
  LedgerConflictError,
  LedgerValidationError,
  mergeSnapshotsNonDestructive,
  type ReconcileOpInput,
} from '../lib/ledgerReconciler';
import type {
  BalanceAdjustmentRecord,
  CategoryRecord,
  DeliveryRecord,
  FinancialAccountRecord,
  FundTransferRecord,
  FutureExpenseRecord,
  LedgerSnapshot,
  LiabilityAccountRecord,
  RecordKind,
  RepaymentRecord,
  ShoppingPlatformRecord,
  TrackerPreferences,
  TransactionRecord,
  UserProfile,
} from '../types/finance';

export class FirestoreNetworkError extends Error {
  constructor(message = 'Cloud Firestore is currently offline or unreachable.') {
    super(message);
    this.name = 'FirestoreNetworkError';
  }
}

const SUBCOLLECTION_LIMIT = 500;

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

function toIsoString(val: unknown, fallback: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return fallback;
}

function docToClientRecord<T extends Record<string, unknown>>(data: DocumentData): T {
  const now = new Date().toISOString();
  const copy: Record<string, unknown> = { ...data };
  delete copy.userId;
  if ('createdAt' in copy) copy.createdAt = toIsoString(copy.createdAt, now);
  if ('updatedAt' in copy) copy.updatedAt = toIsoString(copy.updatedAt, now);
  return copy as T;
}

function getCollectionNameForKind(kind: RecordKind): string | null {
  switch (kind) {
    case 'account':
      return 'accounts';
    case 'liability':
      return 'liabilities';
    case 'transaction':
      return 'transactions';
    case 'futureExpense':
      return 'futureExpenses';
    case 'delivery':
      return 'deliveries';
    case 'category':
      return 'categories';
    case 'transfer':
      return 'transfers';
    case 'adjustment':
      return 'adjustments';
    case 'repayment':
      return 'repayments';
    case 'platform':
      return 'platforms';
    case 'preferences':
      return 'preferences';
    default:
      return null;
  }
}

function getDocRefForKind(uid: string, kind: RecordKind, id: string): DocumentReference<DocumentData> {
  if (kind === 'profile') {
    return doc(db, 'users', uid);
  }
  if (kind === 'preferences') {
    return doc(db, 'users', uid, 'preferences', 'main');
  }
  const col = getCollectionNameForKind(kind);
  if (!col) {
    throw new LedgerValidationError(`Unsupported record kind: ${kind}`);
  }
  return doc(db, 'users', uid, col, id);
}

function toFirestoreSubdoc(
  uid: string,
  kind: RecordKind,
  record: Record<string, unknown>,
  existingCreatedAt?: unknown
): Record<string, unknown> {
  const created = existingCreatedAt ?? serverTimestamp();
  const base = stripUndefined({ ...record });
  delete base.createdAt;
  delete base.updatedAt;

  if (kind === 'preferences') {
    delete base.id;
    return stripUndefined({
      ...base,
      userId: uid,
      monthlyBudgetCentavos: base.monthlyBudgetCentavos ?? null,
      version: Number(base.version ?? 1),
      createdAt: created,
      updatedAt: serverTimestamp(),
    });
  }

  // Omit optional empty strings so strict Firestore security rules (`isOptionalId` / `isOptionalIsoDate`) never reject
  const cleaned: Record<string, unknown> = {
    ...base,
    userId: uid,
    version: Math.max(1, Math.trunc(Number(base.version ?? 1))),
    createdAt: created,
    updatedAt: serverTimestamp(),
  };

  for (const optKey of [
    'accountId',
    'liabilityId',
    'linkedDeliveryId',
    'linkedFutureExpenseId',
    'linkedRepaymentId',
    'linkedExpenseId',
    'linkedInterestTxId',
    'depositAccountId',
    'paymentMethod',
    'dueDate',
    'installmentSummary',
    'actualDeliveryDate',
    'actualPaymentDate',
    'trackingNumber',
    'referenceNumber',
    'attachmentDataUrl',
    'customImageDataUrl',
    'iconKey',
    'color',
    'icon',
  ]) {
    if (cleaned[optKey] === '' || cleaned[optKey] === null) {
      delete cleaned[optKey];
    }
  }

  return cleaned;
}

function toFirestoreUserDoc(
  uid: string,
  profile: UserProfile,
  serverSeq: number,
  existingCreatedAt?: unknown
): Record<string, unknown> {
  return stripUndefined({
    id: uid,
    username: (profile.username || profile.trackerOwnerName || 'KwartaKo User').slice(0, 80),
    usernameNormalized: (profile.usernameNormalized || profile.trackerOwnerName || 'kwartako user')
      .toLowerCase()
      .slice(0, 80),
    trackerOwnerName: (profile.trackerOwnerName || profile.username || 'KwartaKo User').slice(0, 80),
    serverSeq: Math.max(1, Math.trunc(serverSeq)),
    createdAt: existingCreatedAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

function wrapFirestoreError(err: unknown, op: OperationType, path: string): never {
  if (err instanceof LedgerConflictError || err instanceof LedgerValidationError) {
    throw err;
  }
  if (isFirestoreOfflineOrNetworkError(err)) {
    throw new FirestoreNetworkError(err instanceof Error ? err.message : undefined);
  }
  if (isFirestorePermissionError(err)) {
    handleFirestoreError(err, op, path);
  }
  throw err instanceof Error ? err : new Error(String(err));
}

export async function ensureFirestoreUserDoc(
  uid: string,
  profile: UserProfile,
  minServerSeq = 1
): Promise<{ created: boolean; serverSeq: number }> {
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await writeBatch(db)
        .set(userRef, toFirestoreUserDoc(uid, profile, minServerSeq))
        .commit();
      return { created: true, serverSeq: minServerSeq };
    }
    const existing = snap.data();
    const nextSeq = Math.max(Number(existing.serverSeq ?? 1), minServerSeq);
    if (
      existing.trackerOwnerName !== profile.trackerOwnerName ||
      nextSeq > Number(existing.serverSeq ?? 1)
    ) {
      await writeBatch(db)
        .set(
          userRef,
          toFirestoreUserDoc(uid, profile, nextSeq, existing.createdAt),
          { merge: false }
        )
        .commit();
    }
    return { created: false, serverSeq: nextSeq };
  } catch (err) {
    wrapFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function loadFirestoreLedger(
  uid: string,
  fallbackUser: UserProfile
): Promise<{ snapshot: LedgerSnapshot; isFreshCloud: boolean }> {
  const basePath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);

    const [
      accSnap,
      liabSnap,
      txSnap,
      feSnap,
      delSnap,
      catSnap,
      trfSnap,
      adjSnap,
      repSnap,
      platSnap,
      prefSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'accounts'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'liabilities'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'transactions'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'futureExpenses'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'deliveries'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'categories'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'transfers'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'adjustments'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'repayments'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'platforms'), limit(SUBCOLLECTION_LIMIT))),
      getDoc(doc(db, 'users', uid, 'preferences', 'main')),
    ]);

    const now = new Date().toISOString();
    const userData = userSnap.exists() ? userSnap.data() : null;
    const resolvedUser: UserProfile = userData
      ? {
          id: uid,
          username: typeof userData.username === 'string' ? userData.username : fallbackUser.username,
          usernameNormalized:
            typeof userData.usernameNormalized === 'string'
              ? userData.usernameNormalized
              : fallbackUser.usernameNormalized,
          trackerOwnerName:
            typeof userData.trackerOwnerName === 'string'
              ? userData.trackerOwnerName
              : fallbackUser.trackerOwnerName,
          createdAt: toIsoString(userData.createdAt, now),
          updatedAt: toIsoString(userData.updatedAt, now),
        }
      : { ...fallbackUser, id: uid };

    const accounts = accSnap.docs.map((d) => docToClientRecord<FinancialAccountRecord>(d.data()));
    const liabilities = liabSnap.docs.map((d) => docToClientRecord<LiabilityAccountRecord>(d.data()));
    const transactions = txSnap.docs.map((d) => docToClientRecord<TransactionRecord>(d.data()));
    const futureExpenses = feSnap.docs.map((d) => docToClientRecord<FutureExpenseRecord>(d.data()));
    const deliveries = delSnap.docs.map((d) => docToClientRecord<DeliveryRecord>(d.data()));
    const categories = catSnap.docs.map((d) => docToClientRecord<CategoryRecord>(d.data()));
    const transfers = trfSnap.docs.map((d) => docToClientRecord<FundTransferRecord>(d.data()));
    const adjustments = adjSnap.docs.map((d) => docToClientRecord<BalanceAdjustmentRecord>(d.data()));
    const repayments = repSnap.docs.map((d) => docToClientRecord<RepaymentRecord>(d.data()));
    const platforms = platSnap.docs.map((d) => docToClientRecord<ShoppingPlatformRecord>(d.data()));
    const preferences: TrackerPreferences = prefSnap.exists()
      ? docToClientRecord<TrackerPreferences>(prefSnap.data())
      : { theme: 'light', monthlyBudgetCentavos: null, version: 1, updatedAt: now };

    const isFreshCloud =
      !userSnap.exists() ||
      (accounts.length === 0 &&
        liabilities.length === 0 &&
        transactions.length === 0 &&
        futureExpenses.length === 0 &&
        deliveries.length === 0 &&
        categories.length === 0);

    const snapshot = normalizeLedgerSnapshot(
      {
        user: resolvedUser,
        accounts: accounts.length > 0 ? accounts : buildDefaultAccounts(now),
        liabilities: liabilities.length > 0 ? liabilities : buildDefaultLiabilities(now),
        transactions,
        futureExpenses,
        deliveries,
        categories: categories.length > 0 ? categories : buildDefaultCategories(),
        transfers,
        adjustments,
        repayments,
        platforms: platforms.length > 0 ? platforms : buildDefaultPlatforms(now),
        preferences,
        serverSeq: userData && typeof userData.serverSeq === 'number' ? userData.serverSeq : 1,
      },
      resolvedUser
    );

    return { snapshot, isFreshCloud };
  } catch (err) {
    wrapFirestoreError(err, OperationType.GET, basePath);
  }
}

/**
 * Safely uploads missing records from `localSnapshot` into Cloud Firestore without
 * overwriting newer records that already exist in Cloud Firestore.
 */
export async function syncFullSnapshotToFirestore(
  uid: string,
  localSnapshot: LedgerSnapshot
): Promise<LedgerSnapshot> {
  try {
    const { snapshot: cloudSnapshot } = await loadFirestoreLedger(uid, localSnapshot.user);
    const merged = mergeSnapshotsNonDestructive(cloudSnapshot, localSnapshot, {
      ...localSnapshot.user,
      id: uid,
    });

    await ensureFirestoreUserDoc(uid, merged.user, Math.max(merged.serverSeq, 1));

    // Fetch existing doc IDs so we never overwrite newer cloud records during non-destructive merge
    const [
      existingAcc,
      existingLiab,
      existingTx,
      existingFe,
      existingDel,
      existingCat,
      existingTrf,
      existingAdj,
      existingRep,
      existingPlat,
      existingPref,
    ] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'accounts'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'liabilities'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'transactions'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'futureExpenses'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'deliveries'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'categories'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'transfers'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'adjustments'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'repayments'), limit(SUBCOLLECTION_LIMIT))),
      getDocs(query(collection(db, 'users', uid, 'platforms'), limit(SUBCOLLECTION_LIMIT))),
      getDoc(doc(db, 'users', uid, 'preferences', 'main')),
    ]);

    const pendingWrites: Array<{ ref: DocumentReference<DocumentData>; data: Record<string, unknown> }> = [];

    const enqueueMissing = (
      existingSnap: { docs: Array<{ id: string }> },
      kind: RecordKind,
      items: Array<{ id: string }>
    ) => {
      const existingIds = new Set(existingSnap.docs.map((d) => d.id));
      for (const item of items) {
        if (!existingIds.has(item.id)) {
          pendingWrites.push({
            ref: getDocRefForKind(uid, kind, item.id),
            data: toFirestoreSubdoc(uid, kind, item as unknown as Record<string, unknown>),
          });
        }
      }
    };

    enqueueMissing(existingAcc, 'account', merged.accounts);
    enqueueMissing(existingLiab, 'liability', merged.liabilities);
    enqueueMissing(existingTx, 'transaction', merged.transactions);
    enqueueMissing(existingFe, 'futureExpense', merged.futureExpenses);
    enqueueMissing(existingDel, 'delivery', merged.deliveries);
    enqueueMissing(existingCat, 'category', merged.categories);
    enqueueMissing(existingTrf, 'transfer', merged.transfers);
    enqueueMissing(existingAdj, 'adjustment', merged.adjustments);
    enqueueMissing(existingRep, 'repayment', merged.repayments);
    enqueueMissing(existingPlat, 'platform', merged.platforms);

    if (!existingPref.exists()) {
      pendingWrites.push({
        ref: getDocRefForKind(uid, 'preferences', 'main'),
        data: toFirestoreSubdoc(uid, 'preferences', merged.preferences as unknown as Record<string, unknown>),
      });
    }

    // Commit in batches <= 450 operations
    for (let i = 0; i < pendingWrites.length; i += 450) {
      const batch = writeBatch(db);
      for (const item of pendingWrites.slice(i, i + 450)) {
        batch.set(item.ref, item.data, { merge: false });
      }
      await batch.commit();
    }

    return merged;
  } catch (err) {
    wrapFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

/**
 * Collects all document references that must be read BEFORE writes inside `runTransaction`
 * so optimistic version checks (`expectedVersion`) and balance/liability reconciliations
 * execute against authoritative Cloud Firestore state.
 */
function collectTransactionReadRefs(
  uid: string,
  ops: ReconcileOpInput[],
  baseHint: LedgerSnapshot
): Map<string, { kind: RecordKind; id: string; ref: DocumentReference<DocumentData> }> {
  const refs = new Map<string, { kind: RecordKind; id: string; ref: DocumentReference<DocumentData> }>();
  const addRef = (kind: RecordKind, id?: string) => {
    if (!id) return;
    const key = `${kind}:${id}`;
    if (!refs.has(key)) {
      refs.set(key, { kind, id, ref: getDocRefForKind(uid, kind, id) });
    }
  };

  addRef('profile', uid);

  for (const op of ops) {
    const payload = (op.payload ?? {}) as Record<string, unknown>;
    if (op.kind === 'preferences') {
      addRef('preferences', 'main');
      continue;
    }
    addRef(op.kind, op.recordId);

    if (op.kind === 'transaction') {
      const prevTx = baseHint.transactions.find((t) => t.id === op.recordId);
      addRef('account', prevTx?.accountId);
      addRef('liability', prevTx?.liabilityId);
      if (typeof payload.accountId === 'string') addRef('account', payload.accountId);
      if (typeof payload.liabilityId === 'string') addRef('liability', payload.liabilityId);
    } else if (op.kind === 'adjustment') {
      if (typeof payload.accountId === 'string') addRef('account', payload.accountId);
    } else if (op.kind === 'transfer') {
      const prevTr = baseHint.transfers.find((t) => t.id === op.recordId);
      addRef('account', prevTr?.fromAccountId);
      addRef('account', prevTr?.toAccountId);
      if (typeof payload.fromAccountId === 'string') addRef('account', payload.fromAccountId);
      if (typeof payload.toAccountId === 'string') addRef('account', payload.toAccountId);
    } else if (op.kind === 'liability') {
      const prevLiab = baseHint.liabilities.find((l) => l.id === op.recordId);
      addRef('account', prevLiab?.depositAccountId);
      if (typeof payload.depositAccountId === 'string') addRef('account', payload.depositAccountId);
      addRef('transaction', `tx-loan-${op.recordId}`);
    } else if (op.kind === 'repayment') {
      const prevRep = baseHint.repayments.find((r) => r.id === op.recordId);
      addRef('account', prevRep?.sourceAccountId);
      addRef('liability', prevRep?.liabilityId);
      if (prevRep?.linkedInterestTxId) addRef('transaction', prevRep.linkedInterestTxId);
      if (typeof payload.sourceAccountId === 'string') addRef('account', payload.sourceAccountId);
      if (typeof payload.liabilityId === 'string') addRef('liability', payload.liabilityId);
      addRef('transaction', `tx-int-${op.recordId}`);
    }
  }
  return refs;
}

function overlayLiveDocIntoSnapshot(
  snap: LedgerSnapshot,
  kind: RecordKind,
  id: string,
  liveData: DocumentData | null
): void {
  const replaceOrRemove = <T extends { id: string }>(list: T[], item: T | null): T[] => {
    if (!item) return list.filter((x) => x.id !== id);
    const idx = list.findIndex((x) => x.id === id);
    if (idx >= 0) {
      const copy = [...list];
      copy[idx] = item;
      return copy;
    }
    return [item, ...list];
  };

  if (kind === 'preferences') {
    if (liveData) {
      snap.preferences = docToClientRecord<TrackerPreferences>(liveData);
    }
    return;
  }

  const clientItem = liveData ? docToClientRecord<Record<string, unknown>>(liveData) : null;
  switch (kind) {
    case 'transaction':
      snap.transactions = replaceOrRemove(snap.transactions, clientItem as TransactionRecord | null);
      break;
    case 'account':
      snap.accounts = replaceOrRemove(snap.accounts, clientItem as FinancialAccountRecord | null);
      break;
    case 'liability':
      snap.liabilities = replaceOrRemove(snap.liabilities, clientItem as LiabilityAccountRecord | null);
      break;
    case 'futureExpense':
      snap.futureExpenses = replaceOrRemove(snap.futureExpenses, clientItem as FutureExpenseRecord | null);
      break;
    case 'delivery':
      snap.deliveries = replaceOrRemove(snap.deliveries, clientItem as DeliveryRecord | null);
      break;
    case 'category':
      snap.categories = replaceOrRemove(snap.categories, clientItem as CategoryRecord | null);
      break;
    case 'transfer':
      snap.transfers = replaceOrRemove(snap.transfers, clientItem as FundTransferRecord | null);
      break;
    case 'adjustment':
      snap.adjustments = replaceOrRemove(snap.adjustments, clientItem as BalanceAdjustmentRecord | null);
      break;
    case 'repayment':
      snap.repayments = replaceOrRemove(snap.repayments, clientItem as RepaymentRecord | null);
      break;
    case 'platform':
      snap.platforms = replaceOrRemove(snap.platforms, clientItem as ShoppingPlatformRecord | null);
      break;
  }
}

export async function commitOperationsToFirestore(
  uid: string,
  ops: ReconcileOpInput[],
  baseSnapshotHint: LedgerSnapshot,
  options?: { skipVersionCheck?: boolean }
): Promise<LedgerSnapshot> {
  const path = `users/${uid}`;
  try {
    const resultSnapshot = await runTransaction(db, async (tx) => {
      const readEntries = collectTransactionReadRefs(uid, ops, baseSnapshotHint);
      const readResults = new Map<string, DocumentData | null>();

      for (const [key, entry] of readEntries.entries()) {
        const docSnap = await tx.get(entry.ref);
        readResults.set(key, docSnap.exists() ? docSnap.data() : null);
      }

      const txBase = normalizeLedgerSnapshot(baseSnapshotHint, { ...baseSnapshotHint.user, id: uid });
      const liveUser = readResults.get(`profile:${uid}`);
      if (liveUser && typeof liveUser.serverSeq === 'number') {
        txBase.serverSeq = liveUser.serverSeq;
      }

      for (const [key, entry] of readEntries.entries()) {
        if (entry.kind === 'profile') continue;
        const liveData = readResults.get(key) ?? null;
        // Preserve newly seeded default accounts/categories/liabilities if Firestore doc doesn't exist yet for defaults
        if (
          liveData === null &&
          (entry.kind === 'account' || entry.kind === 'liability' || entry.kind === 'category' || entry.kind === 'platform')
        ) {
          continue;
        }
        overlayLiveDocIntoSnapshot(txBase, entry.kind, entry.id, liveData);
      }

      const reconciled = applyLedgerOperations(txBase, ops, {
        skipVersionCheck: options?.skipVersionCheck ?? false,
      });

      const userRef = doc(db, 'users', uid);
      tx.set(
        userRef,
        toFirestoreUserDoc(uid, reconciled.snapshot.user, reconciled.snapshot.serverSeq, liveUser?.createdAt),
        { merge: false }
      );

      for (const upsert of reconciled.upserts) {
        const ref = getDocRefForKind(uid, upsert.kind, upsert.id);
        const readKey = upsert.kind === 'preferences' ? 'preferences:main' : `${upsert.kind}:${upsert.id}`;
        const existingDoc = readResults.get(readKey) ?? null;
        tx.set(
          ref,
          toFirestoreSubdoc(uid, upsert.kind, upsert.record as Record<string, unknown>, existingDoc?.createdAt),
          { merge: false }
        );
      }

      for (const del of reconciled.deletes) {
        const ref = getDocRefForKind(uid, del.kind, del.id);
        const readKey = `${del.kind}:${del.id}`;
        const existingDoc = readResults.get(readKey) ?? null;
        if (existingDoc) {
          tx.delete(ref);
        }
      }

      return reconciled.snapshot;
    });

    return resultSnapshot;
  } catch (err) {
    wrapFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeFirestoreLedger(
  uid: string,
  fallbackUser: UserProfile,
  onSnapshotUpdate: (snapshot: LedgerSnapshot) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  let active = true;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let initializedCount = 0;

  const state: {
    user: UserProfile;
    serverSeq: number;
    accounts: FinancialAccountRecord[];
    liabilities: LiabilityAccountRecord[];
    transactions: TransactionRecord[];
    futureExpenses: FutureExpenseRecord[];
    deliveries: DeliveryRecord[];
    categories: CategoryRecord[];
    transfers: FundTransferRecord[];
    adjustments: BalanceAdjustmentRecord[];
    repayments: RepaymentRecord[];
    platforms: ShoppingPlatformRecord[];
    preferences: TrackerPreferences;
  } = {
    user: { ...fallbackUser, id: uid },
    serverSeq: 1,
    accounts: [],
    liabilities: [],
    transactions: [],
    futureExpenses: [],
    deliveries: [],
    categories: [],
    transfers: [],
    adjustments: [],
    repayments: [],
    platforms: [],
    preferences: { theme: 'light', monthlyBudgetCentavos: null, version: 1 },
  };

  const seenStreams = new Set<string>();
  const scheduleEmit = (streamKey: string) => {
    seenStreams.add(streamKey);
    initializedCount = seenStreams.size;
    if (initializedCount < 11) return; // wait until initial batch settles
    if (!active) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (!active) return;
      const snap = normalizeLedgerSnapshot(
        {
          user: state.user,
          accounts: state.accounts.length > 0 ? state.accounts : undefined,
          liabilities: state.liabilities.length > 0 ? state.liabilities : undefined,
          transactions: state.transactions,
          futureExpenses: state.futureExpenses,
          deliveries: state.deliveries,
          categories: state.categories.length > 0 ? state.categories : undefined,
          transfers: state.transfers,
          adjustments: state.adjustments,
          repayments: state.repayments,
          platforms: state.platforms.length > 0 ? state.platforms : undefined,
          preferences: state.preferences,
          serverSeq: state.serverSeq,
        },
        state.user
      );
      onSnapshotUpdate(snap);
    }, 120);
  };

  const handleErr = (path: string) => (err: unknown) => {
    if (!active) return;
    if (isFirestorePermissionError(err)) {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
      return;
    }
    onError(err);
  };

  const unsubs: Unsubscribe[] = [
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          state.serverSeq = typeof d.serverSeq === 'number' ? d.serverSeq : state.serverSeq;
          state.user = {
            ...state.user,
            id: uid,
            trackerOwnerName: typeof d.trackerOwnerName === 'string' ? d.trackerOwnerName : state.user.trackerOwnerName,
            username: typeof d.username === 'string' ? d.username : state.user.username,
            usernameNormalized:
              typeof d.usernameNormalized === 'string' ? d.usernameNormalized : state.user.usernameNormalized,
            updatedAt: toIsoString(d.updatedAt, state.user.updatedAt),
          };
        }
        scheduleEmit('user');
      },
      handleErr(`users/${uid}`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'accounts'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.accounts = snap.docs.map((d) => docToClientRecord<FinancialAccountRecord>(d.data()));
        scheduleEmit('accounts');
      },
      handleErr(`users/${uid}/accounts`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'liabilities'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.liabilities = snap.docs.map((d) => docToClientRecord<LiabilityAccountRecord>(d.data()));
        scheduleEmit('liabilities');
      },
      handleErr(`users/${uid}/liabilities`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'transactions'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.transactions = snap.docs.map((d) => docToClientRecord<TransactionRecord>(d.data()));
        scheduleEmit('transactions');
      },
      handleErr(`users/${uid}/transactions`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'futureExpenses'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.futureExpenses = snap.docs.map((d) => docToClientRecord<FutureExpenseRecord>(d.data()));
        scheduleEmit('futureExpenses');
      },
      handleErr(`users/${uid}/futureExpenses`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'deliveries'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.deliveries = snap.docs.map((d) => docToClientRecord<DeliveryRecord>(d.data()));
        scheduleEmit('deliveries');
      },
      handleErr(`users/${uid}/deliveries`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'categories'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.categories = snap.docs.map((d) => docToClientRecord<CategoryRecord>(d.data()));
        scheduleEmit('categories');
      },
      handleErr(`users/${uid}/categories`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'transfers'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.transfers = snap.docs.map((d) => docToClientRecord<FundTransferRecord>(d.data()));
        scheduleEmit('transfers');
      },
      handleErr(`users/${uid}/transfers`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'adjustments'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.adjustments = snap.docs.map((d) => docToClientRecord<BalanceAdjustmentRecord>(d.data()));
        scheduleEmit('adjustments');
      },
      handleErr(`users/${uid}/adjustments`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'repayments'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.repayments = snap.docs.map((d) => docToClientRecord<RepaymentRecord>(d.data()));
        scheduleEmit('repayments');
      },
      handleErr(`users/${uid}/repayments`)
    ),
    onSnapshot(
      query(collection(db, 'users', uid, 'platforms'), limit(SUBCOLLECTION_LIMIT)),
      (snap) => {
        state.platforms = snap.docs.map((d) => docToClientRecord<ShoppingPlatformRecord>(d.data()));
        scheduleEmit('platforms');
      },
      handleErr(`users/${uid}/platforms`)
    ),
    onSnapshot(
      doc(db, 'users', uid, 'preferences', 'main'),
      (snap) => {
        if (snap.exists()) {
          state.preferences = docToClientRecord<TrackerPreferences>(snap.data());
        }
        scheduleEmit('preferences');
      },
      handleErr(`users/${uid}/preferences/main`)
    ),
  ];

  return () => {
    active = false;
    if (debounceTimer) clearTimeout(debounceTimer);
    for (const unsub of unsubs) {
      unsub();
    }
  };
}
