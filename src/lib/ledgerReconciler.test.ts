import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LedgerConflictError,
  applyLedgerOperations,
  createEmptyLedgerSnapshot,
  mergeSnapshotsNonDestructive,
} from './ledgerReconciler.ts';
import type { UserProfile } from '../types/finance.ts';

const TEST_USER: UserProfile = {
  id: 'usr-test-1',
  username: 'Test User',
  usernameNormalized: 'test user',
  trackerOwnerName: 'Test User',
  createdAt: '2026-03-01T00:00:00.000Z',
  updatedAt: '2026-03-01T00:00:00.000Z',
};

describe('ledgerReconciler', () => {
  it('reconciles income, expense add/edit/delete against account balance without duplicates', () => {
    const base = createEmptyLedgerSnapshot(TEST_USER, '2026-03-01T00:00:00.000Z');

    // Add income of PHP 1,000.00 to GCash
    const r1 = applyLedgerOperations(base, [
      {
        kind: 'transaction',
        action: 'upsert',
        recordId: 'inc-1',
        payload: {
          type: 'income',
          description: 'Freelance Project',
          amountCentavos: 100000,
          date: '2026-03-02',
          category: 'Freelance Income',
          notes: '',
          accountId: 'acc-gcash',
        },
      },
    ]);
    assert.equal(r1.snapshot.transactions.length, 1);
    assert.equal(r1.snapshot.accounts.find((a) => a.id === 'acc-gcash')?.balanceCentavos, 100000);

    // Add expense of PHP 250.00 from GCash
    const r2 = applyLedgerOperations(r1.snapshot, [
      {
        kind: 'transaction',
        action: 'upsert',
        recordId: 'exp-1',
        payload: {
          type: 'expense',
          description: 'Coffee Beans',
          amountCentavos: 25000,
          date: '2026-03-03',
          category: 'Food & Dining',
          notes: '',
          accountId: 'acc-gcash',
        },
      },
    ]);
    assert.equal(r2.snapshot.accounts.find((a) => a.id === 'acc-gcash')?.balanceCentavos, 75000);

    // Edit expense to PHP 400.00 -> GCash should become 600.00
    const r3 = applyLedgerOperations(r2.snapshot, [
      {
        kind: 'transaction',
        action: 'upsert',
        recordId: 'exp-1',
        expectedVersion: 1,
        payload: {
          type: 'expense',
          description: 'Coffee Beans Updated',
          amountCentavos: 40000,
          date: '2026-03-03',
          category: 'Food & Dining',
          notes: 'Updated',
          accountId: 'acc-gcash',
        },
      },
    ]);
    assert.equal(r3.snapshot.transactions.filter((t) => t.id === 'exp-1').length, 1);
    assert.equal(r3.snapshot.accounts.find((a) => a.id === 'acc-gcash')?.balanceCentavos, 60000);
    assert.equal(r3.snapshot.transactions.find((t) => t.id === 'exp-1')?.version, 2);

    // Delete expense -> GCash returns to 1000.00
    const r4 = applyLedgerOperations(r3.snapshot, [
      {
        kind: 'transaction',
        action: 'delete',
        recordId: 'exp-1',
        expectedVersion: 2,
        payload: {},
      },
    ]);
    assert.equal(r4.snapshot.transactions.some((t) => t.id === 'exp-1'), false);
    assert.equal(r4.snapshot.accounts.find((a) => a.id === 'acc-gcash')?.balanceCentavos, 100000);
  });

  it('detects version conflicts and refuses silent overwrite', () => {
    const base = createEmptyLedgerSnapshot(TEST_USER);
    const r1 = applyLedgerOperations(base, [
      {
        kind: 'transaction',
        action: 'upsert',
        recordId: 'exp-conflict',
        payload: {
          type: 'expense',
          description: 'Internet Bill',
          amountCentavos: 150000,
          date: '2026-03-05',
          category: 'Bills & Utilities',
          notes: '',
        },
      },
    ]);
    const r2 = applyLedgerOperations(r1.snapshot, [
      {
        kind: 'transaction',
        action: 'upsert',
        recordId: 'exp-conflict',
        expectedVersion: 1,
        payload: {
          type: 'expense',
          description: 'Internet Bill v2',
          amountCentavos: 160000,
          date: '2026-03-05',
          category: 'Bills & Utilities',
          notes: '',
        },
      },
    ]);

    assert.throws(
      () =>
        applyLedgerOperations(r2.snapshot, [
          {
            kind: 'transaction',
            action: 'upsert',
            recordId: 'exp-conflict',
            expectedVersion: 1,
            payload: {
              type: 'expense',
              description: 'Stale Device Edit',
              amountCentavos: 170000,
              date: '2026-03-05',
              category: 'Bills & Utilities',
              notes: '',
            },
          },
        ]),
      (err) => err instanceof LedgerConflictError && err.conflict.recordId === 'exp-conflict'
    );
  });

  it('handles loan creation proceeds, repayments, and interest entries atomically', () => {
    const base = createEmptyLedgerSnapshot(TEST_USER);
    const r1 = applyLedgerOperations(base, [
      {
        kind: 'liability',
        action: 'upsert',
        recordId: 'loan-1',
        payload: {
          name: 'BPI Personal Loan',
          kind: 'loan',
          institutionKey: 'bpi',
          originalPrincipalCentavos: 500000,
          depositAccountId: 'acc-bpi',
          proceedsDate: '2026-03-01',
          notes: 'Home repair',
        },
      },
    ]);
    assert.equal(r1.snapshot.accounts.find((a) => a.id === 'acc-bpi')?.balanceCentavos, 500000);
    assert.equal(r1.snapshot.transactions.some((t) => t.id === 'tx-loan-loan-1' && t.txSubtype === 'loan_proceeds'), true);

    const r2 = applyLedgerOperations(r1.snapshot, [
      {
        kind: 'repayment',
        action: 'upsert',
        recordId: 'rep-1',
        payload: {
          liabilityId: 'loan-1',
          sourceAccountId: 'acc-bpi',
          principalCentavos: 100000,
          interestFeeCentavos: 5000,
          date: '2026-03-10',
          notes: 'First installment',
        },
      },
    ]);
    assert.equal(r2.snapshot.accounts.find((a) => a.id === 'acc-bpi')?.balanceCentavos, 395000);
    assert.equal(r2.snapshot.liabilities.find((l) => l.id === 'loan-1')?.outstandingCentavos, 400000);
    assert.equal(r2.snapshot.liabilities.find((l) => l.id === 'loan-1')?.repaidCentavos, 100000);
    assert.equal(r2.snapshot.transactions.some((t) => t.id === 'tx-int-rep-1' && t.txSubtype === 'repayment_interest'), true);
  });

  it('merges snapshots non-destructively without losing unique records or non-zero balances', () => {
    const local = createEmptyLedgerSnapshot(TEST_USER, '2026-03-01T00:00:00.000Z');
    const localUpdated = applyLedgerOperations(local, [
      {
        kind: 'transaction',
        action: 'upsert',
        recordId: 'exp-local',
        payload: {
          type: 'expense',
          description: 'Local Coffee',
          amountCentavos: 12000,
          date: '2026-03-04',
          category: 'Food & Dining',
          notes: '',
          accountId: 'acc-cash',
        },
      },
    ]).snapshot;

    const cloud = createEmptyLedgerSnapshot(TEST_USER, '2026-03-01T00:00:00.000Z');
    const cloudUpdated = applyLedgerOperations(cloud, [
      {
        kind: 'transaction',
        action: 'upsert',
        recordId: 'inc-cloud',
        payload: {
          type: 'income',
          description: 'Cloud Bonus',
          amountCentavos: 200000,
          date: '2026-03-05',
          category: 'Bonus',
          notes: '',
          accountId: 'acc-bpi',
        },
      },
    ]).snapshot;

    const merged = mergeSnapshotsNonDestructive(cloudUpdated, localUpdated, TEST_USER);
    assert.equal(merged.transactions.length, 2);
    assert.equal(merged.transactions.some((t) => t.id === 'exp-local'), true);
    assert.equal(merged.transactions.some((t) => t.id === 'inc-cloud'), true);
    assert.equal(merged.accounts.find((a) => a.id === 'acc-cash')?.balanceCentavos, -12000);
    assert.equal(merged.accounts.find((a) => a.id === 'acc-bpi')?.balanceCentavos, 200000);
  });
});
