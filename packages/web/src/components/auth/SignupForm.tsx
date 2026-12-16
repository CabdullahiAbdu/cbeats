import React, { useState } from 'react';
import { User, Mail, Lock, ShieldCheck, Terminal } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { signupSchema, SignupFormData } from '../../lib/validations/authSchemas';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

interface SignupFormProps {
    onSignupComplete: (phrase: string) => void;
    onSignInClick: () => void;
    isActive: boolean;
}

export const SignupForm: React.FC<SignupFormProps> = ({ onSignupComplete, onSignInClick, isActive }) => {
    const [loading, setLoading] = useState(false);
    const [serverError, setServerError] = useState<string | null>(null);

    const { register, handleSubmit, formState: { errors } } = useForm<SignupFormData>({
        resolver: zodResolver(signupSchema),
        mode: "onBlur"
    });

    const onSubmit = async (data: SignupFormData) => {
        setLoading(true);
        setServerError(null);

        try {
            const { signUpUser } = await import('../../services/authService');
            const result = await signUpUser(data.email, data.password, data.username);

            if (!result.success) {
                setServerError(result.error || "Failed to initialize vault");
            } else if (result.mnemonic) {
                // Pass Recovery Phrase up to AuthPage to trigger the Swish
                onSignupComplete(result.mnemonic);
            }
        } catch (err: any) {
            setServerError(err.message || "Failed to initialize vault");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex flex-col items-center justify-start h-full px-6 lg:px-12 text-center w-full overflow-y-auto py-8">
            <div className="w-full max-w-md">
                <h1 className="font-display text-3xl lg:text-4xl uppercase text-white mb-2 tracking-tighter">Create Account</h1>
                <p className="text-white/50 text-xs font-bold uppercase tracking-widest mb-8">Create your secure producer identity</p>
                
                <form onSubmit={handleSubmit(onSubmit)} className="w-full space-y-4">
                    <Input 
                        icon={<User size={16}/>} 
                        type="text" 
                        placeholder="Producer Name" 
                        {...register('username')}
                        error={errors.username?.message}
                    />
                    <Input 
                        icon={<Mail size={16}/>} 
                        type="email" 
                        placeholder="Email Address" 
                        {...register('email')}
                        error={errors.email?.message}
                    />
                    <Input 
                        icon={<Lock size={16}/>} 
                        type="password" 
                        placeholder="Master Password" 
                        {...register('password')}
                        error={errors.password?.message}
                    />
                    <Input 
                        icon={<Lock size={16}/>} 
                        type="password" 
                        placeholder="Confirm Password" 
                        {...register('confirmPassword')}
                        error={errors.confirmPassword?.message}
                    />

                    {serverError && (
                        <div className="bg-red-500/20 text-red-400 border border-red-500/30 p-3 rounded-lg flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-wide">
                            {serverError}
                        </div>
                    )}
                    
                    <Button type="submit" className="mt-8 w-full" loading={loading}>
                        Create Account
                    </Button>
                </form>

                <div className="mt-6 text-xs text-white/60">
                    Already have an account?{' '}
                    <button type="button" onClick={onSignInClick} className="font-bold text-white underline hover:text-white/80 transition-colors">
                        Sign In
                    </button>
                </div>

                <div className="mt-6 flex gap-4 justify-center">
                    <span className="text-[10px] font-mono text-white/30 flex items-center gap-1"><ShieldCheck size={10}/> AES-256</span>
                    <span className="text-[10px] font-mono text-white/30 flex items-center gap-1"><Terminal size={10}/> ML-KEM-768</span>
                </div>
            </div>
        </div>
    );
};