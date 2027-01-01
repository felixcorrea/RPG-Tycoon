import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Coins,
  Crown,
  DoorClosed,
  DoorOpen,
  FastForward,
  Flame,
  Hammer,
  Music,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Shield,
  Skull,
  Sparkles,
  Star,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DIFFICULTIES, formatGold } from '../game/catalog';
import { UISnapshot } from '../game/types';

interface TopBarProps {
  snapshot: UISnapshot;
  soundOn: boolean;
  audioOpen: boolean;
  musicPlaying: boolean;
  currentTrackTitle: string;
  ledgerOpen: boolean;
  onToggleSound: () => void;
  onToggleAudioPanel: () => void;
  onTogglePause: () => void;
  onSetSpeed: (s: 1 | 2 | 3) => void;
  onToggleLedger: (tab?: 'manage' | 'clans' | 'favorites' | 'progress' | 'parties' | 'fallen' | 'logs' | 'badges') => void;
  onToggleClanOverlay: () => void;
  onRenamePark: (name: string) => void;
  onOpenSaveModal: () => void;
  onOpenRatingModal: () => void;
  onToggleParkClosed: () => void;
  onOpenMenu: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  snapshot,
  soundOn,
  audioOpen,
  musicPlaying,
  currentTrackTitle,
  ledgerOpen,
  onToggleSound,
  onToggleAudioPanel,
  onTogglePause,
  onSetSpeed,
  onToggleLedger,
  onToggleClanOverlay,
  onRenamePark,
  onOpenSaveModal,
  onOpenRatingModal,
  onToggleParkClosed,
  onOpenMenu,
}) => {
  const diff = DIFFICULTIES[snapshot.difficulty];
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  return (
    <header className="pointer-events-auto wood-panel pt-safe flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1 lg:gap-3 px-2 sm:px-3.5 py-1.5 border-b-2 border-[#6e5028] z-30">
      {/* Row 1 (mobile/tablet): Park Name + Primary Action Buttons */}
      <div className="flex items-center justify-between gap-2 lg:contents">
        {/* Zone 1: Editable Park Name */}
        <div className="flex items-center gap-1.5 shrink-0 min-w-0 max-w-[180px] sm:max-w-[240px] lg:max-w-[230px]">
          {editingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draftName.trim()) onRenamePark(draftName);
                setEditingName(false);
              }}
              className="flex items-center gap-1 min-w-0"
            >
              <input
                autoFocus
                type="text"
                maxLength={40}
                value={draftName}
                aria-label="Nome do parque"
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setEditingName(false);
                }}
                className="w-32 sm:w-44 px-2 py-0.5 text-sm font-display font-bold bg-[#1c140d] border border-[#b58d4d] text-[#f7e7c1] focus:outline-none"
              />
              <button
                type="submit"
                title="Salvar nome do parque"
                aria-label="Salvar nome do parque"
                className="p-1.5 bg-emerald-800 border border-emerald-500/60 text-white hover:bg-emerald-700 cursor-pointer shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-1 min-w-0">
              <span className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-wide text-[#f4d996] truncate">
                {snapshot.parkName}
              </span>
              <button
                onClick={() => {
                  setDraftName(snapshot.parkName);
                  setEditingName(true);
                }}
                title="Renomear o parque"
                aria-label="Renomear o parque"
                className="p-1.5 text-[#bfa578] hover:text-[#ffe8ad] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Zone 3 (mobile top-right / desktop far-right): Actions & Speed */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 lg:order-3">
          {/* Speed controls stay visible on desktop in Row 1; on mobile they move cleanly to Row 2 */}
          <div className="hidden lg:flex items-center bg-black/40 border border-[#7a5b30] p-0.5">
            <button
              onClick={onTogglePause}
              title="Pausar / Retomar (Espaço)"
              aria-label={snapshot.paused ? 'Retomar jogo' : 'Pausar jogo'}
              className={`p-1.5 transition-colors cursor-pointer ${
                snapshot.paused ? 'bg-amber-700 text-white' : 'text-[#e3d2b3] hover:bg-white/10'
              }`}
            >
              {snapshot.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            {([1, 2] as const).map((spd) => (
              <button
                key={spd}
                onClick={() => onSetSpeed(spd)}
                title={`Velocidade ${spd}x`}
                aria-label={`Velocidade ${spd}x`}
                className={`px-1.5 py-1 text-[11px] font-mono-num transition-colors cursor-pointer ${
                  !snapshot.paused && snapshot.speed === spd ? 'bg-amber-700 text-white' : 'text-[#d9c7a6] hover:bg-white/10'
                }`}
              >
                {spd}x
              </button>
            ))}
            <button
              onClick={() => onSetSpeed(3)}
              title="Velocidade 3x"
              aria-label="Velocidade 3x"
              className={`p-1.5 transition-colors cursor-pointer ${
                !snapshot.paused && snapshot.speed === 3 ? 'bg-amber-700 text-white' : 'text-[#d9c7a6] hover:bg-white/10'
              }`}
            >
              <FastForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={onToggleParkClosed}
            title={
              snapshot.parkClosed
                ? 'Reabrir o parque e retomar dias, manutenção e visitantes'
                : 'Fechar e esvaziar o parque para reforma (dias, gastos e manutenção pausam)'
            }
            aria-label={snapshot.parkClosed ? 'Reabrir parque' : 'Fechar e esvaziar parque'}
            className={`flex items-center gap-1 p-2 lg:px-2 lg:py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              snapshot.parkClosed
                ? 'bg-emerald-700 hover:bg-emerald-600 border-emerald-300 text-white'
                : 'bg-black/35 border-[#7a5b30] text-[#f0dfb8] hover:bg-amber-900/40'
            }`}
          >
            {snapshot.parkClosed ? (
              <DoorOpen className="w-3.5 h-3.5 text-emerald-100" />
            ) : (
              <DoorClosed className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span className="hidden xl:inline">
              {snapshot.parkClosed ? 'Reabrir' : 'Fechar'}
            </span>
          </button>

          <button
            onClick={onOpenSaveModal}
            title="Salvar / Carregar / Exportar jogo"
            aria-label="Salvar ou carregar jogo"
            className="flex items-center gap-1 p-2 lg:px-2 lg:py-1.5 text-xs font-medium border bg-black/35 border-[#7a5b30] text-[#f0dfb8] hover:bg-amber-900/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-emerald-300" />
            <span className="hidden xl:inline">Salvar</span>
          </button>

          <button
            onClick={() => ((snapshot.clanCount || 0) > 0 ? onToggleClanOverlay() : onToggleLedger('clans'))}
            title={(snapshot.clanCount || 0) > 0 ? 'Alternar Visão dos Clãs no mapa' : 'Abrir gerenciamento de Clãs'}
            aria-label="Visão dos Clãs"
            className={`flex items-center gap-1 p-2 lg:px-2 lg:py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              snapshot.showClanOverlay
                ? 'bg-amber-700 border-amber-300 text-white'
                : 'bg-black/35 border-[#7a5b30] text-[#f0dfb8] hover:bg-amber-900/40'
            }`}
          >
            <Shield className={`w-3.5 h-3.5 ${snapshot.showClanOverlay ? 'text-amber-200' : 'text-amber-400'}`} />
            <span className="hidden xl:inline">Clãs</span>
          </button>

          <button
            onClick={() => onToggleLedger('manage')}
            aria-label="Abrir painel Gerenciar"
            className={`flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              ledgerOpen
                ? 'bg-amber-800 border-amber-400 text-white'
                : 'bg-black/35 border-[#7a5b30] text-[#f0dfb8] hover:bg-amber-900/40'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Gerenciar</span>
          </button>

          <button
            data-audio-toggle="true"
            onClick={onToggleAudioPanel}
            title={`Trilha sonora: ${currentTrackTitle}`}
            aria-label="Abrir trilha sonora"
            className={`flex items-center gap-1 p-2 lg:px-2 lg:py-1.5 text-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              audioOpen
                ? 'bg-amber-800 border-amber-400 text-white'
                : 'bg-black/35 border-[#7a5b30] text-[#e6d5b2] hover:text-amber-200 hover:bg-amber-900/40'
            }`}
          >
            <Music className={`w-3.5 h-3.5 ${musicPlaying && soundOn ? 'text-amber-300' : 'opacity-70'}`} />
            <span className="hidden 2xl:inline text-[11px] max-w-[110px] truncate">
              {currentTrackTitle}
            </span>
          </button>

          <button
            onClick={onToggleSound}
            title={soundOn ? 'Mutar todo o áudio' : 'Ativar áudio'}
            aria-label={soundOn ? 'Mutar áudio' : 'Ativar áudio'}
            className={`p-2 lg:p-1.5 border transition-colors cursor-pointer ${
              soundOn
                ? 'border-[#7a5b30] bg-black/35 text-[#d8c8a8] hover:text-amber-200'
                : 'border-rose-500/60 bg-rose-950/70 text-rose-200 hover:text-white'
            }`}
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={onOpenMenu}
            title="Menu principal"
            aria-label="Menu principal"
            className="p-2 lg:p-1.5 border border-[#7a5b30] bg-black/35 text-[#d8c8a8] hover:text-amber-200 transition-colors cursor-pointer flex items-center justify-center"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2 (mobile/tablet) / Center Zone (desktop): Scarce Resources, Park Stats & Mobile Speed */}
      <div className="flex items-center justify-between gap-2 min-w-0 lg:flex-1 lg:justify-center lg:order-2 border-t border-amber-500/15 pt-1 lg:border-t-0 lg:pt-0">
        <div className="flex items-center gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar text-[11.5px] sm:text-xs lg:text-sm min-w-0 py-0.5">
          <div
            className={`flex items-center gap-1 whitespace-nowrap shrink-0 px-1 py-0.5 border ${
              snapshot.resources.gold < 0
                ? 'bg-rose-950/80 border-rose-400 text-rose-200'
                : 'border-transparent text-[#f8e8c1]'
            }`}
            title={
              snapshot.resources.gold < 0
                ? 'SALDO NEGATIVO! Em -10.000 o parque entra em falência (Game Over).'
                : 'Ouro do parque (taxas de entrada, instalações e missões)'
            }
          >
            <Coins className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${snapshot.resources.gold < 0 ? 'text-rose-400' : 'text-amber-400'}`} />
            <span className="font-mono-num font-semibold">{formatGold(snapshot.resources.gold)}</span>
          </div>

          <div
            className="flex items-center gap-1 whitespace-nowrap shrink-0"
            title={`Materiais de obra (escassez: ${diff.resourceScarcityLabel} · obtido diariamente e em missões)`}
          >
            <Hammer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#d1a46f]" />
            <span className="font-mono-num font-semibold text-[#f0dec0]">{snapshot.resources.materials}</span>
            <span className="text-[11px] text-[#c7b392] hidden xl:inline">+{snapshot.materialGainPerDay}/d</span>
          </div>

          <div
            className="flex items-center gap-1 whitespace-nowrap shrink-0"
            title="Essência Arcana (obtida ao vencer chefes de masmorras e rituais em templos)"
          >
            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" />
            <span className="font-mono-num font-semibold text-sky-100">{snapshot.resources.essence}</span>
          </div>

          <span className="h-3.5 w-px bg-amber-500/25 shrink-0 hidden sm:block" />

          <button
            onClick={() => onToggleLedger('parties')}
            title="Ver bandos e visitantes"
            aria-label={`Visitantes vivos: ${snapshot.aliveCount}`}
            className="flex items-center gap-1 whitespace-nowrap shrink-0 text-[#e9dcc4] hover:text-amber-200 transition-colors cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
            <span className="font-mono-num">{snapshot.aliveCount}</span>
            <span className="text-[11px] text-[#bfb097] hidden xl:inline">· {snapshot.partyCount} bandos</span>
          </button>

          <button
            onClick={() => onToggleLedger('favorites')}
            title="Ver heróis favoritos"
            aria-label={`Heróis favoritos: ${snapshot.favoriteCount}`}
            className={`flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              snapshot.favoriteCount > 0
                ? 'text-amber-300 hover:text-amber-200 font-semibold'
                : 'text-[#b5a78e] hover:text-amber-200'
            }`}
          >
            <Star className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${snapshot.favoriteCount > 0 ? 'fill-amber-400' : ''}`} />
            <span className="font-mono-num">{snapshot.favoriteCount}</span>
          </button>

          <button
            onClick={() => onToggleLedger('fallen')}
            title="Ver heróis caídos aguardando ressurreição"
            aria-label={`Heróis caídos: ${snapshot.deadCount}`}
            className={`flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              snapshot.deadCount > 0 ? 'text-rose-300 hover:text-rose-200 font-semibold' : 'text-[#b5a78e] hover:text-[#e9dcc4]'
            }`}
          >
            <Skull className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="font-mono-num">{snapshot.deadCount}</span>
          </button>

          <button
            onClick={onOpenRatingModal}
            aria-label={`Avaliação do parque: ${snapshot.parkRating}%`}
            className="flex items-center gap-1 whitespace-nowrap shrink-0 px-1.5 py-0.5 bg-black/25 hover:bg-amber-900/45 border border-amber-500/25 hover:border-amber-400/70 transition-colors cursor-pointer"
            title="Clique para ver o cálculo da avaliação do parque e as impressões dos aventureiros"
          >
            <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
            <span className="font-mono-num text-[#f2dfae] hidden md:inline">{snapshot.parkPrestige}</span>
            <span
              className={`font-mono-num text-[11px] font-bold ${
                snapshot.parkRating >= 68
                  ? 'text-emerald-300'
                  : snapshot.parkRating >= 45
                  ? 'text-amber-300'
                  : 'text-rose-300'
              }`}
            >
              {snapshot.parkRating}%
            </span>
          </button>

          <div
            className={`flex items-center gap-1 whitespace-nowrap shrink-0 px-1 py-0.5 ${
              snapshot.parkClosed
                ? 'bg-sky-950/75 border border-sky-400/50 text-sky-200'
                : 'text-[#d8c8a8]'
            }`}
            title={
              snapshot.parkClosed
                ? 'Parque fechado para reforma — contagem de dias pausada'
                : `Dificuldade: ${diff.label}`
            }
          >
            <Flame className={`w-3.5 h-3.5 ${snapshot.parkClosed ? 'text-sky-300' : 'text-orange-400'}`} />
            <span className="font-mono-num text-[11px] sm:text-xs">
              D{snapshot.day}
              {snapshot.parkClosed ? ' (Reforma)' : ''}
            </span>
            {!snapshot.parkClosed && (
              <span className="text-[11px] text-[#ab9b80] hidden xl:inline">· {diff.label}</span>
            )}
          </div>
        </div>

        {/* Compact mobile/tablet speed control pinned right on Row 2 */}
        <div className="flex lg:hidden items-center bg-black/45 border border-[#7a5b30] p-0.5 shrink-0">
          <button
            onClick={onTogglePause}
            aria-label={snapshot.paused ? 'Retomar jogo' : 'Pausar jogo'}
            className={`p-1.5 transition-colors cursor-pointer ${
              snapshot.paused ? 'bg-amber-700 text-white' : 'text-[#e3d2b3] hover:bg-white/10'
            }`}
          >
            {snapshot.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          {([1, 2] as const).map((spd) => (
            <button
              key={spd}
              onClick={() => onSetSpeed(spd)}
              aria-label={`Velocidade ${spd}x`}
              className={`px-1.5 py-1 text-[11px] font-mono-num transition-colors cursor-pointer ${
                !snapshot.paused && snapshot.speed === spd ? 'bg-amber-700 text-white' : 'text-[#d9c7a6] hover:bg-white/10'
              }`}
            >
              {spd}x
            </button>
          ))}
          <button
            onClick={() => onSetSpeed(3)}
            aria-label="Velocidade 3x"
            className={`p-1.5 transition-colors cursor-pointer ${
              !snapshot.paused && snapshot.speed === 3 ? 'bg-amber-700 text-white' : 'text-[#d9c7a6] hover:bg-white/10'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
