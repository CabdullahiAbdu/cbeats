import React, { useState } from 'react';
import { Button } from '../ui/Button';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

interface ForgotPasswordFormProps {
    onBackToLogin: () => void;
}

export const ForgotPasswordForm: React.FC<ForgotPasswordFormProps> = ({ onBackToLogin }) => {
    const [email, setEmail] = useState('');
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [errorMsg, setErrorMsg] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('loading');
        try {
            const API_URL = 'http://localhost:4000/api';
            const res = await fetch(`${API_URL}/auth/recovery/initiate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });
            if (!res.ok) {
                throw new Error("Failed to initiate recovery");
            }
            setStatus('success');
        } catch (err: any) {
            setErrorMsg(err.message);
            setStatus('error');
        }
    };

    if (status === 'success') {
        return (
            <div className="flex flex-col h-full px-6 lg:px-12 text-center w-full justify-center">
                <div className="w-full bg-[#e8e4db] rounded-2xl p-8 shadow-2xl relative overflow-hidden">
                    <ShieldAlert size={48} className="mx-auto text-red-500 mb-6" />
                    <h2 className="font-display text-2xl uppercase text-surface mb-2 tracking-tight">Recovery Initiated</h2>
                    <p className="text-surface/80 text-sm mb-6">
                        An alarm email has been sent. Your password reset link will be sent in 1 hour (1 minute in Dev Mode). 
                        You can close this page.
                    </p>
                    <Button type="button" onClick={onBackToLogin} className="w-full bg-surface hover:bg-surfaceHighlight">
                        Return to Login
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full px-6 lg:px-12 text-center w-full justify-center">
            <div className="w-full bg-[#e8e4db] rounded-2xl p-8 shadow-2xl relative overflow-hidden text-left">
                <button onClick={onBackToLogin} className="flex items-center gap-2 text-surface/60 hover:text-surface text-xs font-bold uppercase tracking-wider mb-6 transition-colors">
                    <ArrowLeft size={16} /> Back to Login
                </button>
                <h2 className="font-display text-3xl uppercase text-surface mb-2 tracking-tight">Recover Vault</h2>
                <p className="text-surface/60 text-sm mb-6">
                    Enter your email. For security, a 1-hour delay applies before the reset link is sent.
                </p>

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <div className="flex flex-col gap-2">
                        <label className="text-xs uppercase tracking-widest font-bold text-surface/70">Email Address</label>
                        <input 
                            type="email" 
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-white border border-surface/10 rounded-lg px-4 py-3 text-surface focus:outline-none focus:border-emerald-500/50 transition-colors"
                            placeholder="you@example.com"
                        />
                    </div>

                    {status === 'error' && (
                        <div className="bg-red-500/10 border border-red-500/20 text-red-600 text-sm p-3 rounded-lg">
                            {errorMsg}
                        </div>
                    )}

                    <Button type="submit" disabled={status === 'loading'} className="w-full bg-red-500 hover:bg-red-600 border-none mt-2">
                        {status === 'loading' ? 'Initiating...' : 'Start Recovery'}
                    </Button>
                </form>
            </div>
        </div>
    );
};
