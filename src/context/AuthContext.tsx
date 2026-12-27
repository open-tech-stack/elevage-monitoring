'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService, type Me } from '@/services/auth.service';
import { getSession, setSession, type Session } from '@/lib/session';
import { useApi } from '@/hooks/useApi';
import { realMode } from '@/lib/api/config';
import { http } from '@/lib/api/real/http';
import { setTokens } from '@/lib/api/real/tokens';
import type { Role } from '@/types';

interface AuthValue {
  ready: boolean;
  me: Me | null;
  role: Role | null;
  farmId: string | null;
  login: (phone: string, code: string) => Promise<Role>;
  register: (input: { name: string; phone: string; code: string }) => Promise<void>;
  logout: () => void;
  switchFarm: (farmId: string) => void;
}
const AuthContext = createContext<AuthValue | null>(null);

const roleIn = (me: Me, farmId: string | null): Role =>
  me.user.isPlatform ? 'platform' : me.memberships.find((m) => m.farmId === farmId)?.role ?? me.memberships[0]?.role ?? 'admin';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setState] = useState<Session | null | undefined>(undefined);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- la session n'existe que côté navigateur
  useEffect(() => { setState(getSession()); }, []);

  const save = useCallback((s: Session | null) => { setSession(s); setState(s); }, []);
  const { data: me, error } = useApi(session ? `me:${session.userId}` : null, authService.me);
  useEffect(() => { if (error) save(null); }, [error, save]);

  const farmId = me ? (me.farms.some((f) => f.id === session?.farmId) ? session!.farmId : me.farms[0]?.id ?? null) : null;

  const open = useCallback(async (userId: string) => {
    setSession({ userId, farmId: null });
    const profile = await authService.me();
    const id = profile.farms[0]?.id ?? null;
    save({ userId, farmId: id });
    return roleIn(profile, id);
  }, [save]);

  const value: AuthValue = {
    ready: session === null || (session !== undefined && !!me),
    me,
    role: me ? roleIn(me, farmId) : null,
    farmId,
    login: async (phone, code) => open((await authService.login(phone, code)).userId),
    register: async (input) => { await open((await authService.register(input)).userId); },
    logout: () => {
      // Le serveur ferme la session ; on n'attend pas sa réponse pour déconnecter l'écran.
      if (realMode) { void http('POST', '/auth/logout', {}).catch(() => undefined); setTokens(null); }
      save(null);
    },
    switchFarm: (id) => session && save({ ...session, farmId: id }),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('AuthProvider manquant');
  return ctx;
}
