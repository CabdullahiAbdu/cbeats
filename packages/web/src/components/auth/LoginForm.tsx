import React from 'react';
import { User, Lock, AlertCircle, ArrowRight, CheckCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, LoginFormData } from '../../lib/validations/authSchemas';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

interface LoginFormProps {
    onLogin: (u: string, p: string) => void;
    error: string;
    loading: boolean;
    notification?: string | null;
    onSignUpClick?: () => void;
    onForgotPasswordClick?: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({ onLogin, error, loading, notification, onSignUpClick, onForgotPasswordClick }) => {
    const { register, handleSubmit, formState: { errors } } = useForm<LoginFormData>({
        resolver: zodResolver(loginSchema),
        mode: "onBlur"
    });

    const onSubmit = (data: LoginFormData) => {
        onLogin(data.email, data.password);
    };

    return (
        <form className="flex flex-col items-center justify-start h-full px-6 lg:px-12 text-center w-full overflow-y-auto py-8" onSubmit={handleSubmit(onSubmit)}>
            <div className="w-full max-w-md">

                <h1 className="font-display text-2xl lg:text-3xl uppercase text-white mb-2 tracking-tight">Welcome Back</h1>
                <p className="text-white/50 text-xs font-bold uppercase tracking-widest mb-8">Enter your vault credentials</p>
                
                {/* Notification Banner */}
                {notification && (
                    <div className="w-full bg-green-500/20 text-green-400 border border-green-500/30 p-3 rounded-lg mb-6 flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-wide animate-fade-in">
                        <CheckCircle size={14} /> {notification}
                    </div>
                )}

                <div className="w-full space-y-4">
                    <Input 
                        icon={<User size={18} />} 
                        placeholder="Email" 
                        {...register('email')}
                        error={errors.email?.message}
                    />
                    <Input 
                        icon={<Lock size={18} />} 
                        type="password"
                        placeholder="Password" 
                        {...register('password')}
                        error={errors.password?.message}
                    />
                </div>

                <div className="w-full flex flex-col sm:flex-row justify-between items-center gap-3 mt-4 mb-8">
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" className="accent-white w-4 h-4 rounded border-white/20 bg-white/5" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">Remember me</span>
                        </label>
                        <button type="button" onClick={() => onForgotPasswordClick && onForgotPasswordClick()} className="text-[10px] font-bold uppercase tracking-wider text-white/50 hover:text-white transition-colors">
                            Forgot password?
                        </button>
                </div>

                {error && (
                    <div className="w-full bg-red-500/20 text-red-400 border border-red-500/30 p-3 rounded-lg mb-6 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wide animate-pulse">
                        <AlertCircle size={14} /> {error}
                    </div>
                )}

                <Button 
                    type="submit" 
                    className="w-full" 
                    loading={loading}
                    icon={!loading && <ArrowRight size={16} className="order-last"/>}
                >
                    {loading ? 'Decrypting...' : 'Access Vault'}
                </Button>

                {/* Desktop Sign Up Link */}
                {onSignUpClick && (
                    <div className="mt-6 text-xs text-white/60">
                        Don't have an account?{' '}
                        <button type="button" onClick={onSignUpClick} className="font-bold text-white underline hover:text-white/80 transition-colors">
                            Create one
                        </button>
                    </div>
                )}
            </div>
        </form>
    );
};