console.log("[ai.worker] Worker script evaluating!");

let essentia: any = null;

// INIT-PRE-WARMING: Wir starten den Ladevorgang sofort im Hintergrund, 
// damit er nicht erst beim Drag&Drop wertvolle Sekunden frisst!
initEssentia().catch(console.error);

async function initEssentia() {
  if (!essentia) {
    const coreModule = await import('essentia.js/dist/essentia.js-core.es.js');
    const wasmModuleExports = await import('essentia.js/dist/essentia-wasm.es.js');
    
    // Extrahieren der Klasse und des WASM-Loaders aus den Vite-Modul-Wrappern
    const Essentia = coreModule.Essentia || (coreModule as any).default;
    let wasmModule = wasmModuleExports.EssentiaWASM || (wasmModuleExports as any).default?.EssentiaWASM || (wasmModuleExports as any).default || wasmModuleExports;
    
    if (!Essentia) throw new Error("Could not find Essentia class in core module");
    if (!wasmModule) throw new Error("Could not find EssentiaWASM loader");

    // Force Emscripten to fetch the .wasm file from the public root instead of the relative worker path
    wasmModule.locateFile = (path: string) => {
      if (path.endsWith('.wasm')) return `/${path}`;
      return path;
    };
    
    essentia = new Essentia(wasmModule);
    await essentia.ready;
  }
  return essentia;
}

self.onmessage = async (e: MessageEvent) => {
  const { type, payload, jobId } = e.data;

  if (type === 'ANALYZE_AUDIO') {
    const { audioData, sampleRate } = payload; // audioData is ArrayBuffer
    const float32Data = new Float32Array(audioData);

    try {
      const core = await initEssentia();
      
      self.postMessage({ type: 'ANALYSIS_PROGRESS', jobId, payload: { progress: 20 } });

      // Calculate Duration before slicing
      const duration = float32Data.length / sampleRate;

      // PERFORMANCE HACK: Wir schneiden das Audio auf max 15 Sekunden ab!
      // Essentia braucht nicht den ganzen 4-Minuten-Track für BPM/Key.
      // Das reduziert die C++ Rechenzeit von teilweise 30s auf < 1s!
      const maxSeconds = 15;
      const maxSamples = Math.min(float32Data.length, sampleRate * maxSeconds);
      const audioSlice = float32Data.subarray(0, maxSamples);

      // Calculate BPM
      const audioVector = core.arrayToVector(audioSlice);
      self.postMessage({ type: 'ANALYSIS_PROGRESS', jobId, payload: { progress: 40 } });

      // Run BPM extraction
      // Using PercivalBpmEstimator as it's highly robust
      const bpmResult = core.PercivalBpmEstimator(audioVector);
      const bpm = Math.round(bpmResult.bpm);
      
      self.postMessage({ type: 'ANALYSIS_PROGRESS', jobId, payload: { progress: 70 } });

      // Run Key extraction
      const keyResult = core.KeyExtractor(audioVector);
      const key = `${keyResult.key} ${keyResult.scale}`;

      // CLEANUP: MUST delete the C++ vector to prevent Memory Leaks!
      audioVector.delete();

      // --- AI CLASSIFICATION LOGIC ---
      let category = 'TRACKS';
      if (duration < 30) {
          category = 'DRUMKITS'; // Samples and loops
      }

      self.postMessage({
        type: 'ANALYSIS_COMPLETE',
        jobId,
        payload: {
          bpm,
          key,
          duration,
          category,
          loudness: -14.0 // Placeholder for now, can add Loudness later if needed
        }
      });
    } catch (error: any) {
      self.postMessage({
        type: 'ERROR',
        jobId,
        error: error instanceof Error ? error.message : 'Essentia.js analysis failed'
      });
    }
  }
};
