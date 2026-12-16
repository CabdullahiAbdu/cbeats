import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { LoginForm } from './auth/LoginForm';
import { SignupForm } from './auth/SignupForm';
import { ForgotPasswordForm } from './auth/ForgotPasswordForm';
import { ResetPasswordForm } from './auth/ResetPasswordForm';
import { ShieldCheck, Copy, Check } from 'lucide-react';
import { Button } from './ui/Button';

interface AuthPageProps {
  onLoginSuccess?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onLoginSuccess }) => {
  const [view, setView] = useState<'login' | 'signup' | 'recovery' | 'forgot_password' | 'reset_password'>('login');
  const [notification, setNotification] = useState<string | null>(null);
  const [recoveryPhrase, setRecoveryPhrase] = useState<string | null>(null);
  const [recoveryAccessToken, setRecoveryAccessToken] = useState<string>('');
  const [recoveryEmail, setRecoveryEmail] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const { login, loading, error } = useAuth();

  useEffect(() => {
      // Check if we arrived via a Magic Link for recovery
      const hash = window.location.hash;
      if (hash && hash.includes('type=recovery')) {
          const params = new URLSearchParams(hash.substring(1));
          const accessToken = params.get('access_token');
          if (accessToken) {
              setRecoveryAccessToken(accessToken);
              
              // We need the email to use as salt (or we could fetch the user with the token).
              // Supabase automatically sets the session if we are using the SDK.
              // We can get the email from the payload of the JWT token.
              try {
                  const payloadB64 = accessToken.split('.')[1];
                  const payload = JSON.parse(atob(payloadB64));
                  if (payload.email) {
                      setRecoveryEmail(payload.email);
                  }
              } catch (e) {
                  console.error("Failed to parse JWT", e);
              }

              setView('reset_password');
              window.history.replaceState(null, '', window.location.pathname); // clear hash
          }
      }
  }, []);

  const handleLoginSubmit = async (u: string, p: string) => {
      const success = await login(u, p);
      if (success && onLoginSuccess) onLoginSuccess();
  };

  const handleSignupComplete = (phrase: string) => {
      setRecoveryPhrase(phrase);
      setView('recovery');
  };

  const handleCopyPhrase = () => {
      if (recoveryPhrase) {
          navigator.clipboard.writeText(recoveryPhrase);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
      }
  };

  const handleRecoveryAcknowledge = () => {
      setRecoveryPhrase(null);
      setView('login');
      setNotification("Registration successful. Identity keys generated.");
      setTimeout(() => setNotification(null), 5000);
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-4 overflow-hidden relative">
      
      {/* Immersive Background Decor */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-surfaceHighlight/20 via-surface to-surface pointer-events-none"></div>
      
      {/* Huge Watermark Logo */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[15vw] font-serif italic font-black text-white/[0.02] pointer-events-none select-none z-0 whitespace-nowrap">
        CBEATS.
      </div>

      {/* Main Container - No Box, No Borders */}
      <div className="relative z-10 w-full max-w-[480px] min-h-[600px] h-auto flex flex-col pt-12">
        
        {/* Static Branding Header (Never moves) */}
        <div className="flex flex-col items-center mb-8 shrink-0">
            <span className="font-serif text-4xl lg:text-5xl italic font-black tracking-tighter leading-none text-white mb-1">CBEATS.</span>
        </div>

        {/* Forms Container */}
        <div className="relative w-full flex-1">
            
            {/* --- FORM CONTAINER: SIGN IN --- */}
            <div 
                className={`absolute inset-0 transition-opacity duration-[800ms] ease-in-out flex flex-col justify-start
                ${view !== 'login' ? 'opacity-0 pointer-events-none' : 'opacity-100 z-10'}`}
            >
                <LoginForm 
                    onLogin={handleLoginSubmit} 
                    loading={loading} 
                    error={error} 
                    notification={notification}
                    onSignUpClick={() => setView('signup')}
                    onForgotPasswordClick={() => setView('forgot_password')}
                />
            </div>

            {/* --- FORM CONTAINER: SIGN UP --- */}
            <div 
                className={`absolute inset-0 transition-opacity duration-[800ms] ease-in-out flex flex-col justify-start
                ${view !== 'signup' ? 'opacity-0 pointer-events-none' : 'opacity-100 z-10'}`}
            >
                <SignupForm 
                    isActive={view === 'signup'}
                    onSignupComplete={handleSignupComplete} 
                    onSignInClick={() => setView('login')}
                />
            </div>

            {/* --- FORM CONTAINER: RECOVERY --- */}
            <div 
                className={`absolute inset-0 transition-opacity duration-[800ms] ease-in-out flex flex-col justify-start
                ${view !== 'recovery' ? 'opacity-0 pointer-events-none' : 'opacity-100 z-10'}`}
            >
                <div className="flex flex-col items-center justify-center h-full px-6 lg:px-12 text-center w-full">
                    <div className="w-full bg-[#e8e4db] rounded-2xl p-8 shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1 bg-red-500"></div>
                        <ShieldCheck size={48} className="mx-auto text-red-500 mb-6" />
                        <h2 className="font-display text-2xl uppercase text-surface mb-2 tracking-tight">Recovery Phrase</h2>
                        <p className="text-surface/60 text-xs font-bold uppercase tracking-wider mb-6">
                            Write these 24 words down. <span className="text-red-500">We cannot recover them for you.</span>
                        </p>
                        
                        <div className="bg-[#f2efe9] rounded-xl p-6 mb-6 shadow-inner border border-surface/5">
                            <p className="font-mono text-sm leading-relaxed text-surface/80 text-left select-all break-words">
                                {recoveryPhrase}
                            </p>
                        </div>

                        <div className="flex gap-4">
                            <Button type="button" onClick={handleCopyPhrase} className="w-12 px-0 bg-surface/10 hover:bg-surface/20 text-surface border-none shrink-0 flex items-center justify-center">
                                {copied ? <Check size={18} className="text-green-600"/> : <Copy size={18}/>}
                            </Button>
                            <Button type="button" onClick={handleRecoveryAcknowledge} className="flex-1 bg-red-500 hover:bg-red-600 border-none shadow-[0_0_20px_rgba(239,68,68,0.3)]">
                                I saved my phrase
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            {/* --- FORM CONTAINER: FORGOT PASSWORD --- */}
            <div 
                className={`absolute inset-0 transition-opacity duration-[800ms] ease-in-out flex flex-col justify-start
                ${view !== 'forgot_password' ? 'opacity-0 pointer-events-none' : 'opacity-100 z-10'}`}
            >
                <ForgotPasswordForm onBackToLogin={() => setView('login')} />
            </div>

            {/* --- FORM CONTAINER: RESET PASSWORD --- */}
            <div 
                className={`absolute inset-0 transition-opacity duration-[800ms] ease-in-out flex flex-col justify-start
                ${view !== 'reset_password' ? 'opacity-0 pointer-events-none' : 'opacity-100 z-10'}`}
            >
                <ResetPasswordForm 
                    accessToken={recoveryAccessToken} 
                    email={recoveryEmail}
                    onResetComplete={() => {
                        setNotification("Vault successfully recovered! You are now logged in.");
                        setTimeout(() => setNotification(null), 5000);
                        if (onLoginSuccess) onLoginSuccess();
                    }} 
                />
            </div>

        </div>
      </div>
    </div>
  );
};