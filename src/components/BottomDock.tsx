import React from 'react';
import {
  Church,
  Droplets,
  Footprints,
  Layers,
  Lock,
  Map,
  MousePointer2,
  Move,
  Pickaxe,
  Shield,
  Skull,
  Sparkles,
  Store,
  Swords,
  Tent,
  Trash2,
  Trees,
  X,
} from 'lucide-react';
import {
  BUILDABLE_BY_CATEGORY,
  BUILDINGS,
  BUILDING_CATEGORY_LABELS,
  FLOOR_COST,
  FLOOR_THEME_DEFS,
  MONSTER_DEFS,
  PATH_COST,
  PATH_THEME_DEFS,
  PATH_THEME_MAP,
  WATER_COST,
  formatGold,
} from '../game/catalog';
import { GoldAmount } from './GoldAmount';
import {
  canAfford,
  getBuildingCost,
  getDungeonUnlockStatus,
  getMonsterSpawnCost,
  getMonsterSpawnStats,
} from '../game/engine';
import {
  BuildingCategory,
  FloorThemeId,
  GameState,
  MonsterKind,
  MonsterSpawnConfig,
  PathThemeId,
  ToolMode,
} from '../game/types';
import { BuildingSpriteThumb, MonsterSpriteThumb, TerrainSpriteThumb } from './SpriteThumb';

export type DockCategory = BuildingCategory | 'monster' | 'floor' | 'path';

interface BottomDockProps {
  gameState: GameState;
  tool: ToolMode;
  activeCategory: DockCategory | null;
  selectedBuildId: string | null;
  selectedMonsterKind: MonsterKind | null;
  selectedFloor: FloorThemeId;
  selectedPath: PathThemeId;
  monsterSpawnConfig: MonsterSpawnConfig;
  onSelectTool: (t: ToolMode) => void;
  onSelectCategory: (cat: DockCategory | null) => void;
  onSelectBuild: (defId: string) => void;
  onSelectMonster: (kind: MonsterKind) => void;
  onSelectFloor: (floor: FloorThemeId) => void;
  onSelectPath: (path: PathThemeId) => void;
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

const CATEGORY_TIPS: Record<BuildingCategory, string> = {
  camp: 'Recuperam fome, vida, energia e ânimo dos heróis.',
  shop: 'Vendem poções, equipamentos, varas e acesso à água.',
  training: 'Evoluem classe, poder ou atributos dos heróis.',
  temple: 'Curam, removem maldições, abençoam e ressuscitam caídos.',
  dungeon: 'Geram ouro, XP, essência e prestígio; risco sobe nos andares.',
  resource: 'Produzem madeira, ouro, essência ou caça via trabalho.',
  decor: 'Aumentam prestígio e humor; pedras e buracos bloqueiam passagem.',
};

export const BottomDock: React.FC<BottomDockProps> = ({
  gameState,
  tool,
  activeCategory,
  selectedBuildId,
  selectedMonsterKind,
  selectedFloor,
  selectedPath,
  monsterSpawnConfig,
  onSelectTool,
  onSelectCategory,
  onSelectBuild,
  onSelectMonster,
  onSelectFloor,
  onSelectPath,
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
    'lobo_tundra',
    'yeti_ancestral',
    'golem_geada',
    'dragao_glacial',
  ];

  const builtCounts: Record<string, number> = {};
  for (const b of gameState.buildings) {
    const bDef = BUILDINGS[b.defId];
    if (!bDef || bDef.category === 'decor') continue;
    builtCounts[b.defId] = (builtCounts[b.defId] || 0) + 1;
  }

  return (
    <div className="pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 sm:gap-1.5 w-full max-w-[100vw] px-1.5 sm:px-2 pb-safe mb-1.5 sm:mb-2">
      {/* Category lateral/drawer popover panel with explicit X close button */}
      {activeCategory && activeCategory !== 'monster' && activeCategory !== 'floor' && activeCategory !== 'path' && (
        <div className="pointer-events-auto wood-panel w-full max-w-[1180px] max-h-[44dvh] sm:max-h-[48dvh] overflow-y-auto flex flex-col gap-1.5 px-2.5 sm:px-3 py-2">
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/20 pb-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
              <span className="font-display text-xs font-bold tracking-wide text-[#f4d996] uppercase flex items-center gap-1.5">
                {CAT_ICONS[activeCategory]}
                {BUILDING_CATEGORY_LABELS[activeCategory]}
              </span>
              <span className="text-[10.5px] text-[#c7b79b]">
                {CATEGORY_TIPS[activeCategory]}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              title="Fechar menu (Esc)"
              aria-label="Fechar menu"
              className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center text-[#d4bfa0] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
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
              const builtCount = activeCategory !== 'decor' ? builtCounts[defId] || 0 : 0;

              return (
                <button
                  key={defId}
                  onClick={() => !locked && onSelectBuild(defId)}
                  disabled={locked}
                  className={`flex flex-col justify-between text-left px-2.5 py-2 border transition-colors min-w-[158px] max-w-[184px] shrink-0 ${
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
                      <div className="relative bg-black/35 border border-amber-500/20 p-0.5 shrink-0">
                        <BuildingSpriteThumb defId={defId} size={38} />
                        {builtCount > 0 && (
                          <span
                            title={`${builtCount} no mapa`}
                            className="absolute -top-1.5 -right-1.5 px-1 min-w-[18px] h-[16px] flex items-center justify-center bg-amber-500 text-[#1d140a] border border-[#fff2cf] text-[9.5px] font-bold font-mono-num leading-none shadow"
                          >
                            {builtCount}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-xs text-[#f6e8c8] truncate">
                            {def.shortName}
                          </span>
                          {locked && <Lock className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />}
                        </div>
                        {def.category === 'dungeon' && def.floors ? (
                          <>
                            <div className="text-[9.5px] font-semibold text-amber-300/90 mt-0.5 truncate">
                              {def.floors}a · Nv.{def.recommendedMinLevel || 1}+ · {def.bossName}
                            </div>
                            <p className="text-[10.5px] text-[#c7b79b] leading-snug mt-0.5 line-clamp-2">
                              {def.description}
                            </p>
                          </>
                        ) : (
                          <p className="text-[10.5px] text-[#c7b79b] leading-snug mt-0.5 line-clamp-2">
                            {def.description}
                          </p>
                        )}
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
                      <div className="flex items-center justify-between gap-1 flex-wrap">
                        <span className={`inline-flex items-center gap-1 ${affordable ? 'text-[#f0cc75]' : 'text-rose-300'}`}>
                          <GoldAmount value={cost.gold} iconClassName="w-3 h-3 text-amber-400" />
                          <span>· {cost.materials}m{cost.essence > 0 ? ` · ${cost.essence}e` : ''}</span>
                        </span>
                        {def.upkeepPerDay > 0 && (
                          <span className="text-[9.5px] text-[#b9a88e]">-{formatGold(def.upkeepPerDay)}/d</span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Monsters popover panel with explicit X close button */}
      {activeCategory === 'monster' && (
        <div className="pointer-events-auto wood-panel w-full max-w-[1180px] max-h-[46dvh] sm:max-h-[52dvh] overflow-y-auto px-2.5 sm:px-3 py-2 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-amber-500/20 text-[10.5px] text-[#e6d5b3]">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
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
                      className="px-2.5 sm:px-1.5 py-1 sm:py-0.5 text-[#f0d8a8] hover:bg-rose-800/70 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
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
                      className="w-11 px-1 py-1 sm:py-0.5 text-center bg-black/50 text-white font-mono-num focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => updateVal(field.value + 1)}
                      className="px-2.5 sm:px-1.5 py-1 sm:py-0.5 text-[#f0d8a8] hover:bg-rose-800/70 cursor-pointer"
                      aria-label={`Aumentar ${field.label}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
            <span className="text-[10px] text-amber-300/85 hidden sm:inline">
              Desafiam heróis; ao vencer, dão XP, ouro e essência.
            </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              title="Fechar menu (Esc)"
              aria-label="Fechar menu"
              className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center text-[#d4bfa0] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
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
                        {isCal ? 'CALAMIDADE · 2 cél.' : def.isAquatic ? 'Água' : def.isDesert ? 'Deserto' : def.canFly ? 'Voador' : 'Terra'} · Nv.{stats.level} · Pod.{stats.power}
                      </div>
                      <p className="text-[10.5px] text-[#c7b79b] leading-snug mt-0.5 line-clamp-2">
                        {def.description}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-amber-500/15 text-[10.5px] font-mono-num">
                    <span className={`inline-flex items-center gap-1 font-semibold ${affordable ? 'text-purple-200' : 'text-rose-300'}`}>
                      <Sparkles className={`w-3 h-3 ${affordable ? 'text-purple-400' : 'text-rose-400'}`} />
                      <span>{cost.essence} Essência</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Themed Paths popover */}
      {activeCategory === 'path' && (
        <div className="pointer-events-auto wood-panel w-full max-w-[1180px] max-h-[46dvh] sm:max-h-[50dvh] overflow-y-auto px-2.5 sm:px-3 py-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/20 pb-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
              <span className="font-display text-xs font-bold tracking-wide text-[#f4d996] uppercase flex items-center gap-1.5">
                <Footprints className="w-3.5 h-3.5" />
                Caminhos
              </span>
              <span className="text-[10.5px] text-[#c7b79b]">
                Necessários para os aventureiros acessarem as instalações. Sobre água, criam pontes.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              title="Fechar menu (Esc)"
              aria-label="Fechar menu"
              className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center text-[#d4bfa0] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
            {PATH_THEME_DEFS.map((p) => {
              const isSelected = tool === 'path' && selectedPath === p.id;
              const affordable = canAfford(gameState.resources, PATH_COST);
              return (
                <button
                  key={p.id}
                  onClick={() => onSelectPath(p.id)}
                  className={`flex flex-col justify-between text-left px-2.5 py-2 border transition-colors min-w-[144px] max-w-[168px] shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-amber-800/75 border-amber-300 text-white'
                      : affordable
                      ? 'bg-black/30 border-amber-500/20 hover:bg-amber-900/35 hover:border-amber-400/50'
                      : 'bg-black/30 border-rose-500/25 opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="w-10 h-10 shrink-0 border flex items-center justify-center bg-[#1e1710]"
                      style={{ borderColor: p.accent }}
                    >
                      <TerrainSpriteThumb
                        kind={p.id === 'stone' ? 'path' : `path_${p.id}`}
                        size={38}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-[#f6e8c8] truncate">{p.name}</div>
                      <div className="text-[10px] text-[#c7b79b] truncate">{p.subtitle || 'Liga ao portão'}</div>
                    </div>
                  </div>
                  <div className="mt-1.5 pt-1 border-t border-amber-500/15 text-[10.5px] font-mono-num flex items-center justify-between gap-1">
                    <span className={`inline-flex items-center gap-1 ${affordable ? 'text-[#f0cc75]' : 'text-rose-300'}`}>
                      <GoldAmount value={PATH_COST.gold} iconClassName="w-3 h-3 text-amber-400" />
                      <span>· {PATH_COST.materials}m</span>
                    </span>
                    <span className="text-[9.5px] text-[#b9a88e]">p/ célula</span>
                  </div>
                </button>
              );
            })}

            <div className="w-px bg-amber-500/25 shrink-0 my-1" />

            <div className="flex flex-col justify-between text-left px-2.5 py-2 border bg-sky-950/30 border-sky-500/30 min-w-[162px] max-w-[186px] shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 shrink-0 border-2 border-amber-400/70 bg-[#9c6c3b] flex items-center justify-center">
                  <Droplets className="w-4 h-4 text-sky-200" />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-[#f6e8c8] truncate">Ponte</div>
                  <div className="text-[10px] text-sky-200/90">Cruza água a pé</div>
                </div>
              </div>
              <div className="mt-1.5 pt-1 border-t border-sky-400/20 text-[10px] font-mono-num flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[#f0cc75]">
                  <GoldAmount value={PATH_COST.gold * 2} iconClassName="w-3 h-3 text-amber-400" />
                  <span>· {PATH_COST.materials + 1}m</span>
                </span>
                <span className="text-[9.5px] text-sky-200/80">Clique na água</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Themed Floors & Terrain Obstacles popover */}
      {activeCategory === 'floor' && (
        <div className="pointer-events-auto wood-panel w-full max-w-[1180px] max-h-[46dvh] sm:max-h-[50dvh] overflow-y-auto px-2.5 sm:px-3 py-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/20 pb-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
              <span className="font-display text-xs font-bold tracking-wide text-[#f4d996] uppercase flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                Pisos & Terreno
              </span>
              <span className="text-[10.5px] text-[#c7b79b]">
                Pisos aceitam construções e têm a mesma passagem da grama. Água e buracos são obstáculos.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              title="Fechar menu (Esc)"
              aria-label="Fechar menu"
              className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center text-[#d4bfa0] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
            {FLOOR_THEME_DEFS.map((f) => {
              const isSelected = tool === 'floor' && selectedFloor === f.id;
              const affordable = canAfford(gameState.resources, FLOOR_COST);
              return (
                <button
                  key={f.id}
                  onClick={() => onSelectFloor(f.id)}
                  className={`flex flex-col justify-between text-left px-2.5 py-2 border transition-colors min-w-[138px] max-w-[160px] shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-amber-800/75 border-amber-300 text-white'
                      : affordable
                      ? 'bg-black/30 border-amber-500/20 hover:bg-amber-900/35 hover:border-amber-400/50'
                      : 'bg-black/30 border-rose-500/25 opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="w-10 h-10 shrink-0 border flex items-center justify-center bg-[#1e1710]"
                      style={{ borderColor: f.accent }}
                    >
                      <TerrainSpriteThumb kind={`${f.id}_0`} size={38} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-[#f6e8c8] truncate">{f.name}</div>
                      <div className="text-[9.5px] text-[#c7b79b] truncate">
                        {f.matchingPathId && PATH_THEME_MAP[f.matchingPathId]
                          ? `Par: ${PATH_THEME_MAP[f.matchingPathId].name}`
                          : 'Aceita obras'}
                      </div>
                    </div>
                  </div>
                  <div className="mt-1.5 pt-1 border-t border-amber-500/15 text-[10.5px] font-mono-num flex items-center justify-between">
                    <span className={`inline-flex items-center gap-1 ${affordable ? 'text-[#f0cc75]' : 'text-rose-300'}`}>
                      <GoldAmount value={FLOOR_COST.gold} iconClassName="w-3 h-3 text-amber-400" />
                    </span>
                    <span className="text-[9.5px] text-[#b9a88e]">p/ célula</span>
                  </div>
                </button>
              );
            })}

            {/* Divider between thematic floors and terrain obstacles */}
            <div className="w-px bg-amber-500/25 shrink-0 my-1" />

            <button
              onClick={() => onSelectTool('water')}
              className={`flex flex-col justify-between text-left px-2.5 py-2 border transition-colors min-w-[158px] max-w-[178px] shrink-0 cursor-pointer ${
                tool === 'water'
                  ? 'bg-sky-800/80 border-sky-300 text-white'
                  : 'bg-sky-950/35 border-sky-500/35 hover:bg-sky-900/45'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 shrink-0 border-2 border-sky-300 bg-[#327da3] flex items-center justify-center">
                  <Droplets className="w-4 h-4 text-sky-100" />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-sky-100 truncate">Água</div>
                  <div className="text-[10px] text-sky-300">Cruza c/ barco ou ponte</div>
                </div>
              </div>
              <div className="mt-1.5 pt-1 border-t border-sky-400/20 text-[10px] flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 font-mono-num text-[#f0cc75]">
                  <GoldAmount value={WATER_COST.gold} iconClassName="w-3 h-3 text-amber-400" />
                </span>
                <span className="text-[9.5px] text-sky-200/85">Barco pelo porto</span>
              </div>
            </button>

            <button
              onClick={() => onSelectBuild('buraco')}
              className={`flex flex-col justify-between text-left px-2.5 py-2 border transition-colors min-w-[158px] max-w-[178px] shrink-0 cursor-pointer ${
                tool === 'build' && selectedBuildId === 'buraco'
                  ? 'bg-stone-800/90 border-amber-300 text-white'
                  : 'bg-black/45 border-stone-500/45 hover:bg-stone-900/70'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className="bg-black/45 border border-stone-500/40 p-0.5 shrink-0">
                  <BuildingSpriteThumb defId="buraco" size={34} />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-[#f6e8c8] truncate">Buraco</div>
                  <div className="text-[10px] text-amber-300">Bloqueia a pé e barco</div>
                </div>
              </div>
              <div className="mt-1.5 pt-1 border-t border-stone-500/25 text-[10px] flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 font-mono-num text-[#f0cc75]">
                  <GoldAmount value={BUILDINGS.buraco.cost.gold} iconClassName="w-3 h-3 text-amber-400" />
                </span>
                <span className="text-[9.5px] text-[#cbb998]">Obstáculo</span>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Main two-row responsive bottom toolbar: strictly 2 horizontally scrollable rows on phones */}
      <nav
        aria-label="Barra de ferramentas do parque"
        className="pointer-events-auto wood-panel px-1.5 sm:px-2 py-1 sm:py-1.5 flex flex-col gap-1 items-center w-full md:w-auto max-w-[100vw]"
      >
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center justify-start md:justify-center gap-1 w-full">
          <button
            onClick={() => {
              onSelectCategory(null);
              onSelectTool('inspect');
            }}
            className={`flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tool === 'inspect' && !activeCategory
                ? 'bg-amber-700/85 text-white'
                : 'text-[#e3d2b0] hover:bg-white/10'
            }`}
            title="Inspecionar visitantes, monstros e construções (Esc)"
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            <span>Inspecionar</span>
          </button>

          <button
            onClick={() => {
              onSelectCategory(null);
              onSelectTool('move');
            }}
            className={`flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tool === 'move'
                ? 'bg-sky-700/90 text-white'
                : 'text-[#d8ecff] hover:bg-white/10'
            }`}
            title="Mover / reposicionar aventureiros e instalações (M)"
          >
            <Move className="w-3.5 h-3.5" />
            <span>Mover</span>
          </button>

          <button
            onClick={() => onSelectCategory(activeCategory === 'path' ? null : 'path')}
            className={`flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeCategory === 'path' || tool === 'path'
                ? 'bg-amber-700/85 text-white'
                : 'text-[#e3d2b0] hover:bg-white/10'
            }`}
            title="Escolher estilos de caminho (ligam o portão às instalações; criam pontes na água)"
          >
            <Footprints className="w-3.5 h-3.5" />
            <span>Caminhos</span>
          </button>

          <button
            onClick={() => {
              onSelectCategory(null);
              onSelectTool('water');
            }}
            className={`flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tool === 'water'
                ? 'bg-sky-700/85 text-white'
                : 'text-[#e3d2b0] hover:bg-white/10'
            }`}
            title={`Escavar água / lago (${formatGold(WATER_COST.gold)} ouro)`}
          >
            <Droplets className="w-3.5 h-3.5" />
            <span>Água</span>
          </button>

          <button
            onClick={() => onSelectCategory(activeCategory === 'floor' ? null : 'floor')}
            className={`flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeCategory === 'floor' || tool === 'floor' || tool === 'sand'
                ? 'bg-amber-600/90 text-white'
                : 'text-[#f0d8a0] hover:bg-white/10'
            }`}
            title="Pintar pisos temáticos (Grama, Areia, Neve, Pântano, Terra, Vulcânico, Místico) e obstáculos"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Pisos</span>
          </button>

          <button
            onClick={() => {
              onSelectCategory(null);
              onSelectTool('expand');
            }}
            className={`flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tool === 'expand'
                ? 'bg-emerald-700/85 text-white'
                : 'text-[#e3d2b0] hover:bg-white/10'
            }`}
            title="Expandir fronteiras do parque"
          >
            <Map className="w-3.5 h-3.5" />
            <span>Expandir</span>
          </button>

          <button
            onClick={() => {
              onSelectCategory(null);
              onSelectTool('demolish');
            }}
            className={`flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tool === 'demolish'
                ? 'bg-rose-800/85 text-white'
                : 'text-[#e3d2b0] hover:bg-white/10'
            }`}
            title="Demolir construção, caminho ou aterrar água (devolve 45%)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Demolir</span>
          </button>
        </div>

        <div className="w-full h-px bg-amber-500/20" />

        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center justify-start md:justify-center gap-1 w-full">
          {categories.map((cat) => {
            const isOpen = activeCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => onSelectCategory(isOpen ? null : cat)}
                className={`flex items-center gap-1 px-2.5 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isOpen
                    ? 'bg-amber-700/85 text-white'
                    : 'text-[#e3d2b0] hover:bg-white/10'
                }`}
              >
                {CAT_ICONS[cat]}
                <span>{BUILDING_CATEGORY_LABELS[cat]}</span>
              </button>
            );
          })}

          <button
            onClick={() => onSelectCategory(activeCategory === 'monster' ? null : 'monster')}
            className={`flex items-center gap-1 px-2.5 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeCategory === 'monster'
                ? 'bg-rose-800/85 text-white'
                : 'text-[#f2c4bc] hover:bg-rose-900/35'
            }`}
            title="Comprar e posicionar monstros no parque"
          >
            <Skull className="w-3.5 h-3.5" />
            <span>Monstros</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
