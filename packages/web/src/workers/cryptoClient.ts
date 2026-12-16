// src/workers/cryptoClient.ts
// Singleton client for communicating with the Crypto Web Worker

let workerInstance: Worker | null = null;
let messageIdCounter = 0;
const pendingRequests = new Map<number, { resolve: Function, reject: Function }>();

export function getCryptoWorker(): Worker {
    if (!workerInstance) {
        workerInstance = new Worker(new URL('./crypto.worker.ts', import.meta.url), { type: 'module' });
        
        workerInstance.onerror = (err) => {
            console.error('[CBeats] Worker Top-Level Error:', err);
        };

        workerInstance.onmessage = (e: MessageEvent) => {
            const { id, type, payload, error } = e.data;
            const handlers = pendingRequests.get(id);
            
            if (handlers) {
                pendingRequests.delete(id);
                if (type === 'ERROR') {
                    handlers.reject(new Error(error));
                } else {
                    handlers.resolve(payload);
                }
            }
        };
    }
    return workerInstance;
}

export async function deriveKeys(password: string, salt: string): Promise<number[]> {
    const worker = getCryptoWorker();
    const id = messageIdCounter++;
    
    return new Promise((resolve, reject) => {
        pendingRequests.set(id, { resolve: (payload: any) => resolve(payload.derivedKey), reject });
        worker.postMessage({ id, type: 'DERIVE_KEYS', payload: { password, salt } });
    });
}

export async function generateInitialKeys(password: string, salt: string): Promise<any> {
    const worker = getCryptoWorker();
    const id = messageIdCounter++;
    
    // We generate 32 bytes of entropy for X25519 here so WASM doesn't need rand
    const entropy = new Uint8Array(32);
    crypto.getRandomValues(entropy);
    
    return new Promise((resolve, reject) => {
        pendingRequests.set(id, { resolve, reject });
        worker.postMessage({ 
            id, 
            type: 'GENERATE_INITIAL_KEYS', 
            payload: { password, salt, entropy: Array.from(entropy) } 
        });
    });
}

export async function unwrapMasterKey(cryptoKey: number[], encryptedObjStr: string): Promise<number[]> {
    const worker = getCryptoWorker();
    const id = messageIdCounter++;
    
    return new Promise((resolve, reject) => {
        pendingRequests.set(id, { resolve: (payload: any) => resolve(payload.masterKey), reject });
        worker.postMessage({ id, type: 'UNWRAP_MASTER_KEY', payload: { cryptoKey, encryptedObjStr } });
    });
}

export async function unwrapMasterKeyMnemonic(mnemonic: string, email: string, encryptedObjStr: string): Promise<number[]> {
    const worker = getCryptoWorker();
    const id = messageIdCounter++;
    
    return new Promise((resolve, reject) => {
        pendingRequests.set(id, { resolve: (payload: any) => resolve(payload.masterKey), reject });
        worker.postMessage({ id, type: 'UNWRAP_MASTER_KEY_MNEMONIC', payload: { mnemonic, email, encryptedObjStr } });
    });
}

export async function rewrapMasterKey(password: string, salt: string, masterKey: number[]): Promise<any> {
    const worker = getCryptoWorker();
    const id = messageIdCounter++;
    
    return new Promise((resolve, reject) => {
        pendingRequests.set(id, { resolve, reject });
        worker.postMessage({ id, type: 'REWRAP_MASTER_KEY', payload: { password, salt, masterKey } });
    });
}
