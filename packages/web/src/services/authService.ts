import { deriveKeys, generateInitialKeys, unwrapMasterKey } from '../workers/cryptoClient';
import { Logger } from '../lib/Logger';
import { loginLimiter } from '../lib/rateLimiter';
import { useAuthStore } from '../stores/useAuthStore';

const API_URL = (import.meta as any).env?.VITE_API_URL || 'http://localhost:4000';

export interface SignupResult {
  success: boolean;
  mnemonic?: string;
  error?: string;
}

export interface LoginResult {
  success: boolean;
  error?: string;
}

/**
 * Registers a user via the Go backend using client-side WASM Zero-Knowledge key generation.
 */
export async function signUpUser(email: string, password: string, username: string): Promise<SignupResult> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const emailSalt = btoa(normalizedEmail);

    const initKeys = await generateInitialKeys(password, emailSalt);
    try {
      const encrypted_pk_password = `${initKeys.encryptedMasterKey.nonce}:${initKeys.encryptedMasterKey.ciphertext}`;
      const encrypted_pk_mnemonic = `${initKeys.encryptedMnemonic.nonce}:${initKeys.encryptedMnemonic.ciphertext}`;

      const res = await fetch(`${API_URL}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          password: initKeys.authHash,
          username,
          x25519_public_key: initKeys.publicKeys.x25519,
          mlkem_public_key: initKeys.publicKeys.mlkem,
          encrypted_pk_password,
          encrypted_pk_mnemonic,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Signup failed with status ${res.status}`);
      }

      await res.json().catch(() => ({}));

      return {
        success: true,
        mnemonic: initKeys.mnemonic,
      };
    } finally {
      if (Array.isArray(initKeys?.masterKey)) {
        initKeys.masterKey.fill(0);
      }
    }
  } catch (err: any) {
    Logger.error(`Signup failed: ${err.message}`);
    return {
      success: false,
      error: err.message,
    };
  }
}

/**
 * Logs in via the Go backend proxy, derives keys locally in WASM, and stores the unwrapped Master Key in memory.
 */
export async function loginUser(email: string, password: string): Promise<LoginResult> {
  const limit = loginLimiter.check();
  if (!limit.allowed) {
    const secs = Math.ceil(limit.retryAfterMs / 1000);
    return { success: false, error: `Zu viele Versuche. Bitte warte ${secs} Sekunden.` };
  }

  try {
    Logger.debug('Login process started.');
    const normalizedEmail = email.trim().toLowerCase();
    const emailSalt = btoa(normalizedEmail);

    const derivedKey = await deriveKeys(password, emailSalt);
    const authHashBytes = derivedKey.slice(0, 32);
    const cryptoKeyBytes = derivedKey.slice(32, 64);
    const authHashB64 = btoa(String.fromCharCode(...authHashBytes));

    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail, password: authHashB64 }),
    });

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error || 'Login failed');
    }

    const data = await res.json();
    if (!data?.keys?.encrypted_pk_password) {
      throw new Error('Missing vault encryption keys from server');
    }

    const masterKey = await unwrapMasterKey(cryptoKeyBytes, data.keys.encrypted_pk_password);
    loginLimiter.reset();

    useAuthStore.getState().setAuth(
      data.token,
      {
        id: data.user.id,
        email: normalizedEmail,
      },
      masterKey
    );

    Logger.debug('Master Key successfully unwrapped. Vault unlocked.');
    return { success: true };
  } catch (err: any) {
    Logger.error(`Login failed: ${err.message}`);
    return { success: false, error: err.message };
  }
}
