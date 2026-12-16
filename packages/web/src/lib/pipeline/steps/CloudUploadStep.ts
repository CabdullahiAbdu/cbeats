import { FileContext, PipelineStep } from '../types';
import { get } from 'idb-keyval';

export class CloudUploadStep implements PipelineStep {
  readonly name = 'uploading to R2 cloud';
  readonly weight = 20;

  async execute(context: FileContext, onProgress: (progress: number) => void): Promise<void> {
    onProgress(10);
    
    if (!context.metadata.dedupLocator || !context.metadata.ciphertextChunks) {
      throw new Error("Missing crypto data for upload");
    }
    
    // Locators in sequence (joined by comma in EncryptionStep)
    const locators = context.metadata.dedupLocator.split(",");
    const chunks = context.metadata.ciphertextChunks;
    const originalSize = context.originalFile.size;

    // 1. Local Diffing using idb-keyval
    const oldManifestStr = await get(`manifest_${context.originalFile.name}`);
    let missingLocators = locators;

    if (oldManifestStr) {
        try {
            const oldManifest = JSON.parse(oldManifestStr as string);
            const oldLocators = new Set(oldManifest.chunks.map((c: any) => c.locator));
            missingLocators = locators.filter(l => !oldLocators.has(l));
            console.log(`[Delta Upload] Found old manifest. Out of ${locators.length} chunks, ${missingLocators.length} are new.`);
        } catch (e) {
            // ignore
        }
    }

    // 2. Fetch Presigned URLs and Batch Info
    const { apiUploadPresign, apiUploadBatchPresign, apiUploadFinalize } = await import('../../apiClient');
    
    if (!context.metadata.encryptedDisplayName || !context.metadata.encryptedDEK || !context.metadata.encryptedManifest) {
      throw new Error("Missing encrypted metadata");
    }

    const presignResponse = await apiUploadPresign({
      encryptedDisplayName: context.metadata.encryptedDisplayName,
      aiBpm: context.metadata.bpm,
      aiKey: context.metadata.key,
      parentId: context.parentId,
      treeMac: context.metadata.treeMac,
      contentType: 'application/octet-stream'
    });
    
    onProgress(15);

    // Get signed URLs for missing chunks
    let pendingUploads: { locator: string, uploadUrl: string }[] = [];
    if (missingLocators.length > 0) {
      const batchResponse = await apiUploadBatchPresign({ locators: missingLocators });
      pendingUploads = batchResponse.pendingLocators;
    }

    onProgress(20);

    // 3. Parallel Upload to R2 (Concurrency: 4)
    if (pendingUploads.length > 0) {
      let completedCount = 0;
      const totalToUpload = pendingUploads.length;
      
      const uploadChunk = async (pending: { locator: string, uploadUrl: string }) => {
        const index = locators.indexOf(pending.locator);
        const chunkBlob = chunks[index];
        
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('PUT', pending.uploadUrl, true);
          xhr.setRequestHeader('Content-Type', 'application/octet-stream');
          
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve();
            } else {
              reject(new Error(`Chunk upload failed with status ${xhr.status}`));
            }
          };
          xhr.onerror = () => reject(new Error("Network error during chunk upload"));
          xhr.send(chunkBlob);
        });

        completedCount++;
        const percent = (completedCount / totalToUpload);
        onProgress(20 + (percent * 70));
      };

      const CONCURRENCY = 4;
      const executing = new Set<Promise<void>>();
      for (const pending of pendingUploads) {
        const p = uploadChunk(pending).finally(() => executing.delete(p));
        executing.add(p);
        if (executing.size >= CONCURRENCY) {
          await Promise.race(executing);
        }
      }
      await Promise.all(executing);
    } else {
      onProgress(90);
    }

    // 4. Finalize
    await apiUploadFinalize({
      fileId: presignResponse.fileId,
      originalSize,
      encryptedSize: chunks.reduce((acc, c) => acc + c.size, 0),
      encryptedDek: context.metadata.encryptedDEK,
      encryptedManifest: context.metadata.encryptedManifest,
      locators: locators
    });

    console.log(`[CloudUploadStep] Uploaded ${missingLocators.length} chunks for ${context.originalFile.name} to R2 (FileID: ${presignResponse.fileId})`);

    onProgress(100);
  }
}
