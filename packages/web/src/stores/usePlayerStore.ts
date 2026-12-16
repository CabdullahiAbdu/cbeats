import { create } from 'zustand';
import { apiGetDownloadUrl } from '../lib/apiClient';

interface StreamManifestChunk {
  locator: string;
  plaintextLength: number;
  chunkDek: string;
}

interface TrackMetadata {
  chunks?: StreamManifestChunk[];
  chunkSize?: number;
  encryptedChunkSize?: number;
  totalChunks?: number;
  totalPlaintextSize: number;
}

export interface QueueItem {
  id: string;
  name: string;
  dekBytes?: Uint8Array;
  metadata: TrackMetadata;
}

interface PlayerState {
  currentTrackId: string | null;
  isPlaying: boolean;
  volume: number;
  currentTime: number;
  duration: number;
  streamReady: boolean;
  queue: QueueItem[];
  queueIndex: number;
  
  // Actions
  playTrack: (trackId: string, dekBytes: Uint8Array | undefined, metadata: TrackMetadata, contextQueue?: QueueItem[]) => Promise<void>;
  nextTrack: () => void;
  prevTrack: () => void;
  togglePlay: () => void;
  setVolume: (volume: number) => void;
  seek: (time: number) => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrackId: null,
  isPlaying: false,
  volume: 1.0,
  currentTime: 0,
  duration: 0,
  streamReady: false,
  queue: [],
  queueIndex: -1,

  playTrack: async (trackId: string, dekBytes: Uint8Array | undefined, metadata: TrackMetadata, contextQueue?: QueueItem[]) => {
    let newQueue = get().queue;
    let newIndex = get().queueIndex;

    if (contextQueue && contextQueue.length > 0) {
      newQueue = contextQueue;
      newIndex = contextQueue.findIndex(q => q.id === trackId);
      if (newIndex === -1) newIndex = 0;
    }

    set({ currentTrackId: trackId, streamReady: false, queue: newQueue, queueIndex: newIndex });

    try {
      let chunkUrls: any[] = [];
      let downloadUrl = undefined;
      
      if (metadata.chunks && metadata.chunks.length > 0) {
        const { apiStreamBatchPresign } = await import('../lib/apiClient');
        const res = await apiStreamBatchPresign({ locators: metadata.chunks.map(c => c.locator) });
        chunkUrls = res.chunkUrls;
      } else {
        const res = await apiGetDownloadUrl(trackId);
        downloadUrl = res.downloadUrl;
      }
      
      // 2. Register Stream with Service Worker
      if (navigator.serviceWorker) {
        const swReadyPromise = navigator.serviceWorker.ready;
        const timeoutPromise = new Promise<ServiceWorkerRegistration | null>((_, reject) => setTimeout(() => reject(new Error("Service worker ready timeout")), 5000));
        const swRegistration = await Promise.race([swReadyPromise, timeoutPromise]) as ServiceWorkerRegistration;
        
        const sw = swRegistration.active || navigator.serviceWorker.controller;
        
        if (sw) {
          sw.postMessage({
            type: 'REGISTER_STREAM',
            trackId,
            dek: dekBytes ? Array.from(dekBytes) : [],
            metadata,
            downloadUrl,
            chunkUrls
          });

          // Small delay to ensure SW processed the message
          await new Promise(r => setTimeout(r, 50));
          
          set({ streamReady: true, isPlaying: true });
        } else {
          console.error("No active service worker found to handle streaming");
          alert("Streaming requires a page reload to initialize the secure service worker.");
        }
      } else {
        console.error("Service workers are not supported by this browser");
        alert("Streaming error: Service workers are not supported by your browser");
      }
    } catch (err: any) {
      console.error('Failed to init stream:', err);
      alert(`Streaming failed to initialize: ${err.message}`);
    }
  },

  nextTrack: () => {
    const { queue, queueIndex, playTrack } = get();
    if (queue.length > 0 && queueIndex < queue.length - 1) {
      const nextItem = queue[queueIndex + 1];
      playTrack(nextItem.id, nextItem.dekBytes, nextItem.metadata, queue);
    }
  },

  prevTrack: () => {
    const { queue, queueIndex, playTrack, currentTime } = get();
    
    // If we're more than 3 seconds in, just restart the current track
    if (currentTime > 3) {
      set({ currentTime: 0 });
      return;
    }

    if (queue.length > 0 && queueIndex > 0) {
      const prevItem = queue[queueIndex - 1];
      playTrack(prevItem.id, prevItem.dekBytes, prevItem.metadata, queue);
    }
  },

  togglePlay: () => {
    set({ isPlaying: !get().isPlaying });
  },
  setVolume: (volume) => set({ volume }),
  seek: (time) => set({ currentTime: time }),
}));
