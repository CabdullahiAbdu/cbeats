import { apiCreateFolder } from '../apiClient';
import { UploadPipelineManager } from './UploadPipelineManager';

// We need a shared crypto worker for folder encryption
let cryptoWorker: Worker | null = null;

function getCryptoWorker() {
  if (!cryptoWorker) {
    cryptoWorker = new Worker(new URL('../../workers/crypto.worker.ts', import.meta.url), {
      type: 'module'
    });
  }
  return cryptoWorker;
}

async function encryptFolderMetadata(masterKey: number[], name: string, category?: string): Promise<{ encryptedDisplayName: string, encryptedManifest: string }> {
  return new Promise((resolve, reject) => {
    const worker = getCryptoWorker();
    const id = crypto.randomUUID();
    
    const handler = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      if (e.data.type === 'WRAP_FILE_METADATA_SUCCESS') {
        worker.removeEventListener('message', handler);
        resolve({
          encryptedDisplayName: e.data.payload.encryptedDisplayName,
          encryptedManifest: e.data.payload.encryptedManifest
        });
      } else if (e.data.type === 'ERROR') {
        worker.removeEventListener('message', handler);
        reject(new Error(e.data.error));
      }
    };
    worker.addEventListener('message', handler);
    
    const manifest = category ? JSON.stringify({ category }) : "{}";
    
    worker.postMessage({
      id,
      type: 'WRAP_FILE_METADATA',
      payload: {
        masterKey,
        contentKey: new Array(32).fill(0), // Dummy, folders don't have a content DEK
        manifestJson: manifest,
        displayName: name
      }
    });
  });
}

async function generateTreeMac(masterKey: number[], payloadString: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const worker = getCryptoWorker();
    const id = crypto.randomUUID();
    const handler = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      if (e.data.type === 'GENERATE_TREE_MAC_SUCCESS') {
        worker.removeEventListener('message', handler);
        resolve(e.data.payload.treeMac);
      } else if (e.data.type === 'ERROR') {
        worker.removeEventListener('message', handler);
        reject(new Error(e.data.error));
      }
    };
    worker.addEventListener('message', handler);
    worker.postMessage({
      id,
      type: 'GENERATE_TREE_MAC',
      payload: { masterKey, macPayloadString: payloadString }
    });
  });
}

export async function processDataTransferItems(
  items: DataTransferItemList, 
  masterKey: number[],
  pipeline: UploadPipelineManager,
  rootParentId?: string
) {
  const promises: Promise<void>[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === 'file') {
      const entry = item.webkitGetAsEntry();
      if (entry) {
        promises.push(processEntry(entry, masterKey, pipeline, rootParentId));
      } else {
        const file = item.getAsFile();
        if (file) {
          pipeline.processFile(file, rootParentId).catch(console.error);
        }
      }
    }
  }

  await Promise.all(promises);
}

function determineFolderCategory(entries: any[]): string | undefined {
  let hasAudio = false;
  let hasProject = false;
  let hasVisuals = false;
  let audioCount = 0;

  for (const entry of entries) {
    if (!entry.isFile) continue;
    const name = entry.name.toLowerCase();
    if (name.endsWith('.wav') || name.endsWith('.mp3') || name.endsWith('.aiff') || name.endsWith('.flac')) {
      hasAudio = true;
      audioCount++;
    } else if (name.endsWith('.flp') || name.endsWith('.als') || name.endsWith('.logicx') || name.endsWith('.cpr')) {
      hasProject = true;
    } else if (name.endsWith('.mp4') || name.endsWith('.mov') || name.endsWith('.png') || name.endsWith('.jpg')) {
      hasVisuals = true;
    }
  }

  if (hasProject) return 'PROJECTS';
  if (hasVisuals && !hasAudio) return 'VISUALS';
  if (audioCount > 3) return 'DRUMKITS'; // Multiple audio files in a folder usually mean a sample pack/drumkit
  if (hasAudio) return 'TRACKS'; // Just 1-2 audio files is probably a track export folder
  
  return undefined;
}

async function processEntry(
  entry: any, 
  masterKey: number[], 
  pipeline: UploadPipelineManager, 
  parentId?: string
): Promise<void> {
  // Ignore system files and hidden files
  if (entry.name.startsWith('.') || entry.name.toLowerCase() === 'desktop.ini' || entry.name.toLowerCase() === 'thumbs.db') {
    return;
  }

  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file((file: File) => {
        pipeline.processFile(file, parentId).catch(console.error).finally(resolve);
      });
    });
  } else if (entry.isDirectory) {
    // 1. Generate Folder ID
    const folderId = crypto.randomUUID();
    
    // 2. Read Directory recursively to determine category FIRST
    const dirReader = entry.createReader();
    const entries = await readAllEntries(dirReader);
    const category = determineFolderCategory(entries);
    
    // 3. Encrypt Name and Manifest (with Category)
    const { encryptedDisplayName, encryptedManifest } = await encryptFolderMetadata(masterKey, entry.name, category);
    
    // 4. Generate MAC
    const parentIdStr = parentId || "";
    const macPayload = `${parentIdStr}|${encryptedDisplayName}|folder|${folderId}`;
    const treeMac = await generateTreeMac(masterKey, macPayload);
    
    // 5. API Call to create Folder in DB
    await apiCreateFolder({
      id: folderId,
      encryptedDisplayName,
      encryptedManifest,
      parentId,
      treeMac
    });

    // 6. Process children
    const childPromises = entries.map(childEntry => 
      processEntry(childEntry, masterKey, pipeline, folderId)
    );
    
    await Promise.all(childPromises);
  }
}

// Helper to read all entries since readEntries might not return all at once
function readAllEntries(dirReader: any): Promise<any[]> {
  return new Promise((resolve, reject) => {
    let allEntries: any[] = [];
    function read() {
      dirReader.readEntries((entries: any[]) => {
        if (entries.length === 0) {
          resolve(allEntries);
        } else {
          allEntries = allEntries.concat(entries);
          read();
        }
      }, reject);
    }
    read();
  });
}
