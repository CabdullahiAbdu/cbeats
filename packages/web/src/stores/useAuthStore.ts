import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
  id: string;
  email?: string;
  username?: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  masterKey: number[] | null;
  setAuth: (token: string, user: User, masterKey?: number[] | null) => void;
  setMasterKey: (masterKey: number[] | null) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      isAuthenticated: false,
      masterKey: null,
      setAuth: (token, user, masterKey = null) =>
        set({ token, user, isAuthenticated: true, masterKey }),
      setMasterKey: (masterKey) => set({ masterKey }),
      clearAuth: () => {
        const prev = get().masterKey;
        if (prev) {
          prev.fill(0);
        }
        set({ token: null, user: null, isAuthenticated: false, masterKey: null });
      },
    }),
    {
      name: 'cbeats-auth-storage',
      // Security: Never persist the decrypted masterKey to localStorage.
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);
