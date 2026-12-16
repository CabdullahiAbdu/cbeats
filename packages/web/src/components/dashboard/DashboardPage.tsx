import React, { useState, useEffect, useMemo } from 'react';
import { 
  Layers, 
  Music, 
  FolderOpen, 
  Film, 
  Users, 
  ShieldAlert, 
  ShieldCheck, 
  Upload,
  ChevronRight,
  ArrowLeft,
  Home
} from 'lucide-react';
import { HeroStrip } from './HeroStrip';
import QuickActions from './QuickActions';
import { CategoryCard } from './CategoryCard';
import SessionTimeline from './SessionTimeline';
import PlayerDock from './PlayerDock';
import { UploadDropzone } from '../upload/UploadDropzone';
import { VaultGrid } from '../vault/VaultGrid';
import { useVaultStore } from '../../stores/useVaultStore';
import { useAuthStore } from '../../stores/useAuthStore';

export type DashboardView = 'DASHBOARD' | 'PROJECTS' | 'DRUMKITS' | 'TRACKS' | 'VISUALS';

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 GB';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export const DashboardPage: React.FC = () => {
  const [currentView, setCurrentView] = useState<DashboardView>('DASHBOARD');
  const [isZoomingOut, setIsZoomingOut] = useState(false);

  const { files, fetchVault } = useVaultStore();
  const masterKey = useAuthStore((s) => s.masterKey);

  useEffect(() => {
    // Fetch vault data on mount when the session Master Key is unlocked in memory
    if (masterKey && masterKey.length === 32) {
      fetchVault(masterKey, undefined);
    }
  }, [fetchVault, masterKey]);

  // Compute real statistics from files
  const stats = useMemo(() => {
    let totalSize = 0;
    let projectsCount = 0;
    let drumkitsCount = 0;
    let tracksCount = 0;
    let visualsCount = 0;

    for (const f of files) {
      totalSize += (f.size || 0);

      // Determine category (same logic as VaultGrid fallback)
      let cat = f.metadata?.category;
      if (!cat) {
        if (f.type === 'audio') cat = 'TRACKS';
        else if (f.type === 'folder' || f.type === 'zip') cat = 'DRUMKITS'; // Roughly fallback to drumkits or projects
        else if (f.type === 'video' || f.type === 'image') cat = 'VISUALS';
      }
      
      // Specifically fix up folders since they can be projects or drumkits
      if (!f.metadata?.category && f.type === 'folder') {
          // just count it as drumkit for stats if un-tagged
          cat = 'DRUMKITS';
      }

      if (cat === 'PROJECTS') projectsCount++;
      else if (cat === 'DRUMKITS') drumkitsCount++;
      else if (cat === 'TRACKS') tracksCount++;
      else if (cat === 'VISUALS') visualsCount++;
    }

    return {
      totalAssets: files.length,
      totalSizeFormatted: formatSize(totalSize),
      projectsCount,
      drumkitsCount,
      tracksCount,
      visualsCount
    };
  }, [files]);

  const handleViewChange = (view: DashboardView) => {
    if (view === 'DASHBOARD') {
      setCurrentView('DASHBOARD');
      return;
    }
    // Zoom Animation
    setIsZoomingOut(true);
    setTimeout(() => {
      setCurrentView(view);
      setIsZoomingOut(false);
    }, 500); // 500ms matches duration-500
  };

  return (
    <div className="min-h-screen bg-surface overflow-hidden">
      {/* Immersive Background */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-surfaceHighlight/30 via-surface to-surface pointer-events-none" />
      
      {/* --- DASHBOARD VIEW --- */}
      {currentView === 'DASHBOARD' && (
        <div className={`relative z-10 pt-12 pb-48 px-4 md:px-8 lg:px-16 max-w-[1800px] mx-auto transition-all duration-500 transform ${isZoomingOut ? 'scale-125 opacity-0 pointer-events-none' : 'scale-100 opacity-100 animate-fade-in'}`}>
          {/* Hero Strip */}
          <div className="stagger-1">
            <HeroStrip 
              totalAssets={stats.totalAssets}
              projectsCount={stats.projectsCount}
              totalSizeFormatted={stats.totalSizeFormatted}
              sharedCount={0}
            />
          </div>
          
          {/* Quick Actions (Centered) */}
          <div className="flex justify-center my-8 stagger-2">
            <QuickActions />
          </div>
          
          {/* Section: Vault Archives */}
          <div className="mb-12 stagger-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-white/30 mb-6 flex items-center gap-2 pl-1">
              <Layers size={14} /> Vault Archives
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 auto-rows-[240px]">
              <CategoryCard 
                className="md:col-span-2 md:row-span-2 h-full"
                title="Projects" 
                type="Workspaces" 
                count={stats.projectsCount} 
                icon={Layers}
                bgImage="https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=800"
                onClick={() => handleViewChange('PROJECTS')}
              />
              <CategoryCard 
                className="md:col-span-1 md:row-span-2 h-full"
                title="Drum Kits" 
                type="Sample Library" 
                count={stats.drumkitsCount} 
                icon={FolderOpen}
                bgImage="https://images.unsplash.com/photo-1519508234439-4f23643125c1?w=800"
                onClick={() => handleViewChange('DRUMKITS')}
              />
              <CategoryCard
                className="h-full"
                title="Tracks" 
                type="Audio Masters" 
                count={stats.tracksCount} 
                icon={Music}
                bgImage="https://images.unsplash.com/photo-1514320291840-2e0a9bf2a9ae?w=800"
                onClick={() => handleViewChange('TRACKS')}
              />
              <CategoryCard
                className="h-full"
                title="Visuals" 
                type="Assets" 
                count={stats.visualsCount} 
                icon={Film}
                bgImage="https://images.unsplash.com/photo-1536240478700-b869070f9279?w=800"
                onClick={() => handleViewChange('VISUALS')}
              />
            </div>
          </div>
          
          {/* Section: System Protocols + Upload */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 mb-20 stagger-4">
            <div className="xl:col-span-1 flex flex-col gap-4">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white/30 mb-2 flex items-center gap-2 pl-1">
                <ShieldCheck size={14} /> System Protocols
              </h2>
              <div className="flex-1 grid grid-cols-1 gap-4">
                <CategoryCard 
                  title="Trusted Circles" 
                  type="Access Control" 
                  count={0} 
                  icon={Users} 
                  className="h-[200px]" 
                  bgImage="https://images.unsplash.com/photo-1516321497487-e288fb19713f?w=800"
                />
                <CategoryCard 
                  title="Master Recovery" 
                  type="Restoration" 
                  count={0} 
                  icon={ShieldAlert} 
                  className="h-[200px]" 
                  bgImage="https://images.unsplash.com/photo-1614064641913-6b71a251261d?w=800"
                />
              </div>
            </div>
            <div className="xl:col-span-2 flex flex-col">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white/30 mb-6 flex items-center gap-2 pl-1">
                <Upload size={14} /> Ingestion Terminal
              </h2>
              
              {/* Upload Dropzone */}
              <UploadDropzone />
            </div>
          </div>
        </div>
      )}

      {/* --- EXPLORER VIEW (Category selected) --- */}
      {currentView !== 'DASHBOARD' && (
        <div className="relative z-10 pt-16 px-4 md:px-8 lg:px-16 max-w-[1800px] mx-auto min-h-screen flex flex-col pb-32 animate-fade-in">
           
           {/* Breadcrumb Header */}
           <div className="mb-6 flex flex-col gap-4">
               <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white/50">
                   <button onClick={() => handleViewChange('DASHBOARD')} className="hover:text-white flex items-center gap-1 transition-colors">
                      <Home size={14} /> Hub
                   </button>
                   <ChevronRight size={14} />
                   <span className="text-white">
                       {currentView === 'DRUMKITS' ? 'Drum Kits' : 
                        currentView === 'TRACKS' ? 'Tracks' : 
                        currentView === 'PROJECTS' ? 'Projects' : 'Visuals'}
                   </span>
               </div>
               
               <div className="flex items-center gap-4">
                    <button onClick={() => handleViewChange('DASHBOARD')} className="p-2 rounded-full border border-white/10 hover:bg-white hover:text-surface transition-colors">
                        <ArrowLeft size={20} />
                    </button>
                    <h1 className="font-display text-4xl lg:text-5xl uppercase tracking-tighter text-white leading-none">
                        {currentView === 'DRUMKITS' ? 'Drum Kits' : 
                         currentView === 'TRACKS' ? 'Tracks' : 
                         currentView === 'PROJECTS' ? 'Projects' : 'Visuals'}
                    </h1>
               </div>
           </div>

           {/* Vault Grid Container */}
           <div className="flex-1 bg-surface/50 border border-white/5 rounded-[2rem] overflow-hidden shadow-2xl relative">
               <VaultGrid category={currentView} />
           </div>
        </div>
      )}
      
      {/* Player Dock stays global */}
      <PlayerDock />
    </div>
  );
};

export default DashboardPage;
