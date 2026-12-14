import type {
  AmbiguousMatch,
  ConflictRecordItem,
  LedgerSnapshot,
  LegacyLocalBundle,
  MigrationVerificationReport,
  PendingSyncOperation,
  UserProfile,
} from '../types/finance';

export class ApiError extends Error {
  status: number;
  code: string;
  conflict?: Omit<ConflictRecordItem, 'id' | 'opId' | 'detectedAt'>;

  constructor(
    message: string,
    status: number,
    code = 'API_ERROR',
    conflict?: Omit<ConflictRecordItem, 'id' | 'opId' | 'detectedAt'>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.conflict = conflict;
  }
}

async function request<T>(
  url: string,
  options: RequestInit & { signal?: AbortSignal } = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'KwartaKo');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError('Network connection unavailable.', 0, 'NETWORK_ERROR');
  }

  const text = await response.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    const message =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed (${response.status})`;
    const code = typeof data.code === 'string' ? data.code : 'API_ERROR';
    const conflict = data.conflict as Omit<ConflictRecordItem, 'id' | 'opId' | 'detectedAt'> | undefined;
    throw new ApiError(message, response.status, code, conflict);
  }

  return data as T;
}

export const api = {
  getSession(signal?: AbortSignal) {
    return request<{ authenticated: boolean; user: UserProfile | null; sessionId?: string }>(
      '/api/auth/session',
      { method: 'GET', signal }
    );
  },

  enterWithName(name: string) {
    return request<{ user: UserProfile; sessionId: string }>('/api/auth/enter', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },

  register(payload: { username: string; password: string; trackerOwnerName?: string }) {
    return request<{ user: UserProfile; sessionId: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { username: string; password: string }) {
    return request<{ user: UserProfile; sessionId: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  changeUsername(payload: { newUsername: string; currentPassword: string }) {
    return request<{ user: UserProfile }>('/api/account/change-username', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  changePassword(payload: { currentPassword: string; newPassword: string; revokeAllSessions?: boolean }) {
    return request<{ ok: boolean; signedOutCurrent: boolean; sessionId?: string }>(
      '/api/account/change-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  revokeOtherSessions() {
    return request<{ ok: boolean; revokedCount: number }>('/api/account/revoke-other-sessions', {
      method: 'POST',
    });
  },

  updateProfile(payload: { trackerOwnerName: string }) {
    return request<{ user: UserProfile }>('/api/account/profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getLedger(signal?: AbortSignal) {
    return request<LedgerSnapshot>('/api/ledger', { method: 'GET', signal });
  },

  mutateSync(
    payload: {
      opId: string;
      clientId: string;
      operations: Array<{
        kind: PendingSyncOperation['kind'];
        action: PendingSyncOperation['action'];
        recordId: string;
        payload: unknown;
        expectedVersion?: number;
      }>;
    },
    signal?: AbortSignal
  ) {
    return request<{ ok: boolean; seq: number; results: unknown[] }>('/api/sync/mutate', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    });
  },

  analyzeMigration(bundle: LegacyLocalBundle) {
    return request<{
      destinationUser: UserProfile;
      cloudExistingCounts: {
        transactions: number;
        futureExpenses: number;
        deliveries: number;
        categories: number;
      };
      sourceCounts: {
        transactions: number;
        futureExpenses: number;
        deliveries: number;
        categories: number;
      };
      sourceTotals: {
        incomeCentavos: number;
        expenseCentavos: number;
        futureExpectedCentavos: number;
        deliveryCentavos: number;
      };
      alreadyImportedByIdCount: number;
      ambiguousMatches: AmbiguousMatch[];
    }>('/api/migration/analyze', {
      method: 'POST',
      body: JSON.stringify({ bundle }),
    });
  },

  importMigration(payload: {
    batchId: string;
    sourceLabel: string;
    bundle: LegacyLocalBundle;
    importBudget: boolean;
    ambiguousDecisions: Record<string, 'skip' | 'import_as_new'>;
    chunkIndex?: number;
    isFinalChunk?: boolean;
  }) {
    return request<{
      ok: boolean;
      batchId: string;
      status: 'in_progress' | 'completed';
      importedCounts: {
        transactions: number;
        futureExpenses: number;
        deliveries: number;
        categories: number;
      };
      skippedById: number;
      ambiguousSkipped: number;
      seq: number;
    }>('/api/migration/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyMigration(batchId: string) {
    return request<MigrationVerificationReport>(`/api/migration/${encodeURIComponent(batchId)}/verify`, {
      method: 'GET',
    });
  },
};
