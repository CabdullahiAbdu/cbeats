import React, { useMemo } from 'react';
import { useVaultStore } from '../../stores/useVaultStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { Play, FolderClosed, ArrowRight, Download } from 'lucide-react';

interface VaultGridProps {
    category?: string;
}

export const VaultGrid: React.FC<VaultGridProps> = ({ category }) => {
    // Get files and folder navigation actions from store
    const { files, folderStack, enterFolder, navigateUp } = useVaultStore();
    const masterKey = useAuthStore((s) => s.masterKey);

    // Initial fetch handled by DashboardPage, but this component can trigger re-fetches
    // if we navigate. If we are just filtering the root, we don't need to refetch on mount.

    // Filter files based on selected Dashboard Category
    const filteredFiles = useMemo(() => {
        // If we are INSIDE a folder (folderStack.length > 0), show ALL files fetched 
        // for this folder (the API already filters them). We ignore the Category filter here.
        if (folderStack.length > 0) return files;

        // If we are at root, filter by category
        if (!category) return files;
        
        return files.filter(f => {
            // 1. Strict metadata check (if AI tagged it)
            if (f.metadata?.category === category) return true;
            
            // 2. Fallback heuristics for un-tagged files (until AI is fully run)
            if (category === 'TRACKS' && f.type === 'audio') return true;
            if (category === 'PROJECTS' && f.type === 'folder') return true;
            if (category === 'DRUMKITS' && f.type === 'folder') return true; // Show un-tagged folders in Drumkits too
            if (category === 'DRUMKITS' && f.type === 'zip') return true;
            if (category === 'VISUALS' && (f.type === 'video' || f.type === 'image')) return true;
            
            return false;
        });
    }, [files, category]);

    return (
        <div className="w-full h-full overflow-y-auto overflow-x-hidden p-4 custom-scrollbar" style={{ height: 'calc(100vh - 200px)' }}>
            {/* Breadcrumbs / Back Navigation */}
            {folderStack.length > 0 && (
                <div className="mb-6 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white/50">
                    <button onClick={() => { if (masterKey) navigateUp(masterKey); }} className="hover:text-white px-3 py-1.5 bg-white/10 rounded transition-colors flex items-center gap-2">
                        &larr; Back
                    </button>
                    <span className="text-white/30 px-2">/</span>
                    <span className="text-white">{folderStack[folderStack.length - 1].name}</span>
                </div>
            )}

            <div className="flex flex-col w-full">
                {filteredFiles.map((file, index) => {
                    if (file.type === 'folder') {
                        // FOLDER ROW
                        return (
                            <div 
                                key={file.id} 
                                onClick={() => { if (masterKey) enterFolder(file.id, file.name, masterKey); }} 
                                className="group relative grid grid-cols-[50px_1fr_120px_150px_80px] gap-4 items-center py-4 px-4 border-b border-white/5 transition-all duration-200 cursor-pointer hover:bg-white/[0.02]"
                            >
                                <div className="flex justify-center">
                                    <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center">
                                        <FolderClosed size={18} className="text-white/40 group-hover:text-white transition-colors" />
                                    </div>
                                </div>
                                <div className="flex flex-col min-w-0 pr-4">
                                    <div className="flex items-center gap-3 mb-1">
                                        <span className="text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/10 text-white/50">FOLDER</span>
                                        <h3 className="font-display text-2xl uppercase leading-none text-white/80 group-hover:text-white transition-colors truncate">{file.name}</h3>
                                    </div>
                                    <span className="text-[10px] text-white/30 uppercase tracking-wider font-mono">Subfolder</span>
                                </div>
                                <div className="hidden md:block"><span className="text-white/20 text-[10px] uppercase">---</span></div>
                                <div className="hidden md:block"><span className="text-white/20 text-[10px] uppercase">---</span></div>
                                <div className="flex justify-end">
                                    <ArrowRight size={18} className="text-white/20 group-hover:text-white transition-colors" />
                                </div>
                            </div>
                        );
                    } else {
                        // FILE ROW
                        return (
                            <div 
                                key={file.id} 
                                onClick={() => {
                                    console.log("Clicked file:", file.name, "type:", file.type, "dekBytes exists:", !!file.dekBytes, "metadata:", file.metadata);
                                    
                                    // Treat as audio if type is audio OR extension implies it
                                    const isAudio = file.type === 'audio' || file.name.toLowerCase().endsWith('.mp3') || file.name.toLowerCase().endsWith('.wav') || file.name.toLowerCase().endsWith('.flac');
                                    
                                    if (isAudio) {
                                        if (file.dekBytes || (file.metadata && file.metadata.chunks)) {
                                            console.log("Starting playback for", file.id);
                                            import('../../stores/usePlayerStore').then(({ usePlayerStore }) => {
                                                const queue = filteredFiles
                                                    .filter(f => f.type === 'audio' || f.name.toLowerCase().match(/\.(mp3|wav|flac)$/))
                                                    .map(f => ({
                                                        id: f.id,
                                                        name: f.name,
                                                        dekBytes: f.dekBytes,
                                                        metadata: f.metadata || {}
                                                    }));
                                                
                                                usePlayerStore.getState().playTrack(file.id, file.dekBytes, file.metadata || {}, queue);
                                            }).catch(err => console.error("Error importing player store:", err));
                                        } else {
                                            alert("This file cannot be played because its decryption key is missing or corrupted.");
                                        }
                                    } else {
                                        console.log("File is not an audio file, cannot play");
                                    }
                                }}
                                className="group relative grid grid-cols-[50px_1fr_120px_150px_80px] gap-4 items-center py-6 px-4 border-b border-white/5 transition-all duration-200 cursor-pointer hover:bg-white/[0.02]"
                            >
                                <div className="flex justify-center">
                                    <button className="w-10 h-10 flex items-center justify-center rounded transition-all duration-300 text-white/20 group-hover:text-white">
                                        <span className="font-mono text-xs font-bold group-hover:hidden">{(index + 1).toString().padStart(2, '0')}</span>
                                        <Play size={16} fill="currentColor" className="hidden group-hover:block" />
                                    </button>
                                </div>
                                <div className="flex flex-col min-w-0 pr-4">
                                    <div className="flex items-center gap-3 mb-1">
                                        <span className="text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/10 text-white/50">{file.type}</span>
                                        <h3 className="font-display text-2xl uppercase leading-none text-white/80 group-hover:text-white transition-colors truncate">{file.name}</h3>
                                    </div>
                                    <div className="flex items-center gap-2 text-[10px] text-white/30 uppercase tracking-wider font-mono">
                                        <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                                    </div>
                                </div>
                                <div className="hidden md:flex flex-col justify-center">
                                    {file.type === 'audio' ? (
                                        <>
                                            <span className="text-sm font-bold text-white font-mono">{file.metadata?.bpm || '--'} <span className="text-white/30 text-[10px]">BPM</span></span>
                                            <span className="text-[10px] text-white/40 uppercase">Key: {file.metadata?.key || '--'}</span>
                                        </>
                                    ) : (
                                        <span className="text-white/20 text-[10px] uppercase">---</span>
                                    )}
                                </div>
                                <div className="hidden md:flex flex-col justify-center">
                                    <span className="text-xs font-mono text-white/60">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                                    <div className="flex items-center gap-1 mt-1">
                                        <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                                        <span className="text-[8px] uppercase tracking-widest text-white/30">Encrypted</span>
                                    </div>
                                </div>
                                <div className="flex justify-end items-center gap-2">
                                    <button className="p-2 text-white/40 hover:text-white hover:bg-white/10 rounded transition-colors" onClick={(e) => e.stopPropagation()}>
                                        <Download size={18} />
                                    </button>
                                </div>
                            </div>
                        );
                    }
                })}
            </div>
            
            {filteredFiles.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full opacity-50">
                    <p className="uppercase tracking-widest font-bold text-sm text-white">Empty Container</p>
                </div>
            )}
        </div>
    );
};
