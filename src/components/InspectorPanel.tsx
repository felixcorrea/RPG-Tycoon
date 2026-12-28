import React, { useEffect, useState } from 'react';
import {
  Check,
  Church,
  Coins,
  Crown,
  Heart,
  Pencil,
  Shield,
  Skull,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Trees,
  Users,
  X,
} from 'lucide-react';
import { BUILDINGS, DUNGEON_ORDER, MONSTER_DEFS } from '../game/catalog';
import {
  canAfford,
  getBuildingDisplayName,
  getDungeonUnlockStatus,
  getMonsterPower,
  getMonsterUpgradeCosts,
  getSectorCost,
  getWoodInterestLabel,
  hasAdjacentWater,
  isSectorAvailable,
} from '../game/engine';
import { GameState, SelectedEntity } from '../game/types';
import { BuildingSpriteThumb, HeroSpriteThumb, MonsterSpriteThumb } from './SpriteThumb';

interface InspectorPanelProps {
  gameState: GameState;
  selected: SelectedEntity;
  onClose: () => void;
  onSelectEntity: (ent: SelectedEntity) => void;
  onSetBuildingFee: (buildingId: string, fee: number) => void;
  onSetWoodWage: (buildingId: string, wage: number) => void;
  onToggleBuildingOpen: (buildingId: string) => void;
  onDemolishBuilding: (x: number, y: number) => void;
  onResurrect: (visitorId: string, templeId: string) => void;
  onExpandSector: (sectorId: string) => void;
  onFocusPos: (x: number, y: number) => void;
  onRenameVisitor: (visitorId: string, name: string) => void;
  onRenameBuilding: (buildingId: string, name: string) => void;
  onToggleFavorite: (visitorId: string) => void;
  onRenameMonster: (monsterId: string, name: string) => void;
  onRemoveMonster: (monsterId: string) => void;
  onUpgradeMonsterLevel: (monsterId: string) => void;
  onUpgradeMonsterPack: (monsterId: string) => void;
  onUpgradeMonsterGear: (monsterId: string, slot: 'weapon' | 'armor') => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  gameState,
  selected,
  onClose,
  onSelectEntity,
  onSetBuildingFee,
  onSetWoodWage,
  onToggleBuildingOpen,
  onDemolishBuilding,
  onResurrect,
  onExpandSector,
  onFocusPos,
  onRenameVisitor,
  onRenameBuilding,
  onToggleFavorite,
  onRenameMonster,
  onRemoveMonster,
  onUpgradeMonsterLevel,
  onUpgradeMonsterPack,
  onUpgradeMonsterGear,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');

  useEffect(() => {
    setEditing(false);
    setDraftName('');
  }, [selected?.type, selected && 'id' in selected ? selected.id : null]);

  if (!selected) return null;

  const builtTemples = gameState.buildings.filter((b) => {
    const def = BUILDINGS[b.defId];
    return def?.canResurrect && b.isOpen && gameState.tiles[b.y]?.[b.x]?.unlocked;
  });

  // === VISITOR INSPECTOR ===
  if (selected.type === 'visitor') {
    const v = gameState.visitors.find((x) => x.id === selected.id);
    if (!v) return null;
    const party = v.partyId ? gameState.parties.find((p) => p.id === v.partyId) : null;
    const partyMembers = party
      ? party.memberIds
          .map((id) => gameState.visitors.find((x) => x.id === id))
          .filter((x): x is NonNullable<typeof x> => !!x && x.id !== v.id)
      : [];

    return (
      <aside className="pointer-events-auto parchment-panel fixed top-16 left-3 bottom-24 w-[300px] md:w-[320px] z-30 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#b59761]/50 flex items-start justify-between gap-2 bg-[#e8d5ad]/70">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="border border-[#9e7d47] bg-[#d8c499] p-0.5 shrink-0">
              <HeroSpriteThumb
                advClass={v.advClass}
                race={v.race}
                cloakColor={v.cloakColor}
                skinColor={v.skinColor}
                hairColor={v.hairColor}
                mountLevel={v.mountLevel}
                size={46}
              />
            </div>
            <div className="min-w-0 flex-1">
              {editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draftName.trim()) onRenameVisitor(v.id, draftName);
                    setEditing(false);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    autoFocus
                    type="text"
                    maxLength={36}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setEditing(false);
                    }}
                    className="w-full px-1.5 py-0.5 text-sm font-semibold bg-[#fff8e6] border border-[#8f6f3b] text-[#2b1f13] focus:outline-none focus:ring-1 focus:ring-amber-600"
                  />
                  <button
                    type="submit"
                    title="Salvar nome"
                    className="p-1 bg-emerald-800 text-white hover:bg-emerald-700 cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1">
                  <h2 className="font-display font-bold text-base text-[#2b1f13] truncate">
                    {v.name}
                  </h2>
                  <button
                    onClick={() => {
                      setDraftName(v.name);
                      setEditing(true);
                    }}
                    title="Renomear aventureiro"
                    className="p-0.5 hover:bg-black/10 text-[#6e532e] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="text-[11px] text-[#634c2e] mt-0.5 flex flex-wrap items-center gap-1">
                <span>{v.tier}</span>
                <span>·</span>
                <span>{v.advClass}</span>
                <span>·</span>
                <span className="font-mono-num">Nv. {v.level}</span>
              </div>
              <div className="text-[11px] text-[#755c3c]">
                {v.race} · {v.gender}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => onToggleFavorite(v.id)}
              title={v.isFavorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
              className={`p-1 transition-colors cursor-pointer ${
                v.isFavorite
                  ? 'text-amber-600 hover:bg-amber-600/15'
                  : 'text-[#6e5a3d] hover:bg-black/10 hover:text-amber-700'
              }`}
            >
              <Star className={`w-4 h-4 ${v.isFavorite ? 'fill-amber-500' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1 hover:bg-black/10 text-[#4d3b23] cursor-pointer"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-xs">
          {/* Status line */}
          <div className="flex items-center justify-between text-[11px] pb-2 border-b border-[#b59761]/35">
            <span className="font-semibold text-[#3d2d1b]">
              {v.alive ? v.activityLabel : `Caído (${v.deathCause || 'Desconhecido'})`}
            </span>
            {v.alive && (
              <button
                onClick={() => onFocusPos(v.x, v.y)}
                className="text-[#785322] underline hover:text-[#4d3210] cursor-pointer shrink-0"
              >
                Centralizar
              </button>
            )}
          </div>

          {/* Core bars */}
          <div className="space-y-2">
            <div>
              <div className="flex justify-between text-[11px] mb-0.5">
                <span className="flex items-center gap-1"><Heart className="w-3 h-3 text-rose-700" /> Vida</span>
                <span className="font-mono-num">{Math.round(v.hp)}/{v.maxHp}</span>
              </div>
              <div className="h-1.5 bg-[#cbb58d] overflow-hidden">
                <div
                  className="h-full bg-rose-700 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, (v.hp / v.maxHp) * 100))}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[10.5px] mb-0.5">
                  <span>Energia</span>
                  <span className="font-mono-num">{Math.round(v.energy)}%</span>
                </div>
                <div className="h-1.5 bg-[#cbb58d] overflow-hidden">
                  <div className="h-full bg-emerald-700" style={{ width: `${v.energy}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10.5px] mb-0.5">
                  <span>Humor</span>
                  <span className="font-mono-num">{Math.round(v.mood)}%</span>
                </div>
                <div className="h-1.5 bg-[#cbb58d] overflow-hidden">
                  <div className="h-full bg-amber-600" style={{ width: `${v.mood}%` }} />
                </div>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[10.5px] mb-0.5">
                <span>Experiência</span>
                <span className="font-mono-num">{Math.round(v.xp)}/{v.xpToNext}</span>
              </div>
              <div className="h-1.5 bg-[#cbb58d] overflow-hidden">
                <div
                  className="h-full bg-sky-700"
                  style={{ width: `${Math.min(100, (v.xp / v.xpToNext) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Wealth & Prestige */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#b59761]/35 text-center">
            <div>
              <div className="text-[10px] text-[#6b5437]">Ouro</div>
              <div className="font-mono-num font-bold text-[#2f2214]">{Math.round(v.gold)}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#6b5437]">Prestígio</div>
              <div className="font-mono-num font-bold text-[#2f2214]">{v.prestige}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#6b5437]">Ressurr.</div>
              <div className="font-mono-num font-bold text-[#2f2214]">{v.resurrectionCount}×</div>
            </div>
          </div>

          {/* Resurrection Panel if DEAD */}
          {!v.alive && (
            <div className="p-2.5 bg-[#dfd0b0] border border-[#9c6a4a]/60 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#7a2323]">
                <Skull className="w-4 h-4" />
                <span>Aguardando Ressurreição</span>
              </div>
              {builtTemples.length === 0 ? (
                <p className="text-[11px] text-[#5c4329]">
                  Construa um templo (Solaris, Sylvanis, Noctra ou Fênix) para ressuscitar heróis.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {builtTemples.map((t) => {
                    const def = BUILDINGS[t.defId];
                    const cost = def.resurrectCost!;
                    const ok = canAfford(gameState.resources, cost);
                    return (
                      <button
                        key={t.id}
                        disabled={!ok}
                        onClick={() => onResurrect(v.id, t.id)}
                        className={`w-full text-left px-2.5 py-1.5 border text-[11px] transition-colors ${
                          ok
                            ? 'bg-[#f7ebd1] border-[#8f6f3b] hover:bg-[#fff6e0] cursor-pointer'
                            : 'bg-[#d8c8a8] border-[#9e8a69] opacity-65 cursor-not-allowed'
                        }`}
                      >
                        <div className="font-semibold flex justify-between">
                          <span>{def.shortName}</span>
                          <span className="font-mono-num">
                            {cost.gold}o · {cost.essence}e
                          </span>
                        </div>
                        <div className="text-[10px] text-[#664f33]">
                          {def.resurrectLevelLoss ? `-${def.resurrectLevelLoss} Nv.` : 'Mantém nível'}
                          {def.resurrectPrestigeLoss ? ` · -${def.resurrectPrestigeLoss} prest.` : ' · sem perda'}
                          {def.resurrectCurseChance ? ' · risco de maldição' : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Equipment */}
          <div className="pt-2 border-t border-[#b59761]/35 space-y-1">
            <div className="font-display text-[11px] font-bold text-[#523d23]">Equipamento</div>
            <div className="flex justify-between"><span>Arma</span><span className="font-medium text-right">{v.weaponName} (Nv.{v.weaponLevel})</span></div>
            <div className="flex justify-between"><span>Armadura</span><span className="font-medium text-right">{v.armorName} (Nv.{v.armorLevel})</span></div>
            <div className="flex justify-between"><span>Montaria</span><span className="font-medium text-right">{v.mountName}</span></div>
            <div className="flex justify-between"><span>Poções</span><span className="font-mono-num">{v.potions}</span></div>
            <div className="flex justify-between"><span>Masmorras / Missões</span><span className="font-mono-num">{v.dungeonsCleared} / {v.questsCompleted}</span></div>
            <div className="flex justify-between"><span>Monstros derrotados</span><span className="font-mono-num font-bold text-rose-900">{v.monstersDefeated || 0}</span></div>
          </div>

          {/* Blessings & Curses */}
          {(v.blessings.length > 0 || v.curses.length > 0) && (
            <div className="pt-2 border-t border-[#b59761]/35 space-y-1">
              <div className="font-display text-[11px] font-bold text-[#523d23]">Bênçãos e Maldições</div>
              {v.blessings.map((bl, idx) => (
                <div key={idx} className="text-[11px] text-emerald-900">
                  ✦ {bl.name} (até Dia {bl.expiresAtDay})
                </div>
              ))}
              {v.curses.map((c, idx) => (
                <div key={idx} className="text-[11px] text-rose-800">
                  ▲ {c.name} (procure um templo!)
                </div>
              ))}
            </div>
          )}

          {/* Party (Bando) */}
          <div className="pt-2 border-t border-[#b59761]/35 space-y-1">
            <div className="font-display text-[11px] font-bold text-[#523d23] flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              <span>{party ? party.name : 'Sem Bando (Solo)'}</span>
            </div>
            {party && partyMembers.length > 0 && (
              <div className="space-y-1 mt-1">
                {partyMembers.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onSelectEntity({ type: 'visitor', id: m.id })}
                    className="w-full text-left flex items-center justify-between px-2 py-1 bg-black/5 hover:bg-black/10 text-[11px] cursor-pointer"
                  >
                    <span className="truncate">{m.name}</span>
                    <span className="text-[#634c2e] shrink-0 ml-1">
                      {m.alive ? `${m.advClass} Nv.${m.level}` : 'Caído'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Thoughts */}
          <div className="pt-2 border-t border-[#b59761]/35 space-y-1.5">
            <div className="font-display text-[11px] font-bold text-[#523d23]">Pensamentos Recentes</div>
            {v.thoughts.slice(0, 4).map((th, i) => (
              <div key={i} className="text-[11px] text-[#4c3a24] leading-snug">
                <span className="text-[#806542] font-mono-num">D{th.day} · </span>
                {th.text}
              </div>
            ))}
          </div>
        </div>
      </aside>
    );
  }

  // === BUILDING / DUNGEON INSPECTOR ===
  if (selected.type === 'building') {
    const b = gameState.buildings.find((x) => x.id === selected.id);
    if (!b) return null;
    const def = BUILDINGS[b.defId];
    if (!def) return null;
    const occupants = b.occupantIds
      .map((id) => gameState.visitors.find((v) => v.id === id))
      .filter((x): x is NonNullable<typeof x> => !!x);

    // Find next dungeon unlocked by THIS dungeon
    const unlocksNextId = DUNGEON_ORDER.find((id) => BUILDINGS[id].unlockReq?.dungeonType === b.defId);
    const unlocksNextDef = unlocksNextId ? BUILDINGS[unlocksNextId] : null;
    const nextStatus = unlocksNextId ? getDungeonUnlockStatus(gameState, unlocksNextId) : null;

    return (
      <aside className="pointer-events-auto parchment-panel fixed top-16 left-3 max-h-[75vh] w-[300px] md:w-[320px] z-30 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#b59761]/50 flex items-start justify-between gap-2 bg-[#e8d5ad]/70">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="border border-[#9e7d47] bg-[#d8c499] p-0.5 shrink-0">
              <BuildingSpriteThumb defId={b.defId} size={46} />
            </div>
            <div className="min-w-0 flex-1">
              {editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onRenameBuilding(b.id, draftName);
                    setEditing(false);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    autoFocus
                    type="text"
                    maxLength={42}
                    placeholder={def.name}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setEditing(false);
                    }}
                    className="w-full px-1.5 py-0.5 text-sm font-semibold bg-[#fff8e6] border border-[#8f6f3b] text-[#2b1f13] focus:outline-none focus:ring-1 focus:ring-amber-600"
                  />
                  <button
                    type="submit"
                    title="Salvar nome (deixe vazio para restaurar padrão)"
                    className="p-1 bg-emerald-800 text-white hover:bg-emerald-700 cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1">
                  <h2 className="font-display font-bold text-base text-[#2b1f13] truncate">
                    {getBuildingDisplayName(b)}
                  </h2>
                  <button
                    onClick={() => {
                      setDraftName(b.customName || def.name);
                      setEditing(true);
                    }}
                    title="Renomear construção"
                    className="p-0.5 hover:bg-black/10 text-[#6e532e] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {b.customName && (
                <div className="text-[10.5px] text-[#7a5d36] font-medium">
                  Tipo: {def.name}
                </div>
              )}
              <div className="text-[11px] text-[#634c2e] mt-0.5">
                {def.category === 'dungeon'
                  ? `${def.floors} andares · Nv. ${def.recommendedMinLevel}-${def.recommendedMaxLevel}`
                  : def.deityName
                  ? def.deityName
                  : def.description}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-black/10 text-[#4d3b23] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-xs">
          {!def.isSpecial && def.category !== 'decor' && (
            <>
              {!b.isOpen && b.closedByEvent && (
                <div className="p-2 bg-rose-900/20 border-2 border-rose-700 text-[11px] text-rose-950 font-semibold animate-pulse">
                  ⚠ Fechado por ataque de monstro! Clique em <strong>Reabrir</strong> abaixo para retomar o funcionamento.
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => onToggleBuildingOpen(b.id)}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    b.isOpen
                      ? 'bg-emerald-800 text-white hover:bg-emerald-700'
                      : 'bg-rose-700 text-white hover:bg-rose-600 ring-2 ring-amber-400'
                  }`}
                >
                  {b.isOpen ? 'Aberto' : 'Reabrir Local'}
                </button>
                <div className="text-right font-mono-num text-[11px] text-[#5c462b]">
                  Manutenção: {def.upkeepPerDay}o/dia
                </div>
              </div>

              {/* Fee control (hidden for wood-gathering sites which pay wages instead!) */}
              {def.woodYield ? (
                <div className="pt-2 border-t border-[#b59761]/35 space-y-2">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <span className="flex items-center gap-1 font-semibold">
                        <Trees className="w-3.5 h-3.5 text-emerald-800" />
                        Pagamento por madeira
                      </span>
                      <span className="font-mono-num font-bold">{b.woodWage ?? def.defaultWoodWage ?? 14} ouro</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={b.woodWage ?? def.defaultWoodWage ?? 14}
                      onChange={(e) => onSetWoodWage(b.id, Number(e.target.value))}
                      className="w-full accent-emerald-800 cursor-pointer"
                    />
                    <div className="text-[10.5px] text-[#594326] mt-0.5 leading-snug">
                      {getWoodInterestLabel(b.woodWage ?? def.defaultWoodWage ?? 14)}
                    </div>
                  </div>
                  <div className="p-2 bg-[#dfd0b0] border border-[#9c7d48]/50 text-[11px] space-y-0.5">
                    <div className="flex justify-between">
                      <span>Rendimento por viagem</span>
                      <span className="font-mono-num font-bold text-emerald-900">+{def.woodYield} mat.</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total coletado aqui</span>
                      <span className="font-mono-num font-bold">{b.woodGathered || 0} mat.</span>
                    </div>
                    <div className="text-[10.5px] text-[#6e3b24] pt-0.5">
                      Risco de monstros fracos: {Math.round((def.woodDanger || 0) * 100)}%
                    </div>
                  </div>
                </div>
              ) : def.passiveIntervalSec ? (
                <div className="pt-2 border-t border-[#b59761]/35 space-y-1.5">
                  <div className="p-2 bg-[#dfd0b0] border border-[#9c7d48]/50 text-[11px] space-y-1">
                    <div className="font-semibold text-[#3b2b18]">
                      Produção automática (a cada {def.passiveIntervalSec}s)
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono-num font-bold">
                      {def.passiveGold ? <span className="text-amber-900">+{def.passiveGold} ouro</span> : null}
                      {def.passiveMaterials ? <span className="text-emerald-900">+{def.passiveMaterials} mat.</span> : null}
                      {def.passiveEssence ? <span className="text-purple-900">+{def.passiveEssence} ess.</span> : null}
                    </div>
                    <div className="pt-1 border-t border-[#9c7d48]/30 flex justify-between text-[10.5px]">
                      <span>Status</span>
                      <span className={b.isOpen ? 'text-emerald-900 font-semibold' : 'text-rose-800 font-bold'}>
                        {b.isOpen ? `Próxima coleta em ${Math.ceil(b.prodTimer ?? def.passiveIntervalSec)}s` : 'Parado (fechado)'}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[#5c462b] font-mono-num">
                      Total extraído: {b.totalProducedGold || 0}o · {b.totalProducedMaterials || 0}m · {b.totalProducedEssence || 0}e
                    </div>
                  </div>
                </div>
              ) : (
                <div className="pt-2 border-t border-[#b59761]/35">
                  <div className="flex justify-between items-center mb-1">
                    <span className="flex items-center gap-1 font-semibold">
                      <Coins className="w-3.5 h-3.5 text-amber-700" />
                      {def.isBoatDock ? 'Aluguel do barco' : 'Taxa de uso'}
                    </span>
                    <span className="font-mono-num font-bold">{b.fee} ouro</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(50, Math.round(def.defaultFee * 2.5))}
                    value={b.fee}
                    onChange={(e) => onSetBuildingFee(b.id, Number(e.target.value))}
                    className="w-full accent-amber-700 cursor-pointer"
                  />
                  {def.isBoatDock && (
                    <div className={`text-[10.5px] mt-1 ${hasAdjacentWater(gameState, b.x, b.y) ? 'text-emerald-900' : 'text-rose-800 font-semibold'}`}>
                      {hasAdjacentWater(gameState, b.x, b.y)
                        ? 'Acesso à água confirmado · barcos em operação!'
                        : 'Sem água adjacente — escave água ao lado!'}
                    </div>
                  )}
                </div>
              )}

              {/* Performance metrics */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#b59761]/35 text-center">
                <div>
                  <div className="text-[10px] text-[#6b5437]">Visitas</div>
                  <div className="font-mono-num font-bold">{b.totalVisits}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#6b5437]">{def.woodYield ? 'Pago' : 'Receita'}</div>
                  <div className="font-mono-num font-bold">{b.totalRevenue}o</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#6b5437]">Dentro</div>
                  <div className="font-mono-num font-bold">
                    {b.occupantIds.length}/{def.capacity}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Dungeon specifics */}
          {def.category === 'dungeon' && (
            <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/50 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-[#3d2518]">
                <Swords className="w-3.5 h-3.5" />
                <span>Chefe: {def.bossName}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div>
                  <div className="text-[10px] text-[#634c2e]">Vitórias</div>
                  <div className="font-mono-num font-bold text-emerald-900">{b.clears}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#634c2e]">Recuos</div>
                  <div className="font-mono-num font-bold text-amber-900">{b.failures}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#634c2e]">Quedas</div>
                  <div className="font-mono-num font-bold text-rose-900">{b.deaths}</div>
                </div>
              </div>
              <div className="text-[10.5px] text-[#5c462b] pt-1">
                Espólio herói: {def.rewardGoldMin}–{def.rewardGoldMax}o · Parque ganha +{def.essenceDrop} Essência
              </div>
              {unlocksNextDef && nextStatus && (
                <div className="pt-1.5 border-t border-[#9c7d48]/35 text-[10.5px]">
                  <div className="font-semibold text-[#3d2c16]">
                    {nextStatus.unlocked
                      ? `✓ Desbloqueou ${unlocksNextDef.name}`
                      : `Próxima: ${unlocksNextDef.name}`}
                  </div>
                  {!nextStatus.unlocked && (
                    <div className="text-[#664e2e] font-mono-num">
                      Superada: {nextStatus.currentClears}/{nextStatus.neededClears}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Temple info */}
          {def.canResurrect && def.resurrectCost && (
            <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/50 text-[11px] space-y-1">
              <div className="font-semibold flex items-center gap-1">
                <Church className="w-3.5 h-3.5" />
                <span>Ritual de Ressurreição</span>
              </div>
              <div>
                Custo: <span className="font-mono-num font-semibold">{def.resurrectCost.gold}o · {def.resurrectCost.essence}e</span>
              </div>
              <div className="text-[#5c462b]">
                {def.resurrectLevelLoss ? `Perda: -${def.resurrectLevelLoss} nível` : 'Preserva nível'}
                {def.resurrectPrestigeLoss ? ` · -${def.resurrectPrestigeLoss} prestígio` : ' · preserva prestígio'}
                {def.resurrectCurseChance ? ' · chance de maldição' : ''}
              </div>
              {def.blessingName && (
                <div className="text-emerald-900">
                  <Sparkles className="w-3 h-3 inline mr-1" />
                  {def.blessingName} (remove maldições)
                </div>
              )}
            </div>
          )}

          {/* Special: Cemitério dos Caídos */}
          {b.defId === 'cemiterio' && (() => {
            const fallenList = gameState.visitors.filter((v) => !v.alive);
            return (
              <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/60 space-y-2">
                <div className="font-semibold flex items-center justify-between text-[#5c2121]">
                  <span className="flex items-center gap-1"><Skull className="w-3.5 h-3.5" /> Almas Aguardando</span>
                  <span className="font-mono-num">{fallenList.length}</span>
                </div>
                {fallenList.length === 0 ? (
                  <p className="text-[11px] text-[#5c462b]">Nenhum herói caído no momento.</p>
                ) : (
                  <div className="space-y-1">
                    {fallenList.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => onSelectEntity({ type: 'visitor', id: f.id })}
                        className="w-full text-left px-2 py-1 bg-black/5 hover:bg-black/15 flex justify-between cursor-pointer text-[11px]"
                      >
                        <span className="font-medium text-[#7a2323] truncate">{f.name}</span>
                        <span className="text-[#5c462b] font-mono-num shrink-0 ml-1">Nv.{f.level}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Special: Portão Real */}
          {b.defId === 'portao_real' && (() => {
            const questing = gameState.visitors.filter((v) => v.alive && v.state === 'ON_QUEST');
            const aliveTotal = gameState.visitors.filter((v) => v.alive).length;
            return (
              <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/60 space-y-2">
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div>
                    <div className="text-[10px] text-[#6b5437]">No Parque</div>
                    <div className="font-mono-num font-bold text-[#2b1f13]">{aliveTotal}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#6b5437]">Em Missão</div>
                    <div className="font-mono-num font-bold text-[#2b1f13]">{questing.length}</div>
                  </div>
                </div>
                {questing.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-[#9c7d48]/40">
                    <div className="text-[10.5px] font-semibold text-[#523d23]">Aventureiros em Missão Externa</div>
                    {questing.slice(0, 6).map((q) => (
                      <button
                        key={q.id}
                        onClick={() => onSelectEntity({ type: 'visitor', id: q.id })}
                        className="w-full text-left px-2 py-1 bg-black/5 hover:bg-black/15 flex justify-between cursor-pointer text-[11px]"
                      >
                        <span className="truncate">{q.name}</span>
                        <span className="text-[#634c2e] font-mono-num shrink-0 ml-1">{q.advClass} Nv.{q.level}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Decor management info */}
          {!def.isSpecial && def.category === 'decor' && (
            <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/60 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>Bônus de Prestígio</span>
                <span className="font-mono-num font-bold text-emerald-900">+{def.decorPrestige || 0}</span>
              </div>
              <div className="flex justify-between">
                <span>Manutenção</span>
                <span className="font-mono-num">{def.upkeepPerDay}o/dia</span>
              </div>
              <p className="text-[#5c462b] pt-1 leading-snug">{def.description}</p>
            </div>
          )}

          {/* Current occupants */}
          {occupants.length > 0 && (
            <div className="pt-2 border-t border-[#b59761]/35 space-y-1">
              <div className="font-display text-[11px] font-bold text-[#523d23]">No Local</div>
              {occupants.map((o) => (
                <button
                  key={o.id}
                  onClick={() => onSelectEntity({ type: 'visitor', id: o.id })}
                  className="w-full text-left px-2 py-1 bg-black/5 hover:bg-black/10 flex justify-between cursor-pointer text-[11px]"
                >
                  <span>{o.name}</span>
                  <span className="text-[#634c2e]">{o.advClass} Nv.{o.level}</span>
                </button>
              ))}
            </div>
          )}

          {!def.isSpecial && (
            <div className="pt-2 border-t border-[#b59761]/35">
              <button
                onClick={() => onDemolishBuilding(b.x, b.y)}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 bg-rose-900/15 hover:bg-rose-900/25 text-rose-900 font-semibold text-xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Demolir (devolve 45%)
              </button>
            </div>
          )}
        </div>
      </aside>
    );
  }

  // === EXPANSION SECTOR INSPECTOR ===
  if (selected.type === 'sector') {
    const sector = gameState.sectors.find((s) => s.id === selected.id);
    if (!sector) return null;
    const avail = isSectorAvailable(gameState, sector);
    const cost = getSectorCost(sector, gameState.difficulty);
    const ok = avail && canAfford(gameState.resources, cost);

    return (
      <aside className="pointer-events-auto parchment-panel fixed top-16 left-3 w-[300px] z-30 overflow-hidden">
        <div className="px-4 py-3 border-b border-[#b59761]/50 flex items-start justify-between gap-2 bg-[#e8d5ad]/70">
          <div>
            <h2 className="font-display font-bold text-base text-[#2b1f13]">{sector.name}</h2>
            <div className="text-[11px] text-[#634c2e]">Área de Expansão</div>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-black/10 text-[#4d3b23] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-4 py-3 space-y-3 text-xs">
          <p className="text-[#4a3924] leading-relaxed">{sector.description}</p>
          <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/50 font-mono-num flex justify-between">
            <span>Custo</span>
            <span className="font-bold">
              {cost.gold}o · {cost.materials}m · {cost.essence}e
            </span>
          </div>
          {!avail && !sector.unlocked && (
            <p className="text-[11px] text-rose-800">
              Desbloqueie um setor adjacente antes de expandir para cá.
            </p>
          )}
          <button
            disabled={!ok}
            onClick={() => onExpandSector(sector.id)}
            className={`w-full py-2 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 ${
              ok
                ? 'bg-emerald-800 hover:bg-emerald-700 text-white cursor-pointer'
                : 'bg-[#cbb792] text-[#6b5a3f] cursor-not-allowed'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            Expandir Fronteira
          </button>
        </div>
      </aside>
    );
  }

  // === MONSTER INSPECTOR ===
  if (selected.type === 'monster') {
    const m = gameState.monsters.find((x) => x.id === selected.id);
    if (!m) return null;
    const def = MONSTER_DEFS[m.kind];
    const costs = getMonsterUpgradeCosts(m);
    const power = Math.round(getMonsterPower(m));
    const canLvl = canAfford(gameState.resources, costs.level);
    const canPack = canAfford(gameState.resources, costs.pack);
    const canWpn = canAfford(gameState.resources, costs.weapon);
    const canArm = canAfford(gameState.resources, costs.armor);
    const investedGold = Math.round(m.investedGold || 0);

    return (
      <aside className="pointer-events-auto parchment-panel fixed top-16 left-3 max-h-[78vh] w-[300px] md:w-[320px] z-30 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#b59761]/50 flex items-start justify-between gap-2 bg-[#e8d5ad]/70">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="border border-[#9e7d47] bg-[#d8c499] p-0.5 shrink-0">
              <MonsterSpriteThumb
                kind={m.kind}
                weaponLevel={m.weaponLevel}
                armorLevel={m.armorLevel}
                size={46}
              />
            </div>
            <div className="min-w-0 flex-1">
              {editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draftName.trim()) onRenameMonster(m.id, draftName);
                    setEditing(false);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    autoFocus
                    type="text"
                    maxLength={36}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setEditing(false);
                    }}
                    className="w-full px-1.5 py-0.5 text-sm font-semibold bg-[#fff8e6] border border-[#8f6f3b] text-[#2b1f13] focus:outline-none focus:ring-1 focus:ring-amber-600"
                  />
                  <button
                    type="submit"
                    className="p-1 bg-emerald-800 text-white hover:bg-emerald-700 cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1">
                  <h2 className="font-display font-bold text-base text-[#2b1f13] truncate">
                    {m.name}
                  </h2>
                  <button
                    onClick={() => {
                      setDraftName(m.name);
                      setEditing(true);
                    }}
                    title="Renomear monstro"
                    className="p-0.5 hover:bg-black/10 text-[#6e532e] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="text-[11px] text-[#634c2e] mt-0.5">
                {m.isCalamity ? <span className="font-bold text-purple-900">CALAMIDADE (2 cél.) · </span> : ''}
                {m.isEvent ? 'Ameaça de Evento · ' : ''}
                {m.isAquatic ? 'Aquático' : 'Terrestre'} · Nv. {m.level}
              </div>
              <div className="text-[11px] text-[#755c3c]">
                {m.isCalamity ? `Titã Solitário · Poder ${power}` : `Bando ×${m.packSize} · Poder ${power}`}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-black/10 text-[#4d3b23] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-xs">
          <div className="flex items-center justify-between text-[11px] pb-2 border-b border-[#b59761]/35">
            <div className="space-y-0.5">
              <div className="font-semibold text-[#3d2d1b]">
                Espólio: {def.essenceDrop}e · {def.goldDrop * m.packSize}o p/ herói
              </div>
              <div className="text-[10.5px] text-[#6e501f] font-medium">
                Ouro investido: <span className="font-mono-num font-bold">{investedGold}o</span>{' '}
                (dividido entre vivos)
              </div>
            </div>
            <button
              onClick={() => onFocusPos(m.x, m.y)}
              className="text-[#785322] underline hover:text-[#4d3210] cursor-pointer shrink-0"
            >
              Centralizar
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-[10px] text-[#6b5437]">Vida</div>
              <div className="font-mono-num font-bold">{m.maxHp}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#6b5437]">Heróis derr.</div>
              <div className="font-mono-num font-bold text-rose-900">{m.kills}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#6b5437]">Tempo vivo</div>
              <div className="font-mono-num font-bold text-amber-900">{Math.floor(m.ageSeconds || 0)}s</div>
            </div>
          </div>

          <div className="p-2 bg-[#ead2c4] border border-[#9c4c3f]/50 text-[10.5px] space-y-0.5 text-[#5c2119]">
            <div className="font-semibold">Ameaça ativa — estrago crescente</div>
            <div className="flex justify-between">
              <span>Recursos roubados</span>
              <span className="font-mono-num font-semibold">
                {m.stolenGold || 0}o · {m.stolenMaterials || 0}m · {m.stolenEssence || 0}e
              </span>
            </div>
            <div className="flex justify-between">
              <span>Instalações fechadas</span>
              <span className="font-mono-num font-semibold">{m.buildingsClosedCount || 0}/2</span>
            </div>
          </div>

          {/* Upgrades: Nível, Bando, Arma, Armadura */}
          <div className="pt-2 border-t border-[#b59761]/35 space-y-2">
            <div className="font-display text-[11px] font-bold text-[#523d23]">Evolução & Equipamentos</div>

            <button
              disabled={!canLvl}
              onClick={() => onUpgradeMonsterLevel(m.id)}
              className={`w-full text-left px-2.5 py-1.5 border text-[11px] flex justify-between items-center ${
                canLvl
                  ? 'bg-[#f7ebd1] border-[#8f6f3b] hover:bg-[#fff6e0] cursor-pointer'
                  : 'bg-[#d8c8a8] border-[#9e8a69] opacity-65 cursor-not-allowed'
              }`}
            >
              <span className="font-semibold">Evoluir Nível (Nv.{m.level})</span>
              <span className="font-mono-num">{costs.level.gold}o · {costs.level.essence}e</span>
            </button>

            {!m.isCalamity && (
              <button
                disabled={!canPack}
                onClick={() => onUpgradeMonsterPack(m.id)}
                className={`w-full text-left px-2.5 py-1.5 border text-[11px] flex justify-between items-center ${
                  canPack
                    ? 'bg-[#f7ebd1] border-[#8f6f3b] hover:bg-[#fff6e0] cursor-pointer'
                    : 'bg-[#d8c8a8] border-[#9e8a69] opacity-65 cursor-not-allowed'
                }`}
              >
                <span className="font-semibold">Aumentar Bando (×{m.packSize})</span>
                <span className="font-mono-num">
                  {costs.pack.gold}o · {costs.pack.essence}e
                </span>
              </button>
            )}

            <button
              disabled={!canWpn}
              onClick={() => onUpgradeMonsterGear(m.id, 'weapon')}
              className={`w-full text-left px-2.5 py-1.5 border text-[11px] flex justify-between items-center ${
                canWpn
                  ? 'bg-[#f7ebd1] border-[#8f6f3b] hover:bg-[#fff6e0] cursor-pointer'
                  : 'bg-[#d8c8a8] border-[#9e8a69] opacity-65 cursor-not-allowed'
              }`}
            >
              <span className="font-semibold">Arma / Garras (Nv.{m.weaponLevel})</span>
              <span className="font-mono-num">
                {costs.weapon.gold}o · {costs.weapon.materials}m · {costs.weapon.essence}e
              </span>
            </button>

            <button
              disabled={!canArm}
              onClick={() => onUpgradeMonsterGear(m.id, 'armor')}
              className={`w-full text-left px-2.5 py-1.5 border text-[11px] flex justify-between items-center ${
                canArm
                  ? 'bg-[#f7ebd1] border-[#8f6f3b] hover:bg-[#fff6e0] cursor-pointer'
                  : 'bg-[#d8c8a8] border-[#9e8a69] opacity-65 cursor-not-allowed'
              }`}
            >
              <span className="font-semibold">Armadura / Couro (Nv.{m.armorLevel})</span>
              <span className="font-mono-num">
                {costs.armor.gold}o · {costs.armor.materials}m · {costs.armor.essence}e
              </span>
            </button>
          </div>

          <div className="pt-2 border-t border-[#b59761]/35">
            <button
              onClick={() => onRemoveMonster(m.id)}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 bg-rose-900/15 hover:bg-rose-900/25 text-rose-900 font-semibold text-xs transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {m.isEvent ? 'Remover Ameaça' : 'Dispensar (devolve 40%)'}
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // Silence unused Shield icon warning if needed
  void Shield;
  return null;
};
