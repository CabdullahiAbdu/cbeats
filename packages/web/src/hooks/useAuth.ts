import { useState } from 'react';
import { loginUser } from '../services/authService';
import { useAuthStore } from '../stores/useAuthStore';

export const useAuth = () => {
  const { isAuthenticated, clearAuth } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

    const login = async (email: string, pass: string): Promise<boolean> => {
        setLoading(true);
        setError('');

        try {
            const result = await loginUser(email, pass);
            if (result?.success) {
                return true;
            }

            setError(result?.error || 'Login failed. Please check your credentials.');
            return false;
        } catch (err: any) {
            setError(err?.message || 'Login failed. Please try again.');
            return false;
        } finally {
            setLoading(false);
        }
    };

  const logout = () => {
      clearAuth();
  };

  return {
      isAuthenticated,
      loading,
      error,
      login,
      logout,
      setError
  };
};