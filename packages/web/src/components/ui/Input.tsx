import React, { forwardRef } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: React.ReactNode;
  label?: string; // Optional label if needed in future
  error?: string; // Neu: Zod Error Message
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({ icon, className = '', error, ...props }, ref) => {
  return (
    <div className="w-full flex flex-col gap-1">
        <div className={`bg-[#e8e4db] rounded-xl w-full flex items-center relative group transition-all duration-500 ease-out shadow-sm focus-within:shadow-md focus-within:bg-[#f2efe9] ${error ? 'border border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.1)]' : ''} ${className}`}>
            {icon && (
                <div className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors duration-500 pointer-events-none ${error ? 'text-red-500/50' : 'text-surface/30 group-focus-within:text-surface/70'}`}>
                    {icon}
                </div>
            )}
            <input 
                ref={ref}
                className={`bg-transparent outline-none w-full text-sm font-semibold tracking-wide text-surface placeholder:text-surface/30 py-4 ${icon ? 'pl-12 pr-4' : 'px-4'}`}
                {...props}
            />
        </div>
        {error && (
            <span className="text-xs text-red-500/80 font-semibold px-2 animate-fade-in">{error}</span>
        )}
    </div>
  );
});

Input.displayName = 'Input';