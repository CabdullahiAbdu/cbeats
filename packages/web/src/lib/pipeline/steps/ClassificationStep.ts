import { FileContext, PipelineStep } from '../types';

export class ClassificationStep implements PipelineStep {
  readonly name = 'classifying asset';
  readonly weight = 5;

  async execute(context: FileContext, onProgress: (progress: number) => void): Promise<void> {
    const fileName = context.originalFile.name.toLowerCase();
    
    // Heuristics based on file extension
    if (fileName.endsWith('.flp') || fileName.endsWith('.als') || fileName.endsWith('.logicx') || fileName.endsWith('.cpr')) {
      context.metadata.category = 'PROJECTS';
    } else if (fileName.endsWith('.mp4') || fileName.endsWith('.mov') || fileName.endsWith('.png') || fileName.endsWith('.jpg')) {
      context.metadata.category = 'VISUALS';
    } else if (fileName.endsWith('.zip')) {
      // Zip files are typically Drum Kits in this context, unless specified otherwise
      context.metadata.category = 'DRUMKITS';
    } else if (fileName.endsWith('.wav') || fileName.endsWith('.mp3')) {
      context.metadata.category = 'TRACKS';
    }

    onProgress(100);
  }
}
