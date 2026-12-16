export type PipelineStepStatus = 'idle' | 'running' | 'success' | 'error';

export interface FileContext {
  id: string;              // Unique ID for the upload job
  originalFile: File;      // The raw file object
  status: PipelineStepStatus;
  currentStepName: string;
  progress: number;        // 0-100 overall progress
  error?: string;
  parentId?: string;

  // Metadata populated by steps
  metadata: {
    mimeType?: string;
    extension?: string;
    size: number;
    // AI populated
    bpm?: number;
    key?: string;
    loudness?: number;
    // Crypto populated
    dedupLocator?: string;
    // Der verschlüsselte DEK (Data Encryption Key) für den File
    encryptedDEK?: string;
    encryptedManifest?: string;
    encryptedDisplayName?: string;
    ciphertextChunks?: Blob[]; 
    treeMac?: string;
  };
}

export interface PipelineStep {
  readonly name: string;
  readonly weight: number; // For progress calculation (e.g. Encryption takes longer than Validation)
  
  execute(context: FileContext, onProgress: (progress: number) => void): Promise<void>;
}

export type PipelineEvent = 'start' | 'progress' | 'step_complete' | 'complete' | 'error';
export type PipelineEventListener = (context: FileContext) => void;
