import React, { useState, useEffect, useRef } from 'react';

interface VaultTransitionProps {
    isAuthenticated: boolean;
    children: React.ReactNode; // The Dashboard
    authPage: React.ReactNode; // The Login/Signup page
}

/**
 * VaultTransition — B+C Hybrid Transition
 * 
 * Morphs the CBEATS. logo from login center → header position,
 * while pushing the login layer back on the Z-axis and 
 * staggering in dashboard elements.
 */
export const VaultTransition: React.FC<VaultTransitionProps> = ({ 
    isAuthenticated, 
    children, 
    authPage 
}) => {
    const [phase, setPhase] = useState<'auth' | 'transitioning' | 'dashboard'>( 
        isAuthenticated ? 'dashboard' : 'auth'
    );
    const [showDashboard, setShowDashboard] = useState(isAuthenticated);
    const prevAuth = useRef(isAuthenticated);

    useEffect(() => {
        // Only trigger transition on auth change (false → true)
        if (isAuthenticated && !prevAuth.current) {
            setPhase('transitioning');
            
            // After the push-back animation completes, switch to dashboard
            const timer1 = setTimeout(() => {
                setShowDashboard(true);
            }, 400);
            
            // After full transition, set phase to dashboard
            const timer2 = setTimeout(() => {
                setPhase('dashboard');
            }, 1300);

            prevAuth.current = true;
            return () => {
                clearTimeout(timer1);
                clearTimeout(timer2);
            };
        }
        
        // Handle logout (true → false)
        if (!isAuthenticated && prevAuth.current) {
            setPhase('auth');
            setShowDashboard(false);
            prevAuth.current = false;
        }
    }, [isAuthenticated]);

    // Direct auth view (no transition on first load)
    if (phase === 'auth') {
        return <>{authPage}</>;
    }

    // Direct dashboard (after transition completed or on refresh while logged in)
    if (phase === 'dashboard') {
        return (
            <div className="vault-dashboard-enter">
                {children}
            </div>
        );
    }

    // Transitioning phase
    return (
        <div className="vault-transition-container" style={{ perspective: '1200px' }}>
            {/* Layer 1: Auth page pushing back */}
            <div className="vault-auth-layer" style={{
                position: 'fixed',
                inset: 0,
                zIndex: showDashboard ? 1 : 10,
                transformStyle: 'preserve-3d',
                animation: 'vaultPushBack 800ms cubic-bezier(0.4, 0, 0.2, 1) forwards',
            }}>
                {authPage}
            </div>

            {/* Layer 2: Dashboard arriving from front */}
            {showDashboard && (
                <div className="vault-dashboard-layer" style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 5,
                    animation: 'vaultArrive 900ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
                    animationDelay: '300ms',
                    opacity: 0,
                }}>
                    {children}
                </div>
            )}
        </div>
    );
};
