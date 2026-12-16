import { create } from 'zustand';
import { apiGetVaultObjects } from '../lib/apiClient';

export interface VaultFile {
    id: string;
    name: string;
    size: number;
    type: 'audio' | 'project' | 'folder';
    bpm?: number;
    key?: string;
    createdAt: string;
    parentId?: string;
    dekBytes?: Uint8Array;
    metadata?: any;
}

interface VaultState {
    files: VaultFile[];
    isLoading: boolean;
    currentParentId?: string;
    folderStack: {id: string, name: string}[];
    
    // Actions
    fetchVault: (masterKey: number[], parentId?: string) => Promise<void>;
    enterFolder: (folderId: string, folderName: string, masterKey: number[]) => Promise<void>;
    navigateUp: (masterKey: number[]) => Promise<void>;
    getTrackDetails: (id: string) => VaultFile | undefined;
}

let cryptoWorker: Worker | null = null;
function getCryptoWorker() {
  if (!cryptoWorker) {
    cryptoWorker = new Worker(new URL('../workers/crypto.worker.ts', import.meta.url), {
      type: 'module'
    });
  }
  return cryptoWorker;
}

async function decryptMetadata(masterKey: number[], encryptedDisplayName: string, encryptedManifest?: string, encryptedDek?: string): Promise<{name: string, manifest: any, dek: Uint8Array | null}> {
    return new Promise((resolve, reject) => {
        const worker = getCryptoWorker();
        const id = crypto.randomUUID();
        const handler = (e: MessageEvent) => {
            if (e.data.id !== id) return;
            if (e.data.type === 'DECRYPT_METADATA_SUCCESS') {
                worker.removeEventListener('message', handler);
                resolve({ name: e.data.payload.displayName, manifest: e.data.payload.manifest, dek: e.data.payload.dek });
            } else if (e.data.type === 'ERROR') {
                worker.removeEventListener('message', handler);
                reject(new Error(e.data.error));
            }
        };
        worker.addEventListener('message', handler);
        worker.postMessage({
            id,
            type: 'DECRYPT_METADATA',
            payload: { masterKey, encryptedDisplayName, encryptedManifest, encryptedDek }
        });
    });
}

export const useVaultStore = create<VaultState>((set, get) => ({
    files: [],
    isLoading: false,
    currentParentId: undefined,
    folderStack: [],

    enterFolder: async (folderId, folderName, masterKey) => {
        const { folderStack, fetchVault } = get();
        set({ folderStack: [...folderStack, { id: folderId, name: folderName }] });
        await fetchVault(masterKey, folderId);
    },

    navigateUp: async (masterKey) => {
        const { folderStack, fetchVault } = get();
        if (folderStack.length === 0) return;
        
        const newStack = [...folderStack];
        newStack.pop();
        
        const nextParentId = newStack.length > 0 ? newStack[newStack.length - 1].id : undefined;
        
        set({ folderStack: newStack });
        await fetchVault(masterKey, nextParentId);
    },

    getTrackDetails: (id) => get().files.find(f => f.id === id),

    fetchVault: async (masterKey, parentId) => {
        set({ isLoading: true, currentParentId: parentId });
        try {
            const res = await apiGetVaultObjects(parentId);
            
            const decryptedFiles: VaultFile[] = [];
            for (const item of res.data) {
                try {
                    const { name, manifest, dek } = await decryptMetadata(masterKey, item.encryptedDisplayName, item.encryptedManifest, item.encryptedDek);
                    
                    decryptedFiles.push({
                        id: item.id,
                        name: name,
                        type: item.objectType as any,
                        size: item.originalSize || 0,
                        bpm: manifest?.bpm,
                        key: manifest?.key,
                        createdAt: item.updatedAt,
                        parentId: item.parentId,
                        dekBytes: dek || undefined,
                        metadata: { ...manifest, category: manifest?.category }
                    });
                } catch (e) {
                    console.error("Failed to decrypt item", item.id, e);
                }
            }
            
            set({ files: decryptedFiles, isLoading: false });
        } catch (error) {
            console.error(error);
            set({ isLoading: false });
        }
    }
}));
