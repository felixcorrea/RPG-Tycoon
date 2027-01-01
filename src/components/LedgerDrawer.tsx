import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  CheckCircle2,
  Lock,
  Pause,
  Play,
  Plus,
  ScrollText,
  Shield,
  Skull,
  Star,
  Swords,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  BADGE_DEFS,
  BUILDINGS,
  DIFFICULTIES,
  DUNGEON_ORDER,
  EVENT_MONSTER_POOL,
  GOLD_TX_LABELS,
  MONSTER_DEFS,
  formatGold,
} from '../game/catalog';
import {
  getBadgeProgress,
  getBuildingDisplayName,
  getBuildingEffectiveStats,
  getDailyUpkeep,
  getDungeonUnlockStatus,
  getEventMonsterQueue,
} from '../game/engine';
import { Clan, ClanEmblemId, GameState, MonsterKind, ParkRules, SelectedEntity } from '../game/types';
import { ClansTabPanel } from './ClansTabPanel';
import { GoldAmount } from './GoldAmount';
import { BuildingSpriteThumb, HeroSpriteThumb, MonsterSpriteThumb } from './SpriteThumb';

export type LedgerTab = 'manage' | 'clans' | 'favorites' | 'progress' | 'parties' | 'fallen' | 'badges' | 'logs';

interface LedgerDrawerProps {
  open: boolean;
  tab: LedgerTab;
  gameState: GameState;
  onChangeTab: (t: LedgerTab) => void;
  onClose: () => void;
  onSelectEntity: (ent: SelectedEntity) => void;
  onFocusPos: (x: number, y: number) => void;
  onResurrect: (visitorId: string, templeId: string) => void;
  onToggleAutoResurrect: () => void;
  onToggleFavorite: (visitorId: string) => void;
  onTriggerEvent: () => void;
  onToggleEventQueuePause: () => void;
  onMoveEventQueueItem: (index: number, delta: -1 | 1) => void;
  onRemoveEventQueueItem: (index: number) => void;
  onAddEventQueueItem: (kind: MonsterKind) => void;
  onUpdateParkRules: (patch: Partial<ParkRules>) => void;
  onCreateClan: (opts: {
    name: string;
    color: string;
    emblem: ClanEmblemId;
    enlistFee: number;
    taxRate: number;
  }) => void;
  onUpdateClan: (
    clanId: string,
    patch: Partial<Pick<Clan, 'name' | 'color' | 'emblem' | 'enlistFee' | 'taxRate'>>
  ) => void;
  onDeleteClan: (clanId: string) => void;
  onTransferClanTreasury: (clanId: string, amount: number) => void;
  onToggleClanOverlay: () => void;
  onStartBuildClanBuilding: (defId: string, clanId: string) => void;
}

export const LedgerDrawer: React.FC<LedgerDrawerProps> = ({
  open,
  tab,
  gameState,
  onChangeTab,
  onClose,
  onSelectEntity,
  onFocusPos,
  onResurrect,
  onToggleAutoResurrect,
  onToggleFavorite,
  onTriggerEvent,
  onToggleEventQueuePause,
  onMoveEventQueueItem,
  onRemoveEventQueueItem,
  onAddEventQueueItem,
  onUpdateParkRules,
  onCreateClan,
  onUpdateClan,
  onDeleteClan,
  onTransferClanTreasury,
  onToggleClanOverlay,
  onStartBuildClanBuilding,
}) => {
  const [addKind, setAddKind] = useState<MonsterKind>(() => EVENT_MONSTER_POOL[0]?.kind ?? 'goblin');
  const [manageSort, setManageSort] = useState<'loss' | 'upkeepDay' | 'expense' | 'revenue'>('upkeepDay');
  const [txFilter, setTxFilter] = useState<'all' | 'in' | 'out'>('all');
  if (!open) return null;

  const favorites = gameState.visitors.filter((v) => v.isFavorite);
  const fallen = gameState.visitors.filter((v) => !v.alive);
  const temples = gameState.buildings.filter((b) => {
    const def = BUILDINGS[b.defId];
    return def?.canResurrect && b.isOpen && gameState.tiles[b.y]?.[b.x]?.unlocked;
  });
  const activeParties = gameState.parties.filter((p) =>
    p.memberIds.some((id) => gameState.visitors.find((v) => v.id === id))
  );

  return (
    <aside className="pointer-events-auto wood-panel fixed z-30 flex flex-col overflow-hidden left-2 right-2 bottom-[102px] max-h-[60dvh] w-auto md:left-auto md:right-3 md:top-[96px] lg:top-16 md:bottom-24 md:max-h-none md:w-[440px]">
      <div className="flex items-center justify-between gap-1 px-2.5 py-2 border-b border-amber-500/20">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'manage', label: 'Gerenciar', icon: BarChart3 },
              { id: 'clans', label: `Clãs (${(gameState.clans || []).length})`, icon: Shield },
              { id: 'favorites', label: `Fav. (${favorites.length})`, icon: Star },
              { id: 'progress', label: 'Masmorras', icon: Swords },
              { id: 'parties', label: 'Bandos', icon: Users },
              { id: 'fallen', label: `Caídos (${fallen.length})`, icon: Skull },
              { id: 'badges', label: `Emblemas (${(gameState.unlockedBadges || []).length})`, icon: Award },
              { id: 'logs', label: 'Crônica', icon: ScrollText },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeTab(item.id)}
                className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-amber-700/80 text-white'
                    : 'text-[#d4c4a4] hover:bg-white/10'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${item.id === 'favorites' && favorites.length > 0 ? 'fill-amber-300 text-amber-300' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        <button
          onClick={onClose}
          className="p-1 text-[#cbb996] hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        {/* === GERENCIAR (Finanças, Caça & Regras do Parque) === */}
        {tab === 'manage' && (() => {
          const rules = gameState.parkRules || { allowDuels: true, allowDuelBets: true, duelTaxGold: 8 };
          const hunt = gameState.huntStats || {
            attempts: 0,
            successes: 0,
            failuresNoPrey: 0,
            failuresRoll: 0,
            fishCaught: 0,
            duelsHeld: 0,
            duelTaxCollected: 0,
          };
          const rows = gameState.buildings
            .filter((b) => {
              const def = BUILDINGS[b.defId];
              return def && (b.defId === 'portao_real' || (!def.isSpecial && def.category !== 'decor'));
            })
            .map((b) => {
              const def = BUILDINGS[b.defId];
              const eff = getBuildingEffectiveStats(gameState, b);
              const rev = Math.round(b.totalRevenue || 0);
              const upkeep = Math.round(b.totalUpkeepPaid || 0);
              const wages = Math.round(b.totalWagesPaid || 0);
              const exp = upkeep + wages;
              return {
                b,
                def,
                rev,
                upkeep,
                wages,
                exp,
                net: rev - exp,
                upkeepDay: eff.upkeepPerDay,
                mergeTier: eff.mergeTier,
                isWork: eff.isWorkBuilding,
                workWage: eff.workWage,
                fairWage: eff.fairWage,
                isLowWage: eff.isLowWage,
                resourceLimit: eff.resourceLimit,
                resourceRemaining: eff.resourceRemaining,
                resourceRemainingRatio: eff.resourceRemainingRatio,
                resourceUnit: eff.resourceUnit,
                capacity: eff.capacity,
                fullCapacity: eff.fullCapacity,
                isConvertedRuins: !!(def.isConvertedRuins || b.isConvertedRuins),
                perShiftYield:
                  eff.resourceUnit === 'o'
                    ? eff.workGoldYield
                    : eff.resourceUnit === 'm'
                    ? eff.workMaterialsYield
                    : eff.workEssenceYield,
              };
            });

          const sortedRows = [...rows].sort((a, b) => {
            if (manageSort === 'loss') return a.net - b.net;
            if (manageSort === 'upkeepDay') return b.upkeepDay - a.upkeepDay;
            if (manageSort === 'expense') return b.exp - a.exp;
            return b.rev - a.rev;
          });

          const totalRev = rows.reduce((s, r) => s + r.rev, 0);
          const totalExp = rows.reduce((s, r) => s + r.exp, 0);
          const totalNet = totalRev - totalExp;
          const resourceRows = rows.filter((r) => r.resourceLimit > 0);
          const dailyUpkeep = getDailyUpkeep(gameState);
          const totalDebt = gameState.visitors.reduce((s, v) => s + (v.debtGold || 0), 0);
          const topEarner = [...rows].sort((a, b) => b.rev - a.rev)[0];
          const topSpender = [...rows].sort((a, b) => b.upkeepDay - a.upkeepDay)[0];
          const wildLand = (gameState.animals || []).filter((a) => !a.isAquatic).length;
          const wildFish = (gameState.animals || []).filter((a) => a.isAquatic).length;
          const scarceHunting = hunt.failuresNoPrey >= 2 || wildLand <= 3;

          const aliveHeroes = gameState.visitors.filter(
            (v) => v.alive && !(v.state === 'ON_QUEST' && v.questTimer > 50000)
          );
          const avgLevel = aliveHeroes.length
            ? (aliveHeroes.reduce((s, v) => s + v.level, 0) / aliveHeroes.length).toFixed(1)
            : '0.0';
          const avgXp = aliveHeroes.length
            ? Math.round(aliveHeroes.reduce((s, v) => s + v.xp, 0) / aliveHeroes.length)
            : 0;
          const rep = gameState.reputationBreakdown;
          const bankruptDays = gameState.bankruptDays || 0;
          const departures = gameState.departuresCount || 0;

          return (
            <div className="space-y-3">
              {/* Dynamic Reputation & Park Health */}
              <div className={`p-2.5 border space-y-1.5 ${bankruptDays > 0 || gameState.parkRating < 40 ? 'bg-rose-950/45 border-rose-500/60' : 'bg-black/30 border-amber-500/30'}`}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#f5e6c4] text-[11px]">
                    Reputação & Saúde do Parque
                  </span>
                  <span className="font-mono-num text-[11px] font-bold text-amber-300">
                    {gameState.parkPrestige} rep · {gameState.parkRating}% saúde
                  </span>
                </div>
                {rep && (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] font-mono-num">
                    <div className="text-emerald-300">+Construções/Fusão: +{rep.baseAndBuildings}</div>
                    <div className="text-emerald-300">+Heróis/Vitórias: +{rep.adventurersAndClears}</div>
                    {rep.closedPenalty > 0 && <div className="text-rose-300">-Locais fechados: -{rep.closedPenalty}</div>}
                    {rep.bankruptPenalty > 0 && <div className="text-rose-300 font-bold">-Inadimplência: -{rep.bankruptPenalty}</div>}
                    {rep.deathPenalty > 0 && <div className="text-rose-300">-Mortes: -{rep.deathPenalty}</div>}
                    {rep.monsterPenalty > 0 && <div className="text-rose-300">-Monstros soltos: -{rep.monsterPenalty}</div>}
                    {rep.moodPenalty > 0 && <div className="text-rose-300">-Fome/Humor: -{rep.moodPenalty}</div>}
                    {rep.huntPenalty > 0 && <div className="text-amber-300">-Caça escassa: -{rep.huntPenalty}</div>}
                    {rep.departurePenalty > 0 && <div className="text-rose-300">-Partidas: -{rep.departurePenalty}</div>}
                    {rep.lowWagePenalty > 0 && <div className="text-rose-300 font-bold">-Salários baixos: -{rep.lowWagePenalty}</div>}
                  </div>
                )}
                <div className="pt-1 border-t border-white/10 flex flex-wrap justify-between gap-2 text-[10px] text-[#d9c8a6] font-mono-num">
                  <span>Nível méd.: <strong>{avgLevel}</strong> ({avgXp} XP)</span>
                  <span className={departures > 0 ? 'text-rose-300 font-bold' : ''}>
                    Partiram: {departures}
                  </span>
                  <span className={bankruptDays > 0 ? 'text-rose-300 font-bold' : 'text-emerald-300'}>
                    {bankruptDays > 0 ? `Inadimplente: ${bankruptDays}d` : 'Contas em dia'}
                  </span>
                </div>
              </div>

              {/* Summary KPI cards */}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 bg-black/30 border border-emerald-500/30">
                  <div className="text-[10px] text-[#cbb996]">Receita Instalações</div>
                  <div className="font-mono-num text-base font-bold text-emerald-300 flex items-center gap-1">
                    +<GoldAmount value={totalRev} iconClassName="w-3.5 h-3.5 text-emerald-300" />
                  </div>
                </div>
                <div className="p-2 bg-black/30 border border-rose-500/30">
                  <div className="text-[10px] text-[#cbb996]">Gastos (Manut.+Sal.)</div>
                  <div className="font-mono-num text-base font-bold text-rose-300 flex items-center gap-1">
                    -<GoldAmount value={totalExp} iconClassName="w-3.5 h-3.5 text-rose-300" />
                  </div>
                </div>
                <div className="p-2 bg-black/30 border border-amber-500/30">
                  <div className="text-[10px] text-[#cbb996]">Manutenção / Dia</div>
                  <div className="font-mono-num text-sm font-bold text-amber-300 flex items-center gap-1">
                    -<GoldAmount value={dailyUpkeep} iconClassName="w-3 h-3 text-amber-300" />/dia
                  </div>
                </div>
                <div className="p-2 bg-black/30 border border-sky-500/30">
                  <div className="text-[10px] text-[#cbb996]">Dívidas a Receber</div>
                  <div className="font-mono-num text-sm font-bold text-sky-300">
                    <GoldAmount value={totalDebt} iconClassName="w-3 h-3 text-sky-300" />
                  </div>
                </div>
                <div className={`col-span-2 px-2.5 py-1.5 border flex items-center justify-between text-[11px] font-mono-num ${totalNet >= 0 ? 'bg-emerald-950/35 border-emerald-500/40' : 'bg-rose-950/40 border-rose-500/50'}`}>
                  <span className="text-[#f0dfb8] font-semibold">Saldo Líquido Acumulado</span>
                  <span className={`font-bold ${totalNet >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {totalNet >= 0 ? '+' : '-'}{Math.abs(totalNet).toLocaleString('pt-BR')}o
                  </span>
                </div>
              </div>

              {/* Finite Resource Reserves Overview */}
              {resourceRows.length > 0 && (
                <div className="p-2 bg-black/30 border border-amber-500/30 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#f5e6c4] text-[11px]">
                      Reservas & Economia Base
                    </span>
                    <span className="text-[9.5px] font-mono-num text-[#cbb996]">
                      {resourceRows.length} jazida(s)
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                    {resourceRows.map((rr) => {
                      const pct = Math.round(rr.resourceRemainingRatio * 100);
                      const isLow = rr.resourceRemainingRatio <= 0.5;
                      const isCrit = rr.resourceRemainingRatio <= 0.25;
                      const estShifts = rr.perShiftYield > 0 ? Math.ceil(rr.resourceRemaining / rr.perShiftYield) : 0;
                      return (
                        <button
                          key={rr.b.id}
                          onClick={() => {
                            onSelectEntity({ type: 'building', id: rr.b.id });
                            onFocusPos(rr.b.x, rr.b.y);
                          }}
                          className={`w-full text-left p-1.5 border space-y-1 cursor-pointer transition-colors ${
                            isCrit
                              ? 'bg-rose-950/40 border-rose-500/55 hover:bg-rose-950/55'
                              : isLow
                              ? 'bg-amber-950/35 border-amber-500/50 hover:bg-amber-950/50'
                              : 'bg-white/5 border-white/10 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10.5px]">
                            <span className="text-[#f5e6c4] font-semibold truncate">
                              {isLow ? '⚠ ' : ''}{getBuildingDisplayName(rr.b)}
                            </span>
                            <span className={`font-mono-num font-bold shrink-0 ${isCrit ? 'text-rose-300' : isLow ? 'text-amber-300' : 'text-emerald-300'}`}>
                              {rr.resourceRemaining}/{rr.resourceLimit}{rr.resourceUnit} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 bg-black/45 overflow-hidden">
                            <div
                              className={isCrit ? 'h-full bg-rose-500' : isLow ? 'h-full bg-amber-400' : 'h-full bg-emerald-500'}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[9.5px] font-mono-num text-[#cbb996]">
                            <span>Vagas: {rr.b.occupantIds.length}/{rr.capacity}{rr.capacity < rr.fullCapacity ? ` (↓ de ${rr.fullCapacity})` : ''}</span>
                            <span>~{estShifts} turnos · Sal: {rr.workWage}o</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Auditable Cashflow Ledger (Livro-Caixa) */}
              {(() => {
                const totals = gameState.goldTotals || {};
                const entries = Object.entries(totals).filter(([, v]) => (v || 0) !== 0) as Array<[string, number]>;
                const inflows = entries.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
                const outflows = entries.filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1]);
                const sumIn = inflows.reduce((s, [, v]) => s + v, 0);
                const sumOut = outflows.reduce((s, [, v]) => s + Math.abs(v), 0);
                const startingGold =
                  gameState.startingGold ?? Math.round(DIFFICULTIES[gameState.difficulty].starting.gold);
                const allTx = gameState.goldTransactions || [];
                const visibleTx = allTx.filter((tx) =>
                  txFilter === 'in' ? tx.amount > 0 : txFilter === 'out' ? tx.amount < 0 : true
                );

                return (
                  <div className="p-2.5 bg-black/35 border border-amber-500/35 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#f5e6c4] text-[11px]">
                        Auditoria de Ouro (Livro-Caixa)
                      </span>
                      <span className="text-[9.5px] font-mono-num text-emerald-300/90">
                        Sem ouro passivo
                      </span>
                    </div>

                    {/* Exact reconciliation bar */}
                    <div className="grid grid-cols-4 gap-1 text-center font-mono-num text-[10px]">
                      <div className="p-1 bg-black/30 border border-white/10">
                        <div className="text-[#b8a582] text-[9px]">Inicial</div>
                        <div className="text-[#f5e6c4] font-bold">{formatGold(startingGold)}</div>
                      </div>
                      <div className="p-1 bg-emerald-950/35 border border-emerald-500/30">
                        <div className="text-emerald-200/80 text-[9px]">Entradas</div>
                        <div className="text-emerald-300 font-bold">+{formatGold(sumIn)}</div>
                      </div>
                      <div className="p-1 bg-rose-950/35 border border-rose-500/30">
                        <div className="text-rose-200/80 text-[9px]">Saídas</div>
                        <div className="text-rose-300 font-bold">-{formatGold(sumOut)}</div>
                      </div>
                      <div className="p-1 bg-amber-950/40 border border-amber-400/40">
                        <div className="text-amber-200/80 text-[9px]">Saldo</div>
                        <div className={`font-bold ${gameState.resources.gold < 0 ? 'text-rose-300' : 'text-amber-200'}`}>
                          {formatGold(gameState.resources.gold)}
                        </div>
                      </div>
                    </div>

                    {/* Category totals */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono-num">
                      <div className="space-y-0.5">
                        <div className="text-emerald-300 font-semibold border-b border-emerald-500/25 pb-0.5">
                          Entradas por origem
                        </div>
                        {inflows.length === 0 ? (
                          <div className="text-[#9e8c6e]">Nenhuma entrada ainda.</div>
                        ) : (
                          inflows.map(([cat, val]) => (
                            <div key={cat} className="flex justify-between gap-1 text-[#e8d9bc]">
                              <span className="truncate">{GOLD_TX_LABELS[cat] || cat}</span>
                              <span className="text-emerald-300 font-semibold shrink-0">+{formatGold(val)}</span>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-rose-300 font-semibold border-b border-rose-500/25 pb-0.5">
                          Saídas por destino
                        </div>
                        {outflows.length === 0 ? (
                          <div className="text-[#9e8c6e]">Nenhuma saída ainda.</div>
                        ) : (
                          outflows.map(([cat, val]) => (
                            <div key={cat} className="flex justify-between gap-1 text-[#e8d9bc]">
                              <span className="truncate">{GOLD_TX_LABELS[cat] || cat}</span>
                              <span className="text-rose-300 font-semibold shrink-0">{formatGold(val)}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Filterable Transaction Statement */}
                    <div className="pt-1.5 border-t border-white/10 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-[#d9c59d]">
                          Extrato ({visibleTx.length})
                        </span>
                        <div className="flex items-center gap-1 text-[9.5px]">
                          {(
                            [
                              ['all', 'Todas'],
                              ['in', 'Entradas'],
                              ['out', 'Saídas'],
                            ] as const
                          ).map(([id, lbl]) => (
                            <button
                              key={id}
                              onClick={() => setTxFilter(id)}
                              className={`px-1.5 py-0.5 border cursor-pointer ${
                                txFilter === id
                                  ? 'bg-amber-800 border-amber-400 text-white'
                                  : 'bg-black/30 border-white/15 text-[#cbb996] hover:text-white'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-0.5 pr-1 font-mono-num text-[9.5px]">
                        {visibleTx.length === 0 ? (
                          <div className="text-[#9e8c6e] py-1">Sem transações registradas neste filtro.</div>
                        ) : (
                          visibleTx.slice(0, 60).map((tx) => (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between gap-2 py-0.5 border-b border-white/5"
                            >
                              <span className="text-[#9e8c6e] shrink-0">D{tx.day}</span>
                              <span className="text-[#e8d9bc] truncate flex-1">{tx.label}</span>
                              <span
                                className={`font-bold shrink-0 ${
                                  tx.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'
                                }`}
                              >
                                {tx.amount >= 0 ? `+${formatGold(tx.amount)}` : formatGold(tx.amount)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Highlights: Biggest earner / spender */}
              <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                <div className="p-2 bg-emerald-950/35 border border-emerald-600/30">
                  <div className="text-emerald-200/80 uppercase text-[9.5px] font-semibold">Maior Arrecadação</div>
                  <div className="font-semibold text-[#f5e6c4] truncate mt-0.5">
                    {topEarner ? getBuildingDisplayName(topEarner.b) : '—'}
                  </div>
                  <div className="font-mono-num text-emerald-300 font-bold">
                    {topEarner ? formatGold(topEarner.rev) : '0'}
                  </div>
                </div>
                <div className="p-2 bg-rose-950/35 border border-rose-600/30">
                  <div className="text-rose-200/80 uppercase text-[9.5px] font-semibold">Maior Manut./Dia</div>
                  <div className="font-semibold text-[#f5e6c4] truncate mt-0.5">
                    {topSpender ? getBuildingDisplayName(topSpender.b) : '—'}
                  </div>
                  <div className="font-mono-num text-rose-300 font-bold">
                    {topSpender ? `-${formatGold(topSpender.upkeepDay)}/dia` : '0/dia'}
                  </div>
                </div>
              </div>

              {/* Per-facility breakdown table with sort filters */}
              <div className="p-2 bg-black/30 border border-amber-500/20 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-semibold text-[#f5e6c4] text-[11px]">Balanço por Instalação</div>
                  <div className="flex items-center gap-1 text-[9.5px]">
                    {(
                      [
                        { id: 'upkeepDay', label: 'Manut./d' },
                        { id: 'loss', label: 'Prejuízo' },
                        { id: 'expense', label: 'Gasto' },
                        { id: 'revenue', label: 'Receita' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setManageSort(opt.id)}
                        className={`px-1.5 py-0.5 border cursor-pointer ${
                          manageSort === opt.id
                            ? 'bg-amber-700/85 border-amber-400 text-white'
                            : 'bg-black/30 border-amber-500/20 text-[#cbb996] hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                  {sortedRows.map(({ b, rev, upkeep, wages, net, upkeepDay, mergeTier, isWork, workWage, isLowWage, resourceLimit, resourceRemainingRatio, isConvertedRuins }) => (
                    <button
                      key={b.id}
                      onClick={() => {
                        onSelectEntity({ type: 'building', id: b.id });
                        onFocusPos(b.x, b.y);
                      }}
                      className="w-full text-left px-2 py-1 bg-white/5 hover:bg-white/10 flex items-center justify-between gap-2 text-[10.5px] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[#f0dfb8] truncate flex items-center gap-1">
                          <span className="truncate">{getBuildingDisplayName(b)}</span>
                          {mergeTier >= 2 && (
                            <span className="text-[9px] px-1 bg-amber-800/70 text-amber-200 font-mono-num shrink-0">
                              Nv.{mergeTier}
                            </span>
                          )}
                          {isConvertedRuins && (
                            <span className="text-[9px] px-1 bg-purple-900/75 text-purple-200 shrink-0">
                              Ruína
                            </span>
                          )}
                          {resourceLimit > 0 && resourceRemainingRatio <= 0.5 && (
                            <span className={`text-[9px] px-1 font-mono-num shrink-0 ${resourceRemainingRatio <= 0.25 ? 'bg-rose-900/85 text-rose-200' : 'bg-amber-800/85 text-amber-200'}`}>
                              ⚠{Math.round(resourceRemainingRatio * 100)}%
                            </span>
                          )}
                          {isLowWage && (
                            <span className="text-[9px] px-1 bg-rose-900/80 text-rose-200 shrink-0">
                              Sal.↓
                            </span>
                          )}
                          {!b.isOpen && (
                            <span className="text-[9px] px-1 bg-rose-900/80 text-rose-200 shrink-0">
                              Fech.
                            </span>
                          )}
                        </div>
                        <div className="text-[9.5px] text-[#a89574] font-mono-num">
                          <span className="text-amber-200">-{upkeepDay}o/d</span>
                          {isWork ? ` · Sal/t: ${workWage}o` : ''} · Rec: +{rev}o · Man: {upkeep}o · Sal: {wages}o
                        </div>
                      </div>
                      <span className={`font-mono-num font-bold shrink-0 ${net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {net >= 0 ? '+' : ''}{net}o
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Hunting & Fishing Metrics */}
              <div className={`p-2.5 border space-y-1.5 ${scarceHunting ? 'bg-amber-950/45 border-amber-500/55' : 'bg-black/30 border-emerald-500/25'}`}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#f5e6c4] text-[11px]">Fauna, Caça e Pesca</span>
                  <span className="font-mono-num text-[10px] text-[#d4c4a4]">
                    Terra: {wildLand} · Peixes: {wildFish}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num text-[10.5px]">
                  <div className="bg-black/25 p-1">
                    <div className="text-[9px] text-[#bfb094]">Tentativas</div>
                    <div className="font-bold text-[#f5e6c4]">{hunt.attempts}</div>
                  </div>
                  <div className="bg-black/25 p-1">
                    <div className="text-[9px] text-[#bfb094]">Caças / Peixes</div>
                    <div className="font-bold text-emerald-300">{hunt.successes} / {hunt.fishCaught}</div>
                  </div>
                  <div className="bg-black/25 p-1">
                    <div className="text-[9px] text-[#bfb094]">Sem Presa</div>
                    <div className={`font-bold ${hunt.failuresNoPrey > 0 ? 'text-amber-300' : 'text-[#cbb996]'}`}>
                      {hunt.failuresNoPrey}
                    </div>
                  </div>
                </div>
                {scarceHunting && (
                  <p className="text-[10.5px] text-amber-200 leading-snug">
                    ⚠ Caça escassa! Construa uma <strong>Casa de Criação de Caça</strong> (coelhos/alces) ou <strong>Viveiro de Peixes</strong> na aba Construir.
                  </p>
                )}
              </div>

              {/* Park Rules: Duels, Bets & Tax */}
              <div className="p-2.5 bg-black/30 border border-amber-500/25 space-y-2">
                <div className="font-semibold text-[#f5e6c4] text-[11px]">Regras do Parque (Duelos)</div>
                <label className="flex items-center justify-between gap-2 text-[11px] text-[#e8d9bc] cursor-pointer">
                  <span>Permitir desafios / duelos entre aventureiros</span>
                  <input
                    type="checkbox"
                    checked={rules.allowDuels}
                    onChange={(e) => onUpdateParkRules({ allowDuels: e.target.checked })}
                    className="accent-amber-500 cursor-pointer"
                  />
                </label>
                <label className={`flex items-center justify-between gap-2 text-[11px] cursor-pointer ${rules.allowDuels ? 'text-[#e8d9bc]' : 'text-stone-500'}`}>
                  <span>Permitir apostas (ouro e itens) nos duelos</span>
                  <input
                    type="checkbox"
                    disabled={!rules.allowDuels}
                    checked={rules.allowDuelBets}
                    onChange={(e) => onUpdateParkRules({ allowDuelBets: e.target.checked })}
                    className="accent-amber-500 cursor-pointer"
                  />
                </label>
                <div className="space-y-1">
                  <div className="flex justify-between text-[10.5px] text-[#d4c4a4]">
                    <span>Taxa / imposto por combate</span>
                    <span className="font-mono-num font-bold text-amber-300">{rules.duelTaxGold} ouro</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    disabled={!rules.allowDuels}
                    value={rules.duelTaxGold}
                    onChange={(e) => onUpdateParkRules({ duelTaxGold: Number(e.target.value) })}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
                <div className="text-[10px] text-[#a89574] font-mono-num pt-1 border-t border-white/10">
                  Duelos realizados: {hunt.duelsHeld} · Imposto arrecadado: {hunt.duelTaxCollected}o
                </div>
              </div>
            </div>
          );
        })()}

        {/* === FAVORITOS === */}
        {tab === 'favorites' && (
          <div className="space-y-2.5">
            {favorites.length === 0 ? (
              <div className="text-center py-8 px-3 space-y-2">
                <Star className="w-7 h-7 text-amber-400/40 mx-auto" />
                <p className="text-[#cbb996] leading-snug">
                  Clique em qualquer aventureiro no parque e toque na estrela para acompanhá-lo aqui.
                </p>
              </div>
            ) : (
              favorites.map((v) => {
                const party = v.partyId ? gameState.parties.find((p) => p.id === v.partyId) : null;
                return (
                  <div
                    key={v.id}
                    className={`p-2.5 border space-y-2 ${
                      v.alive
                        ? 'bg-black/30 border-amber-400/35'
                        : 'bg-black/35 border-rose-500/40'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="bg-black/40 border border-amber-400/30 p-0.5 shrink-0">
                        <HeroSpriteThumb
                          advClass={v.advClass}
                          race={v.race}
                          cloakColor={v.cloakColor}
                          skinColor={v.skinColor}
                          hairColor={v.hairColor}
                          mountLevel={v.mountLevel}
                          size={38}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1.5">
                          <button
                            onClick={() => {
                              onSelectEntity({ type: 'visitor', id: v.id });
                              if (v.alive && v.state !== 'ON_QUEST') onFocusPos(v.x, v.y);
                            }}
                            className="font-semibold text-[#f7e7c1] hover:underline truncate cursor-pointer text-left"
                          >
                            {v.name}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => {
                                onSelectEntity({ type: 'visitor', id: v.id });
                                if (v.alive && v.state !== 'ON_QUEST') onFocusPos(v.x, v.y);
                              }}
                              className="text-[10.5px] text-amber-300 underline hover:text-amber-200 cursor-pointer"
                            >
                              Ir
                            </button>
                            <button
                              onClick={() => onToggleFavorite(v.id)}
                              title="Remover dos favoritos"
                              className="p-0.5 text-amber-400 hover:text-amber-200 cursor-pointer"
                            >
                              <Star className="w-3.5 h-3.5 fill-amber-400" />
                            </button>
                          </div>
                        </div>
                        <div className="text-[10.5px] text-[#c7b494]">
                          {v.tier} · {v.advClass} Nv.{v.level}
                          {party ? ` · ${party.name}` : ''}
                        </div>
                        <div className={`text-[10.5px] mt-0.5 ${v.alive ? 'text-[#e3d3b1]' : 'text-rose-300 font-semibold'}`}>
                          {v.alive ? v.activityLabel : `Caído (${v.deathCause})`}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="h-1.5 bg-black/50 overflow-hidden">
                        <div
                          className={`h-full transition-all ${v.alive ? 'bg-rose-500' : 'bg-stone-600'}`}
                          style={{ width: `${Math.max(0, Math.min(100, (v.hp / v.maxHp) * 100))}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10.5px] font-mono-num text-[#c7b494]">
                        <span>HP {Math.round(v.hp)}/{v.maxHp}</span>
                        <span>{Math.round(v.gold)}o · {v.monstersDefeated || 0} monst. · {v.dungeonsCleared} masm.</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* === PROGRESSÃO DE MASMORRAS === */}
        {tab === 'progress' && (
          <div className="space-y-2.5">
            {/* Eventos de Monstros */}
            {(() => {
              const eventInfo = getEventMonsterQueue(gameState);
              return (
                <div className="p-2.5 bg-rose-950/45 border border-rose-500/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#ffd8cf] flex items-center gap-1">
                        <Skull className="w-3.5 h-3.5" />
                        <span>Eventos de Monstros</span>
                      </div>
                      <div className="text-[10.5px] text-[#e0b8b0]">
                        {eventInfo.paused
                          ? 'Fila PAUSADA'
                          : gameState.activeEventLabel
                          ? gameState.activeEventLabel
                          : eventInfo.hasActiveEvent
                          ? 'Invasão em andamento!'
                          : `Próximo ataque em ~${Math.ceil(eventInfo.nextTimer)}s`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={onToggleEventQueuePause}
                        title={eventInfo.paused ? 'Retomar fila de eventos' : 'Pausar fila de eventos'}
                        className={`px-2 py-1.5 border text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                          eventInfo.paused
                            ? 'bg-emerald-800 border-emerald-400/60 text-white hover:bg-emerald-700'
                            : 'bg-amber-800 border-amber-400/60 text-white hover:bg-amber-700'
                        }`}
                      >
                        {eventInfo.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                        <span>{eventInfo.paused ? 'Retomar' : 'Pausar'}</span>
                      </button>
                      <button
                        onClick={onTriggerEvent}
                        className="px-2 py-1.5 bg-rose-800 hover:bg-rose-700 border border-rose-400/50 text-[10.5px] font-semibold text-white cursor-pointer"
                      >
                        Liberar
                      </button>
                    </div>
                  </div>

                  {/* Fila gerenciável de próximos monstros */}
                  <div className="pt-1.5 border-t border-rose-500/25 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-rose-200/85 font-semibold">
                        Fila de Ameaças (reordene ou remova)
                      </span>
                    </div>
                    <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                      {eventInfo.queue.map((kind, idx) => {
                        const def = MONSTER_DEFS[kind];
                        const isNext = idx === 0;
                        return (
                          <div
                            key={`${kind}-${idx}`}
                            className={`flex items-center justify-between gap-2 px-2 py-1 border ${
                              isNext
                                ? 'bg-rose-900/60 border-amber-400/70'
                                : 'bg-black/35 border-rose-500/25'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`text-[9.5px] font-mono-num w-6 shrink-0 ${isNext ? 'text-amber-300 font-bold' : 'text-stone-400'}`}>
                                #{idx + 1}
                              </span>
                              <MonsterSpriteThumb kind={kind} size={22} />
                              <div className="min-w-0">
                                <span className="text-[10.5px] text-[#f6e3d8] truncate block">
                                  {def.name} {def.canFly ? '🦅' : ''}
                                </span>
                                <span className="text-[9.5px] font-mono-num text-amber-300/90">
                                  Nv.{def.baseLevel} · Poder {def.basePower} · Vida {def.baseHp}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                disabled={idx === 0}
                                onClick={() => onMoveEventQueueItem(idx, -1)}
                                title="Mover para cima"
                                className="p-0.5 text-[#e8d9bc] hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                disabled={idx === eventInfo.queue.length - 1}
                                onClick={() => onMoveEventQueueItem(idx, 1)}
                                title="Mover para baixo"
                                className="p-0.5 text-[#e8d9bc] hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => onRemoveEventQueueItem(idx)}
                                title="Remover da fila"
                                className="p-0.5 text-rose-300 hover:bg-rose-800/60 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1 pt-1">
                      <select
                        value={addKind}
                        onChange={(e) => setAddKind(e.target.value as MonsterKind)}
                        className="flex-1 bg-[#1e150e] border border-amber-500/35 text-[#f5e6c4] text-[10.5px] px-1.5 py-1"
                      >
                        {EVENT_MONSTER_POOL.map((p) => (
                          <option key={p.kind} value={p.kind}>
                            {MONSTER_DEFS[p.kind].name}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => onAddEventQueueItem(addKind)}
                        className="px-2 py-1 bg-amber-800 hover:bg-amber-700 border border-amber-400/50 text-[10.5px] font-semibold text-white flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  {/* Pool possível por prestígio e nível médio */}
                  <div className="pt-1.5 border-t border-rose-500/20 space-y-1">
                    <div className="text-[9.5px] uppercase tracking-wider text-[#d9b8ae]/85">
                      Monstros possíveis (Rep.: {Math.round(gameState.parkPrestige)} · Nv. méd.: {eventInfo.avgHeroLevel.toFixed(1)} · Onda {eventInfo.waveCount})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {eventInfo.pool.map((p) => (
                        <span
                          key={p.kind}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 border text-[9.5px] ${
                            p.unlocked
                              ? 'bg-black/35 border-amber-500/35 text-[#f6e3d8]'
                              : 'bg-black/25 border-stone-700/60 text-stone-400 opacity-75'
                          }`}
                        >
                          {!p.unlocked && <Lock className="w-2.5 h-2.5" />}
                          <span>{MONSTER_DEFS[p.kind].name.split(' ')[0]}</span>
                          {!p.unlocked && (
                            <span className="font-mono-num text-[8.5px] text-amber-300/80">
                              {p.minPrestige}p
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>

                  {gameState.monsters.length > 0 && (
                    <div className="pt-1.5 border-t border-rose-500/25 space-y-1">
                      {gameState.monsters.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        onSelectEntity({ type: 'monster', id: m.id });
                        onFocusPos(m.x, m.y);
                      }}
                      className="w-full text-left flex items-center justify-between gap-2 px-2 py-1 bg-black/30 hover:bg-black/50 text-[10.5px] cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MonsterSpriteThumb
                          kind={m.kind}
                          weaponLevel={m.weaponLevel}
                          armorLevel={m.armorLevel}
                          size={22}
                        />
                        <span className="truncate text-[#f6e3d8]">
                          {m.name} {m.isEvent ? '(EVENTO)' : ''}
                        </span>
                      </div>
                      <span className="font-mono-num text-amber-300 shrink-0 text-right">
                        Nv.{m.level} ×{m.packSize} · {m.kills} abates
                      </span>
                    </button>
                  ))}
                    </div>
                  )}
                </div>
              );
            })()}

            <p className="text-[11px] text-[#cbb996] leading-snug">
              Cada nova masmorra é liberada quando a anterior está construída e superada pelos aventureiros do parque.
            </p>
            {DUNGEON_ORDER.map((dId) => {
              const def = BUILDINGS[dId];
              const status = getDungeonUnlockStatus(gameState, dId);
              const builtInstances = gameState.buildings.filter((b) => b.defId === dId);
              const totalClears = builtInstances.reduce((s, b) => s + b.clears, 0);
              return (
                <div
                  key={dId}
                  className={`p-2.5 border ${
                    status.unlocked
                      ? 'bg-black/30 border-amber-500/30'
                      : 'bg-black/20 border-stone-700/60 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div className="bg-black/35 border border-amber-500/20 p-0.5 shrink-0">
                      <BuildingSpriteThumb defId={dId} size={36} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[#f5e6c4] flex items-center gap-1.5">
                            {status.unlocked ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
                            )}
                            <span className="truncate">{def.name}</span>
                          </div>
                          <div className="text-[11px] text-[#c7b494] mt-0.5">
                            {def.floors} andares · Chefe: {def.bossName}
                          </div>
                        </div>
                        <span className="font-mono-num text-[10.5px] text-amber-300 shrink-0">
                          Nv.{def.recommendedMinLevel}-{def.recommendedMaxLevel}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-1.5 text-[11px] flex items-center justify-between">
                    {status.unlocked ? (
                      <span className="text-emerald-300">
                        {builtInstances.length > 0
                          ? `Construída · ${totalClears} vitória(s)`
                          : 'Desbloqueada — pronta para construir!'}
                      </span>
                    ) : (
                      <span className="text-amber-200/90">
                        Requer: {status.reqLabel} ({status.currentClears}/{status.neededClears})
                      </span>
                    )}
                    {builtInstances[0] && (
                      <button
                        onClick={() => {
                          onSelectEntity({ type: 'building', id: builtInstances[0].id });
                          onFocusPos(builtInstances[0].x, builtInstances[0].y);
                        }}
                        className="text-amber-300 underline hover:text-amber-200 cursor-pointer shrink-0 ml-2"
                      >
                        Ir
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* === BANDOS === */}
        {tab === 'clans' && (
          <ClansTabPanel
            gameState={gameState}
            onCreateClan={onCreateClan}
            onUpdateClan={onUpdateClan}
            onDeleteClan={onDeleteClan}
            onTransferTreasury={onTransferClanTreasury}
            onToggleClanOverlay={onToggleClanOverlay}
            onStartBuildClanBuilding={onStartBuildClanBuilding}
            onSelectEntity={onSelectEntity}
            onFocusPos={onFocusPos}
          />
        )}
        {tab === 'parties' && (
          <div className="space-y-2.5">
            {activeParties.length === 0 ? (
              <p className="text-[#bfb094] text-center py-6">Nenhum bando ativo no momento.</p>
            ) : (
              activeParties.map((p) => {
                const members = p.memberIds
                  .map((id) => gameState.visitors.find((v) => v.id === id))
                  .filter((x): x is NonNullable<typeof x> => !!x);
                return (
                  <div
                    key={p.id}
                    className="p-2.5 bg-black/30 border border-amber-500/20 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#f5e6c4]">
                        <span
                          className="w-2.5 h-2.5 shrink-0"
                          style={{ backgroundColor: p.bannerColor }}
                        />
                        <span>{p.name}</span>
                      </div>
                      {p.isLegendary && (
                        <span className="text-[10px] text-amber-300 font-semibold">Lendário</span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {members.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => {
                            onSelectEntity({ type: 'visitor', id: m.id });
                            if (m.alive && m.state !== 'ON_QUEST') onFocusPos(m.x, m.y);
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 px-2 py-1 bg-white/5 hover:bg-white/10 text-[11px] cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <HeroSpriteThumb
                              advClass={m.advClass}
                              race={m.race}
                              cloakColor={m.cloakColor}
                              skinColor={m.skinColor}
                              hairColor={m.hairColor}
                              mountLevel={m.mountLevel}
                              size={24}
                            />
                            <span className={`truncate ${m.alive ? 'text-[#e8d9bc]' : 'text-rose-300'}`}>
                              {m.name}
                            </span>
                          </div>
                          <span className="text-[#b5a385] font-mono-num shrink-0">
                            {m.alive ? `${m.advClass} Nv.${m.level}` : 'Caído'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* === CAÍDOS / RESSURREIÇÃO === */}
        {tab === 'fallen' && (
          <div className="space-y-2.5">
            {DIFFICULTIES[gameState.difficulty].requiresResurrectRoll ? (
              <div className="p-2 bg-rose-950/60 border border-rose-500/45 text-[10.5px] text-rose-200 leading-snug">
                <strong>Modo Hardcore:</strong> cada ressurreição exige rolagem de{' '}
                <strong>d20 + CON + templo (CD {DIFFICULTIES[gameState.difficulty].resurrectDc ?? 12})</strong>.
                Falhar sela a alma em <strong>morte definitiva</strong>! A ressurreição automática fica desativada.
              </div>
            ) : (
              <label className="flex items-center justify-between gap-2 p-2 bg-black/30 border border-amber-500/20 cursor-pointer">
                <span className="text-[11px] text-[#e8d9bc]">
                  Ressurreição automática nos templos
                </span>
                <input
                  type="checkbox"
                  checked={gameState.autoResurrect}
                  onChange={onToggleAutoResurrect}
                  className="accent-amber-500 cursor-pointer"
                />
              </label>
            )}

            {fallen.length === 0 ? (
              <p className="text-[#bfb094] text-center py-6">
                Nenhum aventureiro caído aguardando ressurreição!
              </p>
            ) : (
              fallen.map((v) => (
                <div
                  key={v.id}
                  className={`p-2.5 border space-y-2 ${
                    v.permanentlyDead
                      ? 'bg-black/50 border-rose-800/50 opacity-85'
                      : 'bg-black/35 border-rose-500/30'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div className="bg-black/40 border border-rose-500/30 p-0.5 shrink-0 opacity-85">
                      <HeroSpriteThumb
                        advClass={v.advClass}
                        race={v.race}
                        cloakColor={v.cloakColor}
                        skinColor={v.skinColor}
                        hairColor={v.hairColor}
                        mountLevel={0}
                        size={32}
                      />
                    </div>
                    <div>
                      <button
                        onClick={() => onSelectEntity({ type: 'visitor', id: v.id })}
                        className="font-semibold text-rose-200 hover:underline cursor-pointer text-left"
                      >
                        {v.name}
                      </button>
                      <div className="text-[10.5px] text-[#c7b494]">
                        {v.advClass} Nv.{v.level} · {v.resurrectionCount}× ressuscitado
                      </div>
                      <div className="text-[10px] text-rose-300/80">
                        Causa: {v.deathCause}
                      </div>
                    </div>
                  </div>

                  {v.permanentlyDead ? (
                    <div className="text-[10.5px] font-semibold text-rose-400">
                      Morte Definitiva — a alma não pode mais retornar.
                    </div>
                  ) : temples.length === 0 ? (
                    <div className="text-[10.5px] text-amber-200">
                      Construa um templo para ressuscitar.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {temples.map((t) => {
                        const def = BUILDINGS[t.defId];
                        const isHc = !!DIFFICULTIES[gameState.difficulty].requiresResurrectRoll;
                        const templeBonus =
                          def.deity === 'fenix' ? 2 : def.deity === 'solaris' || def.deity === 'noctra' ? 1 : 0;
                        return (
                          <button
                            key={t.id}
                            onClick={() => onResurrect(v.id, t.id)}
                            className={`px-2 py-1 border text-[10.5px] text-left transition-colors cursor-pointer ${
                              isHc
                                ? 'bg-rose-950/60 border-rose-400/55 hover:bg-rose-900/70 text-rose-100'
                                : 'bg-amber-900/45 border-amber-400/50 hover:bg-amber-800/60 text-[#f5e7c4]'
                            }`}
                          >
                            <div className="font-semibold truncate">{def.shortName}</div>
                            <div className="text-[9.5px] font-mono-num text-amber-200/90">
                              {isHc ? `Rolar d20 (+${templeBonus})` : 'Grátis'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* === CRÔNICA === */}
        {tab === 'badges' && (
          <div className="space-y-2">
            <div className="p-2 bg-black/30 border border-amber-500/25 flex items-center justify-between text-[11px]">
              <span className="text-[#f4d996] font-display font-bold flex items-center gap-1.5">
                <Award className="w-4 h-4 text-amber-400" />
                Sistema de Emblemas
              </span>
              <span className="font-mono-num text-amber-300 font-semibold">
                {(gameState.unlockedBadges || []).length}/{BADGE_DEFS.length}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {BADGE_DEFS.map((b) => {
                const unlocked = (gameState.unlockedBadges || []).includes(b.id);
                const prog = Math.min(b.goal, getBadgeProgress(gameState, b.id));
                const pct = Math.min(100, Math.round((prog / Math.max(1, b.goal)) * 100));
                return (
                  <div
                    key={b.id}
                    className={`p-2 border ${
                      unlocked
                        ? 'bg-amber-950/50 border-amber-400/70 text-[#fff3cc]'
                        : 'bg-black/25 border-amber-500/15 text-[#c7b79b]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[11.5px] flex items-center gap-1.5">
                        {unlocked ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        )}
                        {b.name}
                      </span>
                      <span className="font-mono-num text-[10px]">
                        {formatGold(prog)}/{formatGold(b.goal)}
                      </span>
                    </div>
                    <p className="text-[10px] opacity-85 mt-0.5">{b.description}</p>
                    <div className="w-full h-1.5 bg-black/50 mt-1.5 overflow-hidden">
                      <div
                        className={`h-full transition-all ${unlocked ? 'bg-amber-400' : 'bg-emerald-600/80'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'logs' && (
          <div className="space-y-1.5">
            {gameState.logs.map((log) => (
              <div
                key={log.id}
                className="px-2.5 py-1.5 bg-black/25 border border-amber-500/10 text-[11px] leading-snug"
              >
                <span className="font-mono-num text-[#a89574]">D{log.day} · </span>
                <span
                  className={
                    log.kind === 'victory'
                      ? 'text-emerald-300'
                      : log.kind === 'death'
                      ? 'text-rose-300'
                      : log.kind === 'resurrect'
                      ? 'text-sky-300'
                      : log.kind === 'unlock'
                      ? 'text-amber-300 font-semibold'
                      : log.kind === 'legend'
                      ? 'text-yellow-200 font-semibold'
                      : 'text-[#dfd0b3]'
                  }
                >
                  {log.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
