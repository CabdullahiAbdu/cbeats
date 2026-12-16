import React from 'react';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline' | 'ghost' | 'icon';
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({ 
  children, 
  variant = 'primary', 
  loading, 
  icon, 
  className = '', 
  disabled,
  ...props 
}) => {
  
  const baseStyles = "transition-all duration-300 font-display uppercase tracking-widest text-sm rounded-xl flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-wait";
  
  const variants = {
    primary: "bg-background text-surface py-4 px-8 shadow-xl hover:shadow-2xl hover:scale-[1.02]",
    outline: "border border-white/20 text-white/80 py-3 px-12 hover:bg-white hover:text-surface hover:border-white",
    ghost: "bg-transparent text-white/60 hover:bg-white/5 hover:text-white",
    icon: "w-12 h-12 rounded-full border border-white/10 text-white/60 text-lg hover:bg-white hover:text-surface hover:border-white"
  };

  return (
    <button 
      className={`${baseStyles} ${variants[variant]} ${className}`} 
      disabled={loading || disabled}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {!loading && icon}
      {children}
    </button>
  );
};