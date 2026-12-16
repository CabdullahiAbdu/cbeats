import React from 'react';
import { Clock } from 'lucide-react';
import { useTimelineStore } from '../../stores/useTimelineStore';

const mockTimeline = [
  { date: 'Yesterday', items: [{ name: 'DrumKit_Vol2', time: '1d ago' }, { name: 'Synth_Loop', time: '1d ago' }, { name: 'Project_X', time: '1d ago' }] },
  { date: '3 Days Ago', items: [{ name: 'Master_Final', time: '3d ago' }] },
  { date: 'Last Week', items: [{ name: 'Old_Beat', time: '7d ago' }, { name: 'Idea_1', time: '8d ago' }] },
];

const SessionTimeline: React.FC = () => {
  const recentUploads = useTimelineStore(state => state.recentUploads);
  
  const displayTimeline = [
    { date: 'Today', items: [...recentUploads, { name: 'Beat_12', time: '2h ago' }, { name: 'Vocal_Take_4', time: '5h ago' }] },
    ...mockTimeline
  ];

  return (
    <div className="w-full overflow-x-auto hide-scroll py-8">
      <div className="min-w-[800px] flex items-center justify-between relative px-2">
        {/* Horizontal Line */}
        <div className="absolute top-1/2 left-0 w-full h-px bg-white/10 -translate-y-1/2 z-0" />
        
        {displayTimeline.map((block, idx) => (
          <div key={idx} className="relative z-10 flex flex-col items-center group">
            <span className="text-[9px] font-mono uppercase text-white/30 mb-4 tracking-widest bg-surface px-2">
              {block.date}
            </span>
            
            <div className="flex items-center gap-6">
              {block.items.map((item, i) => (
                <div key={i} className="flex flex-col items-center gap-2 relative group/item cursor-pointer">
                  {/* Dot */}
                  <div className="w-2 h-2 rounded-full bg-white/30 group-hover/item:bg-emerald-400 group-hover/item:scale-150 transition-all duration-300 shadow-[0_0_10px_rgba(255,255,255,0)] group-hover/item:shadow-[0_0_10px_rgba(52,211,153,0.5)]" />
                  
                  {/* Tooltip / Label */}
                  <div className="absolute top-full mt-2 flex flex-col items-center opacity-0 group-hover/item:opacity-100 transition-opacity duration-300 pointer-events-none">
                    <span className="text-[10px] font-bold text-white whitespace-nowrap">{item.name}</span>
                    <span className="text-[8px] font-mono text-white/40">{item.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        
      </div>
    </div>
  );
};

export default SessionTimeline;
