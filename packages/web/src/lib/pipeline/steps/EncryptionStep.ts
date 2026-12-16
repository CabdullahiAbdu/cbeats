import { FileContext, PipelineStep } from '../types';
import { set } from 'idb-keyval';

let sharedCryptoWorker: Worker | null = null;

export class EncryptionStep implements PipelineStep {
  readonly name = 'encrypting (zero-knowledge)';
  readonly weight = 40; // Crypto is heavy

  private masterKey: number[];

  private get worker(): Worker {
    if (!sharedCryptoWorker) {
      sharedCryptoWorker = new Worker(new URL('../../../workers/crypto.worker.ts', import.meta.url), { type: 'module' });
    }
    return sharedCryptoWorker;
  }

  // In a real implementation, masterKey would be fetched from the secure Zustand store
  constructor(masterKey: number[]) {
    this.masterKey = masterKey;
  }

  private processFileChunks(
    fileBuffer: ArrayBuffer,
    profile: 'streaming' | 'versioning'
  ): Promise<{ ciphertext: Uint8Array; plaintextLength: number; locator: string; chunkDek: number[] }[]> {
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const handler = (e: MessageEvent) => {
        if (e.data.id !== id) return;
        if (e.data.type === 'PROCESS_FILE_CHUNKS_SUCCESS') {
          this.worker.removeEventListener('message', handler);
          resolve(e.data.payload.chunks);
        } else if (e.data.type === 'ERROR') {
          this.worker.removeEventListener('message', handler);
          reject(new Error(e.data.error));
        }
      };
      this.worker.addEventListener('message', handler);
      this.worker.postMessage({
        id,
        type: 'PROCESS_FILE_CHUNKS',
        payload: { masterKey: this.masterKey, fileBuffer, profile }
      });
    });
  }

  async execute(context: FileContext, onProgress: (progress: number) => void): Promise<void> {
    onProgress(5); // Start

    const file = context.originalFile;
    const arrayBuffer = await file.arrayBuffer();
    onProgress(15);

    // 1. Determine profile
    const category = context.metadata.category || 'TRACKS';
    const profile = category === 'TRACKS' ? 'streaming' : 'versioning';

    // 2. Call WASM FastCDC
    onProgress(30);
    const chunks = await this.processFileChunks(arrayBuffer, profile);
    onProgress(70);

    const ciphertextChunks: Blob[] = [];
    const manifestChunks = [];
    
    for (const chunk of chunks) {
      ciphertextChunks.push(new Blob([chunk.ciphertext]));
      manifestChunks.push({
        locator: chunk.locator,
        plaintextLength: chunk.plaintextLength,
        chunkDek: btoa(String.fromCharCode(...chunk.chunkDek))
      });
    }

    context.metadata.ciphertextChunks = ciphertextChunks;
    // We only need the locators array for the CloudUploadStep (Delta Upload)
    // We store the first chunk locator for retrocompatibility or join them. We'll join them.
    context.metadata.dedupLocator = manifestChunks.map(c => c.locator).join(",");

    // 3. Build Manifest
    const manifestJson = JSON.stringify({
      name: file.name,
      type: file.type,
      category: category,
      profile: profile,
      chunks: manifestChunks,
      totalPlaintextSize: arrayBuffer.byteLength
    });

    // 4. Wrap Metadata (Manifest, DisplayName)
    const { encryptedManifest, encryptedDisplayName } = await this.wrapMetadata(manifestJson, file.name);

    context.metadata.encryptedManifest = encryptedManifest;
    context.metadata.encryptedDisplayName = encryptedDisplayName;
    // We don't have a file-wide DEK anymore
    context.metadata.encryptedDEK = "legacy";

    // 5. Generate Tree MAC
    // MAC covers: parent_id + encrypted_display_name + node_type + node_id
    const parentIdStr = context.parentId || "";
    const macPayload = `${parentIdStr}|${encryptedDisplayName}|file|${context.id}`;
    const treeMac = await this.generateTreeMac(macPayload);
    context.metadata.treeMac = treeMac;

    // 6. Cache the local manifest for Delta-Upload diffing later
    await set(`manifest_${file.name}`, manifestJson);

    onProgress(100);
  }

  private generateTreeMac(payloadString: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const handler = (e: MessageEvent) => {
        if (e.data.id !== id) return;
        if (e.data.type === 'GENERATE_TREE_MAC_SUCCESS') {
          this.worker.removeEventListener('message', handler);
          resolve(e.data.payload.treeMac);
        } else if (e.data.type === 'ERROR') {
          this.worker.removeEventListener('message', handler);
          reject(new Error(e.data.error));
        }
      };
      this.worker.addEventListener('message', handler);
      this.worker.postMessage({
        id,
        type: 'GENERATE_TREE_MAC',
        payload: { masterKey: this.masterKey, macPayloadString: payloadString }
      });
    });
  }

  private wrapMetadata(
    manifestJson: string,
    displayName: string
  ): Promise<{ encryptedManifest: string; encryptedDisplayName: string }> {
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      
      const handler = (e: MessageEvent) => {
        if (e.data.id !== id) return;
        
        if (e.data.type === 'WRAP_FILE_METADATA_SUCCESS') {
          this.worker.removeEventListener('message', handler);
          resolve(e.data.payload);
        } else if (e.data.type === 'ERROR') {
          this.worker.removeEventListener('message', handler);
          reject(new Error(e.data.error));
        }
      };
      
      this.worker.addEventListener('message', handler);
      this.worker.postMessage({
        id,
        type: 'WRAP_FILE_METADATA',
        payload: { masterKey: this.masterKey, manifestJson, displayName }
      });
    });
  }
}
