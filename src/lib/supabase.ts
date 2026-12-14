import {
  createClient,
  type AuthChangeEvent,
  type Session,
  type SupabaseClient,
  type User,
} from '@supabase/supabase-js';

function getEnvVar(key: string): string | undefined {
  if (typeof import.meta !== 'undefined' && import.meta && import.meta.env && typeof import.meta.env[key] === 'string') {
    return import.meta.env[key];
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key];
  }
  return undefined;
}

const supabaseUrl = getEnvVar('VITE_SUPABASE_URL');
const supabaseAnonKey = getEnvVar('VITE_SUPABASE_ANON_KEY');

export const isSupabaseConfigured = Boolean(
  typeof supabaseUrl === 'string' &&
    supabaseUrl.trim() !== '' &&
    typeof supabaseAnonKey === 'string' &&
    supabaseAnonKey.trim() !== ''
);

export function getSupabaseProjectRef(): string {
  if (!supabaseUrl) return '';
  try {
    const parsed = new URL(supabaseUrl);
    return parsed.hostname.split('.')[0] || '';
  } catch {
    return '';
  }
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return cachedClient;
}

export interface SupabaseHealthResult {
  connected: boolean;
  latencyMs: number;
  projectRef: string;
  error?: string;
  authenticatedUserId?: string;
}

/**
 * Performs a live ping against the Supabase database to verify connectivity and latency.
 * Safe to execute at any time; respects RLS policies.
 */
export async function checkSupabaseHealth(): Promise<SupabaseHealthResult> {
  const client = getSupabaseClient();
  const projectRef = getSupabaseProjectRef();

  if (!client) {
    return {
      connected: false,
      latencyMs: 0,
      projectRef,
      error: 'Supabase credentials are not configured in environment variables.',
    };
  }

  const start = performance.now();
  try {
    // Ping public.financial_accounts with limit 1
    const { data: sessionData } = await client.auth.getSession();
    const { error } = await client.from('financial_accounts').select('id').limit(1);

    const latencyMs = Math.round(performance.now() - start);

    if (error) {
      return {
        connected: false,
        latencyMs,
        projectRef,
        error: error.message,
        authenticatedUserId: sessionData?.session?.user?.id,
      };
    }

    return {
      connected: true,
      latencyMs,
      projectRef,
      authenticatedUserId: sessionData?.session?.user?.id,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      connected: false,
      latencyMs,
      projectRef,
      error: err instanceof Error ? err.message : 'Network error communicating with Supabase.',
    };
  }
}

/**
 * Supabase Auth Methods
 */
export async function signUpWithSupabase(email: string, password: string): Promise<{
  user: User | null;
  session: Session | null;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const { data, error } = await client.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    return { user: null, session: null, error: error.message };
  }

  return { user: data.user, session: data.session };
}

export async function signInWithSupabase(email: string, password: string): Promise<{
  user: User | null;
  session: Session | null;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    return { user: null, session: null, error: error.message };
  }

  return { user: data.user, session: data.session };
}

export async function signOutFromSupabase(): Promise<{ error?: string }> {
  const client = getSupabaseClient();
  if (!client) return {};

  const { error } = await client.auth.signOut();
  if (error) {
    return { error: error.message };
  }
  return {};
}

export async function getSupabaseSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session;
}

export function onSupabaseAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void
): (() => void) | null {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data } = client.auth.onAuthStateChange(callback);
  return () => {
    data.subscription.unsubscribe();
  };
}
