import { create } from 'zustand';

export interface TimelineItem {
  name: string;
  time: string;
  timestamp: number;
}

export interface TimelineStore {
  recentUploads: TimelineItem[];
  addUpload: (name: string) => void;
}

export const useTimelineStore = create<TimelineStore>((set) => ({
  recentUploads: [],
  addUpload: (name: string) => set((state) => ({
    recentUploads: [
      { name, time: 'Just now', timestamp: Date.now() },
      ...state.recentUploads
    ]
  }))
}));
