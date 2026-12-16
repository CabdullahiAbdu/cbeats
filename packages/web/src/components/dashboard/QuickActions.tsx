import React from 'react';
import { Upload, Search, Users, Settings } from 'lucide-react';

const QuickActions: React.FC = () => {
  const actions = [
    { label: 'Upload', icon: Upload },
    { label: 'Search Vault', icon: Search },
    { label: 'Share', icon: Users },
    { label: 'Settings', icon: Settings }
  ];

  return (
    <div className="max-w-xl mx-auto">
      <div className="bg-white/5 border border-white/10 rounded-2xl px-2 py-2 flex items-center justify-between gap-1 overflow-x-auto">
        {actions.map((action, idx) => {
          const Icon = action.icon;
          return (
            <button 
              key={idx}
              className="px-5 py-2.5 rounded-xl text-[10px] uppercase tracking-widest font-bold text-white/60 hover:text-white hover:bg-white/10 transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
              onClick={() => console.log(`${action.label} clicked`)}
            >
              <Icon size={14} />
              {action.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default QuickActions;
