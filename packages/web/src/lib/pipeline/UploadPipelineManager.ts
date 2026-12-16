import { FileContext, PipelineStep, PipelineEvent, PipelineEventListener } from './types';

export class UploadPipelineManager {
  private steps: PipelineStep[] = [];
  private listeners: Map<PipelineEvent, Set<PipelineEventListener>> = new Map();

  constructor(steps: PipelineStep[]) {
    this.steps = steps;
  }

  on(event: PipelineEvent, listener: PipelineEventListener) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
  }

  off(event: PipelineEvent, listener: PipelineEventListener) {
    this.listeners.get(event)?.delete(listener);
  }

  private emit(event: PipelineEvent, context: FileContext) {
    this.listeners.get(event)?.forEach(fn => fn(context));
  }

  async processFile(file: File, parentId?: string): Promise<FileContext> {
    const context: FileContext = {
      id: crypto.randomUUID(),
      originalFile: file,
      status: 'idle',
      currentStepName: '',
      progress: 0,
      parentId,
      metadata: {
        size: file.size
      }
    };

    const totalWeight = this.steps.reduce((acc, step) => acc + step.weight, 0);
    let completedWeight = 0;

    context.status = 'running';
    this.emit('start', context);

    try {
      for (const step of this.steps) {
        context.currentStepName = step.name;
        
        await step.execute(context, (stepProgress: number) => {
          // stepProgress is 0-100
          const currentStepWeight = step.weight;
          const weightedProgress = completedWeight + (currentStepWeight * (stepProgress / 100));
          context.progress = Math.round((weightedProgress / totalWeight) * 100);
          this.emit('progress', context);
        });

        completedWeight += step.weight;
        context.progress = Math.round((completedWeight / totalWeight) * 100);
        this.emit('step_complete', context);
      }

      context.status = 'success';
      context.progress = 100;
      this.emit('complete', context);

    } catch (error) {
      context.status = 'error';
      context.error = error instanceof Error ? error.message : 'Unknown error';
      this.emit('error', context);
      throw error;
    }

    return context;
  }
}
