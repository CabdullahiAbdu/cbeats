import { Logger } from './Logger';

import { useAuthStore } from '../stores/useAuthStore';

async function getAuthToken(): Promise<string> {
  const token = useAuthStore.getState().token;
  if (!token) throw new Error("No authentication token found");
  return token;
}

/**
 * apiClient.ts — Zentralisierter HTTP-Client für die VPS API (R2 Gateway).
 * Ersetzt 4 separate API_URL-Definitionen und duplizierte fetch()-Aufrufe.
 * 
 * 🛡️ SECURITY: AbortSignal.timeout(30s) auf allen Requests.
 * 🛡️ SECURITY: API_URL aus .env statt hardcoded.
 */

const API_URL = (import.meta as any).env?.VITE_API_URL || 'https://api.vcserver.me';

/** Standard-Timeout für alle API-Requests (30 Sekunden). */
const REQUEST_TIMEOUT_MS = 30_000;
/** Upload-Timeout: 5 Minuten (große Dateien brauchen länger). */
const UPLOAD_TIMEOUT_MS = 300_000;

export async function apiUploadPresign(payload: { 
  encryptedDisplayName: string, 
  aiBpm?: number, 
  aiKey?: string,
  parentId?: string,
  treeMac?: string,
  contentType: string 
}): Promise<{ uploadUrl: string, fileId: string }> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/upload/presign`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Presign failed (${res.status})`);
  return res.json();
}

export async function apiUploadBatchPresign(payload: {
  locators: string[]
}): Promise<{ pendingLocators: { locator: string, uploadUrl: string }[] }> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/upload/batch`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Batch presign failed (${res.status})`);
  return res.json();
}

export async function apiUploadFinalize(payload: { fileId: string, originalSize: number, encryptedSize: number, encryptedDek: string, encryptedManifest: string, locators: string[] }): Promise<void> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/upload/finalize`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Finalize failed (${res.status})`);
}

export async function apiCreateFolder(payload: { id: string, encryptedDisplayName: string, encryptedManifest?: string, parentId?: string, treeMac: string }): Promise<{ folderId: string }> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/vault/folders`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Create folder failed (${res.status})`);
  return res.json();
}

export async function apiGetVaultObjects(parentId?: string): Promise<{ data: any[] }> {
  const token = await getAuthToken();
  const url = new URL(`${API_URL}/api/vault`);
  if (parentId) {
    url.searchParams.append('parent_id', parentId);
  }
  const res = await fetch(url.toString(), {
    headers: {
      'Authorization': `Bearer ${token}`
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Get vault objects failed (${res.status})`);
  return res.json();
}

interface DownloadOptions {
  storagePath: string;
  /** Optional: Range Header für VFS v2.0 Archive */
  rangeStart?: number;
  rangeEnd?: number;
}

/** Verschlüsselten Datenstrom von R2 herunterladen. */
export async function apiDownload(opts: DownloadOptions): Promise<Response> {
  const token = await getAuthToken();

  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'x-storage-path': opts.storagePath,
  };

  if (opts.rangeStart !== undefined && opts.rangeEnd !== undefined) {
    headers['Range'] = `bytes=${opts.rangeStart}-${opts.rangeEnd}`;
  }

  const res = await fetch(`${API_URL}/download`, {
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
  return res;
}

/** Datei aus R2 löschen. */
export async function apiDelete(storagePath: string): Promise<Response> {
  const token = await getAuthToken();

  const res = await fetch(`${API_URL}/delete`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
      'x-storage-path': storagePath,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    Logger.error(`Delete failed for ${storagePath.substring(0, 20)}... (${res.status})`);
  }

  return res;
}

export async function apiGetDownloadUrl(fileId: string): Promise<{ downloadUrl: string }> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/vault/${fileId}/download`, {
    headers: {
      'Authorization': `Bearer ${token}`
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`Failed to get download URL: ${res.statusText}`);
  }
  
  return res.json();
}

export async function apiStreamBatchPresign(payload: {
  locators: string[]
}): Promise<{ chunkUrls: { locator: string, presignedUrl: string, expiresAt: number }[] }> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/stream/presign-batch`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Batch stream presign failed (${res.status})`);
  return res.json();
}
