/// <reference lib="webworker" />

declare let self: ServiceWorkerGlobalScope;

interface StreamManifestChunk {
  locator: string;
  plaintextLength: number;
  chunkDek: string;
}

interface StreamMetadata {
  chunks?: StreamManifestChunk[];
  chunkSize?: number;
  encryptedChunkSize?: number;
  totalChunks?: number;
  totalPlaintextSize: number;
}

interface ChunkUrlInfo {
  locator: string;
  presignedUrl: string;
  expiresAt: number;
}

interface StreamSession {
  dekBytes?: Uint8Array;
  metadata: StreamMetadata;
  downloadUrl?: string;
  chunkUrls?: Map<string, ChunkUrlInfo>;
  prefixSums?: number[];
}

const streamRegistry = new Map<string, StreamSession>();

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if (event.data.type === 'REGISTER_STREAM') {
    const { trackId, dek, metadata, downloadUrl, chunkUrls } = event.data;
    
    let prefixSums: number[] | undefined;
    let chunkUrlMap: Map<string, ChunkUrlInfo> | undefined;
    
    if (metadata.chunks) {
      prefixSums = [];
      let sum = 0;
      for (const c of metadata.chunks) {
        sum += c.plaintextLength;
        prefixSums.push(sum);
      }
      
      if (chunkUrls) {
        chunkUrlMap = new Map();
        for (const cu of chunkUrls) {
          chunkUrlMap.set(cu.locator, cu);
        }
      }
    }

    streamRegistry.set(trackId, {
      dekBytes: dek ? new Uint8Array(dek) : undefined,
      metadata,
      downloadUrl,
      chunkUrls: chunkUrlMap,
      prefixSums
    });
    console.log(`[StreamWorker] Registered stream for ${trackId}`);
  }
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  if (url.pathname.startsWith('/sw-stream/')) {
    const trackId = url.pathname.split('/').pop();
    if (!trackId) return;

    const session = streamRegistry.get(trackId);
    if (!session) {
      event.respondWith(new Response('Stream not registered or expired', { status: 404 }));
      return;
    }

    event.respondWith(handleStreamRequest(event.request, session));
  }
});

async function handleStreamRequest(request: Request, session: StreamSession): Promise<Response> {
  const { metadata, dekBytes, downloadUrl, chunkUrls, prefixSums } = session;

  // Fallback for legacy files (no chunk size metadata or old fixed sizes)
  if (!metadata.chunks || !metadata.chunks.length) {
    if (!metadata.chunkSize) {
      return handleLegacyStreamRequest(request, session);
    }
    // Fixed size chunking fallback logic would go here, 
    // but we can route it through createPartialResponse if needed.
    // For now we just route to legacy or the old function.
    return createPartialResponse(0, metadata.totalPlaintextSize - 1, metadata, dekBytes!, downloadUrl!);
  }

  const rangeHeader = request.headers.get('range');

  if (!rangeHeader) {
    if (metadata.chunks && chunkUrls && prefixSums) {
      return handleFastCDCStreamRequest(request, session, 0, Math.min(2 * 1024 * 1024 - 1, metadata.totalPlaintextSize - 1));
    }
    return createPartialResponse(0, metadata.totalPlaintextSize - 1, metadata, dekBytes!, downloadUrl!);
  }

  // Parse Range: bytes=0-1000 or bytes=2000000-
  const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
  if (!match) {
    return new Response('Invalid Range', { status: 400 });
  }

  const startByte = parseInt(match[1], 10);
  let endByte = match[2] ? parseInt(match[2], 10) : metadata.totalPlaintextSize - 1;
  
  // STRESS-TEST FIX: Clamp the maximum range to 2MB to prevent the Service Worker
  // from buffering 90MB into RAM at once when the browser sends open-ended ranges.
  const MAX_FETCH = 2 * 1024 * 1024; // 2 MB
  if (endByte - startByte > MAX_FETCH) {
    endByte = startByte + MAX_FETCH - 1;
  }
  
  if (endByte >= metadata.totalPlaintextSize) {
    endByte = metadata.totalPlaintextSize - 1;
  }

  if (startByte >= metadata.totalPlaintextSize) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${metadata.totalPlaintextSize}` }
    });
  }

  if (metadata.chunks && chunkUrls && prefixSums) {
    return handleFastCDCStreamRequest(request, session, startByte, endByte);
  }

  return createPartialResponse(startByte, endByte, metadata, dekBytes!, downloadUrl!);
}

function binarySearchChunkIndex(prefixSums: number[], byteOffset: number): number {
  let low = 0;
  let high = prefixSums.length - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (prefixSums[mid] <= byteOffset) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

async function handleFastCDCStreamRequest(
  request: Request,
  session: StreamSession,
  startByte: number,
  endByte: number
): Promise<Response> {
  const { metadata, chunkUrls, prefixSums } = session;
  const chunks = metadata.chunks!;
  
  const startChunkIdx = binarySearchChunkIndex(prefixSums!, startByte);
  const endChunkIdx = binarySearchChunkIndex(prefixSums!, endByte);
  
  let decryptedBytes = new Uint8Array(0);
  
  for (let i = startChunkIdx; i <= endChunkIdx; i++) {
    const chunkInfo = chunks[i];
    const urlInfo = chunkUrls!.get(chunkInfo.locator);
    if (!urlInfo) throw new Error(`Missing presigned URL for locator: ${chunkInfo.locator}`);
    
    // Fetch from R2
    const res = await fetch(urlInfo.presignedUrl);
    if (!res.ok) throw new Error(`Failed to fetch chunk: ${res.status}`);
    const encryptedBuffer = await res.arrayBuffer();
    
    // Decrypt
    const binaryString = atob(chunkInfo.chunkDek);
    const dekBytes = new Uint8Array(binaryString.length);
    for (let j = 0; j < binaryString.length; j++) {
      dekBytes[j] = binaryString.charCodeAt(j);
    }
    
    const cryptoKey = await crypto.subtle.importKey('raw', dekBytes, { name: 'AES-GCM' }, false, ['decrypt']);
    
    const nonce = encryptedBuffer.slice(0, 12);
    const ciphertext = encryptedBuffer.slice(12);
    
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(nonce) },
      cryptoKey,
      ciphertext
    );
    
    const plainBytes = new Uint8Array(plainBuffer);
    
    const newDecrypted = new Uint8Array(decryptedBytes.length + plainBytes.length);
    newDecrypted.set(decryptedBytes, 0);
    newDecrypted.set(plainBytes, decryptedBytes.length);
    decryptedBytes = newDecrypted;
  }
  
  const chunkStartByte = startChunkIdx > 0 ? prefixSums![startChunkIdx - 1] : 0;
  const offsetWithinFirstChunk = startByte - chunkStartByte;
  const requestedLength = (endByte - startByte) + 1;
  const finalSlice = decryptedBytes.slice(offsetWithinFirstChunk, offsetWithinFirstChunk + requestedLength);
  
  return new Response(finalSlice, {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Range': `bytes ${startByte}-${startByte + finalSlice.length - 1}/${metadata.totalPlaintextSize}`,
      'Content-Length': finalSlice.length.toString(),
      'Accept-Ranges': 'bytes'
    }
  });
}

async function createPartialResponse(
  startPlaintextByte: number,
  endPlaintextByte: number,
  metadata: StreamMetadata,
  dekBytes: Uint8Array,
  downloadUrl: string
): Promise<Response> {
  const { chunkSize, encryptedChunkSize, totalPlaintextSize } = metadata;

  // 1. Calculate which chunks we need to fetch
  const startChunkIdx = Math.floor(startPlaintextByte / chunkSize);
  const endChunkIdx = Math.floor(endPlaintextByte / chunkSize);

  // 2. Fetch those encrypted chunks from R2 via HTTP Range
  const startEncryptedByte = startChunkIdx * encryptedChunkSize;
  
  // The end byte of the encrypted range
  // Note: The last chunk might be smaller! We just request up to the theoretical end of the endChunkIdx.
  const endEncryptedByte = ((endChunkIdx + 1) * encryptedChunkSize) - 1;

  console.log(`[StreamWorker] Fetching chunk from R2: bytes=${startEncryptedByte}-${endEncryptedByte}`);
  let r2Response: Response;
  try {
    r2Response = await fetch(downloadUrl, {
      headers: {
        'Range': `bytes=${startEncryptedByte}-${endEncryptedByte}`
      }
    });
  } catch (err: any) {
    console.error(`[StreamWorker] fetch() to R2 threw an error (likely CORS):`, err);
    return new Response(`Fetch failed: ${err.message}`, { status: 500 });
  }

  if (!r2Response.ok && r2Response.status !== 206) {
    console.error(`[StreamWorker] Failed to fetch from R2: status=${r2Response.status} ${r2Response.statusText}`);
    return new Response('Failed to fetch from R2', { status: r2Response.status });
  }

  const encryptedBuffer = await r2Response.arrayBuffer();
  
  // 3. Decrypt the fetched chunks
  // We might have fetched multiple chunks. We need to split them by encryptedChunkSize and decrypt each.
  let decryptedBytes = new Uint8Array(0);

  let offset = 0;
  let currentChunkIdx = startChunkIdx;

  // Import DEK for Web Crypto API
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    dekBytes,
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );

  while (offset < encryptedBuffer.byteLength) {
    // The last chunk might be smaller than encryptedChunkSize
    const bytesLeft = encryptedBuffer.byteLength - offset;
    const currentSize = Math.min(bytesLeft, encryptedChunkSize);
    
    const chunkData = new Uint8Array(encryptedBuffer, offset, currentSize);
    
    // Nonce is first 12 bytes
    const nonce = chunkData.slice(0, 12);
    const ciphertext = chunkData.slice(12);
    
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: nonce },
      cryptoKey,
      ciphertext
    );

    const plainBytes = new Uint8Array(plainBuffer);
    
    // Concatenate
    const newDecrypted = new Uint8Array(decryptedBytes.length + plainBytes.length);
    newDecrypted.set(decryptedBytes, 0);
    newDecrypted.set(plainBytes, decryptedBytes.length);
    decryptedBytes = newDecrypted;

    offset += currentSize;
    currentChunkIdx++;
  }

  // 4. Slice the decrypted bytes to match the EXACT requested Range
  // Since we fetched full chunks, we have some leading and trailing bytes we didn't need.
  const byteOffsetWithinFirstChunk = startPlaintextByte % chunkSize;
  const requestedLength = (endPlaintextByte - startPlaintextByte) + 1;
  
  const finalSlice = decryptedBytes.slice(byteOffsetWithinFirstChunk, byteOffsetWithinFirstChunk + requestedLength);

  return new Response(finalSlice, {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg', // Generic, browser will sniff
      'Content-Range': `bytes ${startPlaintextByte}-${startPlaintextByte + finalSlice.length - 1}/${totalPlaintextSize}`,
      'Content-Length': finalSlice.length.toString(),
      'Accept-Ranges': 'bytes'
    }
  });
}

async function handleLegacyStreamRequest(request: Request, session: StreamSession): Promise<Response> {
  const { dekBytes, downloadUrl } = session;
  console.log(`[StreamWorker] Fetching legacy file from R2`);
  
  let r2Response: Response;
  try {
    r2Response = await fetch(downloadUrl);
  } catch (err: any) {
    console.error(`[StreamWorker] fetch() to R2 threw an error (likely CORS):`, err);
    return new Response(`Fetch failed: ${err.message}`, { status: 500 });
  }

  if (!r2Response.ok) {
    console.error(`[StreamWorker] Failed to fetch legacy file from R2: status=${r2Response.status} ${r2Response.statusText}`);
    return new Response('Failed to fetch from R2', { status: r2Response.status });
  }

  const encryptedBuffer = await r2Response.arrayBuffer();
  
  try {
    const cryptoKey = await crypto.subtle.importKey(
      'raw', dekBytes, { name: 'AES-GCM' }, false, ['decrypt']
    );

    const chunkData = new Uint8Array(encryptedBuffer);
    const nonce = chunkData.slice(0, 12);
    const ciphertext = chunkData.slice(12);
    
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: nonce },
      cryptoKey,
      ciphertext
    );

    const rangeHeader = request.headers.get('range');
    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const startByte = parseInt(match[1], 10);
        const endByte = match[2] ? parseInt(match[2], 10) : plainBuffer.byteLength - 1;
        const sliced = plainBuffer.slice(startByte, endByte + 1);
        return new Response(sliced, {
          status: 206,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Content-Range': `bytes ${startByte}-${endByte}/${plainBuffer.byteLength}`,
            'Content-Length': sliced.byteLength.toString(),
            'Accept-Ranges': 'bytes'
          }
        });
      }
    }

    return new Response(plainBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': plainBuffer.byteLength.toString(),
        'Accept-Ranges': 'bytes'
      }
    });
  } catch (err: any) {
    console.error('[StreamWorker] Failed to decrypt legacy file:', err);
    return new Response('Failed to decrypt', { status: 500 });
  }
}
