import React, { useEffect, useState } from 'react';
import {
  Check,
  Church,
  Coins,
  Crown,
  Dices,
  Heart,
  Move,
  Pencil,
  Skull,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Trees,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  ATTR_ORDER,
  ATTR_SHORT,
  BUILDINGS,
  DIFFICULTIES,
  DUNGEON_ORDER,
  GATE_STYLE_DEFS,
  GATE_THEME_DEFS,
  MONSTER_DEFS,
  formatGold,
} from '../game/catalog';
import { ClanEmblem } from './ClanEmblem';
import { GoldAmount } from './GoldAmount';
import {
  canAfford,
  findMergeCandidate,
  getAttrMod,
  getBuildingDisplayName,
  getBuildingEffectiveStats,
  getClanById,
  getDungeonEffectiveStats,
  getDungeonUnlockStatus,
  getDungeonUpgradeCosts,
  getEffectiveAttr,
  getLightningEssenceCost,
  getLightningUpgradeCost,
  getMonsterLightningDC,
  getMonsterPower,
  getMonsterUpgradeCosts,
  getSectorCost,
  getWildlifeUpgradeCost,
  getWoodInterestLabel,
  hasAdjacentWater,
  isSectorAvailable,
} from '../game/engine';
import { GameState, GateArchStyle, GateThemeId, SelectedEntity } from '../game/types';
import { BuildingSpriteThumb, HeroSpriteThumb, MonsterSpriteThumb } from './SpriteThumb';

const SWATCH_COLORS = ['#c4453a', '#3574c4', '#38995a', '#c99732', '#7e49b8', '#2f969e'];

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
  onCastLightning: (monsterId: string) => void;
  onUpgradeLightning: () => void;
  onUpgradeMonsterLevel: (monsterId: string) => void;
  onUpgradeMonsterPack: (monsterId: string) => void;
  onUpgradeMonsterGear: (monsterId: string, slot: 'weapon' | 'armor') => void;
  onSetVisitorCloakColor: (visitorId: string, color: string) => void;
  onSetVisitorTitle: (visitorId: string, title: string) => void;
  onSetBuildingBannerColor: (buildingId: string, color?: string) => void;
  onSetGateTheme: (buildingId: string, theme: GateThemeId) => void;
  onSetGateStyle: (buildingId: string, style: GateArchStyle) => void;
  onSetMonsterTint: (monsterId: string, color?: string) => void;
  onUpgradeDungeon: (buildingId: string, kind: 'floor' | 'boss' | 'treasure' | 'trap') => void;
  onMergeBuilding: (buildingId: string, neighborId?: string) => void;
  onUpgradeWildlife: (buildingId: string) => void;
  onPickUpEntity: (ent: { type: 'visitor' | 'building'; id: string }) => void;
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
  onCastLightning,
  onUpgradeLightning,
  onUpgradeMonsterLevel,
  onUpgradeMonsterPack,
  onUpgradeMonsterGear,
  onSetVisitorCloakColor,
  onSetVisitorTitle,
  onSetBuildingBannerColor,
  onSetGateTheme,
  onSetGateStyle,
  onSetMonsterTint,
  onUpgradeDungeon,
  onMergeBuilding,
  onUpgradeWildlife,
  onPickUpEntity,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');

  useEffect(() => {
    setEditing(false);
    setDraftName('');
    setEditingTitle(false);
    setDraftTitle('');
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

    const diceRolls = v.diceRolls || [];
    const statGear = v.statGear || [];

    return (
      <aside className="pointer-events-auto parchment-panel fixed z-30 flex flex-col overflow-hidden left-2 right-2 bottom-[102px] max-h-[56dvh] w-auto md:left-3 md:right-auto md:top-[96px] lg:top-16 md:bottom-24 md:max-h-[calc(100dvh-11rem)] md:w-[336px]">
        <div className="px-4 py-3 border-b border-[#b59761]/50 bg-[#e8d5ad]/70 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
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
              {editingTitle ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSetVisitorTitle(v.id, draftTitle);
                    setEditingTitle(false);
                  }}
                  className="flex items-center gap-1 mt-1"
                >
                  <input
                    autoFocus
                    type="text"
                    maxLength={28}
                    placeholder="Título / alcunha"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full px-1.5 py-0.5 text-[11px] bg-[#fff8e6] border border-[#8f6f3b] text-[#2b1f13]"
                  />
                  <button type="submit" className="p-0.5 bg-emerald-800 text-white cursor-pointer">
                    <Check className="w-3 h-3" />
                  </button>
                </form>
              ) : (
                <button
                  onClick={() => {
                    setDraftTitle(v.customTitle || '');
                    setEditingTitle(true);
                  }}
                  className="text-[10.5px] italic text-[#7a572a] hover:underline cursor-pointer"
                >
                  {v.customTitle ? `«${v.customTitle}»` : '+ Adicionar título'}
                </button>
              )}
              <div className="text-[11px] text-[#634c2e] mt-0.5 flex flex-wrap items-center gap-1">
                <span>{v.tier}</span>
                <span>·</span>
                <span>{v.advClass}</span>
                <span>·</span>
                <span className="font-mono-num">Nv. {v.level}</span>
              </div>
              <div className="text-[10.5px] text-[#755c3c]">
                {v.race} · {v.gender}
              </div>
              {v.clanId && (() => {
                const clan = getClanById(gameState, v.clanId);
                if (!clan) return null;
                const tenure = Math.max(0, gameState.day - (v.clanJoinedAtDay ?? gameState.day));
                const loyalty = v.clanLoyalty ?? 80;
                return (
                  <div className="mt-1 inline-flex items-center gap-1.5 px-1.5 py-0.5 bg-black/10 border border-[#9c7d48]/45 text-[10px]">
                    <ClanEmblem emblem={clan.emblem} color={clan.color} size={15} />
                    <span className="font-semibold text-[#3d2518]">{clan.name}</span>
                    <span className="font-mono-num text-[#634c2e]">{tenure}d</span>
                    <span className={`font-mono-num font-bold ${loyalty < 45 ? 'text-rose-800' : 'text-emerald-900'}`}>
                      {loyalty}%
                    </span>
                    {v.clanWantsSwitch && (
                      <span className="text-[9px] text-rose-800 font-bold">⇄</span>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {v.alive && gameState.tiles[Math.round(v.y)]?.[Math.round(v.x)]?.unlocked && (
                <button
                  onClick={() => onPickUpEntity({ type: 'visitor', id: v.id })}
                  title="Mover aventureiro pelo mapa"
                  className="p-1 text-[#5c4528] hover:bg-sky-700/15 hover:text-sky-900 transition-colors cursor-pointer"
                >
                  <Move className="w-4 h-4" />
                </button>
              )}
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

          {/* Large portrait showcase + cloak customization */}
          <div className="flex items-center gap-3">
            <div className="border-2 border-[#8f6f3b] bg-[#d8c499] p-1 shrink-0 shadow-inner">
              <HeroSpriteThumb
                advClass={v.advClass}
                race={v.race}
                cloakColor={v.cloakColor}
                skinColor={v.skinColor}
                hairColor={v.hairColor}
                mountLevel={v.mountLevel}
                size={88}
              />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5 text-[10.5px]">
              <div className="text-[#5c4528] font-semibold">Cor da capa</div>
              <div className="flex flex-wrap gap-1">
                {SWATCH_COLORS.map((col) => (
                  <button
                    key={col}
                    onClick={() => onSetVisitorCloakColor(v.id, col)}
                    title={`Capa ${col}`}
                    className={`w-4.5 h-4.5 border cursor-pointer ${
                      v.cloakColor === col ? 'border-[#2b1f13] ring-1 ring-amber-400 scale-110' : 'border-[#6e5a3d]'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
              {v.alive && (
                <button
                  onClick={() => onFocusPos(v.x, v.y)}
                  className="text-[#785322] underline hover:text-[#4d3210] cursor-pointer font-semibold"
                >
                  Centralizar no mapa
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-xs">
          {/* Status & RCT2 Desire line */}
          <div className="pb-2 border-b border-[#b59761]/35 space-y-1 text-[11px]">
            <div className="font-semibold text-[#3d2d1b]">
              {v.alive ? v.activityLabel : `Caído (${v.deathCause || 'Desconhecido'})`}
            </div>
            {v.alive && v.desireLabel && (
              <div className="text-[#6e4a1f]">
                Vontade: <span className="font-semibold">{v.desireLabel}</span>
              </div>
            )}
            {(v.debtGold || 0) > 0 && (
              <div className="p-1.5 bg-amber-900/15 border border-amber-800/40 text-amber-950 font-semibold">
                Dívida ao parque: <span className="font-mono-num">{v.debtGold}o</span> (descontada ao ganhar ouro)
              </div>
            )}
          </div>

          {/* Core needs bars (RCT2 style) */}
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
            <div className="grid grid-cols-3 gap-2">
              <div>
                <div className="flex justify-between text-[10px] mb-0.5">
                  <span>Energia</span>
                  <span className="font-mono-num">{Math.round(v.energy)}%</span>
                </div>
                <div className="h-1.5 bg-[#cbb58d] overflow-hidden">
                  <div className="h-full bg-emerald-700" style={{ width: `${v.energy}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] mb-0.5">
                  <span>Fome</span>
                  <span className="font-mono-num">{Math.round(v.hunger)}%</span>
                </div>
                <div className="h-1.5 bg-[#cbb58d] overflow-hidden">
                  <div
                    className={`h-full ${v.hunger > 70 ? 'bg-rose-700' : 'bg-orange-600'}`}
                    style={{ width: `${v.hunger}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] mb-0.5">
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

          {/* Wealth & Renown */}
          <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-[#b59761]/35 text-center">
            <div>
              <div className="text-[9.5px] text-[#6b5437]">Ouro</div>
              <div className="font-mono-num font-bold text-[#2f2214]">{Math.round(v.gold)}</div>
            </div>
            <div>
              <div className="text-[9.5px] text-[#6b5437]">Renome</div>
              <div className="font-mono-num font-bold text-amber-900">{v.renown || 0}</div>
            </div>
            <div>
              <div className="text-[9.5px] text-[#6b5437]">Prestígio</div>
              <div className="font-mono-num font-bold text-[#2f2214]">{v.prestige}</div>
            </div>
            <div>
              <div className="text-[9.5px] text-[#6b5437]">Ressurr.</div>
              <div className="font-mono-num font-bold text-[#2f2214]">{v.resurrectionCount}×</div>
            </div>
          </div>

          {/* RPG Attributes (3d6 + Gear) */}
          <div className="pt-2 border-t border-[#b59761]/35 space-y-1.5">
            <div className="font-display text-[11px] font-bold text-[#523d23]">Atributos (3d6)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {ATTR_ORDER.map((attr) => {
                const eff = getEffectiveAttr(v, attr);
                const base = v.attributes?.[attr] ?? 10;
                const bonus = eff - base;
                const mod = getAttrMod(eff);
                return (
                  <div
                    key={attr}
                    className="px-1.5 py-1 bg-[#dfd0b0] border border-[#9c7d48]/50 text-center"
                  >
                    <div className="text-[9.5px] font-bold text-[#5c462b]">{ATTR_SHORT[attr]}</div>
                    <div className="font-mono-num font-bold text-sm text-[#2b1f13] leading-tight">
                      {eff}
                      <span className="text-[10px] text-[#6e5226] ml-0.5">
                        ({mod >= 0 ? `+${mod}` : mod})
                      </span>
                    </div>
                    {bonus > 0 && (
                      <div className="text-[9px] text-purple-900 font-semibold">+{bonus} equip.</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Resurrection Panel if DEAD */}
          {!v.alive && (() => {
            const diffCfg = DIFFICULTIES[gameState.difficulty];
            const isHc = !!diffCfg.requiresResurrectRoll;
            const conMod = getAttrMod(getEffectiveAttr(v, 'constituicao'));
            return (
              <div className={`p-2.5 border space-y-2 ${v.permanentlyDead ? 'bg-[#d9c3c3] border-[#7a2323]/70' : 'bg-[#dfd0b0] border-[#9c6a4a]/60'}`}>
                <div className="flex items-center gap-1.5 font-semibold text-[#7a2323]">
                  <Skull className="w-4 h-4" />
                  <span>{v.permanentlyDead ? 'Morte Definitiva' : 'Aguardando Ressurreição'}</span>
                </div>
                {v.permanentlyDead ? (
                  <p className="text-[10.5px] text-[#5c2121]">
                    O ritual de ressurreição falhou no d20. A alma deste aventureiro partiu para sempre e não pode mais retornar.
                  </p>
                ) : (
                  <>
                    <p className="text-[10.5px] text-[#5c4329]">
                      {isHc ? (
                        <>
                          <strong>Modo Hardcore:</strong> role <strong>d20 + CON ({conMod >= 0 ? `+${conMod}` : conMod}) + templo</strong> contra <strong>CD {diffCfg.resurrectDc ?? 12}</strong>. Falhar causa <strong>morte definitiva</strong>!
                        </>
                      ) : (
                        <>
                          Ressurreição <strong>gratuita</strong>! Como o herói perdeu todo o ouro para quem o derrotou, precisará trabalhar em minas, bosques ou canalizadores para recomeçar.
                        </>
                      )}
                    </p>
                    {builtTemples.length === 0 ? (
                      <p className="text-[11px] text-[#5c4329]">
                        Construa um templo (Solaris, Sylvanis, Noctra ou Fênix) para ressuscitar heróis.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {builtTemples.map((t) => {
                          const def = BUILDINGS[t.defId];
                          const templeBonus =
                            def.deity === 'fenix' ? 2 : def.deity === 'solaris' || def.deity === 'noctra' ? 1 : 0;
                          return (
                            <button
                              key={t.id}
                              onClick={() => onResurrect(v.id, t.id)}
                              className={`w-full text-left px-2.5 py-1.5 border text-[11px] transition-colors cursor-pointer ${
                                isHc
                                  ? 'bg-[#f4dada] border-[#9e3c3c] hover:bg-[#fae8e8]'
                                  : 'bg-[#f7ebd1] border-[#8f6f3b] hover:bg-[#fff6e0]'
                              }`}
                            >
                              <div className="font-semibold flex justify-between">
                                <span>{def.shortName}</span>
                                <span className={`font-mono-num ${isHc ? 'text-[#7a2323]' : 'text-emerald-900'}`}>
                                  {isHc ? `Rolar d20 (+${templeBonus})` : 'Grátis'}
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
                  </>
                )}
              </div>
            );
          })()}

          {/* Equipment & Inventory */}
          <div className="pt-2 border-t border-[#b59761]/35 space-y-1">
            <div className="font-display text-[11px] font-bold text-[#523d23]">Equipamento & Inventário</div>
            <div className="flex justify-between"><span>Arma</span><span className="font-medium text-right">{v.weaponName} (Nv.{v.weaponLevel})</span></div>
            <div className="flex justify-between"><span>Armadura</span><span className="font-medium text-right">{v.armorName} (Nv.{v.armorLevel})</span></div>
            <div className="flex justify-between"><span>Montaria</span><span className="font-medium text-right">{v.mountName}</span></div>
            <div className="flex justify-between">
              <span>Vara de Pesca</span>
              <span className={v.hasFishingRod ? 'text-sky-900 font-semibold' : 'text-[#806b4f]'}>
                {v.hasFishingRod ? 'Sim' : 'Não'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Comida / Poções</span>
              <span className="font-mono-num">{v.rawMeat || 0} crua · {v.cookedMeals || 0} ass. · {v.potions} poç.</span>
            </div>
            {statGear.length > 0 && (
              <div className="pt-1 space-y-0.5">
                {statGear.map((g) => (
                  <div key={g.id} className="text-[10.5px] text-purple-950 font-medium">
                    ◆ {g.name} (+{g.bonus} {ATTR_SHORT[g.attribute]})
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between pt-1 border-t border-[#b59761]/25">
              <span>Masmorras / Missões</span>
              <span className="font-mono-num">{v.dungeonsCleared} / {v.questsCompleted}</span>
            </div>
            <div className="flex justify-between">
              <span>Monstros / Caças</span>
              <span className="font-mono-num font-bold text-rose-900">
                {v.monstersDefeated || 0} / {v.animalsHunted || 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Duelos (V / D)</span>
              <span className="font-mono-num">{v.duelsWon || 0} / {v.duelsLost || 0}</span>
            </div>
          </div>

          {/* EXCLUSIVE d20 Dice Rolls log — shown ONLY when adventurer is selected! */}
          <div className="pt-2 border-t border-[#b59761]/35 space-y-1.5">
            <div className="font-display text-[11px] font-bold text-[#523d23] flex items-center gap-1">
              <Dices className="w-3.5 h-3.5" />
              <span>Rolagens d20 Recentes</span>
            </div>
            {diceRolls.length === 0 ? (
              <div className="text-[10.5px] text-[#755c3c]">
                Nenhuma rolagem d20 registrada ainda.
              </div>
            ) : (
              <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                {diceRolls.slice(0, 12).map((r) => (
                  <div
                    key={r.id}
                    className={`px-2 py-1 border text-[10.5px] flex items-center justify-between gap-2 ${
                      r.success
                        ? 'bg-emerald-900/10 border-emerald-800/30 text-emerald-950'
                        : 'bg-rose-900/10 border-rose-800/30 text-rose-950'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {r.action}{r.isGroup ? ' (grupo)' : ''}
                      </div>
                      <div className="text-[9.5px] opacity-80 font-mono-num">
                        {ATTR_SHORT[r.attribute]} · d20:{r.die}
                        {r.modifier >= 0 ? `+${r.modifier}` : r.modifier}
                        {r.bonus ? `+${r.bonus}` : ''} = {r.total} (CD {r.dc})
                      </div>
                    </div>
                    <span className="font-bold shrink-0 text-[10px]">
                      {r.critical === 'crit'
                        ? 'CRÍT!'
                        : r.critical === 'fumble'
                        ? 'FALHA!'
                        : r.success
                        ? 'OK'
                        : '✕'}
                    </span>
                  </div>
                ))}
              </div>
            )}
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

    const dStats = def.category === 'dungeon' ? getDungeonEffectiveStats(b, gameState.day) : null;
    const dCosts = def.category === 'dungeon' ? getDungeonUpgradeCosts(b) : null;
    const eff = getBuildingEffectiveStats(gameState, b);
    const mergeCandidate = findMergeCandidate(gameState, b);
    const wlCost = def.wildlifeBreedKind ? getWildlifeUpgradeCost(b) : null;
    const wlAffordable = wlCost ? canAfford(gameState.resources, wlCost) : false;

    return (
      <aside className="pointer-events-auto parchment-panel fixed z-30 flex flex-col overflow-hidden left-2 right-2 bottom-[102px] max-h-[56dvh] w-auto md:left-3 md:right-auto md:top-[96px] lg:top-16 md:bottom-auto md:max-h-[calc(100dvh-11rem)] md:w-[336px]">
        <div className="px-4 py-3 border-b border-[#b59761]/50 bg-[#e8d5ad]/70 space-y-2">
          <div className="flex items-start justify-between gap-2">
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
                {dStats
                  ? `${dStats.floors} andares · Chefe Nv.${dStats.bossLevel} · ${Math.round(dStats.duration)}s`
                  : def.deityName
                  ? def.deityName
                  : def.description}
              </div>
              {b.clanId && (() => {
                const clan = getClanById(gameState, b.clanId);
                if (!clan) return null;
                return (
                  <div className="mt-1 inline-flex items-center gap-1.5 px-1.5 py-0.5 bg-black/10 border border-[#9c7d48]/45 text-[10px]">
                    <ClanEmblem emblem={clan.emblem} color={clan.color} size={15} />
                    <span className="font-semibold text-[#3d2518]">
                      {def.isClanBuilding ? `Clã: ${clan.name}` : `Domínio: ${clan.name}`}
                    </span>
                    {b.conqueredAtDay && !def.isClanBuilding && (
                      <span className="font-mono-num text-[#634c2e]">Dia {b.conqueredAtDay}</span>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {b.defId !== 'portao_real' && gameState.tiles[b.y]?.[b.x]?.unlocked && (
                <button
                  onClick={() => onPickUpEntity({ type: 'building', id: b.id })}
                  title="Mover / reposicionar instalação no mapa"
                  className="p-1 text-[#5c4528] hover:bg-sky-700/15 hover:text-sky-900 transition-colors cursor-pointer"
                >
                  <Move className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={onClose}
                className="p-1 hover:bg-black/10 text-[#4d3b23] cursor-pointer"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="border-2 border-[#8f6f3b] bg-[#d8c499] p-1 shrink-0 shadow-inner">
              <BuildingSpriteThumb
                defId={b.defId}
                size={90}
                bannerColor={b.bannerColor}
                mergeTier={eff.mergeTier}
                gateTheme={b.gateTheme}
                gateStyle={b.gateStyle}
              />
            </div>
            <div className="flex-1 space-y-1.5 text-[10.5px]">
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-[#5c4528]">Cor do estandarte</span>
                {!def.isSpecial && (
                  <span
                    className={`px-1.5 py-0.5 font-mono-num font-bold text-[9.5px] border ${
                      eff.mergeTier >= 4
                        ? 'bg-purple-900 text-fuchsia-200 border-fuchsia-400'
                        : eff.mergeTier === 3
                        ? 'bg-amber-900 text-amber-200 border-amber-400'
                        : eff.mergeTier === 2
                        ? 'bg-sky-900 text-sky-200 border-sky-400'
                        : 'bg-[#e3d2ae] text-[#4a3720] border-[#8f6f3b]'
                    }`}
                  >
                    Fusão Nv.{eff.mergeTier}/4
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1 items-center">
                <button
                  onClick={() => onSetBuildingBannerColor(b.id, undefined)}
                  className={`px-1.5 py-0.5 border text-[9.5px] cursor-pointer ${
                    !b.bannerColor ? 'bg-[#2b1f13] text-[#f4d36e] border-[#2b1f13]' : 'bg-[#f4e7cb] border-[#8f6f3b]'
                  }`}
                >
                  Sem
                </button>
                {SWATCH_COLORS.map((col) => (
                  <button
                    key={col}
                    onClick={() => onSetBuildingBannerColor(b.id, col)}
                    className={`w-4.5 h-4.5 border cursor-pointer ${
                      b.bannerColor === col ? 'border-[#2b1f13] ring-1 ring-amber-400 scale-110' : 'border-[#6e5a3d]'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
              {def.wildlifeBreedKind && (
                <div className="text-emerald-950 font-semibold font-mono-num">
                  Criados: {b.totalSpawnedWildlife || 0} · Nv.{eff.wildlifeLevel}
                </div>
              )}
              {!def.isSpecial && (
                <div className="text-[10px] text-[#5c462b] font-mono-num">
                  Manutenção: <strong>{eff.upkeepPerDay}o/dia</strong>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-xs">
          {!def.isSpecial && def.category !== 'decor' && (
            <>
              {!b.isOpen && (
                <div className="p-2 bg-rose-900/20 border-2 border-rose-700 text-[11px] text-rose-950 font-semibold space-y-1">
                  <div>
                    ⚠ Fechada: {b.closedReason || 'Fechada manualmente (não gera receita e não cobra manutenção!).'}
                  </div>
                  <div className="text-[10px] font-normal text-rose-900 flex justify-between font-mono-num">
                    <span>Receita acum.: <GoldAmount value={b.totalRevenue} iconClassName="w-3 h-3 text-amber-700" /></span>
                    <span>Despesa acum.: <GoldAmount value={eff.totalExpense} iconClassName="w-3 h-3 text-rose-700" /></span>
                  </div>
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
                <div className="text-right font-mono-num text-[11px] text-[#5c462b] inline-flex items-center gap-1">
                  <span>Manut.:</span>
                  {b.isOpen ? (
                    <GoldAmount value={eff.upkeepPerDay} className="font-bold" iconClassName="w-3 h-3 text-amber-700" />
                  ) : (
                    <strong className="text-emerald-800">0 (fechado)</strong>
                  )}
                  <span>/dia</span>
                </div>
              </div>

              {/* Merge with adjacent identical building (never decor/trees or converted ruins) */}
              {!def.isSpecial && !def.isConvertedRuins && !b.isConvertedRuins && eff.mergeTier < 4 && (
                <div className="p-2 bg-[#efe2c4] border border-[#9c7d48]/55 flex items-center justify-between gap-2 text-[10.5px]">
                  {mergeCandidate ? (
                    <>
                      <span className="text-[#3d2b16] leading-tight">
                        Construção idêntica ao lado! Evoluir p/ <strong>Nv.{Math.min(4, Math.max(eff.mergeTier, mergeCandidate.mergeTier || 1) + 1)}</strong>.
                      </span>
                      <button
                        onClick={() => onMergeBuilding(b.id, mergeCandidate.id)}
                        className="px-2 py-1 bg-amber-700 hover:bg-amber-600 text-white font-semibold shrink-0 cursor-pointer"
                      >
                        Fundir
                      </button>
                    </>
                  ) : (
                    <span className="text-[#6b5437] leading-tight">
                      Dica: construa outro(a) <strong>{def.shortName}</strong> adjacente para fundir automaticamente (Nv.{eff.mergeTier + 1}).
                    </span>
                  )}
                </div>
              )}

              {/* Loss alert for gold-earning non-work buildings */}
              {!eff.isWorkBuilding && !def.wildlifeBreedKind && eff.isLosingMoney && (
                <div className="px-2 py-1 bg-rose-900/15 border border-rose-700/50 text-[10.5px] text-rose-950 font-semibold">
                  ⚠ Dando prejuízo ({eff.netProfit}o). Ajuste a taxa ou reduza custos.
                </div>
              )}

              {/* Wage control for ALL resource work buildings (bosque, floresta, mina_ouro, mina_gemas, canalizador_arcano) */}
              {eff.isWorkBuilding ? (
                <div className="pt-2 border-t border-[#b59761]/35 space-y-2">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <span className="flex items-center gap-1 font-semibold">
                        <Trees className="w-3.5 h-3.5 text-emerald-800" />
                        Salário por turno
                      </span>
                      <span className={`font-mono-num font-bold ${eff.isLowWage ? 'text-rose-800' : 'text-emerald-950'}`}>
                        {eff.workWage}o (justo: {eff.fairWage}o)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={eff.workWage}
                      onChange={(e) => onSetWoodWage(b.id, Number(e.target.value))}
                      className="w-full accent-emerald-800 cursor-pointer"
                    />
                    <div className={`text-[10.5px] mt-0.5 leading-snug ${eff.isLowWage ? 'text-rose-900 font-semibold' : 'text-[#594326]'}`}>
                      {getWoodInterestLabel(eff.workWage, eff.fairWage)}
                    </div>
                  </div>
                  <div className="p-2 bg-[#dfd0b0] border border-[#9c7d48]/50 text-[11px] space-y-0.5">
                    <div className="flex justify-between items-center gap-2">
                      <span>Rendimento/turno (Nv.{eff.mergeTier})</span>
                      <span className="font-mono-num font-bold text-emerald-900">
                        {[
                          eff.workGoldYield > 0 ? `+${eff.workGoldYield}o` : '',
                          eff.workMaterialsYield > 0 ? `+${eff.workMaterialsYield}m` : '',
                          eff.workEssenceYield > 0 ? `+${eff.workEssenceYield}e` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    {eff.workGoldYield > 0 && (
                      <div className="flex justify-between text-[10.5px]">
                        <span>Saldo ouro/turno</span>
                        <span className={`font-mono-num font-bold ${eff.workGoldYield - eff.workWage >= 0 ? 'text-emerald-900' : 'text-rose-800'}`}>
                          {eff.workGoldYield - eff.workWage >= 0 ? '+' : ''}
                          {eff.workGoldYield - eff.workWage}o
                        </span>
                      </div>
                    )}
                    {(b.defId === 'bosque' || b.defId === 'canalizador_arcano') && (
                      <div className="text-[10px] text-emerald-900/90 font-semibold">
                        Proporção fixa: sempre 2× o salário pago ({eff.workWage}o → +{eff.workWage * 2}
                        {b.defId === 'bosque' ? 'm' : 'e'}).
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Salários pagos aqui</span>
                      <span className="font-mono-num font-bold text-rose-900">{b.totalWagesPaid || 0}o</span>
                    </div>
                    <div className="flex justify-between text-[10.5px] text-[#5c462b]">
                      <span>Total extraído</span>
                      <span className="font-mono-num font-bold">
                        {[
                          eff.workGoldYield > 0 ? `${b.totalProducedGold || 0}o` : '',
                          eff.workMaterialsYield > 0 ? `${b.totalProducedMaterials || b.woodGathered || 0}m` : '',
                          eff.workEssenceYield > 0 ? `${b.totalProducedEssence || 0}e` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    {(def.workDanger || def.woodDanger) ? (
                      <div className="text-[10.5px] text-[#6e3b24] pt-0.5">
                        Risco de imprevisto: {Math.round((def.workDanger ?? def.woodDanger ?? 0) * 100)}%
                      </div>
                    ) : null}
                  </div>
                  {eff.resourceLimit > 0 && (() => {
                    const pctRem = Math.round(eff.resourceRemainingRatio * 100);
                    const isLow = eff.resourceRemainingRatio <= 0.5;
                    const isCrit = eff.resourceRemainingRatio <= 0.25;
                    const perShift =
                      eff.resourceUnit === 'o'
                        ? eff.workGoldYield
                        : eff.resourceUnit === 'm'
                        ? eff.workMaterialsYield
                        : eff.workEssenceYield;
                    const estShifts = perShift > 0 ? Math.ceil(eff.resourceRemaining / perShift) : 0;
                    const netGoldPerShift = eff.resourceUnit === 'o' ? eff.workGoldYield - eff.workWage : null;
                    return (
                      <div
                        className={`p-2 border text-[10.5px] space-y-1 ${
                          isCrit
                            ? 'bg-rose-900/15 border-rose-700/60'
                            : isLow
                            ? 'bg-amber-900/15 border-amber-700/60'
                            : 'bg-[#dfd0b0] border-[#9c7d48]/50'
                        }`}
                      >
                        <div className="flex justify-between items-center gap-2 font-semibold">
                          <span>Reserva restante</span>
                          <span className={`font-mono-num ${isCrit ? 'text-rose-900' : isLow ? 'text-amber-900' : 'text-emerald-950'}`}>
                            {eff.resourceRemaining}/{eff.resourceLimit}{eff.resourceUnit} ({pctRem}%)
                          </span>
                        </div>
                        <div className="h-2 bg-black/20 overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              isCrit ? 'bg-rose-600' : isLow ? 'bg-amber-500' : 'bg-emerald-600'
                            }`}
                            style={{ width: `${pctRem}%` }}
                          />
                        </div>
                        <div className="flex justify-between items-center text-[10px] text-[#594326] font-mono-num">
                          <span>Turnos est.: <strong>~{estShifts}</strong></span>
                          {netGoldPerShift !== null ? (
                            <span className={netGoldPerShift >= 0 ? 'text-emerald-900 font-bold' : 'text-rose-900 font-bold'}>
                              Saldo/t: {netGoldPerShift >= 0 ? '+' : ''}{netGoldPerShift}o
                            </span>
                          ) : (
                            <span className="text-[#4a3319] font-semibold">
                              2× salário ({eff.workWage}o → +{perShift}{eff.resourceUnit})
                            </span>
                          )}
                        </div>
                        <div className="flex justify-between items-center text-[10px] text-[#594326]">
                          <span>Trabalhadores simultâneos</span>
                          <span className={`font-mono-num font-bold ${eff.capacity < eff.fullCapacity ? 'text-amber-900' : ''}`}>
                            {b.occupantIds.length}/{eff.capacity}
                            {eff.capacity < eff.fullCapacity ? ` (normal: ${eff.fullCapacity})` : ''}
                          </span>
                        </div>
                        {isCrit ? (
                          <div className="text-[10px] font-semibold text-rose-950 leading-snug">
                            ⚠ Quase esgotado! Apenas 1 aventureiro por vez antes de virar ruína.
                          </div>
                        ) : isLow ? (
                          <div className="text-[10px] font-semibold text-amber-950 leading-snug">
                            ⚠ Metade dos recursos extraída! Capacidade simultânea reduzida.
                          </div>
                        ) : (
                          <div className="text-[10px] text-[#6b5437] leading-snug">
                            Ao esgotar, torna-se uma masmorra de ruínas escalada pelo dia do parque.
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {def.passiveIntervalSec && (
                    <div className="p-2 bg-[#dfd0b0]/80 border border-[#9c7d48]/40 text-[10.5px] space-y-0.5">
                      <div className="font-semibold text-[#3b2b18]">
                        Gotejamento passivo (a cada {eff.passiveIntervalSec}s)
                      </div>
                      <div className="flex flex-wrap gap-x-2.5 font-mono-num font-bold">
                        {eff.passiveGold > 0 ? <span className="text-amber-900">+{eff.passiveGold}o</span> : null}
                        {eff.passiveMaterials > 0 ? <span className="text-emerald-900">+{eff.passiveMaterials}m</span> : null}
                        {eff.passiveEssence > 0 ? <span className="text-purple-900">+{eff.passiveEssence}e</span> : null}
                      </div>
                      <div className="text-[10px] text-[#5c462b] font-mono-num">
                        Total extraído: {b.totalProducedGold || 0}o · {b.totalProducedMaterials || 0}m · {b.totalProducedEssence || 0}e
                      </div>
                    </div>
                  )}
                </div>
              ) : def.passiveIntervalSec ? (
                <div className="pt-2 border-t border-[#b59761]/35 space-y-1.5">
                  <div className="p-2 bg-[#dfd0b0] border border-[#9c7d48]/50 text-[11px] space-y-1">
                    <div className="font-semibold text-[#3b2b18]">
                      Produção automática (a cada {eff.passiveIntervalSec}s)
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono-num font-bold">
                      {eff.passiveGold > 0 ? <span className="text-amber-900">+{eff.passiveGold} ouro</span> : null}
                      {eff.passiveMaterials > 0 ? <span className="text-emerald-900">+{eff.passiveMaterials} mat.</span> : null}
                      {eff.passiveEssence > 0 ? <span className="text-purple-900">+{eff.passiveEssence} ess.</span> : null}
                      {def.wildlifeBreedKind && (
                        <span className="text-sky-900">
                          Limite: {eff.wildlifeCap} · Raro: {Math.round(eff.elderChance * 100)}%
                        </span>
                      )}
                    </div>
                    <div className="pt-1 border-t border-[#9c7d48]/30 flex justify-between text-[10.5px]">
                      <span>Status</span>
                      <span className={b.isOpen ? 'text-emerald-900 font-semibold' : 'text-rose-800 font-bold'}>
                        {b.isOpen ? `Próxima coleta em ${Math.ceil(b.prodTimer ?? eff.passiveIntervalSec)}s` : 'Parado (fechado)'}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[#5c462b] font-mono-num">
                      Total extraído: {b.totalProducedGold || 0}o · {b.totalProducedMaterials || 0}m · {b.totalProducedEssence || 0}e
                    </div>
                  </div>
                  {def.wildlifeBreedKind && wlCost && (
                    <button
                      disabled={!wlAffordable}
                      onClick={() => onUpgradeWildlife(b.id)}
                      className={`w-full px-2.5 py-1.5 border text-[10.5px] flex items-center justify-between gap-2 ${
                        wlAffordable
                          ? 'bg-emerald-800 hover:bg-emerald-700 text-white border-emerald-950 cursor-pointer'
                          : 'bg-[#d8c8a8] border-[#9e8a69] text-[#5c4b34] opacity-75 cursor-not-allowed'
                      }`}
                    >
                      <span className="font-semibold">
                        Melhorar {def.wildlifeBreedKind === 'fish' ? 'Viveiro' : 'Criadouro'} (Nv.{eff.wildlifeLevel} → {eff.wildlifeLevel + 1})
                      </span>
                      <span className="font-mono-num shrink-0">
                        {wlCost.gold}o · {wlCost.materials}m{wlCost.essence > 0 ? ` · ${wlCost.essence}e` : ''}
                      </span>
                    </button>
                  )}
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

              {/* Performance metrics + accumulated costs */}
              <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-[#b59761]/35 text-center">
                <div>
                  <div className="text-[9.5px] text-[#6b5437]">Visitas</div>
                  <div className="font-mono-num font-bold">{b.totalVisits}</div>
                </div>
                <div>
                  <div className="text-[9.5px] text-[#6b5437]">Receita</div>
                  <div className="font-mono-num font-bold text-emerald-900">{b.totalRevenue}o</div>
                </div>
                <div>
                  <div className="text-[9.5px] text-[#6b5437]">Gastos</div>
                  <div className="font-mono-num font-bold text-rose-900">
                    {eff.totalExpense}o
                  </div>
                </div>
                <div>
                  <div className="text-[9.5px] text-[#6b5437]">Dentro</div>
                  <div className="font-mono-num font-bold">
                    {b.occupantIds.length}/{eff.capacity}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Dungeon specifics & customizable upgrades */}
          {def.category === 'dungeon' && dStats && dCosts && (
            <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/50 space-y-2">
              <div className="flex items-center justify-between font-semibold text-[#3d2518]">
                <span className="flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5" />
                  Chefe: {def.bossName} Nv.{dStats.bossLevel}
                </span>
                <span className="font-mono-num text-[10px]">{dStats.floors} and.</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center pt-0.5">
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
              <div className="text-[10.5px] text-[#5c462b]">
                Nv. <strong>{dStats.dungeonLevel}</strong> (mín. {dStats.recommendedMinLevel}) · XP: <strong>+{dStats.xpReward}</strong> · Tempo: <strong>{Math.round(dStats.duration)}s</strong> · Armadilha CD {dStats.trapDc} · Espólio {dStats.rewardMin}–{dStats.rewardMax}o · +{dStats.essenceDrop}e
              </div>
              {((b.hoardGold || 0) > 0 || (b.totalHeroGoldLooted || 0) > 0) && (
                <div className="px-2 py-1 bg-amber-900/15 border border-amber-700/40 text-[10.5px] text-[#4d3312] font-mono-num">
                  Tesouro de vítimas: <strong>{Math.round(b.hoardGold || 0)}o</strong> · Saqueado: {Math.round(b.totalHeroGoldLooted || 0)}o (evolução: {Math.round(b.lootBankGold || 0)}o)
                </div>
              )}
              {def.isConvertedRuins || b.isConvertedRuins ? (
                <div className="pt-1.5 border-t border-[#9c7d48]/40 space-y-0.5 text-[10.5px] text-[#6e3b24] leading-snug">
                  <div className="font-semibold">
                    Ruína de nível baixo (base Dia {dStats.ruinOriginDay}
                    {dStats.ruinDayBonus > 0 ? `, +${dStats.ruinDayBonus} Nv. chefe` : ''}
                    {dStats.ruinFloorBonus > 0 ? `, +${dStats.ruinFloorBonus} and.` : ''})
                  </div>
                  <div className="text-[10px] text-[#7a5035]">
                    Instalação esgotada · Não pode ser expandida nem melhorada.
                  </div>
                </div>
              ) : (
                <div className="pt-1.5 border-t border-[#9c7d48]/40 space-y-1">
                  <div className="text-[10.5px] font-bold text-[#4a3319]">Melhorias da Masmorra</div>
                  {(
                    [
                      { key: 'floor', label: `+1 Andar (${dStats.floors}) · +XP/+Desafio`, cost: dCosts.floor },
                      { key: 'boss', label: `Chefe (Nv.${dStats.bossLevel}) · +XP/+Desafio`, cost: dCosts.boss },
                      { key: 'treasure', label: `Tesouros (Nv.${dStats.treasureLevel}) · +Ouro/+Atração`, cost: dCosts.treasure },
                      { key: 'trap', label: `Armadilhas (Nv.${dStats.trapLevel})`, cost: dCosts.trap },
                    ] as const
                  ).map((up) => {
                    const ok = canAfford(gameState.resources, up.cost);
                    return (
                      <button
                        key={up.key}
                        disabled={!ok}
                        onClick={() => onUpgradeDungeon(b.id, up.key)}
                        className={`w-full text-left px-2 py-1 border text-[10.5px] flex justify-between items-center ${
                          ok
                            ? 'bg-[#f7ebd1] border-[#8f6f3b] hover:bg-[#fff6e0] cursor-pointer'
                            : 'bg-[#d8c8a8] border-[#9e8a69] opacity-65 cursor-not-allowed'
                        }`}
                      >
                        <span className="font-semibold">{up.label}</span>
                        <span className="font-mono-num">
                          {up.cost.gold}o · {up.cost.materials}m
                          {up.cost.essence ? ` · ${up.cost.essence}e` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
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
                        <span className="font-medium text-[#7a2323] truncate">
                          {f.name}
                          {f.permanentlyDead ? ' (Definitiva)' : ''}
                        </span>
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
            const activeTheme: GateThemeId = b.gateTheme || 'royal';
            const activeStyle: GateArchStyle = b.gateStyle || 'castle';
            return (
              <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/60 space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#3d2b16]">
                    <span>Taxa de Entrada</span>
                    <GoldAmount value={b.fee} iconClassName="w-3 h-3 text-amber-700" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onSetBuildingFee(b.id, Math.max(0, b.fee - 5))}
                      className="px-2 py-0.5 bg-[#efe2c4] border border-[#8f6f3b] hover:bg-white cursor-pointer font-mono-num"
                    >
                      −5
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={b.fee}
                      onChange={(e) => onSetBuildingFee(b.id, Number(e.target.value))}
                      className="flex-1 accent-amber-700 cursor-pointer"
                    />
                    <button
                      onClick={() => onSetBuildingFee(b.id, Math.min(100, b.fee + 5))}
                      className="px-2 py-0.5 bg-[#efe2c4] border border-[#8f6f3b] hover:bg-white cursor-pointer font-mono-num"
                    >
                      +5
                    </button>
                  </div>
                  <div className="text-[10px] text-[#5c462b] flex justify-between font-mono-num">
                    <span>Entradas: {b.totalVisits}</span>
                    <span>Receita: <GoldAmount value={b.totalRevenue} iconClassName="w-3 h-3 text-amber-700" /></span>
                  </div>
                </div>

                {/* Gate architectural style picker */}
                <div className="space-y-1 pt-2 border-t border-[#9c7d48]/40">
                  <div className="text-[10.5px] font-semibold text-[#3d2b16]">Estilo do Portão</div>
                  <div className="grid grid-cols-3 gap-1">
                    {GATE_STYLE_DEFS.map((st) => {
                      const isSel = activeStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          onClick={() => onSetGateStyle(b.id, st.id)}
                          title={st.description}
                          className={`px-1.5 py-1.5 text-[10px] font-semibold border transition-colors cursor-pointer text-center leading-tight ${
                            isSel
                              ? 'bg-[#3d2b16] text-[#ffe89c] border-[#d4a546] shadow-inner'
                              : 'bg-[#efe2c4] text-[#453118] border-[#8f6f3b]/70 hover:bg-white'
                          }`}
                        >
                          {st.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Gate visual theme picker */}
                <div className="space-y-1.5 pt-2 border-t border-[#9c7d48]/40">
                  <div className="text-[10.5px] font-semibold text-[#3d2b16]">Tema Visual</div>
                  <div className="grid grid-cols-2 gap-1">
                    {GATE_THEME_DEFS.map((th) => {
                      const isSel = activeTheme === th.id;
                      return (
                        <button
                          key={th.id}
                          onClick={() => onSetGateTheme(b.id, th.id)}
                          title={th.description}
                          className={`flex items-center gap-1.5 px-1.5 py-1 border text-left transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-[#3d2b16] text-[#ffe89c] border-[#d4a546]'
                              : 'bg-[#efe2c4] text-[#3d2b16] border-[#8f6f3b]/70 hover:bg-white'
                          }`}
                        >
                          <span
                            className="w-4 h-4 shrink-0 border"
                            style={{
                              backgroundColor: th.swatch,
                              borderColor: th.accent,
                              backgroundImage: `linear-gradient(135deg, ${th.accent}55 0%, transparent 60%)`,
                            }}
                          />
                          <span className="text-[10.5px] font-semibold truncate">{th.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-center pt-1.5 border-t border-[#9c7d48]/40">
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
              <div className="flex justify-between items-center">
                <span>Manutenção</span>
                <GoldAmount value={def.upkeepPerDay} iconClassName="w-3 h-3 text-amber-700" />
              </div>
              {def.isObstacle && (
                <div className="text-[10.5px] font-semibold text-amber-900 pt-0.5">
                  Obstáculo físico — bloqueia passagem terrestre (voadores atravessam).
                </div>
              )}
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
      <aside className="pointer-events-auto parchment-panel fixed z-30 flex flex-col overflow-hidden left-2 right-2 bottom-[102px] max-h-[56dvh] w-auto md:left-3 md:right-auto md:top-[96px] lg:top-16 md:bottom-auto md:w-[308px]">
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
          <div className="p-2.5 bg-[#dfd0b0] border border-[#9c7d48]/50 font-mono-num flex justify-between items-center gap-2">
            <span>Custo</span>
            <span className="font-bold inline-flex items-center gap-1 flex-wrap justify-end">
              <GoldAmount value={cost.gold} iconClassName="w-3 h-3 text-amber-700" />
              <span>· {cost.materials}m · {cost.essence}e</span>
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
      <aside className="pointer-events-auto parchment-panel fixed z-30 flex flex-col overflow-hidden left-2 right-2 bottom-[102px] max-h-[56dvh] w-auto md:left-3 md:right-auto md:top-[96px] lg:top-16 md:bottom-auto md:max-h-[calc(100dvh-11rem)] md:w-[336px]">
        <div className="px-4 py-3 border-b border-[#b59761]/50 bg-[#e8d5ad]/70 space-y-2">
          <div className="flex items-start justify-between gap-2">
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
            <button
              onClick={onClose}
              className="p-1 hover:bg-black/10 text-[#4d3b23] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <div className="border-2 border-[#8f6f3b] bg-[#d8c499] p-1 shrink-0 shadow-inner">
              <MonsterSpriteThumb
                kind={m.kind}
                weaponLevel={m.weaponLevel}
                armorLevel={m.armorLevel}
                size={92}
                tintColor={m.customTint}
              />
            </div>
            <div className="flex-1 space-y-1.5 text-[10.5px]">
              <div className="font-semibold text-[#5c4528]">Aura / marca visual</div>
              <div className="flex flex-wrap gap-1 items-center">
                <button
                  onClick={() => onSetMonsterTint(m.id, undefined)}
                  className={`px-1.5 py-0.5 border text-[9.5px] cursor-pointer ${
                    !m.customTint ? 'bg-[#2b1f13] text-[#f4d36e] border-[#2b1f13]' : 'bg-[#f4e7cb] border-[#8f6f3b]'
                  }`}
                >
                  Padrão
                </button>
                {SWATCH_COLORS.map((col) => (
                  <button
                    key={col}
                    onClick={() => onSetMonsterTint(m.id, col)}
                    className={`w-4.5 h-4.5 border cursor-pointer ${
                      m.customTint === col ? 'border-[#2b1f13] ring-1 ring-amber-400 scale-110' : 'border-[#6e5a3d]'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-xs">
          <div className="flex items-center justify-between text-[11px] pb-2 border-b border-[#b59761]/35">
            <div className="space-y-0.5">
              <div className="font-semibold text-[#3d2d1b]">
                Espólio: {def.essenceDrop}e · {def.goldDrop * m.packSize}o p/ herói
              </div>
              <div className="text-[10.5px] text-[#6e501f] font-medium">
                Espólio acumulado: <span className="font-mono-num font-bold">{investedGold}o</span>{' '}
                (dividido entre vivos)
              </div>
              {(m.lootedHeroGold || 0) > 0 && (
                <div className="text-[10px] text-rose-900 font-mono-num">
                  Saqueou {Math.round(m.lootedHeroGold || 0)}o de heróis · {m.evolvedFromLoot || 0} evolução(ões)
                </div>
              )}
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
              <div className="font-mono-num font-bold">
                {m.hp}/{m.maxHp}
              </div>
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
            <div className="font-semibold flex items-center justify-between">
              <span>Ameaça ativa</span>
              {m.canFly && <span className="text-sky-900 font-bold">🦅 Voador</span>}
            </div>
            <div className="flex justify-between items-center">
              <span>Recursos roubados</span>
              <span className="font-mono-num font-semibold inline-flex items-center gap-1">
                <GoldAmount value={m.stolenGold || 0} iconClassName="w-3 h-3 text-amber-700" />
                <span>· {m.stolenMaterials || 0}m · {m.stolenEssence || 0}e</span>
              </span>
            </div>
          </div>

          {/* Defesa Arcana: Raio Arcano (substitui excluir monstro!) */}
          {(() => {
            const lLv = gameState.lightningLevel || 1;
            const lEssCost = getLightningEssenceCost(lLv);
            const lUpCost = getLightningUpgradeCost(lLv);
            const dc = getMonsterLightningDC(m);
            const canCast = gameState.resources.essence >= lEssCost;
            const canUp = canAfford(gameState.resources, lUpCost);
            return (
              <div className="p-2.5 bg-sky-950/15 border border-sky-700/60 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between font-bold text-sky-950">
                  <span className="flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-sky-600" />
                    Raio Arcano ({lLv}d6)
                  </span>
                  <span className="font-mono-num text-[10px]">CD {dc} (d20)</span>
                </div>
                <p className="text-[10px] text-slate-800 leading-snug">
                  Gasta <strong>{lEssCost} essência</strong> e rola um d20 para atingir o monstro. Causa {lLv}d6×12 de dano (dobra no 20!), matando ou enfraquecendo-o para os heróis.
                </p>
                <button
                  disabled={!canCast}
                  onClick={() => onCastLightning(m.id)}
                  className={`w-full flex items-center justify-center gap-1.5 py-1.5 font-semibold text-xs transition-colors ${
                    canCast
                      ? 'bg-sky-700 hover:bg-sky-600 text-white cursor-pointer'
                      : 'bg-slate-400/50 text-slate-700 cursor-not-allowed'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Lançar Raio ({lEssCost}e · d20 vs {dc})
                </button>
                <button
                  disabled={!canUp}
                  onClick={onUpgradeLightning}
                  className={`w-full flex items-center justify-between px-2 py-1 border text-[10.5px] ${
                    canUp
                      ? 'bg-sky-100 border-sky-700 hover:bg-sky-200 text-sky-950 cursor-pointer'
                      : 'bg-slate-300/40 border-slate-500/40 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <span className="font-semibold">Evoluir Raio → {lLv + 1}d6</span>
                  <span className="font-mono-num inline-flex items-center gap-1">
                    <GoldAmount value={lUpCost.gold} iconClassName="w-3 h-3 text-amber-700" />
                    <span>· {lUpCost.materials}m · {lUpCost.essence}e</span>
                  </span>
                </button>
              </div>
            );
          })()}

          {/* Upgrades: Nível, Bando, Arma, Armadura (mostrando o PRÓXIMO nível!) */}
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
              <span className="font-semibold">Evoluir para Nv.{m.level + 1}</span>
              <span className="font-mono-num inline-flex items-center gap-1">
                <GoldAmount value={costs.level.gold} iconClassName="w-3 h-3 text-amber-700" />
                <span>· {costs.level.essence}e</span>
              </span>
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
                <span className="font-semibold">Aumentar Bando → ×{m.packSize + 1}</span>
                <span className="font-mono-num inline-flex items-center gap-1">
                  <GoldAmount value={costs.pack.gold} iconClassName="w-3 h-3 text-amber-700" />
                  <span>· {costs.pack.essence}e</span>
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
              <span className="font-semibold">Arma / Garras → Nv.{m.weaponLevel + 1}</span>
              <span className="font-mono-num inline-flex items-center gap-1">
                <GoldAmount value={costs.weapon.gold} iconClassName="w-3 h-3 text-amber-700" />
                <span>· {costs.weapon.materials}m · {costs.weapon.essence}e</span>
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
              <span className="font-semibold">Armadura / Couro → Nv.{m.armorLevel + 1}</span>
              <span className="font-mono-num inline-flex items-center gap-1">
                <GoldAmount value={costs.armor.gold} iconClassName="w-3 h-3 text-amber-700" />
                <span>· {costs.armor.materials}m · {costs.armor.essence}e</span>
              </span>
            </button>
          </div>
        </div>
      </aside>
    );
  }

  return null;
};
