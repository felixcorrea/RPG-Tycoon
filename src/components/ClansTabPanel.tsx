import React, { useState } from 'react';
import {
  ArrowRightCircle,
  Castle,
  Coins,
  Crown,
  Eye,
  EyeOff,
  Flag,
  Lock,
  Plus,
  Shield,
  Skull,
  Swords,
  Trash2,
  Users,
} from 'lucide-react';
import { BUILDINGS, CLAN_BUILDING_ORDER } from '../game/catalog';
import { CLAN_COLOR_SWATCHES, CLAN_EMBLEMS } from '../game/clanEmblems';
import { getBuildingCost, getBuildingDisplayName, getClanStats } from '../game/engine';
import { Clan, ClanEmblemId, GameState, SelectedEntity } from '../game/types';
import { ClanEmblem } from './ClanEmblem';
import { BuildingSpriteThumb } from './SpriteThumb';

interface ClansTabPanelProps {
  gameState: GameState;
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
  onTransferTreasury: (clanId: string, amount: number) => void;
  onToggleClanOverlay: () => void;
  onStartBuildClanBuilding: (defId: string, clanId: string) => void;
  onSelectEntity: (ent: SelectedEntity) => void;
  onFocusPos: (x: number, y: number) => void;
}

export const ClansTabPanel: React.FC<ClansTabPanelProps> = ({
  gameState,
  onCreateClan,
  onUpdateClan,
  onDeleteClan,
  onTransferTreasury,
  onToggleClanOverlay,
  onStartBuildClanBuilding,
  onSelectEntity,
  onFocusPos,
}) => {
  const clans = gameState.clans || [];
  const [creating, setCreating] = useState(clans.length === 0);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(CLAN_COLOR_SWATCHES[0]);
  const [newEmblem, setNewEmblem] = useState<ClanEmblemId>('wolf');
  const [newFee, setNewFee] = useState(35);
  const [newTax, setNewTax] = useState(12);
  const [editingClanId, setEditingClanId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateClan({
      name: newName.trim() || `Clã ${clans.length + 1}`,
      color: newColor,
      emblem: newEmblem,
      enlistFee: newFee,
      taxRate: newTax,
    });
    setNewName('');
    setNewColor(CLAN_COLOR_SWATCHES[(clans.length + 1) % CLAN_COLOR_SWATCHES.length]);
    setNewEmblem(CLAN_EMBLEMS[(clans.length + 1) % CLAN_EMBLEMS.length].id);
    setCreating(false);
  };

  return (
    <div className="space-y-3">
      {/* Top bar: Visão dos Clãs + Criar Novo Clã */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={onToggleClanOverlay}
          className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 border text-[11px] font-semibold cursor-pointer transition-colors ${
            gameState.showClanOverlay
              ? 'bg-amber-700/90 border-amber-300 text-white'
              : 'bg-black/35 border-amber-500/35 text-[#f0dfb8] hover:bg-white/10'
          }`}
        >
          {gameState.showClanOverlay ? (
            <Eye className="w-3.5 h-3.5" />
          ) : (
            <EyeOff className="w-3.5 h-3.5" />
          )}
          <span>Visão dos Clãs: {gameState.showClanOverlay ? 'Ativa' : 'Oculta'}</span>
        </button>
        <button
          onClick={() => setCreating((v) => !v)}
          className="px-2.5 py-1.5 bg-emerald-800/90 hover:bg-emerald-700 border border-emerald-400/50 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{creating ? 'Fechar' : 'Novo Clã'}</span>
        </button>
      </div>

      {/* Create clan form */}
      {creating && (
        <form
          onSubmit={handleSubmitCreate}
          className="p-2.5 bg-black/40 border border-amber-500/45 space-y-2"
        >
          <div className="flex items-center gap-2">
            <ClanEmblem emblem={newEmblem} color={newColor} size={32} />
            <div className="flex-1 min-w-0">
              <label className="block text-[9.5px] uppercase tracking-wider text-[#cbb996] mb-0.5">
                Nome do Clã
              </label>
              <input
                type="text"
                maxLength={28}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: Guardiões do Lobo"
                className="w-full px-2 py-1 bg-[#1e150e] border border-amber-500/40 text-[#f5e6c4] text-[11px]"
              />
            </div>
          </div>

          {/* Color swatches */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] text-[#cbb996]">
              <span>Cor base</span>
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                title="Escolher cor personalizada"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {CLAN_COLOR_SWATCHES.map((hex) => (
                <button
                  type="button"
                  key={hex}
                  onClick={() => setNewColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-5 h-5 border cursor-pointer ${
                    newColor === hex ? 'border-white scale-110' : 'border-black/50 opacity-85 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Animal emblem selector */}
          <div className="space-y-1">
            <div className="text-[9.5px] text-[#cbb996]">Emblema animal</div>
            <div className="grid grid-cols-5 gap-1">
              {CLAN_EMBLEMS.map((em) => (
                <button
                  type="button"
                  key={em.id}
                  onClick={() => setNewEmblem(em.id)}
                  className={`flex flex-col items-center gap-0.5 p-1 border text-[8.5px] cursor-pointer ${
                    newEmblem === em.id
                      ? 'bg-amber-800/80 border-amber-300 text-white'
                      : 'bg-black/30 border-amber-500/20 text-[#d4c4a4] hover:bg-white/10'
                  }`}
                >
                  <ClanEmblem emblem={em.id} color={newColor} size={18} />
                  <span className="truncate w-full text-center">{em.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Fee & Tax sliders */}
          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div>
              <div className="flex justify-between text-[#cbb996]">
                <span>Taxa alistamento</span>
                <span className="font-mono-num text-amber-200">{newFee}o</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                step={5}
                value={newFee}
                onChange={(e) => setNewFee(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-[#cbb996]">
                <span>Imposto saque</span>
                <span className={`font-mono-num ${newTax > 20 ? 'text-rose-300' : 'text-emerald-300'}`}>
                  {newTax}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={2}
                value={newTax}
                onChange={(e) => setNewTax(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-1.5 bg-amber-700 hover:bg-amber-600 border border-amber-300/60 text-white font-semibold text-[11px] cursor-pointer"
          >
            Fundar Clã
          </button>
        </form>
      )}

      {/* Empty state explanation */}
      {clans.length === 0 && !creating && (
        <div className="p-3 bg-black/30 border border-amber-500/25 text-center space-y-1 text-[#d4c4a4]">
          <Shield className="w-6 h-6 mx-auto text-amber-400/70" />
          <div className="font-semibold text-[#f5e6c4]">Nenhum clã criado ainda</div>
          <div className="text-[10.5px] leading-snug text-[#bfb094]">
            Sem clãs, os aventureiros agem livremente. Ao criar um clã e construir sua Sede,
            eles passam a se alistar, conquistar masmorras e disputar territórios.
          </div>
        </div>
      )}

      {/* Clan Cards */}
      <div className="space-y-3">
        {clans.map((clan) => {
          const st = getClanStats(gameState, clan.id);
          const isEditing = editingClanId === clan.id;

          return (
            <div
              key={clan.id}
              className="p-2.5 bg-black/35 border space-y-2"
              style={{ borderColor: `${clan.color}99` }}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ClanEmblem emblem={clan.emblem} color={clan.color} size={32} />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#f5e6c4] text-[12.5px] truncate flex items-center gap-1.5">
                      <span>{clan.name}</span>
                      {!st.hasBase && (
                        <span className="text-[9px] px-1 py-0.2 bg-amber-900/80 border border-amber-400/40 text-amber-200 shrink-0">
                          Sem Sede
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#cbb996] flex flex-wrap gap-x-2">
                      <span>Prestígio: <strong className="text-amber-300">{clan.prestige}</strong></span>
                      <span>Cofre: <strong className="text-emerald-300">{Math.round(clan.treasury)}o</strong></span>
                      <span>Lealdade: <strong className={st.avgLoyalty < 48 ? 'text-rose-300' : 'text-sky-300'}>{st.avgLoyalty}%</strong></span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => setEditingClanId(isEditing ? null : clan.id)}
                    className="px-1.5 py-0.5 text-[10px] bg-white/10 hover:bg-white/20 text-[#f0dfb8] border border-white/15 cursor-pointer"
                  >
                    {isEditing ? 'OK' : 'Editar'}
                  </button>
                  {confirmDeleteId === clan.id ? (
                    <button
                      onClick={() => {
                        onDeleteClan(clan.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-1.5 py-0.5 text-[10px] bg-rose-700 hover:bg-rose-600 text-white border border-rose-300 cursor-pointer"
                    >
                      Confirmar
                    </button>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(clan.id)}
                      title="Dissolver clã"
                      className="p-1 text-rose-300/80 hover:text-rose-200 hover:bg-rose-900/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Inline customization */}
              {isEditing && (
                <div className="p-2 bg-black/35 border border-white/10 space-y-2">
                  <input
                    type="text"
                    maxLength={28}
                    value={clan.name}
                    onChange={(e) => onUpdateClan(clan.id, { name: e.target.value })}
                    className="w-full px-2 py-1 bg-[#1e150e] border border-amber-500/35 text-[#f5e6c4] text-[11px]"
                  />
                  <div className="flex flex-wrap gap-1 items-center">
                    {CLAN_COLOR_SWATCHES.map((hex) => (
                      <button
                        type="button"
                        key={hex}
                        onClick={() => onUpdateClan(clan.id, { color: hex })}
                        style={{ backgroundColor: hex }}
                        className={`w-4 h-4 border cursor-pointer ${
                          clan.color === hex ? 'border-white scale-110' : 'border-black/50'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      value={clan.color}
                      onChange={(e) => onUpdateClan(clan.id, { color: e.target.value })}
                      className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {CLAN_EMBLEMS.map((em) => (
                      <button
                        type="button"
                        key={em.id}
                        onClick={() => onUpdateClan(clan.id, { emblem: em.id })}
                        className={`flex flex-col items-center p-1 border text-[8.5px] cursor-pointer ${
                          clan.emblem === em.id
                            ? 'bg-amber-800/80 border-amber-300 text-white'
                            : 'bg-black/30 border-white/10 text-[#cbb996]'
                        }`}
                      >
                        <ClanEmblem emblem={em.id} color={clan.color} size={16} />
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div>
                      <div className="flex justify-between text-[#cbb996]">
                        <span>Alistamento</span>
                        <span className="font-mono-num text-amber-200">{clan.enlistFee}o</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        step={5}
                        value={clan.enlistFee}
                        onChange={(e) => onUpdateClan(clan.id, { enlistFee: Number(e.target.value) })}
                        className="w-full accent-amber-500"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[#cbb996]">
                        <span>Imposto</span>
                        <span className={`font-mono-num ${clan.taxRate > 20 ? 'text-rose-300' : 'text-emerald-300'}`}>
                          {clan.taxRate}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={40}
                        step={2}
                        value={clan.taxRate}
                        onChange={(e) => onUpdateClan(clan.id, { taxRate: Number(e.target.value) })}
                        className="w-full accent-amber-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Stats Grid */}
              <div className="grid grid-cols-4 gap-1 text-center font-mono-num text-[10px]">
                <div className="bg-black/30 border border-white/10 p-1">
                  <div className="text-[8.5px] text-[#bfb094] flex items-center justify-center gap-0.5">
                    <Users className="w-2.5 h-2.5" /> Membros
                  </div>
                  <div className="font-bold text-[#f5e6c4]">{st.memberCount}</div>
                  <div className="text-[8px] text-[#a89574]">{st.avgTenureDays.toFixed(1)}d méd.</div>
                </div>
                <div className="bg-black/30 border border-white/10 p-1">
                  <div className="text-[8.5px] text-[#bfb094] flex items-center justify-center gap-0.5">
                    <Flag className="w-2.5 h-2.5" /> Territ.
                  </div>
                  <div className="font-bold text-amber-200">{st.conqueredCount}</div>
                  <div className="text-[8px] text-[#a89574]">{st.clanBuildings.length} bases</div>
                </div>
                <div className="bg-black/30 border border-white/10 p-1">
                  <div className="text-[8.5px] text-[#bfb094] flex items-center justify-center gap-0.5">
                    <Skull className="w-2.5 h-2.5" /> Monstr.
                  </div>
                  <div className="font-bold text-rose-200">{st.monstersKilled}</div>
                  <div className="text-[8px] text-[#a89574]">abates</div>
                </div>
                <div className="bg-black/30 border border-white/10 p-1">
                  <div className="text-[8.5px] text-[#bfb094] flex items-center justify-center gap-0.5">
                    <Swords className="w-2.5 h-2.5" /> Duelos
                  </div>
                  <div className="font-bold text-sky-200">
                    {st.duelsWon}/{st.duelsLost}
                  </div>
                  <div className="text-[8px] text-[#a89574]">{st.duelWinRate}% vit.</div>
                </div>
              </div>

              {/* Fee/Tax & Treasury transfer */}
              <div className="flex items-center justify-between gap-2 text-[10px] pt-0.5">
                <div className="text-[#cbb996] font-mono-num">
                  Taxa: <strong className="text-[#f5e6c4]">{clan.enlistFee}o</strong> · Imp.:{' '}
                  <strong className={clan.taxRate > 20 ? 'text-rose-300' : 'text-emerald-300'}>
                    {clan.taxRate}%
                  </strong>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    disabled={clan.treasury < 50}
                    onClick={() => onTransferTreasury(clan.id, 100)}
                    className="px-1.5 py-0.5 bg-amber-800/80 hover:bg-amber-700 disabled:opacity-40 border border-amber-400/40 text-[9.5px] text-white flex items-center gap-0.5 cursor-pointer disabled:cursor-not-allowed"
                    title="Repassar até 100o ao cofre do parque"
                  >
                    <Coins className="w-2.5 h-2.5" /> +100o
                  </button>
                  <button
                    disabled={clan.treasury <= 0}
                    onClick={() => onTransferTreasury(clan.id, clan.treasury)}
                    className="px-1.5 py-0.5 bg-emerald-800/80 hover:bg-emerald-700 disabled:opacity-40 border border-emerald-400/40 text-[9.5px] text-white flex items-center gap-0.5 cursor-pointer disabled:cursor-not-allowed"
                    title="Repassar todo o cofre do clã ao parque"
                  >
                    <ArrowRightCircle className="w-2.5 h-2.5" /> Repassar
                  </button>
                </div>
              </div>

              {/* Clan Buildings (Base + Prestige-unlocked special buildings) */}
              <div className="pt-1.5 border-t border-white/10 space-y-1">
                <div className="text-[9.5px] uppercase tracking-wider text-[#d4c4a4] flex items-center gap-1">
                  <Castle className="w-3 h-3 text-amber-300" />
                  Instalações do Clã
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {CLAN_BUILDING_ORDER.map((defId) => {
                    const def = BUILDINGS[defId];
                    const req = def.clanPrestigeReq || 0;
                    const tCost = def.clanTreasuryCost || 0;
                    const unlocked = clan.prestige >= req;
                    const isBase = defId === 'sede_cla';
                    const parkCost = getBuildingCost(def, gameState.difficulty);
                    const canPay = isBase
                      ? gameState.resources.gold >= parkCost.gold &&
                        gameState.resources.materials >= parkCost.materials
                      : clan.treasury >= tCost;
                    const builtCount = st.clanBuildings.filter((b) => b.defId === defId).length;
                    return (
                      <button
                        key={defId}
                        disabled={!unlocked || !canPay}
                        onClick={() => onStartBuildClanBuilding(defId, clan.id)}
                        title={def.description}
                        className={`p-1.5 border text-left flex items-center gap-1.5 transition-colors ${
                          unlocked && canPay
                            ? 'bg-amber-950/45 hover:bg-amber-900/60 border-amber-400/45 cursor-pointer'
                            : 'bg-black/30 border-white/10 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <BuildingSpriteThumb defId={defId} size={26} />
                        <div className="min-w-0 flex-1">
                          <div className="text-[9.5px] font-semibold text-[#f5e6c4] truncate flex items-center gap-1">
                            {!unlocked && <Lock className="w-2.5 h-2.5 text-stone-400 shrink-0" />}
                            <span className="truncate">{def.shortName}</span>
                            {builtCount > 0 && (
                              <span className="text-[8px] px-1 bg-emerald-900/80 text-emerald-200 font-mono-num shrink-0">
                                ×{builtCount}
                              </span>
                            )}
                          </div>
                          <div className="text-[8.5px] font-mono-num text-[#cbb996]">
                            {!unlocked
                              ? `Req. ${req} prest.`
                              : isBase
                              ? `${parkCost.gold}o + ${parkCost.materials}m`
                              : `${tCost}o do clã`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Members & Territories quick lists */}
              {(st.members.length > 0 || st.territories.length > 0) && (
                <div className="pt-1 border-t border-white/10 grid grid-cols-2 gap-1.5 text-[9.5px]">
                  <div className="space-y-0.5 max-h-24 overflow-y-auto pr-0.5">
                    <div className="text-[#bfb094] font-semibold flex items-center gap-1">
                      <Crown className="w-2.5 h-2.5 text-amber-300" /> Membros ({st.memberCount})
                    </div>
                    {st.members.slice(0, 6).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          onSelectEntity({ type: 'visitor', id: m.id });
                          onFocusPos(m.x, m.y);
                        }}
                        className="w-full text-left px-1 py-0.5 bg-white/5 hover:bg-white/15 truncate flex justify-between gap-1 cursor-pointer"
                      >
                        <span className="truncate text-[#f0dfb8]">{m.name}</span>
                        <span className="font-mono-num text-[#a89574] shrink-0">
                          {Math.max(0, gameState.day - (m.clanJoinedAtDay ?? gameState.day))}d
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="space-y-0.5 max-h-24 overflow-y-auto pr-0.5">
                    <div className="text-[#bfb094] font-semibold flex items-center gap-1">
                      <Flag className="w-2.5 h-2.5" style={{ color: clan.color }} /> Domínios ({st.territoryCount})
                    </div>
                    {st.territories.slice(0, 6).map((b) => (
                      <button
                        key={b.id}
                        onClick={() => {
                          onSelectEntity({ type: 'building', id: b.id });
                          onFocusPos(b.x, b.y);
                        }}
                        className="w-full text-left px-1 py-0.5 bg-white/5 hover:bg-white/15 truncate text-[#f0dfb8] cursor-pointer"
                      >
                        {getBuildingDisplayName(b)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
