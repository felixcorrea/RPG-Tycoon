import React, { useMemo, useState } from 'react';
import { Anchor, Coins, Droplets, Lock, Sparkles, Trees, X } from 'lucide-react';
import {
  BUILDINGS,
  formatGold,
  SEA_UNLOCK_COST,
  TURTLE_AWAKEN_ESSENCE_COST,
  TURTLE_SHELL_GRID_SIZE,
  TURTLE_SHELL_SLOT_COUNT,
} from '../game/catalog';
import {
  canAfford,
  getAwakenedTurtle,
  getBuildingCost,
  getDungeonUnlockStatus,
  hasLinguisticTower,
} from '../game/engine';
import { BuildingDef, GameState, GiantTurtle } from '../game/types';
import { BuildingSpriteThumb } from './SpriteThumb';

interface TurtleDialogModalProps {
  turtle: GiantTurtle;
  gameState: GameState;
  onClose: () => void;
  onUnlockSea: () => void;
  onAwaken: (turtleId: string) => void;
  onBuildSlot: (turtleId: string, slotIndex: number, defId: string) => void;
}

const GLYPH_POOL = [
  '𓆉', '⟁', '𓂀', '⟐', '𓇳', '⌖', '𓈖', '𓆣', '⟴', '𓏤', '◬', '𓊝', '⧖', '𓆸',
  '⊕', '𓌹', '⟡', '𓋹', '⟠', '𓃀', '𓅓', '𓇋', '◫', '𓉐', '⟰', '𓍢', '⟣', '𓎛',
  '◈', '𓆟', '𓊽', '⧗', '𓁹', '⟞', '𓂻', '⟤',
];

function buildGlyphLines(seed: number): string[] {
  let s = (seed * 9301 + 49297) % 233280;
  const next = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const makeLine = (len: number) => {
    const tokens: string[] = [];
    for (let i = 0; i < len; i++) {
      const idx = Math.floor(next() * GLYPH_POOL.length);
      tokens.push(GLYPH_POOL[idx]);
      if (i > 0 && i < len - 1 && next() < 0.24) {
        tokens.push(' ');
      }
    }
    return tokens.join('');
  };
  return [makeLine(11), makeLine(13), makeLine(10), makeLine(7)];
}

export const TurtleDialogModal: React.FC<TurtleDialogModalProps> = ({
  turtle,
  gameState,
  onClose,
  onUnlockSea,
  onAwaken,
  onBuildSlot,
}) => {
  const translated = hasLinguisticTower(gameState);
  const awakened = getAwakenedTurtle(gameState);
  const glyphLines = useMemo(() => buildGlyphLines(turtle.glyphSeed), [turtle.glyphSeed]);

  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [catFilter, setCatFilter] = useState<'all' | 'tavern' | 'shop' | 'temple' | 'guild' | 'dungeon'>('all');

  const buildableDefs = useMemo(() => {
    return Object.values(BUILDINGS).filter((def: BuildingDef) => {
      if (
        def.isSpecial ||
        def.isClanBuilding ||
        def.isBoatDock ||
        def.id === 'torre_linguistica' ||
        def.category === 'decor' ||
        def.category === 'resource'
      ) {
        return false;
      }
      if (catFilter !== 'all' && def.category !== catFilter) return false;
      return true;
    });
  }, [catFilter]);

  // 1. Untranslated ancient speech bubble — strictly NO hints, NO unlocks, NO spoilers!
  if (!translated) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
        onClick={onClose}
      >
        <div
          className="relative w-full max-w-md rounded-2xl border-2 border-teal-700/70 bg-gradient-to-b from-[#17282b] via-[#111e22] to-[#0c1518] p-6 shadow-2xl shadow-black/70"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="absolute right-3 top-3 rounded-lg border border-teal-800/60 bg-teal-950/60 p-1.5 text-teal-200/80 transition hover:bg-teal-900/80 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mb-4 flex items-center justify-center gap-2 text-teal-400/70">
            <span className="h-px w-10 bg-teal-700/50" />
            <span className="font-serif text-base tracking-[0.35em]">𓆉 ⟁ 𓆉</span>
            <span className="h-px w-10 bg-teal-700/50" />
          </div>

          {/* Speech bubble tail visual */}
          <div className="relative rounded-xl border border-teal-600/40 bg-[#0b1619]/90 px-5 py-6 text-center shadow-inner">
            <div className="space-y-3 font-serif text-xl tracking-[0.18em] text-teal-100/90 select-none">
              {glyphLines.map((line, i) => (
                <div key={i} className="leading-relaxed">
                  {line}
                </div>
              ))}
            </div>
            <div className="absolute -bottom-2.5 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-b border-r border-teal-600/40 bg-[#0b1619]" />
          </div>

          <div className="mt-6 flex justify-center">
            <button
              onClick={onClose}
              className="rounded-lg border border-teal-700/70 bg-teal-950/70 px-6 py-2 text-sm font-semibold tracking-widest text-teal-200 transition hover:bg-teal-900/80"
            >
              ...
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Translated sleeping colossus — explains building on the shell and the irreversible choice
  if (turtle.status === 'sleeping') {
    const canUnlockSea = canAfford(gameState.resources, SEA_UNLOCK_COST);
    const hasEssence = gameState.resources.essence >= TURTLE_AWAKEN_ESSENCE_COST;
    const anotherAwakened = !!awakened && awakened.id !== turtle.id;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="relative w-full max-w-lg rounded-2xl border-2 border-amber-500/60 bg-gradient-to-b from-[#1a2b2e] via-[#131e22] to-[#0d1417] p-6 text-amber-50 shadow-2xl shadow-black/80"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="absolute right-3.5 top-3.5 rounded-lg border border-amber-500/30 bg-black/30 p-1.5 text-amber-200/80 transition hover:bg-amber-950/60 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300/90">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Tradução da Ordem Linguística</span>
          </div>
          <h2 className="font-serif text-2xl font-bold text-amber-200">{turtle.name}</h2>

          <div className="mt-4 rounded-xl border border-cyan-500/30 bg-[#0d191e]/90 p-4 text-sm leading-relaxed text-slate-200 shadow-inner">
            <p className="italic text-cyan-100">
              “Viajante de pedra e vela, ouve o canto do casco ancestral. Nossos dorsos sustentam
              uma cidadela viva de {TURTLE_SHELL_GRID_SIZE}×{TURTLE_SHELL_GRID_SIZE} células sobre
              as marés. Aventureiros alcançarão a ilha por barco vindo de um Cais.”
            </p>
            <p className="mt-3 text-xs text-amber-200/90">
              Escolha com sabedoria: ao despertar um de nós para receber construções em seu casco,
              os demais monstros ancestrais afundarão lentamente nas profundezas e desaparecerão para
              sempre.
            </p>
          </div>

          {anotherAwakened ? (
            <div className="mt-4 rounded-lg border border-slate-600/50 bg-slate-900/70 px-4 py-3 text-sm text-slate-300">
              Outro colosso já foi despertado ({awakened.name}).
            </div>
          ) : !gameState.seaUnlocked ? (
            <div className="mt-5 space-y-3">
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 p-3.5 text-xs text-amber-100">
                <div className="mb-2 flex items-center gap-1.5 font-semibold text-amber-200">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Primeiro, desbloqueie a faixa do Mar Exterior</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono">
                  <span className="inline-flex items-center gap-1">
                    <Coins className="h-3.5 w-3.5 text-amber-300" />
                    {formatGold(SEA_UNLOCK_COST.gold)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Trees className="h-3.5 w-3.5 text-emerald-300" />
                    {SEA_UNLOCK_COST.materials.toLocaleString('pt-BR')} madeira
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Droplets className="h-3.5 w-3.5 text-sky-300" />
                    {SEA_UNLOCK_COST.essence.toLocaleString('pt-BR')} essências
                  </span>
                </div>
              </div>
              <button
                disabled={!canUnlockSea}
                onClick={onUnlockSea}
                className={`w-full rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                  canUnlockSea
                    ? 'bg-gradient-to-r from-cyan-600 to-teal-500 text-white shadow-lg shadow-cyan-950/60 hover:brightness-110'
                    : 'cursor-not-allowed bg-slate-800 text-slate-400'
                }`}
              >
                {canUnlockSea ? 'Desbloquear Mar Exterior' : 'Recursos insuficientes para o Mar'}
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-sky-500/40 bg-sky-950/35 px-4 py-3 text-sm">
                <span className="font-medium text-sky-100">Custo para despertar este casco</span>
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-sky-200">
                  <Droplets className="h-4 w-4 text-sky-300" />
                  {TURTLE_AWAKEN_ESSENCE_COST.toLocaleString('pt-BR')} essências
                </span>
              </div>
              <div className="text-right font-mono text-xs text-slate-300">
                Você possui: {Math.floor(gameState.resources.essence).toLocaleString('pt-BR')} essências
              </div>
              <button
                disabled={!hasEssence}
                onClick={() => onAwaken(turtle.id)}
                className={`w-full rounded-xl px-4 py-3 text-sm font-bold transition ${
                  hasEssence
                    ? 'bg-gradient-to-r from-amber-500 via-yellow-500 to-emerald-500 text-slate-950 shadow-lg shadow-amber-950/60 hover:brightness-110'
                    : 'cursor-not-allowed bg-slate-800 text-slate-400'
                }`}
              >
                {hasEssence
                  ? 'Despertar este Colosso (afunda os demais)'
                  : 'Essências insuficientes'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. Awakened colossus — 6x6 (36-cell) floating sanctuary builder
  const totalRevenue = turtle.slots.reduce((sum, s) => sum + s.totalRevenue, 0);
  const totalVisits = turtle.slots.reduce((sum, s) => sum + s.totalVisits, 0);
  const selectedSlot =
    activeSlot !== null ? turtle.slots.find((s) => s.slotIndex === activeSlot) || null : null;
  const selectedSlotDef = selectedSlot ? BUILDINGS[selectedSlot.buildingDefId] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-emerald-400/50 bg-gradient-to-b from-[#17282c] via-[#121e22] to-[#0b1316] text-slate-100 shadow-2xl shadow-black/80"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-emerald-500/25 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
              <Anchor className="h-3.5 w-3.5" />
              <span>
                Casco Ancestral {TURTLE_SHELL_GRID_SIZE}×{TURTLE_SHELL_GRID_SIZE}
              </span>
            </div>
            <h2 className="font-serif text-xl font-bold text-amber-200">{turtle.name}</h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-emerald-500/25 bg-black/30 px-3 py-1.5 font-mono text-[11px]">
              <span className="text-emerald-200">
                {turtle.slots.length}/{TURTLE_SHELL_SLOT_COUNT} células
              </span>
              <span className="text-slate-500">|</span>
              <span className="text-sky-200">{totalVisits} visitas</span>
              <span className="text-slate-500">|</span>
              <span className="text-amber-300">{formatGold(totalRevenue)}</span>
            </div>
            <button
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-lg border border-emerald-500/30 bg-black/30 p-1.5 text-emerald-200 transition hover:bg-emerald-950/60 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Interactive 6x6 cell grid representing the colossal shell */}
          <div className="mx-auto max-w-md">
            <div className="mb-2 text-center text-[11px] text-slate-300">
              Selecione uma célula vazia do casco ({TURTLE_SHELL_GRID_SIZE}×{TURTLE_SHELL_GRID_SIZE}) para construir, ou uma ocupada para ver detalhes.
            </div>
            <div className="grid grid-cols-6 gap-1.5 rounded-xl border border-amber-400/35 bg-[#0e1a1c] p-2.5 shadow-inner">
              {Array.from({ length: TURTLE_SHELL_SLOT_COUNT }).map((_, idx) => {
                const slot = turtle.slots.find((s) => s.slotIndex === idx);
                const def = slot ? BUILDINGS[slot.buildingDefId] : null;
                const isSelected = activeSlot === idx;
                const row = Math.floor(idx / TURTLE_SHELL_GRID_SIZE) + 1;
                const col = (idx % TURTLE_SHELL_GRID_SIZE) + 1;
                return (
                  <button
                    key={idx}
                    onClick={() => setActiveSlot(idx)}
                    title={def ? `${def.name} (${row},${col})` : `Célula vazia (${row},${col})`}
                    className={`flex aspect-square flex-col items-center justify-center rounded-md border p-1 transition ${
                      isSelected
                        ? 'border-amber-300 bg-amber-950/50 ring-1 ring-amber-300/70'
                        : slot
                        ? 'border-emerald-500/50 bg-emerald-950/35 hover:border-emerald-300'
                        : 'border-dashed border-slate-600/80 bg-slate-900/50 text-slate-500 hover:border-amber-400/70 hover:text-amber-300'
                    }`}
                  >
                    {slot && def ? (
                      <BuildingSpriteThumb defId={def.id} size={34} />
                    ) : (
                      <span className="text-sm font-semibold leading-none">+</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Occupied cell details */}
          {activeSlot !== null && selectedSlot && selectedSlotDef && (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3.5">
              <BuildingSpriteThumb defId={selectedSlotDef.id} size={48} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-serif text-base font-bold text-amber-200">
                  {selectedSlotDef.name}
                </div>
                <div className="text-xs text-slate-300">
                  Célula ({Math.floor(activeSlot / TURTLE_SHELL_GRID_SIZE) + 1},{' '}
                  {(activeSlot % TURTLE_SHELL_GRID_SIZE) + 1}) · Construída no Dia{' '}
                  {selectedSlot.builtAtDay}
                </div>
              </div>
              <div className="flex gap-4 font-mono text-xs">
                <div className="text-center">
                  <div className="text-[10px] text-slate-400">VISITAS</div>
                  <div className="font-bold text-sky-200">{selectedSlot.totalVisits}</div>
                </div>
                <div className="text-center">
                  <div className="text-[10px] text-slate-400">RECEITA</div>
                  <div className="font-bold text-amber-300">
                    {formatGold(selectedSlot.totalRevenue)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Building picker when an empty cell is selected */}
          {activeSlot !== null && !selectedSlot && (
            <div className="rounded-xl border border-amber-500/30 bg-[#0d1619] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
                  Construir na célula ({Math.floor(activeSlot / TURTLE_SHELL_GRID_SIZE) + 1},{' '}
                  {(activeSlot % TURTLE_SHELL_GRID_SIZE) + 1})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'Todas'],
                      ['tavern', 'Taverna'],
                      ['shop', 'Loja'],
                      ['temple', 'Templo'],
                      ['guild', 'Guilda'],
                      ['dungeon', 'Masmorra'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => setCatFilter(id)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                        catFilter === id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {buildableDefs.map((def) => {
                  const cost = getBuildingCost(def, gameState.difficulty);
                  const affordable = canAfford(gameState.resources, cost);
                  const repOk = !def.minReputation || gameState.parkPrestige >= def.minReputation;
                  const dungUnlock =
                    def.category === 'dungeon'
                      ? getDungeonUnlockStatus(gameState, def.id)
                      : { unlocked: true, reqLabel: '' };
                  const canBuild = affordable && repOk && dungUnlock.unlocked;
                  return (
                    <button
                      key={def.id}
                      disabled={!canBuild}
                      onClick={() => {
                        onBuildSlot(turtle.id, activeSlot, def.id);
                        setActiveSlot(null);
                      }}
                      className={`flex items-center gap-3 rounded-lg border p-2.5 text-left transition ${
                        canBuild
                          ? 'border-slate-700 bg-slate-900/70 hover:border-amber-400/70 hover:bg-slate-800/80'
                          : 'cursor-not-allowed border-slate-800 bg-slate-950/50 opacity-55'
                      }`}
                    >
                      <BuildingSpriteThumb defId={def.id} size={40} className="shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-amber-100">{def.name}</div>
                        <div className="mt-0.5 flex flex-wrap gap-2 font-mono text-[10px] text-slate-300">
                          <span className="text-amber-300">{formatGold(cost.gold)}</span>
                          {cost.materials > 0 && (
                            <span className="text-emerald-300">{cost.materials}m</span>
                          )}
                          {cost.essence > 0 && (
                            <span className="text-sky-300">{cost.essence}e</span>
                          )}
                        </div>
                        {!repOk && (
                          <div className="mt-0.5 text-[10px] text-rose-300">
                            Req. {def.minReputation} prestígio
                          </div>
                        )}
                        {!dungUnlock.unlocked && (
                          <div className="mt-0.5 truncate text-[10px] text-rose-300">
                            {dungUnlock.reqLabel}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
