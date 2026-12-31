import React, { useEffect, useRef } from 'react';
import {
  Music,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  ListMusic,
} from 'lucide-react';
import { AudioState, MUSIC_TRACKS, PlaybackMode, sound } from '../game/sound';

interface AudioPopoverProps {
  open: boolean;
  audio: AudioState;
  onClose: () => void;
}

const MODE_OPTIONS: Array<{ id: PlaybackMode; label: string; title: string; icon: React.ReactNode }> = [
  { id: 'loop', label: 'Repetir', title: 'Repetir a música atual', icon: <Repeat className="w-3 h-3" /> },
  { id: 'playlist', label: 'Lista', title: 'Tocar todas as músicas em sequência', icon: <ListMusic className="w-3 h-3" /> },
  { id: 'shuffle', label: 'Aleat.', title: 'Alternar músicas aleatoriamente', icon: <Shuffle className="w-3 h-3" /> },
  { id: 'auto', label: 'Auto', title: 'Muda automaticamente para batalha durante eventos de monstro', icon: <Sparkles className="w-3 h-3" /> },
];

export const AudioPopover: React.FC<AudioPopoverProps> = ({ open, audio, onClose }) => {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement | null;
        if (target?.closest?.('[data-audio-toggle="true"]')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const currentTrack =
    MUSIC_TRACKS.find((t) => t.id === audio.currentTrackId) || MUSIC_TRACKS[0];
  const isActivelyPlaying =
    audio.musicPlaying && !audio.muted && !audio.musicMuted && audio.musicVolume > 0;

  return (
    <div
      ref={panelRef}
      className="pointer-events-auto parchment-panel fixed top-[92px] lg:top-14 right-2 sm:right-3 w-[308px] max-w-[calc(100vw-16px)] max-h-[calc(100dvh-112px)] overflow-y-auto z-40 flex flex-col text-[#2b1f13]"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[#8f6f3b]/55 bg-[#e5d0a3]/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Music className="w-4 h-4 text-[#6e4c1e] shrink-0" />
          <h3 className="font-display font-bold text-sm text-[#2b1f13] truncate">
            Trilha Sonora
          </h3>
        </div>
        <button
          onClick={onClose}
          title="Fechar painel de áudio"
          className="p-0.5 hover:bg-black/10 text-[#4d3b23] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 text-xs">
        {/* Now playing + progress */}
        <div className="p-2.5 bg-[#ead9b4] border border-[#9e7d47]/65 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-[#785a2d] font-semibold">
                {isActivelyPlaying
                  ? 'Tocando agora'
                  : audio.muted
                  ? 'Áudio mutado'
                  : audio.musicMuted
                  ? 'Música mutada'
                  : 'Pausada'}
              </div>
              <div className="font-display font-bold text-[13px] text-[#2b1f13] truncate">
                {currentTrack.title}
              </div>
              <div className="text-[10.5px] text-[#634c2e] truncate">
                {currentTrack.subtitle}
              </div>
            </div>
            <div
              className="flex items-end gap-0.5 h-5 shrink-0 pt-1"
              aria-hidden="true"
            >
              {[0, 1, 2, 3].map((bar) => (
                <span
                  key={bar}
                  className={`w-1 transition-all ${
                    isActivelyPlaying ? 'animate-pulse' : 'opacity-35'
                  }`}
                  style={{
                    backgroundColor: currentTrack.color,
                    border: '1px solid rgba(43,31,19,0.35)',
                    height: isActivelyPlaying
                      ? `${8 + ((Math.round(audio.progress * 32) + bar * 3) % 12)}px`
                      : '5px',
                  }}
                />
              ))}
            </div>
          </div>

          {/* Track progress bar */}
          <div className="h-1.5 w-full bg-[#cbb586] border border-[#8f6f3b]/50 overflow-hidden">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${Math.round(audio.progress * 100)}%`,
                backgroundColor: currentTrack.color,
              }}
            />
          </div>

          {/* Transport controls */}
          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <div className="flex items-center gap-1">
              <button
                onClick={() => sound.advanceTrack(-1, true)}
                title="Música anterior"
                className="p-1.5 bg-[#f7ebd1] border border-[#8f6f3b] hover:bg-[#fff6e0] cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => sound.toggleMusicPlaying()}
                title={audio.musicPlaying ? 'Pausar música' : 'Tocar música'}
                className={`px-3 py-1.5 border font-semibold flex items-center gap-1 cursor-pointer ${
                  audio.musicPlaying && !audio.muted && !audio.musicMuted
                    ? 'bg-[#6e4c1e] border-[#422c0f] text-[#fff4d6]'
                    : 'bg-[#f7ebd1] border-[#8f6f3b] text-[#2b1f13] hover:bg-[#fff6e0]'
                }`}
              >
                {audio.musicPlaying && !audio.muted && !audio.musicMuted ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span className="text-[11px]">Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span className="text-[11px]">Tocar</span>
                  </>
                )}
              </button>
              <button
                onClick={() => sound.advanceTrack(1, true)}
                title="Próxima música"
                className="p-1.5 bg-[#f7ebd1] border border-[#8f6f3b] hover:bg-[#fff6e0] cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={() => sound.toggleGlobalMute()}
              title={audio.muted ? 'Desmutar todo o áudio' : 'Mutar todo o áudio'}
              className={`px-2 py-1.5 border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                audio.muted
                  ? 'bg-rose-900 border-rose-950 text-rose-50'
                  : 'bg-[#f7ebd1] border-[#8f6f3b] text-[#4d371a] hover:bg-[#fff6e0]'
              }`}
            >
              {audio.muted ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Mutado</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Mutar</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Playback mode */}
        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#634c2e]">
            Modo de reprodução
          </div>
          <div className="grid grid-cols-4 gap-1">
            {MODE_OPTIONS.map((opt) => {
              const active = audio.playbackMode === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => sound.setPlaybackMode(opt.id)}
                  title={opt.title}
                  className={`py-1 px-1 border text-[10.5px] font-semibold flex flex-col items-center gap-0.5 cursor-pointer ${
                    active
                      ? 'bg-[#6e4c1e] border-[#422c0f] text-[#fff4d6]'
                      : 'bg-[#f5e7c8] border-[#9e7d47] text-[#4d371a] hover:bg-[#fff5de]'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          {audio.playbackMode === 'auto' && (
            <div className="text-[10px] text-[#6e5229]">
              {audio.battleContext
                ? 'Combate ativo: tocando tema de batalha.'
                : 'Alterna entre os temas calmos e muda para batalha em invasões.'}
            </div>
          )}
        </div>

        {/* Volume controls: Music & SFX */}
        <div className="space-y-2 pt-2 border-t border-[#b59761]/45">
          {/* Music Volume */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <button
                onClick={() => sound.toggleMusicMute()}
                title={audio.musicMuted ? 'Ativar música' : 'Mutar apenas música'}
                className="flex items-center gap-1 font-semibold text-[#3d2d1b] hover:text-[#6e4c1e] cursor-pointer"
              >
                {audio.musicMuted || audio.muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-800" />
                ) : (
                  <Music className="w-3.5 h-3.5 text-[#6e4c1e]" />
                )}
                <span>Música</span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => sound.setMusicVolume(audio.musicVolume - 0.1)}
                  title="Abaixar música"
                  className="px-1.5 border border-[#8f6f3b] bg-[#f7ebd1] hover:bg-[#fff6e0] font-mono-num cursor-pointer"
                >
                  −
                </button>
                <span className="font-mono-num w-9 text-center font-semibold">
                  {audio.musicMuted ? '0%' : `${Math.round(audio.musicVolume * 100)}%`}
                </span>
                <button
                  onClick={() => sound.setMusicVolume(audio.musicVolume + 0.1)}
                  title="Aumentar música"
                  className="px-1.5 border border-[#8f6f3b] bg-[#f7ebd1] hover:bg-[#fff6e0] font-mono-num cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={audio.musicMuted ? 0 : Math.round(audio.musicVolume * 100)}
              onChange={(e) => sound.setMusicVolume(Number(e.target.value) / 100)}
              className="w-full h-2 accent-[#6e4c1e] cursor-pointer"
              aria-label="Volume da música"
            />
          </div>

          {/* SFX Volume */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <button
                onClick={() => sound.toggleSfxMute()}
                title={audio.sfxMuted ? 'Ativar efeitos' : 'Mutar apenas efeitos'}
                className="flex items-center gap-1 font-semibold text-[#3d2d1b] hover:text-[#6e4c1e] cursor-pointer"
              >
                {audio.sfxMuted || audio.muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-800" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#6e4c1e]" />
                )}
                <span>Efeitos sonoros</span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => sound.setSfxVolume(audio.sfxVolume - 0.1)}
                  title="Abaixar efeitos"
                  className="px-1.5 border border-[#8f6f3b] bg-[#f7ebd1] hover:bg-[#fff6e0] font-mono-num cursor-pointer"
                >
                  −
                </button>
                <span className="font-mono-num w-9 text-center font-semibold">
                  {audio.sfxMuted ? '0%' : `${Math.round(audio.sfxVolume * 100)}%`}
                </span>
                <button
                  onClick={() => sound.setSfxVolume(audio.sfxVolume + 0.1)}
                  title="Aumentar efeitos"
                  className="px-1.5 border border-[#8f6f3b] bg-[#f7ebd1] hover:bg-[#fff6e0] font-mono-num cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={audio.sfxMuted ? 0 : Math.round(audio.sfxVolume * 100)}
              onChange={(e) => sound.setSfxVolume(Number(e.target.value) / 100)}
              className="w-full h-2 accent-[#6e4c1e] cursor-pointer"
              aria-label="Volume dos efeitos sonoros"
            />
          </div>
        </div>

        {/* Track selector list */}
        <div className="space-y-1 pt-2 border-t border-[#b59761]/45">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#634c2e]">
            Selecionar trilha ({MUSIC_TRACKS.length})
          </div>
          <div className="space-y-1 max-h-[196px] overflow-y-auto pr-0.5">
            {MUSIC_TRACKS.map((track, idx) => {
              const isCurrent = track.id === audio.currentTrackId;
              return (
                <button
                  key={track.id}
                  onClick={() => sound.selectTrack(track.id, true)}
                  className={`w-full text-left px-2.5 py-1.5 border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#6e4c1e] border-[#422c0f] text-[#fff4d6]'
                      : 'bg-[#f5e7c8] border-[#9e7d47]/80 text-[#2b1f13] hover:bg-[#fff5de]'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 shrink-0 border border-black/35"
                      style={{ backgroundColor: track.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[11px] truncate">
                        {idx + 1}. {track.title}
                      </div>
                      <div
                        className={`text-[9.5px] truncate ${
                          isCurrent ? 'text-[#ebd9b0]' : 'text-[#6e5534]'
                        }`}
                      >
                        {track.mood} · {track.bpm} BPM
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-num shrink-0">
                    {isCurrent && isActivelyPlaying ? '♪' : isCurrent ? '⏸' : '▶'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
