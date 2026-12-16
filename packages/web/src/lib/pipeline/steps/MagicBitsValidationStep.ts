import { FileContext, PipelineStep } from '../types';

export class MagicBitsValidationStep implements PipelineStep {
  readonly name = 'validating';
  readonly weight = 10; // Validation is very fast

  private readonly MAGIC_NUMBERS = {
    // WAV: 'RIFF' at start, 'WAVE' at offset 8
    WAV: { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46], ext: 'wav', mime: 'audio/wav' },
    // MP3: 'ID3' or 'ÿû'
    MP3_ID3: { offset: 0, bytes: [0x49, 0x44, 0x33], ext: 'mp3', mime: 'audio/mpeg' },
    MP3_SYNC: { offset: 0, bytes: [0xFF, 0xFB], ext: 'mp3', mime: 'audio/mpeg' },
    // FLAC: 'fLaC'
    FLAC: { offset: 0, bytes: [0x66, 0x4C, 0x61, 0x43], ext: 'flac', mime: 'audio/flac' },
    // OGG: 'OggS'
    OGG: { offset: 0, bytes: [0x4F, 0x67, 0x67, 0x53], ext: 'ogg', mime: 'audio/ogg' },
    // ZIP (for FLP, ALS project files): 'PK'
    ZIP: { offset: 0, bytes: [0x50, 0x4B, 0x03, 0x04], ext: 'zip', mime: 'application/zip' }
  };

  async execute(context: FileContext, onProgress: (progress: number) => void): Promise<void> {
    onProgress(10); // Start
    
    const file = context.originalFile;
    if (file.size < 16) {
      throw new Error('File too small to be valid audio');
    }

    // Read first 16 bytes
    const slice = file.slice(0, 16);
    const buffer = await slice.arrayBuffer();
    const view = new Uint8Array(buffer);

    onProgress(50); // Read complete

    let matchedExt: string | undefined;
    let matchedMime: string | undefined;

    // First check exact signatures
    for (const [key, signature] of Object.entries(this.MAGIC_NUMBERS)) {
      let isMatch = true;
      for (let i = 0; i < signature.bytes.length; i++) {
        if (view[signature.offset + i] !== signature.bytes[i]) {
          isMatch = false;
          break;
        }
      }
      if (isMatch) {
        matchedExt = signature.ext;
        matchedMime = signature.mime;
        break;
      }
    }

    // Check for variable MP3 Sync Words (11 bits of 1s: 0xFF + top 3 bits of next byte)
    if (!matchedExt) {
      if (view[0] === 0xFF && (view[1] & 0xE0) === 0xE0) {
        matchedExt = 'mp3';
        matchedMime = 'audio/mpeg';
      }
    }

    onProgress(90); // Analysis complete

    if (!matchedExt) {
      throw new Error('Invalid file format. Magic bits do not match any supported audio/project format.');
    }

    // Optionally check if WAV also has 'WAVE' at offset 8
    if (matchedExt === 'wav') {
      const waveBytes = [0x57, 0x41, 0x56, 0x45]; // 'WAVE'
      for (let i = 0; i < waveBytes.length; i++) {
        if (view[8 + i] !== waveBytes[i]) {
          throw new Error('Invalid WAV format.');
        }
      }
    }

    context.metadata.extension = matchedExt;
    context.metadata.mimeType = matchedMime;

    onProgress(100);
  }
}
