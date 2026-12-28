import React from 'react';
import {
  CheckCircle2,
  Lock,
  ScrollText,
  Skull,
  Star,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { BUILDINGS, DUNGEON_ORDER, MONSTER_DEFS } from '../game/catalog';
import { canAfford, getDungeonUnlockStatus, getEventMonsterQueue } from '../game/engine';
import { GameState, SelectedEntity } from '../game/types';
import { BuildingSpriteThumb, HeroSpriteThumb, MonsterSpriteThumb } from './SpriteThumb';

export type LedgerTab = 'favorites' | 'progress' | 'parties' | 'fallen' | 'logs';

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
}) => {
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
    <aside className="pointer-events-auto wood-panel fixed top-16 right-3 bottom-24 w-[345px] md:w-[405px] z-30 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-1 px-2.5 py-2 border-b border-amber-500/20">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'favorites', label: `Fav. (${favorites.length})`, icon: Star },
              { id: 'progress', label: 'Masmorras', icon: Swords },
              { id: 'parties', label: 'Bandos', icon: Users },
              { id: 'fallen', label: `Caídos (${fallen.length})`, icon: Skull },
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
                        {gameState.activeEventLabel
                          ? gameState.activeEventLabel
                          : eventInfo.hasActiveEvent
                          ? 'Invasão em andamento!'
                          : `Próximo ataque em ~${Math.ceil(eventInfo.nextTimer)}s`}
                      </div>
                    </div>
                    <button
                      onClick={onTriggerEvent}
                      className="px-2.5 py-1.5 bg-rose-800 hover:bg-rose-700 border border-rose-400/50 text-[10.5px] font-semibold text-white cursor-pointer shrink-0"
                    >
                      Liberar Evento
                    </button>
                  </div>

                  {/* Fila de próximos monstros nos eventos */}
                  {eventInfo.queue.length > 0 && (
                    <div className="pt-1.5 border-t border-rose-500/25 space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-rose-200/85 font-semibold">
                        Fila dos próximos eventos
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {eventInfo.queue.slice(0, 5).map((kind, idx) => {
                          const def = MONSTER_DEFS[kind];
                          const isNext = idx === 0;
                          return (
                            <div
                              key={`${kind}-${idx}`}
                              title={`${def.name} (Nv.${def.baseLevel})`}
                              className={`flex flex-col items-center p-1 border text-center ${
                                isNext
                                  ? 'bg-rose-900/60 border-amber-400/70'
                                  : 'bg-black/35 border-rose-500/25'
                              }`}
                            >
                              <span
                                className={`text-[8.5px] font-mono-num leading-none mb-0.5 ${
                                  isNext ? 'text-amber-300 font-bold' : 'text-stone-400'
                                }`}
                              >
                                {isNext ? '#1 PRÓX.' : `#${idx + 1}`}
                              </span>
                              <MonsterSpriteThumb kind={kind} size={24} />
                              <span className="text-[8.5px] leading-tight text-[#f6e3d8] truncate w-full">
                                {def.name.split(' ')[0]}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Pool possível por prestígio */}
                  <div className="pt-1.5 border-t border-rose-500/20 space-y-1">
                    <div className="text-[9.5px] uppercase tracking-wider text-[#d9b8ae]/85">
                      Monstros possíveis (Prestígio: {Math.round(gameState.parkPrestige)})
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

            {fallen.length === 0 ? (
              <p className="text-[#bfb094] text-center py-6">
                Nenhum aventureiro caído aguardando ressurreição!
              </p>
            ) : (
              fallen.map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 bg-black/35 border border-rose-500/30 space-y-2"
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
                      <div className="text-[10.5px] text-rose-300/80">
                        Causa: {v.deathCause}
                      </div>
                    </div>
                  </div>

                  {temples.length === 0 ? (
                    <div className="text-[10.5px] text-amber-200">
                      Construa um templo para ressuscitar.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {temples.map((t) => {
                        const def = BUILDINGS[t.defId];
                        const cost = def.resurrectCost!;
                        const ok = canAfford(gameState.resources, cost);
                        return (
                          <button
                            key={t.id}
                            disabled={!ok}
                            onClick={() => onResurrect(v.id, t.id)}
                            className={`px-2 py-1 border text-[10.5px] text-left transition-colors ${
                              ok
                                ? 'bg-amber-900/45 border-amber-400/50 hover:bg-amber-800/60 text-[#f5e7c4] cursor-pointer'
                                : 'bg-black/25 border-stone-700 text-stone-400 cursor-not-allowed'
                            }`}
                          >
                            <div className="font-semibold truncate">{def.shortName}</div>
                            <div className="font-mono-num text-[10px]">
                              {cost.gold}o · {cost.essence}e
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
