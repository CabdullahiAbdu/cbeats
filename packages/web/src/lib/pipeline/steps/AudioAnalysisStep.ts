import { FileContext, PipelineStep } from '../types';

let sharedAiWorker: Worker | null = null;

export class AudioAnalysisStep implements PipelineStep {
  readonly name = 'analyzing (essentia ai)';
  readonly weight = 30;

  private get worker(): Worker {
    if (!sharedAiWorker) {
      sharedAiWorker = new Worker(new URL('../../../workers/ai.worker.ts', import.meta.url), { type: 'module' });
    }
    return sharedAiWorker;
  }

  async execute(context: FileContext, onProgress: (progress: number) => void): Promise<void> {
    if (!context.metadata.mimeType?.startsWith('audio/')) {
      onProgress(100);
      return;
    }

    onProgress(5); // Start decoding

    try {
      // 1. Decode Audio on Main Thread (Fast C++ Browser Implementation)
      const arrayBuffer = await context.originalFile.arrayBuffer();
      // Use OfflineAudioContext for headless, non-interactive decoding
      const audioCtx = new (window.OfflineAudioContext || (window as any).webkitOfflineAudioContext)(1, 1, 44100);
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      
      onProgress(20);

      // We only need the first channel (mono) for BPM and Key analysis
      const channelData = audioBuffer.getChannelData(0);
      const sampleRate = audioBuffer.sampleRate;

      onProgress(30); // Starting Worker transfer

      // 2. Transfer to Worker (Zero-Copy Transferable Object)
      return new Promise((resolve, reject) => {
        const jobId = context.id;

        // Timeout to prevent hanging forever
        const timeout = setTimeout(() => {
            this.worker.removeEventListener('message', handleMessage);
            this.worker.onerror = null;
            reject(new Error("AI Worker timeout (15s). The worker might have crashed silently or failed to load."));
        }, 15000);

        const handleMessage = (e: MessageEvent) => {
          const { type, payload, jobId: msgJobId, error } = e.data;
          
          if (msgJobId !== jobId) return;

          if (type === 'ANALYSIS_PROGRESS') {
            onProgress(30 + (payload.progress * 0.7));
          } else if (type === 'ANALYSIS_COMPLETE') {
            context.metadata.bpm = payload.bpm;
            context.metadata.key = payload.key;
            context.metadata.duration = payload.duration;
            
            // Set category if not already set (e.g. by FolderUploadManager heuristics)
            if (!context.metadata.category) {
               context.metadata.category = payload.category;
            }
            
            clearTimeout(timeout);
            this.worker.removeEventListener('message', handleMessage);
            this.worker.onerror = null;
            onProgress(100);
            resolve();
          } else if (type === 'ERROR') {
            clearTimeout(timeout);
            this.worker.removeEventListener('message', handleMessage);
            this.worker.onerror = null;
            console.warn("[AudioAnalysisStep] Essentia analysis failed (likely due to pure silence dummy file), bypassing...");
            resolve();
          }
        };

        // Catch top-level worker errors (e.g. import failed)
        this.worker.onerror = (e: any) => {
            clearTimeout(timeout);
            this.worker.removeEventListener('message', handleMessage);
            this.worker.onerror = null;
            let msg = "Unknown error";
            if (e.message) msg = e.message;
            else if (e.error) msg = e.error.message || String(e.error);
            else if (e.type === 'error') msg = "Network/Load error (404/500). Worker script could not be loaded.";
            reject(new Error(`Worker fatal error: ${msg}`));
        };

        this.worker.addEventListener('message', handleMessage);

        // We MUST pass the buffer in the transfer array to avoid copying!
        // But since we might need the original arrayBuffer later in EncryptionStep, 
        // we can't transfer the original. The channelData buffer is NEW (created by decodeAudioData),
        // so transferring it won't break the original arrayBuffer.
        this.worker.postMessage({
          type: 'ANALYZE_AUDIO',
          jobId,
          payload: { 
            audioData: channelData.buffer, 
            sampleRate 
          }
        }, [channelData.buffer]);
      });

    } catch (error) {
       console.error("Audio decoding/analysis failed:", error);
       throw error;
    }
  }
}
