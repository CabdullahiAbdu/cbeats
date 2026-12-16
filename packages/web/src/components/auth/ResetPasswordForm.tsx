import React, { useState } from 'react';
import { Button } from '../ui/Button';
import { ShieldCheck } from 'lucide-react';
import { unwrapMasterKeyMnemonic, rewrapMasterKey } from '../../workers/cryptoClient';
import { useAuthStore } from '../../stores/useAuthStore';

interface ResetPasswordFormProps {
    accessToken: string;
    email: string;
    onResetComplete: () => void;
}

export const ResetPasswordForm: React.FC<ResetPasswordFormProps> = ({ accessToken, email, onResetComplete }) => {
    const [mnemonic, setMnemonic] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [errorMsg, setErrorMsg] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('loading');
        try {
            const API_URL = `${(import.meta as any).env?.VITE_API_URL || 'http://localhost:4000'}/api`;
            const normalizedEmail = email.trim().toLowerCase();

            // 1. Fetch Wrap 2 (Mnemonic keys)
            const keysRes = await fetch(`${API_URL}/auth/recovery/keys`, {
                headers: { 'Authorization': `Bearer ${accessToken}` }
            });
            if (!keysRes.ok) {
                const errData = await keysRes.json().catch(() => ({}));
                throw new Error(errData.error || "Failed to fetch recovery keys. Did you wait 1 hour?");
            }
            const keysData = await keysRes.json();
            const encryptedMnemonicObjStr = keysData.keys.encrypted_pk_mnemonic;

            // 2. Unwrap Master Key using Mnemonic
            const masterKey = await unwrapMasterKeyMnemonic(mnemonic, normalizedEmail, encryptedMnemonicObjStr);

            // 3. Re-wrap Master Key with new password
            const newSalt = btoa(normalizedEmail);
            const wrapResult = await rewrapMasterKey(newPassword, newSalt, masterKey);

            // 4. Send new Wrap 1 to Go Server
            const completeRes = await fetch(`${API_URL}/auth/recovery/complete`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}` 
                },
                body: JSON.stringify({ 
                    encrypted_pk_password: wrapResult.encryptedMasterKeyStr,
                    new_auth_hash: wrapResult.authHash
                })
            });

            if (!completeRes.ok) {
                const errData = await completeRes.json().catch(() => ({}));
                throw new Error(errData.error || "Failed to update recovery keys");
            }

            // 5. Store session and Master Key strictly in memory and finish
            useAuthStore.getState().setAuth(accessToken, { id: 'recovered', email: normalizedEmail }, masterKey);
            setStatus('success');
            onResetComplete();

        } catch (err: any) {
            setErrorMsg(err.message);
            setStatus('error');
        }
    };

    return (
        <div className="flex flex-col h-full px-6 lg:px-12 text-center w-full justify-center">
            <div className="w-full bg-[#e8e4db] rounded-2xl p-8 shadow-2xl relative overflow-hidden text-left">
                <ShieldCheck size={48} className="mx-auto text-emerald-500 mb-6" />
                <h2 className="font-display text-3xl uppercase text-surface mb-2 tracking-tight">Recover Vault</h2>
                <p className="text-surface/60 text-sm mb-6">
                    Your identity has been verified. Enter your 24-word recovery phrase and a new password.
                </p>

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <div className="flex flex-col gap-2">
                        <label className="text-xs uppercase tracking-widest font-bold text-surface/70">24-Word Recovery Phrase</label>
                        <textarea 
                            required
                            value={mnemonic}
                            onChange={(e) => setMnemonic(e.target.value)}
                            className="w-full bg-white border border-surface/10 rounded-lg px-4 py-3 text-surface focus:outline-none focus:border-emerald-500/50 transition-colors resize-none h-24 text-sm"
                            placeholder="apple bacon guitar..."
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="text-xs uppercase tracking-widest font-bold text-surface/70">New Password</label>
                        <input 
                            type="password" 
                            required
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full bg-white border border-surface/10 rounded-lg px-4 py-3 text-surface focus:outline-none focus:border-emerald-500/50 transition-colors"
                            placeholder="••••••••••••"
                        />
                    </div>

                    {status === 'error' && (
                        <div className="bg-red-500/10 border border-red-500/20 text-red-600 text-sm p-3 rounded-lg">
                            {errorMsg}
                        </div>
                    )}

                    <Button type="submit" disabled={status === 'loading'} className="w-full bg-emerald-500 hover:bg-emerald-600 border-none mt-2">
                        {status === 'loading' ? 'Recovering...' : 'Set New Password & Unlock'}
                    </Button>
                </form>
            </div>
        </div>
    );
};
