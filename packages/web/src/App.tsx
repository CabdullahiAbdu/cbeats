import React from 'react';
import { AuthPage } from './components/AuthPage';
import { DashboardPage } from './components/dashboard/DashboardPage';
import { VaultTransition } from './components/VaultTransition';
import { useAuthStore } from './stores/useAuthStore';
import { useVaultStore } from './stores/useVaultStore';
import { LogOut, Search } from 'lucide-react';

function App() {
  const { isAuthenticated, masterKey, clearAuth } = useAuthStore();
  const isVaultUnlocked = isAuthenticated && Array.isArray(masterKey) && masterKey.length === 32;

  const handleLogout = () => {
    clearAuth();
    useVaultStore.setState({ files: [], currentParentId: undefined, folderStack: [] });
  };

  return (
    <VaultTransition
      isAuthenticated={isVaultUnlocked}
      authPage={<AuthPage />}
    >
      {/* Dashboard with Header */}
      <div className="flex flex-col h-screen w-full bg-surface font-sans text-white/90 overflow-hidden relative">
        
        {/* Top Accent Bar */}
        <div className="h-1 bg-surfaceHighlight/50 shrink-0" />

        {/* Premium Header */}
        <header className="h-20 flex items-center justify-between px-6 lg:px-16 bg-surface/80 backdrop-blur-md z-50 shrink-0 border-b border-white/5">
          <div className="flex items-center gap-3">
            <span className="font-serif text-3xl italic font-black tracking-tighter leading-none text-white">
              CBEATS.
            </span>
            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-white/30 ml-1 hidden sm:inline">
              Manager
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Search */}
            <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-4 py-2 w-56 focus-within:w-72 transition-all duration-300">
              <Search size={14} className="text-white/30 shrink-0" />
              <input 
                type="text" 
                placeholder="Search vault..." 
                className="bg-transparent border-none text-sm text-white focus:outline-none w-full placeholder:text-white/20"
              />
            </div>

            {/* Lock Vault Button */}
            <button 
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-red-500/20 hover:border-red-500/30 text-white/50 hover:text-red-400 text-[10px] uppercase tracking-widest font-bold transition-all"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Lock Vault</span>
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden hide-scroll relative">
          <DashboardPage />
        </main>
      </div>
    </VaultTransition>
  );
}

export default App;