import React, { useRef, useEffect, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Volume2, Maximize2, MoreHorizontal, ListMusic } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useVaultStore } from '../../stores/useVaultStore';

const PlayerDock: React.FC = () => {
  const { currentTrackId, isPlaying, streamReady, togglePlay, setVolume, volume, currentTime, duration, seek, nextTrack, prevTrack, queue, queueIndex, playTrack } = usePlayerStore();
  const { getTrackDetails } = useVaultStore();
  
  const audioRef = useRef<HTMLAudioElement>(null);
  const [localCurrentTime, setLocalCurrentTime] = useState(0);
  const [localDuration, setLocalDuration] = useState(0);
  const [showQueue, setShowQueue] = useState(false);

  const trackDetails = currentTrackId ? getTrackDetails(currentTrackId) : null;

  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying && streamReady) {
        audioRef.current.play().catch(console.error);
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, streamReady, currentTrackId]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (audioRef.current && Math.abs(audioRef.current.currentTime - currentTime) > 1) {
      audioRef.current.currentTime = currentTime;
    }
  }, [currentTime]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setLocalCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setLocalDuration(audioRef.current.duration);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    seek(time);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setLocalCurrentTime(time);
    }
  };

  if (!currentTrackId || !trackDetails) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-full max-w-4xl z-50 animate-slideUp stagger-5">
      {streamReady && (
        <audio 
          ref={audioRef} 
          src={`/sw-stream/${currentTrackId}`}
          onTimeUpdate={handleTimeUpdate} 
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={() => nextTrack()}
        />
      )}
      
      {/* Queue Panel */}
      {showQueue && (
        <div className="absolute bottom-[calc(100%+1rem)] left-0 right-0 bg-surface/95 backdrop-blur-xl border border-white/10 rounded-[2rem] p-6 shadow-2xl max-h-[60vh] overflow-y-auto animate-fade-in hide-scroll">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-white text-xl uppercase tracking-widest">Warteschlange</h3>
            <span className="text-white/40 font-mono text-xs">{queue.length} Tracks</span>
          </div>
          <div className="flex flex-col gap-2">
            {queue.map((item, idx) => {
              const isCurrent = idx === queueIndex;
              return (
                <div 
                  key={`${item.id}-${idx}`}
                  onClick={() => playTrack(item.id, item.dekBytes, item.metadata, queue)}
                  className={`flex items-center gap-4 p-3 rounded-xl cursor-pointer transition-colors ${isCurrent ? 'bg-white/10 border border-white/20' : 'hover:bg-white/5 border border-transparent'}`}
                >
                  <div className="w-8 h-8 flex items-center justify-center shrink-0">
                    {isCurrent ? (
                      <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse" />
                    ) : (
                      <span className="font-mono text-white/30 text-xs">{idx + 1}</span>
                    )}
                  </div>
                  <div className="flex flex-col truncate flex-1">
                    <span className={`font-bold text-sm truncate ${isCurrent ? 'text-emerald-400' : 'text-white'}`}>{item.name}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="bg-surface/95 backdrop-blur-xl border-2 border-white/10 rounded-[2rem] p-4 flex items-center justify-between shadow-2xl relative z-10">
        
        {/* Track Info */}
        <div className="flex items-center gap-4 w-1/4">
          <div className="w-12 h-12 rounded-xl bg-white/10 overflow-hidden shrink-0 relative group cursor-pointer flex items-center justify-center">
            <span className="text-white/30 text-xs font-bold">WAV</span>
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
              <Maximize2 size={16} className="text-white" />
            </div>
          </div>
          <div className="flex flex-col truncate">
            <span className="font-bold text-sm text-white truncate hover:underline cursor-pointer">{trackDetails.name}</span>
            <span className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Master</span>
          </div>
        </div>
        
        {/* Controls */}
        <div className="flex flex-col items-center flex-1">
          <div className="flex items-center gap-6 mb-2">
            <button onClick={prevTrack} className="text-white/40 hover:text-white transition-colors"><SkipBack size={18} /></button>
            
            <button 
              onClick={togglePlay} 
              disabled={!streamReady}
              className="w-10 h-10 rounded-full bg-white text-surface flex items-center justify-center hover:scale-105 transition-transform disabled:opacity-50"
            >
              {!streamReady ? (
                <div className="w-4 h-4 border-2 border-surface/20 border-t-surface rounded-full animate-spin" />
              ) : isPlaying ? (
                <Pause size={18} fill="currentColor"/>
              ) : (
                <Play size={20} className="ml-1" fill="currentColor" />
              )}
            </button>
            
            <button onClick={nextTrack} className="text-white/40 hover:text-white transition-colors"><SkipForward size={18} /></button>
          </div>
          
          <div className="flex items-center gap-3 w-full max-w-md">
            <span className="text-[9px] font-mono text-white/40 w-6 text-right">
              {Math.floor(localCurrentTime / 60)}:{(Math.floor(localCurrentTime % 60)).toString().padStart(2, '0')}
            </span>
            <div className="flex-1 h-1 bg-white/10 rounded-full relative cursor-pointer group">
              <div 
                className="absolute top-0 left-0 h-full bg-white rounded-full transition-all group-hover:bg-emerald-400" 
                style={{ width: `${(localCurrentTime / (localDuration || 1)) * 100}%` }}
              />
              <input 
                type="range" 
                min="0" max={localDuration || 1} 
                value={localCurrentTime} 
                onChange={handleSeek} 
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
              />
            </div>
            <span className="text-[9px] font-mono text-white/40 w-6">
              {Math.floor(localDuration / 60)}:{(Math.floor(localDuration % 60)).toString().padStart(2, '0')}
            </span>
          </div>
        </div>
        
        {/* Right Actions */}
        <div className="flex items-center justify-end gap-4 w-1/4">
          <button className="text-white/40 hover:text-white transition-colors"><Volume2 size={18} /></button>
          <div className="w-16 h-1 bg-white/10 rounded-full cursor-pointer relative group">
              <div 
                className="absolute top-0 left-0 h-full bg-white/40 rounded-full group-hover:bg-white transition-colors" 
                style={{ width: `${volume * 100}%` }}
              />
              <input 
                type="range" 
                min="0" max="1" step="0.05"
                value={volume} 
                onChange={(e) => setVolume(parseFloat(e.target.value))} 
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
              />
          </div>
          <button 
            onClick={() => setShowQueue(!showQueue)}
            className={`transition-colors ml-2 ${showQueue ? 'text-emerald-400' : 'text-white/40 hover:text-white'}`}
          >
            <ListMusic size={18} />
          </button>
          <button className="text-white/40 hover:text-white transition-colors ml-2"><MoreHorizontal size={18} /></button>
        </div>

      </div>
    </div>
  );
};

export default PlayerDock;
