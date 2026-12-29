import React from 'react';
import {
  Church,
  Droplets,
  Footprints,
  Lock,
  Map,
  MousePointer2,
  Move,
  Pickaxe,
  Shield,
  Skull,
  Store,
  Sun,
  Swords,
  Tent,
  Trash2,
  Trees,
} from 'lucide-react';
import {
  BUILDABLE_BY_CATEGORY,
  BUILDINGS,
  BUILDING_CATEGORY_LABELS,
  MONSTER_DEFS,
  PATH_COST,
  SAND_COST,
  WATER_COST,
} from '../game/catalog';
import {
  canAfford,
  getBuildingCost,
  getDungeonUnlockStatus,
  getMonsterSpawnCost,
  getMonsterSpawnStats,
} from '../game/engine';
import {
  BuildingCategory,
  GameState,
  MonsterKind,
  MonsterSpawnConfig,
  ToolMode,
} from '../game/types';
import { BuildingSpriteThumb, MonsterSpriteThumb } from './SpriteThumb';

export type DockCategory = BuildingCategory | 'monster';

interface BottomDockProps {
  gameState: GameState;
  tool: ToolMode;
  activeCategory: DockCategory | null;
  selectedBuildId: string | null;
  selectedMonsterKind: MonsterKind | null;
  monsterSpawnConfig: MonsterSpawnConfig;
  onSelectTool: (t: ToolMode) => void;
  onSelectCategory: (cat: DockCategory | null) => void;
  onSelectBuild: (defId: string) => void;
  onSelectMonster: (kind: MonsterKind) => void;
  onChangeMonsterSpawnConfig: (cfg: MonsterSpawnConfig) => void;
}

const CAT_ICONS: Record<BuildingCategory, React.ReactNode> = {
  camp: <Tent className="w-4 h-4" />,
  shop: <Store className="w-4 h-4" />,
  training: <Shield className="w-4 h-4" />,
  temple: <Church className="w-4 h-4" />,
  dungeon: <Swords className="w-4 h-4" />,
  resource: <Pickaxe className="w-4 h-4" />,
  decor: <Trees className="w-4 h-4" />,
};

export const BottomDock: React.FC<BottomDockProps> = ({
  gameState,
  tool,
  activeCategory,
  selectedBuildId,
  selectedMonsterKind,
  monsterSpawnConfig,
  onSelectTool,
  onSelectCategory,
  onSelectBuild,
  onSelectMonster,
  onChangeMonsterSpawnConfig,
}) => {
  const categories: BuildingCategory[] = ['camp', 'shop', 'training', 'temple', 'dungeon', 'resource', 'decor'];
  const monsterKinds: MonsterKind[] = [
    'slime',
    'lobo',
    'esqueleto',
    'goblin',
    'orc',
    'mumia',
    'serpente',
    'escorpiao',
    'necromante',
    'verme_deserto',
    'golem',
    'kraken',
    'dragao',
    'colosso_areia',
    'leviata',
    'behemoth',
  ];

  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 max-w-[96vw]">
      {/* Category build popover strip */}
      {activeCategory && activeCategory !== 'monster' && (
        <div className="pointer-events-auto wood-panel px-3 py-2.5 flex items-stretch gap-2 overflow-x-auto max-w-[94vw]">
          {BUILDABLE_BY_CATEGORY[activeCategory].map((defId) => {
            const def = BUILDINGS[defId];
            if (!def) return null;
            const cost = getBuildingCost(def, gameState.difficulty);
            const affordable = canAfford(gameState.resources, cost);
            const isSelected = tool === 'build' && selectedBuildId === defId && !selectedMonsterKind;
            const dungeonStatus =
              def.category === 'dungeon' ? getDungeonUnlockStatus(gameState, defId) : null;
            const dungeonLocked = dungeonStatus ? !dungeonStatus.unlocked : false;
            const repReq = def.minReputation || 0;
            const repLocked = repReq > 0 && gameState.parkPrestige < repReq;
            const locked = dungeonLocked || repLocked;

            return (
              <button
                key={defId}
                onClick={() => !locked && onSelectBuild(defId)}
                disabled={locked}
                className={`flex flex-col justify-between text-left px-3 py-2 border transition-colors min-w-[162px] max-w-[186px] shrink-0 ${
                  locked
                    ? 'bg-black/35 border-stone-700/60 opacity-75 cursor-not-allowed'
                    : isSelected
                    ? 'bg-amber-800/75 border-amber-400 text-white cursor-pointer'
                    : affordable
                    ? 'bg-black/30 border-amber-500/20 hover:bg-amber-900/35 hover:border-amber-400/50 cursor-pointer'
                    : 'bg-black/30 border-rose-500/25 opacity-80 cursor-pointer'
                }`}
              >
                <div>
                  <div className="flex items-start gap-2">
                    <div className="bg-black/35 border border-amber-500/20 p-0.5 shrink-0">
                      <BuildingSpriteThumb defId={defId} size={40} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-xs text-[#f6e8c8] truncate">
                          {def.shortName}
                        </span>
                        {locked && <Lock className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />}
                      </div>
                      <p className="text-[10.5px] text-[#c7b79b] leading-snug mt-0.5 line-clamp-2">
                        {def.category === 'dungeon' && def.floors
                          ? `${def.floors} andares · ${def.bossName}`
                          : def.description}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-2 pt-1.5 border-t border-amber-500/15 text-[10.5px] font-mono-num">
                  {dungeonLocked && dungeonStatus ? (
                    <span className="text-amber-300 block leading-tight">
                      {dungeonStatus.reqLabel} ({dungeonStatus.currentClears}/{dungeonStatus.neededClears})
                    </span>
                  ) : repLocked ? (
                    <span className="text-rose-300 block leading-tight">
                      Req. {repReq} rep. (atual: {gameState.parkPrestige})
                    </span>
                  ) : (
                    <div className="flex items-center justify-between gap-1">
                      <span className={affordable ? 'text-[#f0cc75]' : 'text-rose-300'}>
                        {cost.gold}o · {cost.materials}m{cost.essence > 0 ? ` · ${cost.essence}e` : ''}
                      </span>
                      {def.upkeepPerDay > 0 && (
                        <span className="text-[9.5px] text-[#b9a88e]">-{def.upkeepPerDay}o/d</span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Monsters popover strip */}
      {activeCategory === 'monster' && (
        <div className="pointer-events-auto wood-panel px-3 py-2.5 flex flex-col gap-2 max-w-[94vw]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pb-2 border-b border-amber-500/20 text-[10.5px] text-[#e6d5b3]">
            <span className="font-semibold text-rose-200 uppercase tracking-wide">
              Força na chegada:
            </span>
            {(
              [
                {
                  key: 'levelBonus',
                  label: 'Nível +',
                  min: 0,
                  value: monsterSpawnConfig.levelBonus,
                },
                {
                  key: 'packSize',
                  label: 'Bando ×',
                  min: 1,
                  value: monsterSpawnConfig.packSize,
                },
                {
                  key: 'weaponLevel',
                  label: 'Arma Nv.',
                  min: 1,
                  value: monsterSpawnConfig.weaponLevel,
                },
                {
                  key: 'armorLevel',
                  label: 'Armad. Nv.',
                  min: 1,
                  value: monsterSpawnConfig.armorLevel,
                },
              ] as const
            ).map((field) => {
              const updateVal = (next: number) => {
                const clamped = Math.max(field.min, Number.isFinite(next) ? Math.floor(next) : field.min);
                onChangeMonsterSpawnConfig({
                  ...monsterSpawnConfig,
                  [field.key]: clamped,
                });
              };
              return (
                <div key={field.key} className="flex items-center gap-1">
                  <span className="text-[#c7b494]">{field.label}</span>
                  <div className="flex items-stretch border border-amber-500/35 bg-black/40">
                    <button
                      type="button"
                      onClick={() => updateVal(field.value - 1)}
                      disabled={field.value <= field.min}
                      className="px-1.5 py-0.5 text-[#f0d8a8] hover:bg-rose-800/70 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
                      aria-label={`Diminuir ${field.label}`}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={field.min}
                      step={1}
                      value={field.value}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          updateVal(field.min);
                          return;
                        }
                        updateVal(parseInt(raw, 10));
                      }}
                      className="w-11 px-1 py-0.5 text-center bg-black/50 text-white font-mono-num focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => updateVal(field.value + 1)}
                      className="px-1.5 py-0.5 text-[#f0d8a8] hover:bg-rose-800/70 cursor-pointer"
                      aria-label={`Aumentar ${field.label}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
            <span className="text-[10px] text-amber-300/85">
              Sem limite · ouro investido vai p/ sobreviventes
            </span>
          </div>

          <div className="flex items-stretch gap-2 overflow-x-auto max-w-[92vw]">
            {monsterKinds.map((kind) => {
              const def = MONSTER_DEFS[kind];
              const cost = getMonsterSpawnCost(kind, monsterSpawnConfig);
              const stats = getMonsterSpawnStats(kind, monsterSpawnConfig);
              const affordable = canAfford(gameState.resources, cost);
              const isSelected = tool === 'build' && selectedMonsterKind === kind;
              const isCal = !!def.isCalamity;
              return (
                <button
                  key={kind}
                  onClick={() => onSelectMonster(kind)}
                  className={`flex flex-col justify-between text-left px-3 py-2 border transition-colors min-w-[174px] max-w-[202px] shrink-0 cursor-pointer ${
                    isSelected
                      ? isCal
                        ? 'bg-purple-950/90 border-fuchsia-300 text-white'
                        : 'bg-rose-900/75 border-rose-400 text-white'
                      : isCal
                      ? 'bg-purple-950/45 border-fuchsia-400/55 hover:bg-purple-900/60 hover:border-fuchsia-300'
                      : affordable
                      ? 'bg-black/30 border-amber-500/20 hover:bg-rose-950/50 hover:border-rose-400/50'
                      : 'bg-black/30 border-rose-500/25 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div className={`p-0.5 shrink-0 border ${isCal ? 'bg-purple-950/60 border-fuchsia-400/50' : 'bg-black/35 border-amber-500/20'}`}>
                      <MonsterSpriteThumb
                        kind={kind}
                        weaponLevel={monsterSpawnConfig.weaponLevel}
                        armorLevel={monsterSpawnConfig.armorLevel}
                        size={40}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className={`font-semibold text-xs truncate ${isCal ? 'text-fuchsia-200' : 'text-[#f6e8c8]'}`}>
                          {def.name}
                        </span>
                      </div>
                      <div
                        className={`text-[10px] font-semibold mt-0.5 ${
                          isCal
                            ? 'text-fuchsia-300'
                            : def.isAquatic
                            ? 'text-sky-300'
                            : def.isDesert
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        {isCal ? 'CALAMIDADE · 2 cél.' : def.isAquatic ? 'Água' : def.isDesert ? 'Deserto' : 'Terra'} · Nv.{stats.level} · Pod.{stats.power}
                      </div>
                      <p className="text-[10.5px] text-[#c7b79b] leading-snug mt-0.5 line-clamp-2">
                        {def.description}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-amber-500/15 text-[10.5px] font-mono-num">
                    <span className={affordable ? 'text-[#f0cc75]' : 'text-rose-300'}>
                      {cost.gold}o{cost.materials > 0 ? ` · ${cost.materials}m` : ''}
                      {cost.essence > 0 ? ` · ${cost.essence}e` : ''}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main RCT2-style bottom toolbar */}
      <nav className="pointer-events-auto wood-panel px-2 py-1.5 flex items-center gap-1 overflow-x-auto max-w-[95vw]">
        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectTool('inspect');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tool === 'inspect' && !activeCategory
              ? 'bg-amber-700/85 text-white'
              : 'text-[#e3d2b0] hover:bg-white/10'
          }`}
          title="Inspecionar visitantes, monstros e construções (Esc)"
        >
          <MousePointer2 className="w-4 h-4" />
          <span className="hidden md:inline">Inspecionar</span>
        </button>

        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectTool('move');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tool === 'move'
              ? 'bg-sky-700/90 text-white'
              : 'text-[#d8ecff] hover:bg-white/10'
          }`}
          title="Mover / reposicionar aventureiros e instalações (M)"
        >
          <Move className="w-4 h-4" />
          <span className="hidden md:inline">Mover</span>
        </button>

        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectTool('path');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tool === 'path'
              ? 'bg-amber-700/85 text-white'
              : 'text-[#e3d2b0] hover:bg-white/10'
          }`}
          title={`Construir caminho de pedra (${PATH_COST.gold}o · ${PATH_COST.materials}m)`}
        >
          <Footprints className="w-4 h-4" />
          <span className="hidden md:inline">Caminho</span>
        </button>

        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectTool('water');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tool === 'water'
              ? 'bg-sky-700/85 text-white'
              : 'text-[#e3d2b0] hover:bg-white/10'
          }`}
          title={`Escavar água / lago (${WATER_COST.gold}o)`}
        >
          <Droplets className="w-4 h-4" />
          <span className="hidden md:inline">Água</span>
        </button>

        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectTool('sand');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tool === 'sand'
              ? 'bg-amber-600/90 text-white'
              : 'text-[#f0d8a0] hover:bg-white/10'
          }`}
          title={`Espalhar areia de deserto (${SAND_COST.gold}o)`}
        >
          <Sun className="w-4 h-4" />
          <span className="hidden md:inline">Areia</span>
        </button>

        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectTool('expand');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tool === 'expand'
              ? 'bg-emerald-700/85 text-white'
              : 'text-[#e3d2b0] hover:bg-white/10'
          }`}
          title="Expandir fronteiras do parque"
        >
          <Map className="w-4 h-4" />
          <span className="hidden md:inline">Expandir</span>
        </button>

        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectTool('demolish');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tool === 'demolish'
              ? 'bg-rose-800/85 text-white'
              : 'text-[#e3d2b0] hover:bg-white/10'
          }`}
          title="Demolir construção, caminho ou aterrar água (devolve 45%)"
        >
          <Trash2 className="w-4 h-4" />
          <span className="hidden md:inline">Demolir</span>
        </button>

        <span className="w-px h-5 bg-amber-500/25 mx-1 shrink-0" />

        {categories.map((cat) => {
          const isOpen = activeCategory === cat;
          return (
            <button
              key={cat}
              onClick={() => onSelectCategory(isOpen ? null : cat)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isOpen
                  ? 'bg-amber-700/85 text-white'
                  : 'text-[#e3d2b0] hover:bg-white/10'
              }`}
            >
              {CAT_ICONS[cat]}
              <span className="hidden sm:inline">{BUILDING_CATEGORY_LABELS[cat]}</span>
            </button>
          );
        })}

        <button
          onClick={() => onSelectCategory(activeCategory === 'monster' ? null : 'monster')}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeCategory === 'monster'
              ? 'bg-rose-800/85 text-white'
              : 'text-[#f2c4bc] hover:bg-rose-900/35'
          }`}
          title="Comprar e posicionar monstros no parque"
        >
          <Skull className="w-4 h-4" />
          <span className="hidden sm:inline">Monstros</span>
        </button>
      </nav>
    </div>
  );
};
