import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../services/api';
import type { UserProfile } from '../types/finance';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  sessionId: string | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  enterWithName: (name: string) => Promise<UserProfile>;
  login: (username: string, password: string) => Promise<UserProfile>;
  register: (username: string, password: string, trackerOwnerName?: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  forceDropSession: (notice?: string) => void;
  changeUsername: (newUsername: string, currentPassword: string) => Promise<UserProfile>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
    revokeAllSessions?: boolean
  ) => Promise<{ signedOutCurrent: boolean }>;
  revokeOtherSessions: () => Promise<number>;
  updateTrackerOwnerName: (trackerOwnerName: string) => Promise<UserProfile>;
  setAuthenticatedUser: (user: UserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api
      .getSession(controller.signal)
      .then(async (res) => {
        if (controller.signal.aborted) return;
        if (res.authenticated && res.user) {
          setUser(res.user);
          setSessionId(res.sessionId ?? null);
          setStatus('authenticated');
        } else {
          try {
            const enterRes = await api.enterWithName('KwartaKo User');
            if (controller.signal.aborted) return;
            setUser(enterRes.user);
            setSessionId(enterRes.sessionId);
            setStatus('authenticated');
          } catch {
            if (controller.signal.aborted) return;
            setUser(null);
            setSessionId(null);
            setStatus('unauthenticated');
          }
        }
      })
      .catch(async (err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          setSessionNotice(err.message);
        }
        try {
          const enterRes = await api.enterWithName('KwartaKo User');
          if (controller.signal.aborted) return;
          setUser(enterRes.user);
          setSessionId(enterRes.sessionId);
          setStatus('authenticated');
        } catch {
          if (controller.signal.aborted) return;
          setUser(null);
          setSessionId(null);
          setStatus('unauthenticated');
        }
      });
    return () => controller.abort();
  }, []);

  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);

  const enterWithName = useCallback(async (name: string) => {
    const res = await api.enterWithName(name);
    setSessionNotice(null);
    setUser(res.user);
    setSessionId(res.sessionId);
    setStatus('authenticated');
    return res.user;
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.login({ username, password });
    setSessionNotice(null);
    setUser(res.user);
    setSessionId(res.sessionId);
    setStatus('authenticated');
    return res.user;
  }, []);

  const register = useCallback(async (username: string, password: string, trackerOwnerName?: string) => {
    const res = await api.register({ username, password, trackerOwnerName });
    setSessionNotice(null);
    setUser(res.user);
    setSessionId(res.sessionId);
    setStatus('authenticated');
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Even if offline, clear local workspace session state immediately
    }
    setUser(null);
    setSessionId(null);
    setStatus('unauthenticated');
  }, []);

  const forceDropSession = useCallback((notice?: string) => {
    if (notice) setSessionNotice(notice);
    setUser(null);
    setSessionId(null);
    setStatus('unauthenticated');
  }, []);

  const changeUsername = useCallback(async (newUsername: string, currentPassword: string) => {
    const res = await api.changeUsername({ newUsername, currentPassword });
    setUser(res.user);
    return res.user;
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string, revokeAllSessions = false) => {
      const res = await api.changePassword({ currentPassword, newPassword, revokeAllSessions });
      if (res.signedOutCurrent) {
        setSessionNotice('Your workspace session was reset. Enter your name to continue.');
        setUser(null);
        setSessionId(null);
        setStatus('unauthenticated');
      } else if (res.sessionId) {
        setSessionId(res.sessionId);
      }
      return { signedOutCurrent: res.signedOutCurrent };
    },
    []
  );

  const revokeOtherSessions = useCallback(async () => {
    const res = await api.revokeOtherSessions();
    return res.revokedCount;
  }, []);

  const updateTrackerOwnerName = useCallback(async (trackerOwnerName: string) => {
    const res = await api.updateProfile({ trackerOwnerName });
    setUser(res.user);
    return res.user;
  }, []);

  const setAuthenticatedUser = useCallback((nextUser: UserProfile) => {
    setUser(nextUser);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionId,
      sessionNotice,
      clearSessionNotice,
      enterWithName,
      login,
      register,
      logout,
      forceDropSession,
      changeUsername,
      changePassword,
      revokeOtherSessions,
      updateTrackerOwnerName,
      setAuthenticatedUser,
    }),
    [
      status,
      user,
      sessionId,
      sessionNotice,
      clearSessionNotice,
      enterWithName,
      login,
      register,
      logout,
      forceDropSession,
      changeUsername,
      changePassword,
      revokeOtherSessions,
      updateTrackerOwnerName,
      setAuthenticatedUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
