import React from 'react';
import { LucideIcon } from 'lucide-react';

interface CategoryCardProps {
  title: string;
  type: string;
  count: number;
  icon: LucideIcon;
  className?: string;
  bgImage?: string;
  lastActivity?: string;
  isActive?: boolean;
  onClick?: () => void;
}

export const CategoryCard: React.FC<CategoryCardProps> = ({
  title,
  type,
  count,
  icon: Icon,
  className = '',
  bgImage,
  lastActivity,
  isActive = false,
  onClick
}) => {
  return (
    <div 
      className={`relative rounded-3xl overflow-hidden shadow-lg hover:shadow-2xl cursor-pointer group transition-all duration-500 hover:-translate-y-1 ${className}`}
      onClick={onClick}
    >
      {/* Background Image */}
      {bgImage && (
        <img 
          src={bgImage} 
          alt={title} 
          className="absolute inset-0 w-full h-full object-cover grayscale transition duration-700 group-hover:scale-110" 
        />
      )}
      
      {/* Overlays */}
      <div className="absolute inset-0 bg-[#051b11]/60 group-hover:bg-[#051b11]/70 mix-blend-multiply transition-all duration-500" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
      
      {/* Content */}
      <div className="absolute bottom-0 left-0 p-8 flex flex-col justify-end items-start w-full">
        <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/10 text-white/80 mb-4">
          <Icon size={20} />
        </div>
        
        <span className="text-[10px] font-black uppercase tracking-widest text-white/50 mb-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {type}
        </span>
        
        <h3 className="font-display text-4xl lg:text-5xl uppercase text-white leading-[0.85] tracking-tight">
          {title}
        </h3>
        
        <span className="text-[10px] font-mono text-white/40 mt-2">
          {count} {count === 1 ? 'ITEM' : 'ITEMS'}
        </span>
        
        {isActive && lastActivity && (
          <div className="flex items-center gap-2 mt-3">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[9px] font-mono text-white/30">
              Last activity: {lastActivity}
            </span>
          </div>
        )}
        
        <div className="h-1 w-12 bg-white rounded-full mt-4 scale-x-0 group-hover:scale-x-100 transition-transform origin-left duration-300" />
      </div>
    </div>
  );
};