import React, { useState, useRef, useCallback } from 'react';
import { Upload, X, FileAudio, CheckCircle2, AlertCircle } from 'lucide-react';
import { UploadPipelineManager } from '../../lib/pipeline/UploadPipelineManager';
import { MagicBitsValidationStep } from '../../lib/pipeline/steps/MagicBitsValidationStep';
import { ClassificationStep } from '../../lib/pipeline/steps/ClassificationStep';
import { AudioAnalysisStep } from '../../lib/pipeline/steps/AudioAnalysisStep';
import { EncryptionStep } from '../../lib/pipeline/steps/EncryptionStep';
import { CloudUploadStep } from '../../lib/pipeline/steps/CloudUploadStep';
import { FileContext } from '../../lib/pipeline/types';
import { processDataTransferItems } from '../../lib/pipeline/FolderUploadManager';

import { useTimelineStore } from '../../stores/useTimelineStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { useAuthStore } from '../../stores/useAuthStore';

export const UploadDropzone: React.FC = () => {
  const [isDragging, setIsDragging] = useState(false);
  const [uploads, setUploads] = useState<Map<string, FileContext>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const masterKey = useAuthStore((s) => s.masterKey);

  // Initialize pipeline when session Master Key is unlocked to prevent Worker memory leaks on re-renders
  const pipeline = React.useMemo(() => {
    if (!masterKey || masterKey.length !== 32) return null;
    return new UploadPipelineManager([
      new MagicBitsValidationStep(),
      new ClassificationStep(),
      new AudioAnalysisStep(),
      new EncryptionStep(masterKey),
      new CloudUploadStep()
    ]);
  }, [masterKey]);

  // Setup pipeline listeners
  React.useEffect(() => {
    if (!pipeline) return;
    const handleUpdate = (ctx: FileContext) => {
      setUploads(prev => {
        const next = new Map(prev);
        next.set(ctx.id, { ...ctx });
        return next;
      });

      if (ctx.status === 'success') {
          useTimelineStore.getState().addUpload(ctx.originalFile.name);
          const vaultState = useVaultStore.getState();
          if (masterKey && masterKey.length === 32) {
            vaultState.fetchVault(masterKey, vaultState.currentParentId);
          }
      }
    };

    pipeline.on('start', handleUpdate);
    pipeline.on('progress', handleUpdate);
    pipeline.on('step_complete', handleUpdate);
    pipeline.on('complete', handleUpdate);
    pipeline.on('error', handleUpdate);

    return () => {
      pipeline.off('start', handleUpdate);
      pipeline.off('progress', handleUpdate);
      pipeline.off('step_complete', handleUpdate);
      pipeline.off('complete', handleUpdate);
      pipeline.off('error', handleUpdate);
    };
  }, [pipeline, masterKey]);

  const processFiles = useCallback((files: FileList | File[]) => {
    if (!pipeline) return;
    Array.from(files).forEach(file => {
      pipeline.processFile(file).catch(console.error);
    });
  }, [pipeline]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!pipeline || !masterKey || masterKey.length !== 32) return;
    if (e.dataTransfer.items?.length) {
      processDataTransferItems(e.dataTransfer.items, masterKey, pipeline).catch(console.error);
    } else if (e.dataTransfer.files?.length) {
      processFiles(e.dataTransfer.files);
    }
  };

  const activeUploads = Array.from(uploads.values());
  const isUploading = activeUploads.length > 0 && activeUploads.some((u: FileContext) => u.status === 'running');
  const showProgressView = activeUploads.length > 0;

  // Clean up completed uploads after 3 seconds
  React.useEffect(() => {
    if (!isUploading && activeUploads.length > 0) {
      const timer = setTimeout(() => {
        setUploads(new Map());
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isUploading, activeUploads.length]);

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-4 min-h-[240px] relative">
      
      {/* Dropzone Area - morphs out when uploading */}
      <div 
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !showProgressView && fileInputRef.current?.click()}
        className={`absolute inset-0 w-full rounded-[2rem] border-2 flex flex-col items-center justify-center transition-all duration-500 ease-in-out
          ${showProgressView ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100 cursor-pointer'}
          ${isDragging && !showProgressView
            ? 'border-emerald-400 bg-emerald-400/10 shadow-[0_0_40px_rgba(52,211,153,0.2)]' 
            : 'border-dashed border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20'}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white/5 to-transparent pointer-events-none rounded-[2rem]" />
        
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          multiple 
          onChange={(e) => e.target.files && processFiles(e.target.files)} 
        />
        
        <div className="bg-surfaceHighlight p-4 rounded-full mb-4 shadow-lg group-hover:scale-110 transition-transform">
          <Upload className={`w-6 h-6 ${isDragging ? 'text-emerald-400' : 'text-white/60'}`} />
        </div>
        
        <h3 className="text-white font-bold tracking-widest uppercase text-sm mb-1">
          {isDragging ? 'Drop Files Here' : 'Secure Ingestion'}
        </h3>
        <p className="text-white/40 text-[10px] uppercase font-mono tracking-wider">
          Click or drag WAV, MP3, ZIP to encrypt & upload
        </p>
      </div>

      {/* Upload Progress View - morphs in when uploading */}
      <div 
        className={`absolute inset-0 w-full transition-all duration-500 ease-in-out overflow-y-auto custom-scrollbar
        ${showProgressView ? 'opacity-100 scale-100' : 'opacity-0 scale-105 pointer-events-none'}`}
      >
        <div className="flex flex-col gap-2">
          <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-widest mb-2 pl-2 sticky top-0 bg-surface py-2 z-10">Active Operations</h4>
          {activeUploads.map((ctx: FileContext) => (
            <div key={ctx.id} className="bg-surfaceHighlight rounded-2xl p-4 border border-white/5 flex flex-col gap-3">
              
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 truncate">
                  <div className="bg-white/10 p-2 rounded-lg">
                    <FileAudio size={14} className="text-white/60" />
                  </div>
                  <div className="flex flex-col truncate">
                    <span className="text-xs font-bold text-white truncate">{ctx.originalFile.name}</span>
                    <span className="text-[9px] font-mono text-white/40 uppercase">
                      {(ctx.originalFile.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  {ctx.status === 'success' && <CheckCircle2 size={16} className="text-emerald-400" />}
                  {ctx.status === 'error' && <AlertCircle size={16} className="text-red-400" />}
                  {(ctx.status === 'running' || ctx.status === 'idle') && (
                    <span className="text-[10px] font-mono text-emerald-400 animate-pulse">{ctx.progress}%</span>
                  )}
                  <button onClick={(e) => {
                      e.stopPropagation();
                      // We don't have abort logic yet, just hide it
                      setUploads(prev => {
                          const n = new Map(prev);
                          n.delete(ctx.id);
                          return n;
                      });
                  }} className="text-white/20 hover:text-white/60 transition-colors ml-2 z-20">
                    <X size={14} />
                  </button>
                </div>
              </div>

              {/* Progress Bar & Status Text */}
              <div className="flex flex-col gap-1.5">
                <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-300 ${ctx.status === 'error' ? 'bg-red-400' : 'bg-emerald-400'}`}
                    style={{ width: `${ctx.progress}%` }}
                  />
                </div>
                <div className="flex justify-between items-center px-1">
                  <span className="text-[9px] font-mono text-white/40 uppercase tracking-widest">
                    {ctx.status === 'error' ? ctx.error : (ctx.status === 'success' ? 'Completed' : ctx.currentStepName)}
                  </span>
                  {/* Show Extracted Metadata */}
                  {ctx.metadata.bpm && (
                    <span className="text-[9px] font-mono text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded">
                      {ctx.metadata.bpm} BPM | {ctx.metadata.key}
                    </span>
                  )}
                </div>
              </div>

            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
