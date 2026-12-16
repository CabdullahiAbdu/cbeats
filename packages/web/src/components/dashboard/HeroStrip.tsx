import React, { useState, useEffect } from 'react';

interface HeroStripProps {
  totalAssets: number;
  projectsCount: number;
  totalSizeFormatted: string;
  sharedCount: number;
}

export const HeroStrip: React.FC<HeroStripProps> = ({ totalAssets, projectsCount, totalSizeFormatted, sharedCount }) => {
  const [greeting, setGreeting] = useState('Good Morning.');

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) {
      setGreeting('Good Morning.');
    } else if (hour < 18) {
      setGreeting('Good Afternoon.');
    } else {
      setGreeting('Good Evening.');
    }
  }, []);

  return (
    <div className="w-full flex flex-col items-center animate-fadeIn">
      {/* Top Section: Greeting & Stats Side-by-Side */}
      <div className="w-full flex flex-col lg:flex-row justify-between items-end gap-8 pb-8 border-b border-white/5">
        
        {/* Left: Headline */}
        <div className="flex flex-col items-start justify-center">
          <h2 className="font-serif italic text-3xl text-white/40 mb-4">{greeting}</h2>
          <h1 className="font-display text-5xl lg:text-7xl uppercase tracking-tighter text-white leading-[0.9]">
            YOUR VAULT HOLDS<br />{totalAssets} ASSETS
          </h1>
        </div>
        
        {/* Right (or Left if wrapped): Stylish Stats */}
        <div className="flex gap-8 lg:gap-12 pb-2">
          {[
            { label: 'PROJECTS', value: projectsCount.toString() },
            { label: 'ENCRYPTED', value: totalSizeFormatted },
            { label: 'SHARED', value: sharedCount.toString() }
          ].map((stat, idx) => (
            <div key={idx} className="flex flex-col items-start">
              <span className="font-display text-4xl lg:text-5xl tracking-tighter text-white leading-none">
                {stat.value}
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-white/40 font-bold mt-2">
                {stat.label}
              </span>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
};

export default HeroStrip;
