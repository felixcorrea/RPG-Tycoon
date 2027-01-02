import {
  ATTR_SHORT,
  BADGE_DEFS,
  BUILDINGS,
  CLASS_INFO,
  CURSE_NAMES,
  DIFFICULTIES,
  DUNGEON_ORDER,
  EVENT_MONSTER_POOL,
  FACTION_ORDER,
  FACTIONS,
  FIRST_NAMES_F,
  FIRST_NAMES_M,
  FIRST_NAMES_NB,
  FLOOR_COST,
  FLOOR_THEME_MAP,
  GENDERS,
  GRID_SIZE,
  HAIR_COLORS,
  INITIAL_SECTORS,
  LEGENDARY_PARTY_TEMPLATES,
  MONSTER_DEFS,
  MOUNT_NAMES,
  PARTY_TEMPLATES,
  PATH_COST,
  PATH_THEME_MAP,
  PLAYABLE_CLASSES,
  RACES,
  RACE_SKIN_COLORS,
  SAND_COST,
  SEA_RING_WIDTH,
  SEA_UNLOCK_COST,
  STAT_GEAR_POOL,
  SURNAMES,
  TURTLE_AWAKEN_ESSENCE_COST,
  TURTLE_SHELL_SLOT_COUNT,
  WATER_COST,
  formatGold,
} from './catalog';
import { sound } from './sound';
import {
  AdventurerClass,
  AdventurerTier,
  AttributeKey,
  Attributes,
  BuildingDef,
  BuildingInstance,
  Clan,
  ClanEmblemId,
  DailyHistoryEntry,
  DiceRollEntry,
  Difficulty,
  ExpansionSector,
  FactionId,
  FloorThemeId,
  GameState,
  GateArchStyle,
  GateThemeId,
  Gender,
  GiantTurtle,
  GiantTurtleSlot,
  GiantTurtleVariant,
  GiantTurtleZone,
  GoldTxCategory,
  HuntStats,
  LightningRollResult,
  LogEntry,
  MonsterKind,
  MonsterSpawnConfig,
  MonsterUnit,
  ParkRatingReport,
  ParkRules,
  Party,
  PathThemeId,
  RatingFactor,
  SeasonId,
  WeatherId,
  Race,
  ReputationBreakdown,
  Resources,
  SaveSlotMeta,
  TerrainType,
  Tile,
  UISnapshot,
  Visitor,
  WildAnimal,
  WildAnimalKind,
} from './types';

const SAVE_KEY = 'cidadela_dos_herois_save_v2';
const SAVE_SLOT_PREFIX = 'rpg_tycoon2_save_slot_';
const DAY_DURATION_SEC = 102; // Slower, more comfortable in-game day pace at 1x
export const BANKRUPTCY_DEBT_THRESHOLD = -10000;
export const DEBT_WARN_HIGH_THRESHOLD = -5000;
export const DEBT_WARN_CRITICAL_THRESHOLD = -8000;

export function getDebtAlertStage(gold: number): number {
  if (gold <= BANKRUPTCY_DEBT_THRESHOLD) return 4;
  if (gold <= DEBT_WARN_CRITICAL_THRESHOLD) return 3;
  if (gold <= DEBT_WARN_HIGH_THRESHOLD) return 2;
  if (gold < 0) return 1;
  return 0;
}

export function getDebtRecoveryTips(state: GameState): string[] {
  const tips: string[] = [];
  const openBuildings = state.buildings.filter(
    (b) => b.isOpen && state.tiles[b.y]?.[b.x]?.unlocked && b.defId !== 'portao_real' && b.defId !== 'cemiterio'
  );
  const idleCostly = openBuildings
    .filter((b) => (b.occupantIds?.length || 0) === 0 && getBuildingEffectiveStats(state, b).upkeepPerDay > 0)
    .sort((a, b) => getBuildingEffectiveStats(state, b).upkeepPerDay - getBuildingEffectiveStats(state, a).upkeepPerDay);
  if (idleCostly.length > 0) {
    const top = idleCostly[0];
    const upkeep = getBuildingEffectiveStats(state, top).upkeepPerDay;
    tips.push(
      `Feche instalações ociosas como ${getBuildingDisplayName(top)} (custa ${formatGold(upkeep)}/dia e está vazia).`
    );
  }
  const hasHighWages = state.buildings.some((b) => {
    const def = BUILDINGS[b.defId];
    return isWorkBuilding(def) && b.isOpen && getWorkWage(b) > getFairWage(def);
  });
  if (hasHighWages) {
    tips.push('Reduza temporariamente os salários nos campos de trabalho acima do justo.');
  }
  const gate = state.buildings.find((b) => b.defId === 'portao_real');
  const gateFee = Math.max(0, Math.round(gate?.fee || 0));
  if (gateFee < 12) {
    tips.push(`Considere aumentar a taxa de entrada no Portão Real (atual: ${formatGold(gateFee)}).`);
  }
  const deadCount = state.visitors.filter((v) => !v.alive && !v.permanentlyDead).length;
  if (deadCount > 0) {
    tips.push(`Há ${deadCount} herói(s) caído(s) sem gastar ouro — ressuscite-os para retomar a receita.`);
  }
  if (tips.length < 2) {
    tips.push('Abra a aba Gerenciar → Livro-Caixa para cortar as maiores despesas diárias.');
  }
  return tips.slice(0, 3);
}

let idCounter = 1;
function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${(idCounter++).toString(36)}`;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// =========================================================================
// RPG ATTRIBUTES (3d6), d20 CHECKS & DEBT SETTLEMENT
// =========================================================================
export function roll3d6(): number {
  return (
    1 + Math.floor(Math.random() * 6) +
    (1 + Math.floor(Math.random() * 6)) +
    (1 + Math.floor(Math.random() * 6))
  );
}

export function rollAttributes3d6(): Attributes {
  return {
    forca: roll3d6(),
    constituicao: roll3d6(),
    destreza: roll3d6(),
    inteligencia: roll3d6(),
    carisma: roll3d6(),
    sabedoria: roll3d6(),
  };
}

export function getEffectiveAttr(v: Visitor, attr: AttributeKey): number {
  const base = v.attributes?.[attr] ?? 10;
  const gearBonus = (v.statGear || [])
    .filter((g) => g.attribute === attr)
    .reduce((s, g) => s + g.bonus, 0);
  return base + gearBonus;
}

export function getAttrMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function getVisitorAttrMod(v: Visitor, attr: AttributeKey): number {
  return getAttrMod(getEffectiveAttr(v, attr));
}

export function getSeasonForDay(_day: number): SeasonId {
  return 'primavera';
}

export function pickWeatherForSeason(_season: SeasonId): WeatherId {
  return 'sol';
}

export function pickFactionForClass(advClass: AdventurerClass): FactionId {
  if (advClass === 'Guerreiro' || advClass === 'Sacerdote') {
    return Math.random() < 0.62 ? 'alvorecer' : pick(FACTION_ORDER);
  }
  if (advClass === 'Ladrão' || advClass === 'Bruxo' || advClass === 'Mercenário') {
    return Math.random() < 0.62 ? 'sombra' : pick(FACTION_ORDER);
  }
  if (advClass === 'Caçador' || advClass === 'Atirador' || advClass === 'Bardo') {
    return Math.random() < 0.62 ? 'mata' : pick(FACTION_ORDER);
  }
  return pick(FACTION_ORDER);
}

export function getHeroReputationInfo(v: Visitor): { score: number; title: string } {
  const score = Math.round(
    (v.renown || 0) * 2 +
      (v.dungeonsCleared || 0) * 8 +
      (v.monstersDefeated || 0) * 5 +
      (v.duelsWon || 0) * 6 +
      (v.animalsHunted || 0) * 2 +
      Math.max(0, v.level - 1) * 4
  );
  if (score >= 160) return { score, title: 'Lenda Suprema' };
  if (score >= 95) return { score, title: 'Campeão do Vale' };
  if (score >= 50) return { score, title: 'Favorito da Guilda' };
  if (score >= 20) return { score, title: 'Espada Conhecida' };
  return { score, title: 'Recruta' };
}

function recordDiceRoll(
  state: GameState,
  v: Visitor,
  action: string,
  attribute: AttributeKey,
  dc: number,
  bonus = 0,
  isGroup = false
): DiceRollEntry {
  const die = 1 + Math.floor(Math.random() * 20);
  const modifier = getVisitorAttrMod(v, attribute);
  const total = die + modifier + bonus;
  const critical: 'crit' | 'fumble' | undefined =
    die === 20 ? 'crit' : die === 1 ? 'fumble' : undefined;
  const success = die === 20 ? true : die === 1 ? false : total >= dc;
  const entry: DiceRollEntry = {
    id: uid('roll'),
    day: state.day,
    action,
    attribute,
    die,
    modifier,
    bonus,
    total,
    dc,
    success,
    isGroup,
    critical,
  };
  if (!Array.isArray(v.diceRolls)) v.diceRolls = [];
  v.diceRolls.unshift(entry);
  if (v.diceRolls.length > 24) v.diceRolls.length = 24;
  return entry;
}

export function recordGoldTx(
  state: GameState,
  delta: number,
  category: GoldTxCategory,
  label: string
) {
  const rounded = Math.round(delta);
  if (rounded === 0) return;
  if (!state.goldTotals) state.goldTotals = {};
  state.goldTotals[category] = (state.goldTotals[category] || 0) + rounded;
  if (!Array.isArray(state.goldTransactions)) state.goldTransactions = [];
  state.goldTransactions.unshift({
    id: uid('tx'),
    day: state.day,
    amount: rounded,
    category,
    label,
  });
  if (state.goldTransactions.length > 140) {
    state.goldTransactions.length = 140;
  }
}

function grantVisitorGold(state: GameState, v: Visitor, amount: number, sourceLabel?: string) {
  let gain = Math.max(0, Math.round(amount));
  if (gain <= 0) return;

  // Clan tax collection on adventure loot (dungeons, monsters, tavern contracts)
  if (v.clanId && sourceLabel && state.clans && state.clans.length > 0) {
    const clan = state.clans.find((c) => c.id === v.clanId);
    if (clan && clan.taxRate > 0) {
      const tax = Math.min(gain, Math.round(gain * (clamp(clan.taxRate, 0, 40) / 100)));
      if (tax > 0) {
        gain -= tax;
        clan.treasury += tax;
      }
    }
  }

  v.gold += gain;
  if (v.debtGold && v.debtGold > 0 && v.gold > 0) {
    const payBack = Math.min(v.debtGold, v.gold);
    v.gold -= payBack;
    v.debtGold -= payBack;
    state.resources.gold += payBack;
    state.totalRevenue += payBack;
    recordGoldTx(state, payBack, 'debt_repaid', `Dívida quitada: ${v.name}`);
    if (v.debtGold <= 0) {
      addThought(v, `Quitei toda a minha dívida de ressurreição com o parque!`, state.day);
      addLog(state, 'info', `${v.name} quitou sua dívida de ressurreição (+${formatGold(payBack)} ouro ao parque).`, v.id, 'visitor');
    } else if (sourceLabel) {
      addThought(v, `Paguei ${payBack}o da minha dívida (resta ${v.debtGold}o).`, state.day);
    }
  }
}

// ============================================================
// CLAN SYSTEM HELPERS & API
// ============================================================

export function getClanById(state: GameState, clanId?: string | null): Clan | null {
  if (!clanId || !state.clans) return null;
  return state.clans.find((c) => c.id === clanId) || null;
}

export function hasClanBuilding(state: GameState, clanId: string, defId: string): boolean {
  return state.buildings.some((b) => b.clanId === clanId && b.defId === defId && b.isOpen);
}

export function getClanStats(state: GameState, clanId: string) {
  const clan = getClanById(state, clanId);
  const members = state.visitors.filter((v) => v.alive && v.clanId === clanId);
  const territories = state.buildings.filter((b) => b.clanId === clanId);
  const conqueredDungeons = territories.filter((b) => BUILDINGS[b.defId]?.category === 'dungeon');
  const clanBuildings = territories.filter((b) => BUILDINGS[b.defId]?.isClanBuilding);
  const hasBase = clanBuildings.some((b) => b.defId === 'sede_cla' && b.isOpen);
  const avgTenureDays =
    members.length > 0
      ? members.reduce((s, m) => s + Math.max(0, state.day - (m.clanJoinedAtDay ?? state.day)), 0) /
        members.length
      : 0;
  const totalTenureDays = members.reduce(
    (s, m) => s + Math.max(0, state.day - (m.clanJoinedAtDay ?? state.day)),
    0
  );
  const avgLoyalty =
    members.length > 0
      ? Math.round(members.reduce((s, m) => s + (m.clanLoyalty ?? 75), 0) / members.length)
      : 100;
  const duelsWon = clan?.duelsWon || 0;
  const duelsLost = clan?.duelsLost || 0;
  const totalDuels = duelsWon + duelsLost;
  const duelWinRate = totalDuels > 0 ? Math.round((duelsWon / totalDuels) * 100) : 0;

  return {
    members,
    memberCount: members.length,
    territories,
    territoryCount: territories.length,
    conqueredDungeons,
    conqueredCount: conqueredDungeons.length,
    clanBuildings,
    hasBase,
    avgTenureDays,
    totalTenureDays,
    avgLoyalty,
    monstersKilled: clan?.monstersKilled || 0,
    duelsWon,
    duelsLost,
    duelWinRate,
  };
}

export function recalculateClanPrestige(state: GameState) {
  if (!state.clans || state.clans.length === 0) return;
  for (const clan of state.clans) {
    const st = getClanStats(state, clan.id);
    const tenureBonus = Math.floor(st.totalTenureDays * 0.8);
    // Fixed prestige granted only while the clan currently dominates each dungeon or owns each open clan building
    const dungeonPrestige = st.conqueredCount * 12;
    const clanBuildingPrestige = st.clanBuildings
      .filter((b) => b.isOpen)
      .reduce((sum, b) => sum + (BUILDINGS[b.defId]?.clanBonusPrestigeFixed ?? 6), 0);
    const combatBonus = (clan.monstersKilled || 0) * 3 + (clan.duelsWon || 0) * 4;
    clan.prestige = Math.max(0, tenureBonus + dungeonPrestige + clanBuildingPrestige + combatBonus);
  }
}

export function createClan(
  state: GameState,
  opts: { name: string; color: string; emblem: ClanEmblemId; enlistFee?: number; taxRate?: number }
): Clan {
  if (!state.clans) state.clans = [];
  const clan: Clan = {
    id: uid('clan'),
    name: opts.name.trim() || `Clã ${state.clans.length + 1}`,
    color: opts.color || '#c93c3c',
    emblem: opts.emblem || 'wolf',
    enlistFee: clamp(Math.round(opts.enlistFee ?? 35), 0, 250),
    taxRate: clamp(Math.round(opts.taxRate ?? 12), 0, 40),
    treasury: 0,
    prestige: 0,
    monstersKilled: 0,
    duelsWon: 0,
    duelsLost: 0,
    dungeonsConquered: 0,
    createdAtDay: state.day,
  };
  state.clans.push(clan);
  addLog(state, 'build', `Novo clã fundado: "${clan.name}"! Construa uma Sede do Clã para alistar aventureiros.`);
  sound.victory();
  return clan;
}

export function updateClan(
  state: GameState,
  clanId: string,
  patch: Partial<Pick<Clan, 'name' | 'color' | 'emblem' | 'enlistFee' | 'taxRate'>>
): boolean {
  const clan = getClanById(state, clanId);
  if (!clan) return false;
  if (patch.name !== undefined) {
    const clean = patch.name.trim();
    if (clean) clan.name = clean.slice(0, 28);
  }
  if (patch.color !== undefined) clan.color = patch.color;
  if (patch.emblem !== undefined) clan.emblem = patch.emblem;
  if (patch.enlistFee !== undefined) clan.enlistFee = clamp(Math.round(patch.enlistFee), 0, 250);
  if (patch.taxRate !== undefined) clan.taxRate = clamp(Math.round(patch.taxRate), 0, 40);
  // Immediately re-evaluate loyalty if tax rate changed
  for (const v of state.visitors) {
    if (v.alive && v.clanId === clanId) evaluateClanLoyalty(state, v);
  }
  return true;
}

export function deleteClan(state: GameState, clanId: string): boolean {
  if (!state.clans) return false;
  const idx = state.clans.findIndex((c) => c.id === clanId);
  if (idx < 0) return false;
  const [removed] = state.clans.splice(idx, 1);
  for (const v of state.visitors) {
    if (v.clanId === clanId) {
      v.clanId = null;
      v.clanJoinedAtDay = undefined;
      v.clanLoyalty = undefined;
      v.clanWantsSwitch = false;
      addThought(v, `O clã ${removed.name} foi dissolvido.`, state.day);
    }
  }
  for (const b of state.buildings) {
    if (b.clanId === clanId) {
      b.clanId = null;
      b.conqueredAtDay = undefined;
    }
  }
  addLog(state, 'warning', `O clã "${removed.name}" foi dissolvido e seus territórios foram liberados.`);
  return true;
}

export function transferClanTreasuryToPark(
  state: GameState,
  clanId: string,
  amount: number
): { ok: boolean; transferred: number } {
  const clan = getClanById(state, clanId);
  if (!clan || clan.treasury <= 0) return { ok: false, transferred: 0 };
  const transferred = Math.min(Math.round(clan.treasury), Math.max(0, Math.round(amount)));
  if (transferred <= 0) return { ok: false, transferred: 0 };
  clan.treasury -= transferred;
  state.resources.gold += transferred;
  state.totalRevenue += transferred;
  recordGoldTx(state, transferred, 'clan', `Repasse do clã: ${clan.name}`);
  addLog(state, 'info', `${clan.name} repassou ${formatGold(transferred)} de ouro ao cofre do parque.`);
  sound.coin();
  return { ok: true, transferred };
}

export function toggleClanOverlay(state: GameState): boolean {
  state.showClanOverlay = !state.showClanOverlay;
  return !!state.showClanOverlay;
}

// ============================================================
// SECRET: OUTER OCEAN RING & COLOSSAL GIANT TURTLES
// ============================================================

const TURTLE_ORBIT_MARGIN = Math.round(SEA_RING_WIDTH * 0.52); // ~5 tiles outside 0..47
const TURTLE_NAMES: Record<GiantTurtleZone, string> = {
  north: 'Colosso do Norte',
  east: 'Colosso do Oriente',
  south: 'Colosso do Sul',
  west: 'Colosso do Poente',
};

export function getTurtleOrbitCoords(orbitProgress: number): { x: number; y: number; facing: number } {
  const p = ((orbitProgress % 1) + 1) % 1;
  const minC = -TURTLE_ORBIT_MARGIN;
  const maxC = GRID_SIZE - 1 + TURTLE_ORBIT_MARGIN;
  const sideLen = maxC - minC;
  const total = sideLen * 4;
  const d = p * total;

  if (d < sideLen) {
    // North edge: west -> east
    return { x: minC + d, y: minC, facing: 1 };
  }
  if (d < sideLen * 2) {
    // East edge: north -> south
    return { x: maxC, y: minC + (d - sideLen), facing: 1 };
  }
  if (d < sideLen * 3) {
    // South edge: east -> west
    return { x: maxC - (d - sideLen * 2), y: maxC, facing: -1 };
  }
  // West edge: south -> north
  return { x: minC, y: maxC - (d - sideLen * 3), facing: -1 };
}

const TURTLE_ZONE_DEFAULTS: Record<GiantTurtleZone, { variant: GiantTurtleVariant; scale: number }> = {
  north: { variant: 'glacial', scale: 1.12 },
  east: { variant: 'obsidian', scale: 0.94 },
  south: { variant: 'jade', scale: 1.04 },
  west: { variant: 'coral', scale: 0.84 },
};

export function createInitialGiantTurtles(): GiantTurtle[] {
  const defs: Array<{ zone: GiantTurtleZone; progress: number; seed: number }> = [
    { zone: 'north', progress: 0.12, seed: 101 },
    { zone: 'east', progress: 0.37, seed: 202 },
    { zone: 'south', progress: 0.62, seed: 303 },
    { zone: 'west', progress: 0.87, seed: 404 },
  ];
  return defs.map((d) => {
    const pos = getTurtleOrbitCoords(d.progress);
    const meta = TURTLE_ZONE_DEFAULTS[d.zone];
    return {
      id: `turtle_${d.zone}`,
      name: TURTLE_NAMES[d.zone],
      zone: d.zone,
      variant: meta.variant,
      scale: meta.scale,
      orbitProgress: d.progress,
      x: pos.x,
      y: pos.y,
      facing: pos.facing,
      status: 'sleeping',
      sinkingProgress: 0,
      glyphSeed: d.seed,
      slots: [],
    };
  });
}

export function ensureGiantTurtles(state: GameState): GiantTurtle[] {
  if (!Array.isArray(state.turtles) || state.turtles.length === 0) {
    state.turtles = createInitialGiantTurtles();
  } else {
    // Keep loaded turtles aligned to the current orbit radius and backfill variant/scale
    for (const t of state.turtles) {
      if (t.status === 'gone') continue;
      const pos = getTurtleOrbitCoords(t.orbitProgress);
      t.x = pos.x;
      t.y = pos.y;
      t.facing = pos.facing;
      const meta = TURTLE_ZONE_DEFAULTS[t.zone] || TURTLE_ZONE_DEFAULTS.south;
      if (!t.variant) t.variant = meta.variant;
      if (!t.scale) t.scale = meta.scale;
    }
  }
  return state.turtles;
}

export function hasLinguisticTower(state: GameState): boolean {
  return state.buildings.some((b) => b.defId === 'torre_linguistica' && b.isOpen);
}

export function getAwakenedTurtle(state: GameState): GiantTurtle | null {
  return (state.turtles || []).find((t) => t.status === 'awakened') || null;
}

export function unlockOuterSea(state: GameState): { ok: boolean; reason?: string } {
  if (!hasLinguisticTower(state)) {
    return { ok: false, reason: '???' };
  }
  if (state.seaUnlocked) return { ok: true };
  if (!canAfford(state.resources, SEA_UNLOCK_COST)) {
    sound.error();
    return {
      ok: false,
      reason: `Requer ${SEA_UNLOCK_COST.gold}o, ${SEA_UNLOCK_COST.materials}m e ${SEA_UNLOCK_COST.essence}e.`,
    };
  }
  deductResources(state.resources, SEA_UNLOCK_COST);
  recordGoldTx(state, -SEA_UNLOCK_COST.gold, 'expansion', 'Expansão: Mar Exterior');
  state.seaUnlocked = true;
  sound.victory();
  addLog(state, 'build', 'O Mar Exterior em volta do mapa foi desbloqueado!');
  recalculateParkPrestige(state);
  return { ok: true };
}

export function awakenGiantTurtle(state: GameState, turtleId: string): { ok: boolean; reason?: string } {
  const turtles = ensureGiantTurtles(state);
  const target = turtles.find((t) => t.id === turtleId);
  if (!target || target.status !== 'sleeping') {
    return { ok: false, reason: 'Esta criatura não pode ser escolhida.' };
  }
  if (!hasLinguisticTower(state)) {
    return { ok: false, reason: '???' };
  }
  if (!state.seaUnlocked) {
    return { ok: false, reason: 'Desbloqueie primeiro a faixa de mar exterior.' };
  }
  if (getAwakenedTurtle(state)) {
    return { ok: false, reason: 'Apenas um casco pode ser despertado.' };
  }
  if (state.resources.essence < TURTLE_AWAKEN_ESSENCE_COST) {
    sound.error();
    return {
      ok: false,
      reason: `Requer ${TURTLE_AWAKEN_ESSENCE_COST.toLocaleString('pt-BR')} essências.`,
    };
  }
  state.resources.essence -= TURTLE_AWAKEN_ESSENCE_COST;
  target.status = 'awakened';
  for (const other of turtles) {
    if (other.id !== target.id && other.status === 'sleeping') {
      other.status = 'sinking';
      other.sinkingProgress = 0;
    }
  }
  spawnParticles(state, target.x, target.y, 'sparkle', 24, '#7dd3fc');
  addFloat(state, target.x, target.y - 0.8, 'Despertado!', '#fde047', 80);
  sound.unlockDungeon();
  recalculateParkPrestige(state);
  return { ok: true };
}

export function buildOnTurtleShell(
  state: GameState,
  turtleId: string,
  slotIndex: number,
  defId: string
): { ok: boolean; reason?: string } {
  if (!hasLinguisticTower(state) || !state.seaUnlocked) {
    return { ok: false, reason: '???' };
  }
  const turtle = (state.turtles || []).find((t) => t.id === turtleId);
  if (!turtle || turtle.status !== 'awakened') {
    return { ok: false, reason: 'Casco indisponível.' };
  }
  if (slotIndex < 0 || slotIndex >= TURTLE_SHELL_SLOT_COUNT) {
    return { ok: false, reason: 'Espaço inválido.' };
  }
  if (turtle.slots.some((s) => s.slotIndex === slotIndex)) {
    return { ok: false, reason: 'Espaço já ocupado.' };
  }
  const def = BUILDINGS[defId];
  if (!def || def.isSpecial || def.isClanBuilding || def.isBoatDock || def.id === 'torre_linguistica') {
    return { ok: false, reason: 'Esta instalação não pode ser erguida no casco.' };
  }
  if (def.category === 'dungeon') {
    const unlock = getDungeonUnlockStatus(state, defId);
    if (!unlock.unlocked) return { ok: false, reason: `Requer: ${unlock.reqLabel}` };
  }
  if (def.minReputation && state.parkPrestige < def.minReputation) {
    return { ok: false, reason: `Requer ${def.minReputation} de reputação.` };
  }
  const cost = getBuildingCost(def, state.difficulty);
  if (!canAfford(state.resources, cost)) {
    sound.error();
    return { ok: false, reason: 'Recursos insuficientes.' };
  }
  deductResources(state.resources, cost);
  if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'build', `Casco: ${def.shortName}`);
  const slot: GiantTurtleSlot = {
    slotIndex,
    buildingDefId: defId,
    fee: def.defaultFee,
    totalRevenue: 0,
    totalVisits: 0,
    builtAtDay: state.day,
  };
  turtle.slots.push(slot);
  spawnParticles(state, turtle.x, turtle.y, 'sparkle', 14, '#7dd3fc');
  addFloat(state, turtle.x, turtle.y - 0.5, `+${def.shortName}`, '#fde047', 56);
  sound.build();
  recalculateParkPrestige(state);
  return { ok: true };
}

function updateGiantTurtles(state: GameState, dt: number) {
  const turtles = ensureGiantTurtles(state);
  for (const t of turtles) {
    if (t.status === 'gone') continue;
    if (t.status === 'sinking') {
      t.sinkingProgress = Math.min(1, t.sinkingProgress + dt * 0.11);
      if (Math.random() < dt * 6) {
        spawnParticles(state, t.x + randRange(-1.2, 1.2), t.y + randRange(-0.8, 0.8), 'spirit', 1, '#93c5fd');
      }
      if (t.sinkingProgress >= 1) {
        t.status = 'gone';
      }
      continue;
    }
    // Calm slow drifting around the outer ocean ring (awakened drifts slower so boats easily board it)
    const speed = t.status === 'awakened' ? 0.0011 : 0.0022;
    t.orbitProgress = (t.orbitProgress + dt * speed) % 1;
    const pos = getTurtleOrbitCoords(t.orbitProgress);
    t.x = pos.x;
    t.y = pos.y;
    t.facing = pos.facing;
  }
}

export function evaluateClanLoyalty(state: GameState, v: Visitor) {
  if (!v.clanId || !state.clans || state.clans.length === 0) {
    v.clanWantsSwitch = false;
    return;
  }
  const myClan = getClanById(state, v.clanId);
  if (!myClan) {
    v.clanId = null;
    v.clanWantsSwitch = false;
    return;
  }
  const myStats = getClanStats(state, myClan.id);
  const maxOtherTerritories = state.clans
    .filter((c) => c.id !== myClan.id)
    .reduce((m, c) => Math.max(m, getClanStats(state, c.id).conqueredCount), 0);

  let loyalty = 82;
  // High taxes erode loyalty sharply
  if (myClan.taxRate > 15) loyalty -= (myClan.taxRate - 15) * 2.4;
  else if (myClan.taxRate <= 8) loyalty += 8;

  // Few territories relative to rivals makes members feel weak
  if (state.clans.length > 1) {
    if (myStats.conqueredCount === 0 && maxOtherTerritories >= 1) loyalty -= 22;
    else if (myStats.conqueredCount + 1 < maxOtherTerritories) loyalty -= 16;
    else if (myStats.conqueredCount >= maxOtherTerritories && myStats.conqueredCount > 0) loyalty += 10;
  }

  // Losing 1v1 duels against rival clans hurts pride
  if (myStats.duelsLost > myStats.duelsWon + 1) {
    loyalty -= Math.min(28, (myStats.duelsLost - myStats.duelsWon) * 8);
  } else if (myStats.duelsWon > myStats.duelsLost) {
    loyalty += Math.min(12, (myStats.duelsWon - myStats.duelsLost) * 4);
  }

  // Long tenure & golden citadel anchor loyalty!
  const tenureDays = Math.max(0, state.day - (v.clanJoinedAtDay ?? state.day));
  loyalty += Math.min(16, tenureDays * 2);
  if (hasClanBuilding(state, myClan.id, 'camara_tesouro_cla')) loyalty += 12;
  if (hasClanBuilding(state, myClan.id, 'estandarte_cla')) loyalty += 6;

  v.clanLoyalty = clamp(Math.round(loyalty), 0, 100);
  v.clanWantsSwitch = v.clanLoyalty < 44 && state.clans.some((c) => c.id !== myClan.id && hasClanBuilding(state, c.id, 'sede_cla'));
}

function chooseBestClanHallForVisitor(state: GameState, v: Visitor, excludeClanId?: string | null): BuildingInstance | null {
  if (!state.clans || state.clans.length === 0) return null;
  const openHalls = getOpenBuildings(state, (def, b) => {
    if (def.id !== 'sede_cla' || !b.clanId) return false;
    if (excludeClanId && b.clanId === excludeClanId) return false;
    const clan = getClanById(state, b.clanId);
    if (!clan) return false;
    return v.gold >= clan.enlistFee;
  });
  if (openHalls.length === 0) return null;

  const scored = openHalls.map((b) => {
    const clan = getClanById(state, b.clanId)!;
    const st = getClanStats(state, clan.id);
    const feePenalty = clan.enlistFee * 0.25;
    const taxPenalty = clan.taxRate * 1.4;
    const score =
      60 +
      clan.prestige * 0.3 +
      st.conqueredCount * 14 +
      (st.duelsWon - st.duelsLost) * 6 -
      feePenalty -
      taxPenalty +
      Math.random() * 20;
    return { b, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.b || null;
}

export function getDefaultParkRules(): ParkRules {
  return { allowDuels: true, allowDuelBets: true, duelTaxGold: 8 };
}

export function getDefaultHuntStats(): HuntStats {
  return {
    attempts: 0,
    successes: 0,
    failuresNoPrey: 0,
    failuresRoll: 0,
    fishCaught: 0,
    duelsHeld: 0,
    duelTaxCollected: 0,
  };
}

export function updateParkRules(state: GameState, patch: Partial<ParkRules>) {
  if (!state.parkRules) state.parkRules = getDefaultParkRules();
  if (typeof patch.allowDuels === 'boolean') state.parkRules.allowDuels = patch.allowDuels;
  if (typeof patch.allowDuelBets === 'boolean') state.parkRules.allowDuelBets = patch.allowDuelBets;
  if (typeof patch.duelTaxGold === 'number') {
    state.parkRules.duelTaxGold = clamp(Math.round(patch.duelTaxGold), 0, 200);
  }
}

export function setVisitorCloakColor(state: GameState, visitorId: string, color: string): boolean {
  const v = state.visitors.find((x) => x.id === visitorId);
  if (!v) return false;
  v.cloakColor = color;
  return true;
}

export function setVisitorTitle(state: GameState, visitorId: string, title: string): boolean {
  const v = state.visitors.find((x) => x.id === visitorId);
  if (!v) return false;
  const trimmed = title.trim().slice(0, 28);
  v.customTitle = trimmed.length > 0 ? trimmed : undefined;
  v.customTitleIsManual = trimmed.length > 0;
  return true;
}

function grantEarnedTitle(state: GameState, v: Visitor, title: string, rank: number): boolean {
  if (v.customTitleIsManual) return false;
  const curRank = v.earnedTitleRank || 0;
  if (rank <= curRank && v.customTitle) return false;
  v.customTitle = title;
  v.earnedTitleRank = rank;
  addLog(state, 'legend', `${v.name} conquistou o título «${title}»!`, v.id, 'visitor');
  addFloat(state, v.x, v.y - 0.25, `«${title}»`, '#ffd86b', 48);
  return true;
}

export function setBuildingBannerColor(state: GameState, buildingId: string, color?: string): boolean {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return false;
  b.bannerColor = color || undefined;
  return true;
}

export function setGateTheme(state: GameState, buildingId: string, theme: GateThemeId): boolean {
  const b = state.buildings.find((x) => x.id === buildingId && x.defId === 'portao_real');
  if (!b) return false;
  b.gateTheme = theme;
  spawnParticles(state, b.x, b.y - 0.5, 'sparkle', 14, '#ffe082');
  sound.build();
  return true;
}

export function setGateStyle(state: GameState, buildingId: string, style: GateArchStyle): boolean {
  const b = state.buildings.find((x) => x.id === buildingId && x.defId === 'portao_real');
  if (!b) return false;
  b.gateStyle = style;
  spawnParticles(state, b.x, b.y - 0.5, 'sparkle', 14, '#ffe082');
  sound.build();
  return true;
}

export function setMonsterTint(state: GameState, monsterId: string, color?: string): boolean {
  const m = state.monsters.find((x) => x.id === monsterId);
  if (!m) return false;
  m.customTint = color || undefined;
  return true;
}

export function getDungeonEffectiveStats(b: BuildingInstance, currentDay?: number) {
  const def = BUILDINGS[b.defId];
  const mergeTier = Math.max(1, Math.min(4, b.mergeTier || 1));
  const mergeBonusFloors = mergeTier - 1;
  const isConvertedRuins = !!(def?.isConvertedRuins || b.isConvertedRuins);
  const ruinOriginDay = isConvertedRuins ? Math.max(1, b.convertedAtDay ?? b.builtAtDay ?? currentDay ?? 1) : 0;
  // Converted ruins from depleted mines/groves/channelers stay balanced at low level
  const ruinDayBonus = isConvertedRuins ? Math.min(2, Math.floor((ruinOriginDay - 1) / 14)) : 0;
  const ruinFloorBonus = isConvertedRuins ? Math.min(1, Math.floor((ruinOriginDay - 1) / 24)) : 0;
  const extraFloors = b.extraFloors || 0;
  const bossLevelBonus = (b.bossLevelBonus || 0) + ruinDayBonus;
  const treasureLevel = b.treasureLevel || 0;
  const trapLevel = b.trapLevel || 0;
  const floors = (def?.floors || 2) + extraFloors + mergeBonusFloors + ruinFloorBonus;
  const baseLevel = def?.recommendedMinLevel || 1;
  const recommendedMinLevel =
    baseLevel +
    (isConvertedRuins ? Math.min(1, Math.floor(ruinDayBonus / 2)) : 0) +
    Math.floor(extraFloors * 0.5) +
    Math.floor(bossLevelBonus * 0.45);
  const bossLevel = baseLevel + 1 + bossLevelBonus + Math.floor(mergeBonusFloors * 0.7);
  const dungeonLevel = baseLevel + extraFloors + mergeBonusFloors + Math.floor(bossLevelBonus * 0.5);
  const duration = Math.round((def?.serviceDuration || 10) + (extraFloors + ruinFloorBonus) * 3.0 + mergeBonusFloors * 1.4);
  const rewardMult =
    1 + treasureLevel * 0.34 + extraFloors * 0.14 + mergeBonusFloors * 0.25 + ruinDayBonus * 0.1;
  const xpMult =
    1 + extraFloors * 0.25 + mergeBonusFloors * 0.18 + bossLevelBonus * 0.35 + treasureLevel * 0.04;
  const xpReward = Math.round((def?.xpReward || 60) * 1.4 * xpMult);
  const challengeRating = bossLevel * 20 + floors * 16 + bossLevelBonus * 16;
  const trapDc = 10 + Math.floor(floors * 0.8) + trapLevel * 2 + Math.floor(ruinDayBonus * 0.4);
  return {
    baseLevel,
    dungeonLevel,
    floors,
    extraFloors,
    bossLevel,
    bossLevelBonus,
    treasureLevel,
    trapLevel,
    duration,
    rewardMult,
    xpMult,
    xpReward,
    challengeRating,
    trapDc,
    isConvertedRuins,
    ruinOriginDay,
    ruinDayBonus,
    ruinFloorBonus,
    recommendedMinLevel,
    rewardMin: Math.round((def?.rewardGoldMin || 40) * rewardMult),
    rewardMax: Math.round((def?.rewardGoldMax || 80) * rewardMult),
    essenceDrop:
      (def?.essenceDrop || 1) +
      Math.floor((treasureLevel + extraFloors + mergeBonusFloors + ruinDayBonus) / 2),
  };
}

export function isWorkBuilding(def?: BuildingDef | null): boolean {
  if (!def) return false;
  return !!(def.woodYield || def.workGoldYield || def.workMaterialsYield || def.workEssenceYield);
}

export function getFairWage(def?: BuildingDef | null): number {
  if (!def) return 14;
  return def.fairWage ?? def.defaultWorkWage ?? def.defaultWoodWage ?? 14;
}

export function getWorkWage(b: BuildingInstance): number {
  const def = BUILDINGS[b.defId];
  return b.woodWage ?? def?.defaultWorkWage ?? def?.defaultWoodWage ?? 16;
}

export function getBuildingResourceLimit(def?: BuildingDef | null, mergeTier = 1): number {
  if (!def?.resourceLimit) return 0;
  return Math.round(def.resourceLimit * (1 + (Math.max(1, mergeTier) - 1) * 0.75));
}

export function getBuildingResourceExtracted(b: BuildingInstance, def?: BuildingDef | null): number {
  if (!def?.resourceLimit) return 0;
  if (typeof b.resourceExtracted === 'number' && Number.isFinite(b.resourceExtracted)) {
    return Math.max(0, b.resourceExtracted);
  }
  if (def.resourceUnit === 'o') return Math.max(0, b.totalProducedGold || 0);
  if (def.resourceUnit === 'm') return Math.max(0, b.totalProducedMaterials || b.woodGathered || 0);
  if (def.resourceUnit === 'e') return Math.max(0, b.totalProducedEssence || 0);
  return 0;
}

export function getBuildingEffectiveStats(state: GameState, b: BuildingInstance) {
  const def = BUILDINGS[b.defId];
  const mergeTier = Math.max(1, Math.min(4, b.mergeTier || 1));
  const wildlifeLevel = Math.max(0, b.wildlifeLevel || 0);
  const diffMult = DIFFICULTIES[state.difficulty].upkeepMult;
  const baseUpkeep = def?.upkeepPerDay || 0;
  // Estabelecimentos fechados param de gastar com manutenção!
  const upkeepPerDay =
    !b.isOpen
      ? 0
      : baseUpkeep > 0 || wildlifeLevel > 0
      ? Math.round((baseUpkeep * (1 + (mergeTier - 1) * 0.55) + wildlifeLevel * 3) * diffMult)
      : 0;
  const baseCap = def?.capacity || 1;
  const fullCapacity = baseCap + (mergeTier - 1) * Math.max(1, Math.ceil(baseCap * 0.6));

  // Finite resource reserve tracking (mina_ouro, bosque, canalizador_arcano)
  const resourceLimit = getBuildingResourceLimit(def, mergeTier);
  const resourceUnit = def?.resourceUnit;
  const resourceExtracted = resourceLimit > 0 ? Math.min(resourceLimit, getBuildingResourceExtracted(b, def)) : 0;
  const resourceRemaining = resourceLimit > 0 ? Math.max(0, resourceLimit - resourceExtracted) : 0;
  const resourceRemainingRatio = resourceLimit > 0 ? clamp(resourceRemaining / resourceLimit, 0, 1) : 1;

  // Productivity falls by reducing simultaneous workers as the reserve nears depletion!
  const capacity =
    resourceLimit > 0
      ? resourceRemainingRatio <= 0.25
        ? 1
        : resourceRemainingRatio <= 0.5
        ? Math.max(1, Math.ceil(fullCapacity * 0.5))
        : fullCapacity
      : fullCapacity;

  const workSite = isWorkBuilding(def);
  const fairWage = getFairWage(def);
  const workWage = getWorkWage(b);
  const isLowWage = workSite && b.isOpen && workWage < fairWage;
  const yieldMult = 1 + (mergeTier - 1) * 0.75;
  const isDoubleWood = b.defId === 'bosque';
  const isDoubleEssence = b.defId === 'canalizador_arcano';
  const woodYield = isDoubleWood
    ? Math.max(0, workWage * 2)
    : def?.woodYield
    ? Math.round(def.woodYield * yieldMult)
    : 0;
  const workGoldYield = def?.workGoldYield ? Math.round(def.workGoldYield * yieldMult) : 0;
  const workMaterialsYield = isDoubleWood
    ? Math.max(0, workWage * 2)
    : def?.workMaterialsYield
    ? Math.round(def.workMaterialsYield * yieldMult)
    : woodYield;
  const workEssenceYield = isDoubleEssence
    ? Math.max(0, workWage * 2)
    : def?.workEssenceYield
    ? Math.max(def.workEssenceYield, Math.round(def.workEssenceYield * yieldMult))
    : 0;
  // Sem ganho passivo de ouro: todo ouro vem de cobranças ou trabalho remunerado!
  const passiveGold = 0;
  const passiveMaterials = def?.passiveMaterials
    ? Math.round(def.passiveMaterials * (1 + (mergeTier - 1) * 0.7))
    : 0;
  const passiveEssence = def?.passiveEssence
    ? Math.max(def.passiveEssence, Math.round(def.passiveEssence * (1 + (mergeTier - 1) * 0.7)))
    : 0;
  const baseInterval = def?.passiveIntervalSec || 0;
  const passiveIntervalSec =
    baseInterval > 0
      ? Math.max(7, Math.round(baseInterval * Math.pow(0.84, mergeTier - 1) * Math.pow(0.86, wildlifeLevel)))
      : 0;
  const baseWildlifeCap = def?.wildlifeBreedKind === 'fish' ? 20 : 24;
  const wildlifeCap = def?.wildlifeBreedKind
    ? baseWildlifeCap + (mergeTier - 1) * 6 + wildlifeLevel * 5
    : 0;
  const elderChance = def?.wildlifeBreedKind
    ? Math.min(0.75, 0.1 + (mergeTier - 1) * 0.12 + wildlifeLevel * 0.14)
    : 0;
  const decorPrestige = def?.decorPrestige
    ? Math.round(def.decorPrestige * (1 + (mergeTier - 1) * 0.65))
    : 0;
  const totalExpense = (b.totalUpkeepPaid || 0) + (b.totalWagesPaid || 0);
  const netProfit = b.totalRevenue - totalExpense;
  return {
    mergeTier,
    wildlifeLevel,
    upkeepPerDay,
    capacity,
    fullCapacity,
    resourceLimit,
    resourceExtracted,
    resourceRemaining,
    resourceRemainingRatio,
    resourceUnit,
    woodYield,
    isWorkBuilding: workSite,
    workWage,
    fairWage,
    isLowWage,
    workGoldYield,
    workMaterialsYield,
    workEssenceYield,
    passiveGold,
    passiveMaterials,
    passiveEssence,
    passiveIntervalSec,
    wildlifeCap,
    elderChance,
    decorPrestige,
    totalExpense,
    netProfit,
    isLosingMoney: netProfit < 0,
  };
}

export function getWildlifeUpgradeCost(b: BuildingInstance): Resources {
  const lvl = b.wildlifeLevel || 0;
  return {
    gold: 130 + lvl * 115,
    materials: 8 + lvl * 5,
    essence: Math.floor(lvl / 2),
  };
}

export function upgradeWildlifeBuilding(
  state: GameState,
  buildingId: string
): { ok: boolean; message: string } {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return { ok: false, message: 'Construção não encontrada.' };
  const def = BUILDINGS[b.defId];
  if (!def || !def.wildlifeBreedKind) {
    return { ok: false, message: 'Apenas criadouros e viveiros aceitam este upgrade.' };
  }
  const cost = getWildlifeUpgradeCost(b);
  if (!canAfford(state.resources, cost)) {
    sound.error();
    return { ok: false, message: 'Recursos insuficientes.' };
  }
  deductResources(state.resources, cost);
  if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'upgrade', `Upgrade: ${getBuildingDisplayName(b)}`);
  b.wildlifeLevel = (b.wildlifeLevel || 0) + 1;
  const eff = getBuildingEffectiveStats(state, b);
  addFloat(state, b.x, b.y, `Criadouro Nv.${b.wildlifeLevel}!`, '#9bf07f', 48);
  spawnParticles(state, b.x, b.y, 'sparkle', 8, '#9bf07f');
  addLog(
    state,
    'build',
    `${getBuildingDisplayName(b)} evoluído para Nv.${b.wildlifeLevel} (cap. ${eff.wildlifeCap}, ${eff.passiveIntervalSec}s, ${eff.upkeepPerDay}o/dia).`,
    b.id,
    'building'
  );
  sound.build();
  recalculateParkPrestige(state);
  return {
    ok: true,
    message: `Evoluído para Nv.${b.wildlifeLevel}! Novo ritmo: ${eff.passiveIntervalSec}s · Limite: ${eff.wildlifeCap}.`,
  };
}

export function findMergeCandidate(state: GameState, b: BuildingInstance): BuildingInstance | null {
  const def = BUILDINGS[b.defId];
  if (!def || def.isSpecial || def.category === 'decor' || def.isConvertedRuins || b.isConvertedRuins) return null;
  const myTier = b.mergeTier || 1;
  if (myTier >= 4) return null;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dy] of dirs) {
    const t = state.tiles[b.y + dy]?.[b.x + dx];
    if (!t?.buildingId) continue;
    const other = state.buildings.find((x) => x.id === t.buildingId);
    if (!other || other.id === b.id || other.isConvertedRuins) continue;
    if (other.defId === b.defId && (other.mergeTier || 1) < 4) {
      return other;
    }
  }
  return null;
}

export function mergeBuildings(
  state: GameState,
  targetId: string,
  sourceId?: string
): { ok: boolean; message: string; building?: BuildingInstance } {
  const target = state.buildings.find((x) => x.id === targetId);
  if (!target) return { ok: false, message: 'Construção não encontrada.' };
  const def = BUILDINGS[target.defId];
  if (!def || def.isSpecial || def.category === 'decor') {
    return { ok: false, message: 'Árvores e decorações não podem ser fundidas ou evoluídas.' };
  }
  if (def.isConvertedRuins || target.isConvertedRuins) {
    return { ok: false, message: 'Ruínas de recursos esgotados não podem ser expandidas nem fundidas.' };
  }
  const source = sourceId
    ? state.buildings.find((x) => x.id === sourceId)
    : findMergeCandidate(state, target);
  if (!source || source.id === target.id || source.defId !== target.defId || source.isConvertedRuins) {
    return { ok: false, message: 'Nenhuma construção idêntica adjacente disponível para fundir.' };
  }
  const tTier = target.mergeTier || 1;
  const sTier = source.mergeTier || 1;
  if (tTier >= 4) return { ok: false, message: 'Esta construção já está no nível máximo de fusão (Nv.4).' };

  const newTier = Math.min(4, Math.max(tTier, sTier) + 1);
  // Preserve exact proportional resource extraction when expanding/merging finite resource sites
  if (def.resourceLimit) {
    const tLim = getBuildingResourceLimit(def, tTier);
    const sLim = getBuildingResourceLimit(def, sTier);
    const tExt = Math.min(tLim, getBuildingResourceExtracted(target, def));
    const sExt = Math.min(sLim, getBuildingResourceExtracted(source, def));
    const ratio = tLim + sLim > 0 ? clamp((tExt + sExt) / (tLim + sLim), 0, 0.99) : 0;
    const newLimit = getBuildingResourceLimit(def, newTier);
    target.resourceExtracted = Math.round(newLimit * ratio);
    target.resourceHalfWarned = ratio >= 0.5;
  }

  target.mergeTier = newTier;
  target.totalVisits += source.totalVisits;
  target.totalRevenue += source.totalRevenue;
  target.totalUpkeepPaid = (target.totalUpkeepPaid || 0) + (source.totalUpkeepPaid || 0);
  target.totalWagesPaid = (target.totalWagesPaid || 0) + (source.totalWagesPaid || 0);
  target.clears += source.clears;
  target.failures += source.failures;
  target.deaths += source.deaths;
  if (def.woodYield) {
    target.woodGathered = (target.woodGathered || 0) + (source.woodGathered || 0);
  }
  if (source.totalProducedGold) {
    target.totalProducedGold = (target.totalProducedGold || 0) + source.totalProducedGold;
  }
  if (source.totalProducedMaterials) {
    target.totalProducedMaterials = (target.totalProducedMaterials || 0) + source.totalProducedMaterials;
  }
  if (source.totalProducedEssence) {
    target.totalProducedEssence = (target.totalProducedEssence || 0) + source.totalProducedEssence;
  }
  if (source.totalSpawnedWildlife) {
    target.totalSpawnedWildlife = (target.totalSpawnedWildlife || 0) + source.totalSpawnedWildlife;
  }
  if (source.wildlifeLevel) {
    target.wildlifeLevel = Math.max(target.wildlifeLevel || 0, source.wildlifeLevel);
  }
  if (source.extraFloors) target.extraFloors = (target.extraFloors || 0) + source.extraFloors;
  if (source.bossLevelBonus) target.bossLevelBonus = Math.max(target.bossLevelBonus || 0, source.bossLevelBonus);
  if (source.treasureLevel) target.treasureLevel = Math.max(target.treasureLevel || 0, source.treasureLevel);
  if (source.trapLevel) target.trapLevel = Math.max(target.trapLevel || 0, source.trapLevel);

  // Move occupants from source to target safely
  for (const occId of source.occupantIds) {
    if (!target.occupantIds.includes(occId)) target.occupantIds.push(occId);
    const v = state.visitors.find((x) => x.id === occId);
    if (v) v.targetBuildingId = target.id;
  }
  // Free source tile & remove source building
  const st = state.tiles[source.y]?.[source.x];
  if (st && st.buildingId === source.id) st.buildingId = null;
  state.buildings = state.buildings.filter((x) => x.id !== source.id);

  const eff = getBuildingEffectiveStats(state, target);
  spawnParticles(state, target.x, target.y, 'sparkle', 14, '#ffd86b');
  addFloat(state, target.x, target.y, `Fusão Nv.${newTier}!`, '#ffd86b', 54);
  addLog(
    state,
    'build',
    `Fusão! ${def.name} evoluiu para Nv.${newTier} (${eff.upkeepPerDay}o/dia).`,
    target.id,
    'building'
  );
  sound.victory();
  recalculateParkPrestige(state);
  return {
    ok: true,
    building: target,
    message: `${def.name} fundida com sucesso para Nv.${newTier}!`,
  };
}

export function getDungeonUpgradeCosts(b: BuildingInstance) {
  const ef = b.extraFloors || 0;
  const bl = b.bossLevelBonus || 0;
  const tl = b.treasureLevel || 0;
  const tr = b.trapLevel || 0;
  return {
    floor: { gold: 180 + ef * 140, materials: 8 + ef * 5, essence: 1 + Math.floor(ef / 2) },
    boss: { gold: 160 + bl * 120, materials: 4 + bl * 3, essence: 1 + Math.floor(bl / 2) },
    treasure: { gold: 190 + tl * 135, materials: 6 + tl * 4, essence: 2 + Math.floor(tl / 2) },
    trap: { gold: 120 + tr * 95, materials: 5 + tr * 3, essence: 0 },
  };
}

export function upgradeDungeon(
  state: GameState,
  buildingId: string,
  kind: 'floor' | 'boss' | 'treasure' | 'trap'
): { ok: boolean; message: string } {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return { ok: false, message: 'Masmorra não encontrada.' };
  const def = BUILDINGS[b.defId];
  if (!def || def.category !== 'dungeon') return { ok: false, message: 'Não é uma masmorra.' };
  if (def.isConvertedRuins || b.isConvertedRuins) {
    return { ok: false, message: 'Esta ruína de recursos esgotados não pode ser expandida nem melhorada.' };
  }
  const costs = getDungeonUpgradeCosts(b);
  const cost = costs[kind];
  if (!canAfford(state.resources, cost)) {
    sound.error();
    return { ok: false, message: 'Recursos insuficientes.' };
  }
  deductResources(state.resources, cost);
  if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'upgrade', `Masmorra (${kind}): ${getBuildingDisplayName(b)}`);
  if (kind === 'floor') {
    b.extraFloors = (b.extraFloors || 0) + 1;
    const st = getDungeonEffectiveStats(b);
    addFloat(state, b.x, b.y, `+1 Andar (${st.floors}a · +XP)`, '#ffd066', 48);
    sound.build();
    return {
      ok: true,
      message: `${getBuildingDisplayName(b)} agora tem ${st.floors} andares (${st.xpReward} XP · ${st.duration}s)!`,
    };
  }
  if (kind === 'boss') {
    b.bossLevelBonus = (b.bossLevelBonus || 0) + 1;
    const st = getDungeonEffectiveStats(b);
    addFloat(state, b.x, b.y, `Chefe Nv.${st.bossLevel} (+XP)`, '#ff8066', 48);
    sound.build();
    return {
      ok: true,
      message: `Chefe elevado para Nv. ${st.bossLevel} (${st.xpReward} XP e desafio maior)!`,
    };
  }
  if (kind === 'treasure') {
    b.treasureLevel = (b.treasureLevel || 0) + 1;
    const st = getDungeonEffectiveStats(b);
    addFloat(state, b.x, b.y, `Tesouro Nv.${b.treasureLevel}`, '#ffe082', 48);
    sound.build();
    return {
      ok: true,
      message: `Tesouros aprimorados para Nv. ${b.treasureLevel} (${st.rewardMin}–${st.rewardMax}o · atrai caçadores de ouro)!`,
    };
  }
  b.trapLevel = (b.trapLevel || 0) + 1;
  addFloat(state, b.x, b.y, `Armadilhas Nv.${b.trapLevel}`, '#d4a3ff', 48);
  sound.build();
  return { ok: true, message: `Armadilhas elevadas para Nv. ${b.trapLevel}!` };
}

export function getScaledCost(base: Resources, mult: number): Resources {
  return {
    gold: Math.round(base.gold * mult),
    materials: Math.round(base.materials * mult),
    essence: Math.round(base.essence * mult),
  };
}

export function canAfford(have: Resources, cost: Resources): boolean {
  return have.gold >= cost.gold && have.materials >= cost.materials && have.essence >= cost.essence;
}

export function deductResources(have: Resources, cost: Resources) {
  have.gold = Math.max(0, Math.round(have.gold - cost.gold));
  have.materials = Math.max(0, Math.round(have.materials - cost.materials));
  have.essence = Math.max(0, Math.round(have.essence - cost.essence));
}

export function getBuildingCost(def: BuildingDef, difficulty: Difficulty): Resources {
  return getScaledCost(def.cost, DIFFICULTIES[difficulty].buildCostMult);
}

export function getSectorCost(sector: ExpansionSector, difficulty: Difficulty): Resources {
  return getScaledCost(sector.cost, DIFFICULTIES[difficulty].expansionCostMult);
}

export function isSectorAvailable(state: GameState, sector: ExpansionSector): boolean {
  if (sector.unlocked) return false;
  // Permite expandir se QUALQUER setor exigido já estiver desbloqueado OU se houver qualquer célula adjacente desbloqueada!
  if (sector.requires && sector.requires.length > 0) {
    if (sector.requires.some((reqId) => state.sectors.find((s) => s.id === reqId)?.unlocked)) {
      return true;
    }
  }
  for (let y = sector.minY; y <= sector.maxY; y++) {
    for (let x = sector.minX; x <= sector.maxX; x++) {
      if (
        (y === sector.minY && state.tiles[y - 1]?.[x]?.unlocked) ||
        (y === sector.maxY && state.tiles[y + 1]?.[x]?.unlocked) ||
        (x === sector.minX && state.tiles[y]?.[x - 1]?.unlocked) ||
        (x === sector.maxX && state.tiles[y]?.[x + 1]?.unlocked)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function getBuildingDisplayName(b: BuildingInstance): string {
  const custom = b.customName?.trim();
  if (custom) return custom;
  return BUILDINGS[b.defId]?.name || b.defId;
}

export function renameBuilding(state: GameState, buildingId: string, name: string): boolean {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return false;
  const trimmed = name.trim().slice(0, 42);
  b.customName = trimmed.length > 0 ? trimmed : undefined;
  return true;
}

export function renameVisitor(state: GameState, visitorId: string, name: string): boolean {
  const v = state.visitors.find((x) => x.id === visitorId);
  if (!v) return false;
  const trimmed = name.trim().slice(0, 36);
  if (!trimmed) return false;
  v.name = trimmed;
  return true;
}

export function toggleVisitorFavorite(state: GameState, visitorId: string): boolean {
  const v = state.visitors.find((x) => x.id === visitorId);
  if (!v) return false;
  v.isFavorite = !v.isFavorite;
  return v.isFavorite;
}

export function renamePark(state: GameState, name: string): boolean {
  const trimmed = name.trim().slice(0, 40);
  if (!trimmed) return false;
  state.parkName = trimmed;
  return true;
}

export function setWoodWage(state: GameState, buildingId: string, wage: number): boolean {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return false;
  const def = BUILDINGS[b.defId];
  if (!isWorkBuilding(def)) return false;
  b.woodWage = clamp(Math.round(wage), 0, 60);
  recalculateParkPrestige(state);
  return true;
}

export function getWoodInterestLabel(wage: number, fairWage = 10): string {
  if (wage <= 0) return 'Sem pagamento! Heróis recusam e reputação cai.';
  if (wage < Math.round(fairWage * 0.6)) return `Salário injusto (${wage}o vs justo ${fairWage}o) · baixa procura e queda na reputação.`;
  if (wage < fairWage) return `Abaixo do justo (${fairWage}o) · leve insatisfação e penalidade na reputação.`;
  if (wage <= fairWage + 6) return `Salário justo (${fairWage}o+) · bom equilíbrio entre custo e atração.`;
  return 'Salário excelente · alta procura e ótimo humor dos trabalhadores!';
}

export function getDungeonUnlockStatus(
  state: GameState,
  defId: string
): { unlocked: boolean; currentClears: number; neededClears: number; built: boolean; reqLabel: string } {
  const def = BUILDINGS[defId];
  if (!def || !def.unlockReq) {
    return { unlocked: true, currentClears: 0, neededClears: 0, built: true, reqLabel: 'Disponível' };
  }
  const reqType = def.unlockReq.dungeonType;
  const reqBuildings = state.buildings.filter((b) => b.defId === reqType);
  const built = reqBuildings.length > 0;
  const currentClears = reqBuildings.reduce((acc, b) => acc + b.clears, 0);
  const unlocked =
    state.unlockedDungeons.includes(defId) || (built && currentClears >= def.unlockReq.minClears);
  return {
    unlocked,
    currentClears,
    neededClears: def.unlockReq.minClears,
    built,
    reqLabel: def.unlockReq.label,
  };
}

function generateName(gender: Gender): string {
  const firstPool =
    gender === 'Feminino' ? FIRST_NAMES_F : gender === 'Masculino' ? FIRST_NAMES_M : FIRST_NAMES_NB;
  return `${pick(firstPool)} ${pick(SURNAMES)}`;
}

function addLog(
  state: GameState,
  kind: LogEntry['kind'],
  message: string,
  targetId?: string,
  targetType?: LogEntry['targetType']
) {
  state.logs.unshift({
    id: uid('log'),
    day: state.day,
    kind,
    message,
    targetId,
    targetType,
  });
  if (state.logs.length > 80) {
    state.logs.length = 80;
  }
}

function addThought(visitor: Visitor, text: string, day: number) {
  visitor.thoughts.unshift({ text, day });
  if (visitor.thoughts.length > 6) {
    visitor.thoughts.length = 6;
  }
}

function addFloat(state: GameState, x: number, y: number, text: string, color: string, z = 34) {
  state.floatingTexts.push({
    id: uid('flt'),
    x,
    y,
    z,
    text,
    color,
    life: 0,
    maxLife: 2.2,
  });
  if (state.floatingTexts.length > 40) {
    state.floatingTexts.shift();
  }
}

function spawnParticles(
  state: GameState,
  x: number,
  y: number,
  kind: GameState['particles'][0]['kind'],
  count: number,
  color: string
) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x + randRange(-0.22, 0.22),
      y: y + randRange(-0.22, 0.22),
      z: randRange(4, 18),
      vx: randRange(-0.35, 0.35),
      vy: randRange(-0.35, 0.35),
      vz: randRange(12, 34),
      size: randRange(2, 4.5),
      color,
      alpha: 1,
      life: 0,
      maxLife: randRange(0.7, 1.5),
      kind,
    });
  }
  if (state.particles.length > 180) {
    state.particles.splice(0, state.particles.length - 180);
  }
}

export function buildInitialTiles(sectors: ExpansionSector[]): Tile[][] {
  const tiles: Tile[][] = [];
  // Fresh random seeds every single time a new game is created!
  const phaseA = Math.random() * Math.PI * 2;
  const phaseB = Math.random() * Math.PI * 2;
  const phaseC = Math.random() * Math.PI * 2;
  const freqA = 0.22 + Math.random() * 0.16;
  const freqB = 0.18 + Math.random() * 0.14;

  // Randomized winding river/brook crossing the outer world (avoiding the south-edge starter plot)
  const riverHorizontal = Math.random() < 0.45;
  const riverBase = riverHorizontal
    ? 8 + Math.random() * 20 // y in 8..28 (north of inicio!)
    : Math.random() < 0.5
    ? 4 + Math.random() * 6 // west flank (x in 4..10)
    : 27 + Math.random() * 14; // east flank (x in 27..41)
  const riverAmp = 1.6 + Math.random() * 3.0;
  const riverFreq = 0.11 + Math.random() * 0.10;
  const riverPhase = Math.random() * Math.PI * 2;

  for (let y = 0; y < GRID_SIZE; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      const sector =
        sectors.find((s) => x >= s.minX && x <= s.maxX && y >= s.minY && y <= s.maxY) || sectors[0];
      const inStart = sector.id === 'inicio';
      let isWater = false;
      if (!inStart && y >= 1 && y <= GRID_SIZE - 2 && x >= 1 && x <= GRID_SIZE - 2) {
        if (riverHorizontal) {
          const cy = riverBase + Math.sin(x * riverFreq + riverPhase) * riverAmp;
          isWater = Math.abs(y - cy) < 0.85;
        } else {
          const cx = riverBase + Math.sin(y * riverFreq + riverPhase) * riverAmp;
          isWater = Math.abs(x - cx) < 0.85;
        }
      }
      const noise =
        Math.sin(x * freqA + phaseA) * Math.cos(y * freqB + phaseB) * 0.65 +
        Math.sin((x - y) * 0.15 + phaseC) * 0.45;
      const flowerRoll = Math.random();
      row.push({
        x,
        y,
        terrain: isWater ? 'water' : noise > 0.24 ? 'meadow' : 'grass',
        unlocked: sector.unlocked,
        sectorId: sector.id,
        hasPath: false,
        buildingId: null,
        flowerVariant: !isWater && flowerRoll < 0.09 ? (Math.floor(Math.random() * 3) + 1) : 0,
        grassShade: Math.min(1, Math.max(0, (Math.sin(x * 0.7 + y * 0.5 + phaseA) + 1) * 0.5)),
      });
    }
    tiles.push(row);
  }

  // Add 2-4 organic random lakes across the locked wilderness
  const lakeCount = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < lakeCount; i++) {
    const lx = 4 + Math.floor(Math.random() * (GRID_SIZE - 8));
    const ly = 4 + Math.floor(Math.random() * 28); // keep north of starter south sector
    const rx = 2.0 + Math.random() * 2.5;
    const ry = 1.8 + Math.random() * 2.2;
    for (let y = Math.max(1, Math.floor(ly - ry - 1)); y <= Math.min(GRID_SIZE - 2, Math.ceil(ly + ry + 1)); y++) {
      for (let x = Math.max(1, Math.floor(lx - rx - 1)); x <= Math.min(GRID_SIZE - 2, Math.ceil(lx + rx + 1)); x++) {
        if (tiles[y][x].unlocked) continue;
        const d = Math.hypot((x - lx) / rx, (y - ly) / ry) + Math.sin(x * 0.9 + y * 0.7 + phaseB) * 0.18;
        if (d < 1.0) {
          tiles[y][x].terrain = 'water';
          tiles[y][x].flowerVariant = 0;
        }
      }
    }
  }
  return tiles;
}

export function placeStarterBuilding(state: GameState, defId: string, x: number, y: number): BuildingInstance | null {
  const def = BUILDINGS[defId];
  if (!def) return null;
  const tile = state.tiles[y]?.[x];
  if (!tile || tile.buildingId) return null;
  if (tile.terrain === 'water') return null;

  const inst: BuildingInstance = {
    id: uid('bld'),
    defId,
    x,
    y,
    fee: def.defaultFee,
    isOpen: true,
    occupantIds: [],
    totalVisits: 0,
    totalRevenue: 0,
    clears: 0,
    failures: 0,
    deaths: 0,
    woodWage: isWorkBuilding(def) ? def.defaultWorkWage ?? def.defaultWoodWage ?? 16 : undefined,
    woodGathered: def.woodYield ? 0 : undefined,
    hoardGold: def.category === 'dungeon' ? 0 : undefined,
    lootBankGold: def.category === 'dungeon' ? 0 : undefined,
    totalHeroGoldLooted: def.category === 'dungeon' ? 0 : undefined,
    wildlifeLevel: def.wildlifeBreedKind ? 0 : undefined,
    mergeTier: 1,
    prodTimer: def.passiveIntervalSec ? def.passiveIntervalSec : undefined,
    totalProducedGold: def.passiveGold ? 0 : undefined,
    totalProducedMaterials: def.passiveMaterials ? 0 : undefined,
    totalProducedEssence: def.passiveEssence ? 0 : undefined,
    closedByEvent: false,
    raidFlash: 0,
    builtAtDay: 1,
  };
  state.buildings.push(inst);
  tile.buildingId = inst.id;
  tile.hasPath = false;
  return inst;
}

export function createVisitor(
  state: GameState,
  _tier: AdventurerTier,
  partyId: string | null,
  _preferredClass?: AdventurerClass,
  spawnAt?: { x: number; y: number }
): Visitor {
  const gender = pick(GENDERS);
  const race = pick(RACES);
  const name = generateName(gender);
  const skinColor = pick(RACE_SKIN_COLORS[race]);
  const hairColor = pick(HAIR_COLORS);

  // Every new visitor starts at level 1, classless, with no unearned titles/renown/prestige.
  const tier: AdventurerTier = 'Aprendiz';
  const advClass: AdventurerClass = 'Sem Classe';
  const classInfo = CLASS_INFO[advClass];
  const level = 1;
  const weaponLevel = 1;
  const armorLevel = 1;
  const mountLevel = 0;

  const attributes = rollAttributes3d6();
  const conMod = getAttrMod(attributes.constituicao);
  const maxHp = Math.max(30, 40 + level * 13 + conMod * 5 + armorLevel * 7);
  const gold = Math.floor(randRange(75, 130));
  const prestige = 0;

  const pos = spawnAt || { x: state.gatePos.x, y: state.gatePos.y - 1 };

  const visitor: Visitor = {
    id: uid('vis'),
    name,
    race,
    gender,
    tier,
    advClass,
    level,
    xp: 0,
    xpToNext: 60,
    hp: maxHp,
    maxHp,
    energy: Math.floor(randRange(72, 100)),
    hunger: Math.floor(randRange(8, 34)),
    mood: Math.floor(randRange(68, 92)),
    gold,
    prestige,
    weaponLevel,
    weaponName: classInfo.weapons[0],
    armorLevel,
    armorName: classInfo.armors[0],
    mountLevel,
    mountName: MOUNT_NAMES[mountLevel],
    potions: 1,
    attributes,
    diceRolls: [],
    statGear: [],
    hasFishingRod: Math.random() < 0.16,
    rawMeat: 0,
    cookedMeals: Math.random() < 0.2 ? 1 : 0,
    debtGold: 0,
    customTitle: undefined,
    customTitleIsManual: false,
    earnedTitleRank: 0,
    blessings: [],
    curses: [],
    alive: true,
    resurrectionCount: 0,
    diedAtDay: null,
    deathCause: null,
    deathBuildingId: null,
    dungeonsCleared: 0,
    questsCompleted: 0,
    monstersDefeated: 0,
    animalsHunted: 0,
    duelsWon: 0,
    duelsLost: 0,
    renown: 0,
    faction:
      (partyId ? state.parties.find((p) => p.id === partyId)?.faction : undefined) ||
      pickFactionForClass(advClass),
    rivalId: null,
    rivalName: null,
    rivalWins: 0,
    rivalLosses: 0,
    totalSpent: 0,
    partyId,
    x: pos.x,
    y: pos.y,
    targetX: pos.x,
    targetY: pos.y,
    path: [],
    walkPhase: Math.random() * Math.PI * 2,
    facing: 1,
    state: spawnAt ? 'WANDERING' : 'ENTERING',
    targetBuildingId: null,
    activityTimer: 0,
    activityLabel: spawnAt ? 'Explorando o vale' : 'Chegando ao parque',
    desireLabel: 'Treinar e ganhar classe',
    waitTimer: 0,
    questTimer: 0,
    raidGroupIds: [],
    lastCampId: null,
    thoughtIcon: null,
    thoughtIconTimer: 0,
    thoughts: [
      {
        text: 'Cheguei no nível 1 para trabalhar, treinar e conquistar minha classe!',
        day: state.day,
      },
    ],
    cloakColor: classInfo.color,
    hairColor,
    skinColor,
    wantsToLeave: false,
    parkTime: 0,
    inParkActionCount: 0,
  };

  return visitor;
}

export function createParty(state: GameState, isLegendary: boolean): Party {
  const existingNames = new Set(state.parties.map((p) => p.name));
  const pool = isLegendary ? LEGENDARY_PARTY_TEMPLATES : PARTY_TEMPLATES;
  const available = pool.filter((t) => !existingNames.has(t.name));
  const chosen = available.length > 0 ? pick(available) : pick(pool);
  const party: Party = {
    id: uid('pty'),
    name: chosen.name,
    bannerColor: chosen.color,
    isLegendary,
    faction: pick(FACTION_ORDER),
    memberIds: [],
    campBuildingId: null,
    plannedDungeonId: null,
    activity: 'exploring',
  };
  state.parties.push(party);
  return party;
}

export function createInitialGameState(difficulty: Difficulty = 'normal'): GameState {
  const sectors: ExpansionSector[] = INITIAL_SECTORS.map((s) => ({ ...s, cost: { ...s.cost } }));
  const tiles = buildInitialTiles(sectors);
  const diff = DIFFICULTIES[difficulty];

  // Portão Real na BORDA EXTERNA SUL do mapa total (y === GRID_SIZE - 1 = 47)
  const gatePos = { x: 18, y: GRID_SIZE - 1 };
  const graveyardPos = { x: 13, y: 38 };

  const state: GameState = {
    version: 2,
    parkName: 'Cidadela dos Heróis',
    mode: 'TITLE',
    difficulty,
    paused: false,
    speed: 1,
    day: 1,
    dayProgress: 0.22, // sunlit mid-morning!
    timeElapsed: 0,
    resources: { ...diff.starting },
    startingGold: diff.starting.gold,
    goldTransactions: [],
    goldTotals: {},
    parkPrestige: difficulty === 'bebezinho' ? 80 : difficulty === 'hardcore' ? 25 : 45,
    parkRating: difficulty === 'bebezinho' ? 90 : difficulty === 'hardcore' ? 58 : 72,
    gridSize: GRID_SIZE,
    tiles,
    sectors,
    buildings: [],
    monsters: [],
    animals: [],
    visitors: [],
    parties: [],
    floatingTexts: [],
    particles: [],
    logs: [],
    unlockedDungeons: ['masmorra_goblins'],
    autoResurrect: false,
    totalRevenue: 0,
    totalDungeonsCleared: 0,
    totalDeaths: 0,
    totalResurrections: 0,
    nextVisitorTimer: difficulty === 'bebezinho' ? 4 : difficulty === 'hardcore' ? 9 : 6,
    nextEventTimer: difficulty === 'hardcore' ? 14 : Math.round(95 * diff.eventIntervalMult),
    activeEventLabel: null,
    eventQueue: [],
    eventQueuePaused: false,
    parkRules: getDefaultParkRules(),
    huntStats: getDefaultHuntStats(),
    bankruptDays: 0,
    departuresCount: 0,
    dailyUpkeepPaidDay: 1,
    clans: [],
    showClanOverlay: false,
    clanDay7NoticeShown: false,
    clanNoticeDay: 6 + Math.floor(Math.random() * 3),
    seaUnlocked: false,
    turtles: createInitialGiantTurtles(),
    season: 'primavera',
    weather: 'sol',
    dailyRevenueAccum: 0,
    dailyExpenseAccum: 0,
    dailyHistory: [
      {
        day: 1,
        gold: diff.starting.gold,
        revenue: 0,
        expenses: 0,
        profit: 0,
        prestige: difficulty === 'bebezinho' ? 80 : difficulty === 'hardcore' ? 25 : 45,
        aliveCount: difficulty === 'hardcore' ? 4 : 7,
      },
    ],
    lightningLevel: 1,
    lightningKills: 0,
    peakVisitors: difficulty === 'hardcore' ? 4 : 7,
    totalMonstersKilled: 0,
    gameOver: false,
    gameOverReason: null,
    unlockedBadges: [],
    debtWarningShown: false,
    debtAlertStage: 0,
    tutorialDismissed: false,
    lightningEffects: [],
    gatePos,
    graveyardPos,
  };
  ensureEventQueue(state);

  // Carve main cobblestone road network inside edge starting valley (x:12..23, y:36..47)
  // Entrada do parque na borda externa sul (18, 47) conectada à estrada principal!
  for (let y = 37; y <= 47; y++) {
    state.tiles[y][18].hasPath = true;
  }
  for (let y = 42; y <= 44; y++) {
    state.tiles[y][17].hasPath = true;
  }
  for (let x = 14; x <= 22; x++) {
    state.tiles[43][x].hasPath = true;
  }
  for (let x = 14; x <= 21; x++) {
    state.tiles[39][x].hasPath = true;
  }
  for (const [px, py] of [
    [13, 38],
    [14, 38],
    [21, 40],
    [21, 41],
    [21, 42],
    [15, 40],
    [15, 41],
    [15, 42],
    [17, 46],
    [19, 46],
    [18, 36],
  ]) {
    if (state.tiles[py]?.[px]) state.tiles[py][px].hasPath = true;
  }

  // Charming wooden bridge on any carved road tile crossing water
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (state.tiles[y][x].hasPath && state.tiles[y][x].terrain === 'water') {
        state.tiles[y][x].isBridge = true;
      }
    }
  }

  // Starter fixed structures (portão na borda sul do mapa!)
  placeStarterBuilding(state, 'portao_real', gatePos.x, gatePos.y);
  placeStarterBuilding(state, 'cemiterio', graveyardPos.x, graveyardPos.y);

  // Starter small scenic pond randomized on left OR right front corner of inicio!
  const pondOnLeft = Math.random() < 0.5;
  const pondCoords: Array<[number, number]> = pondOnLeft
    ? [
        [13, 44],
        [14, 44],
        [13, 45],
        [14, 45],
      ]
    : [
        [21, 44],
        [22, 44],
        [21, 45],
        [22, 45],
      ];
  for (const [wx, wy] of pondCoords) {
    state.tiles[wy][wx].terrain = 'water';
    state.tiles[wy][wx].flowerVariant = 0;
  }

  if (diff.minimalStart) {
    // Hardcore: ONLY a gold mine and a wood grove (bosque)!
    placeStarterBuilding(state, 'mina_ouro', 16, 42);
    placeStarterBuilding(state, 'bosque', 22, 42);
  } else {
    // Campground zone (east side near entrance)
    placeStarterBuilding(state, 'fogueira', 20, 44);
    placeStarterBuilding(state, 'tenda', 19, 44);
    placeStarterBuilding(state, 'tenda', 20, 42);

    // Market & training
    placeStarterBuilding(state, 'loja_pocoes', 16, 44);
    placeStarterBuilding(state, 'arena_combate', 19, 40);
    placeStarterBuilding(state, 'biblioteca_magia', 16, 40);

    // Temple of Solaris
    placeStarterBuilding(state, 'templo_solaris', 14, 40);

    // First dungeon: Cripta dos Goblins (north road of starting edge plot!)
    placeStarterBuilding(state, 'masmorra_goblins', 17, 37);

    // Starter wood-gathering grove (bosque) on the east side
    placeStarterBuilding(state, 'bosque', 22, 42);
  }

  // Starter lanterns & well
  placeStarterBuilding(state, 'lanterna', 17, 46);
  placeStarterBuilding(state, 'lanterna', 19, 41);
  placeStarterBuilding(state, 'lanterna', 16, 38);
  placeStarterBuilding(state, 'poco', 17, 44);

  // Connected chasm/pit helper: grows a random-walk cluster of adjacent `buraco` tiles!
  const spawnPitCluster = (startX: number, startY: number, length: number, allowUnlocked: boolean) => {
    let cx = startX;
    let cy = startY;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let step = 0; step < length; step++) {
      const tile = state.tiles[cy]?.[cx];
      if (
        tile &&
        (allowUnlocked || !tile.unlocked) &&
        tile.terrain !== 'water' &&
        !tile.hasPath &&
        !tile.buildingId &&
        !(cx === gatePos.x && cy === gatePos.y)
      ) {
        placeStarterBuilding(state, 'buraco', cx, cy);
      }
      const shuffled = [...dirs].sort(() => Math.random() - 0.5);
      let moved = false;
      for (const [dx, dy] of shuffled) {
        const nx = cx + dx;
        const ny = cy + dy;
        const nt = state.tiles[ny]?.[nx];
        if (
          nt &&
          nx >= 1 &&
          nx < GRID_SIZE - 1 &&
          ny >= 1 &&
          ny < GRID_SIZE - 1 &&
          (allowUnlocked || !nt.unlocked) &&
          nt.terrain !== 'water' &&
          !nt.hasPath &&
          !nt.buildingId
        ) {
          cx = nx;
          cy = ny;
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }
  };

  // Small randomized starter scenery & a visible connected 2-3 tile buraco cluster near the opposite front corner
  if (pondOnLeft) {
    spawnPitCluster(22, 46, 2 + (Math.random() < 0.5 ? 1 : 0), true);
  } else {
    spawnPitCluster(13, 46, 2 + (Math.random() < 0.5 ? 1 : 0), true);
  }
  const starterBorderSpots: Array<[number, number]> = [
    [12, 36], [12, 37], [12, 40], [12, 41], [12, 42], [12, 45], [12, 46],
    [23, 36], [23, 37], [23, 38], [23, 40], [23, 41], [23, 44], [23, 45],
    [14, 36], [15, 36], [16, 36], [20, 36], [21, 36], [22, 36],
  ];
  for (const [sx, sy] of starterBorderSpots) {
    if (Math.random() < 0.42) {
      const pickDecor = Math.random() < 0.48 ? 'carvalho' : Math.random() < 0.8 ? 'cipreste' : 'pedra_grande';
      placeStarterBuilding(state, pickDecor, sx, sy);
    }
  }

  // Randomized Desert & Oasis biome in one of the far corners away from inicio (SE, NE, or NW)
  const farCorners = [
    { id: 'SE', cx: 40, cy: 38, ox: 39, oy: 37 },
    { id: 'NE', cx: 40, cy: 9, ox: 39, oy: 8 },
    { id: 'NW', cx: 8, cy: 9, ox: 9, oy: 8 },
  ];
  const shuffledCorners = [...farCorners].sort(() => Math.random() - 0.5);
  const desertCorner = shuffledCorners[0];
  const snowCorner = shuffledCorners[1];
  const exoticCorner = shuffledCorners[2];

  const desertRx = 8 + Math.random() * 4;
  const desertRy = 8 + Math.random() * 4;
  const desertPhase = Math.random() * Math.PI * 2;
  const snowRx = 7 + Math.random() * 3.5;
  const snowRy = 7 + Math.random() * 3.5;
  const snowPhase = Math.random() * Math.PI * 2;
  const exoticFloor: FloorThemeId = Math.random() < 0.5 ? 'mystic' : 'ash';
  const exoticRx = 6 + Math.random() * 3;
  const exoticRy = 6 + Math.random() * 3;
  const exoticPhase = Math.random() * Math.PI * 2;

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const t = state.tiles[y][x];
      if (t.unlocked || t.terrain === 'water' || t.hasPath || t.buildingId) continue;
      const distDesert = Math.hypot((x - desertCorner.cx) / desertRx, (y - desertCorner.cy) / desertRy);
      if (distDesert + Math.sin(x * 0.4 + y * 0.3 + desertPhase) * 0.16 < 1.02) {
        t.terrain = 'sand';
        t.flowerVariant = Math.random() < 0.25 ? 1 : 0;
        if (Math.hypot(x - desertCorner.ox, y - desertCorner.oy) < 2.2) {
          t.terrain = 'water';
          t.flowerVariant = 0;
        }
        continue;
      }
      const distSnow = Math.hypot((x - snowCorner.cx) / snowRx, (y - snowCorner.cy) / snowRy);
      if (distSnow + Math.cos(x * 0.36 - y * 0.34 + snowPhase) * 0.16 < 1.0) {
        t.terrain = 'snow';
        t.flowerVariant = Math.random() < 0.22 ? 1 : 0;
        continue;
      }
      const distExotic = Math.hypot((x - exoticCorner.cx) / exoticRx, (y - exoticCorner.cy) / exoticRy);
      if (distExotic + Math.sin(x * 0.42 + y * 0.28 + exoticPhase) * 0.15 < 0.98) {
        t.terrain = exoticFloor;
        t.flowerVariant = Math.random() < 0.25 ? 1 : 0;
        continue;
      }
      // Subtle swamp marshland along locked water banks
      if (hasAdjacentWater(state, x, y) && Math.random() < 0.42) {
        t.terrain = 'swamp';
        t.flowerVariant = Math.random() < 0.32 ? 1 : 0;
      }
    }
  }

  // Generate 14-20 connected random chasm/pit (`buraco`) clusters across locked territories
  const pitClusters = 14 + Math.floor(Math.random() * 7);
  for (let i = 0; i < pitClusters; i++) {
    const px = 2 + Math.floor(Math.random() * (GRID_SIZE - 4));
    const py = 2 + Math.floor(Math.random() * (GRID_SIZE - 4));
    const t = state.tiles[py]?.[px];
    if (!t || t.unlocked || t.terrain === 'water' || t.buildingId) continue;
    spawnPitCluster(px, py, 2 + Math.floor(Math.random() * 5), false);
  }

  // Organic randomized wild groves & desert flora across locked expansion plots
  const seedA = Math.random() * 100;
  const seedB = Math.random() * 100;
  for (let y = 1; y < GRID_SIZE - 1; y++) {
    for (let x = 1; x < GRID_SIZE - 1; x++) {
      const t = state.tiles[y][x];
      if (!t.unlocked && t.terrain !== 'water' && !t.buildingId) {
        if (t.terrain === 'sand') {
          const nearWater = hasAdjacentWater(state, x, y);
          if (nearWater && Math.random() < 0.45) {
            placeStarterBuilding(state, 'palmeira', x, y);
          } else if (Math.random() < 0.06) {
            placeStarterBuilding(state, Math.random() < 0.78 ? 'cacto' : 'obelisco_deserto', x, y);
          }
        } else if (t.terrain === 'snow') {
          if (Math.random() < 0.16) {
            placeStarterBuilding(state, Math.random() < 0.75 ? 'cipreste' : 'pedra_grande', x, y);
          }
        } else if (t.terrain === 'swamp') {
          if (Math.random() < 0.18) {
            placeStarterBuilding(state, Math.random() < 0.55 ? 'carvalho' : 'cipreste', x, y);
          }
        } else if (t.terrain === 'ash') {
          if (Math.random() < 0.09) {
            placeStarterBuilding(state, 'pedra_grande', x, y);
          }
        } else if (t.terrain === 'mystic') {
          if (Math.random() < 0.11) {
            placeStarterBuilding(state, Math.random() < 0.68 ? 'carvalho' : 'lanterna', x, y);
          }
        } else {
          const grove =
            Math.sin(x * 0.25 + seedA) * Math.cos(y * 0.22 + seedB) +
            Math.sin((x + y) * 0.14 + seedB) * 0.55;
          const density = grove > 0.30 ? 0.30 : grove > -0.15 ? 0.085 : 0.025;
          if (Math.random() < density) {
            placeStarterBuilding(state, Math.random() < 0.60 ? 'carvalho' : 'cipreste', x, y);
          } else if (Math.random() < 0.024) {
            placeStarterBuilding(state, 'pedra_grande', x, y);
          }
        }
      }
    }
  }

  // Starter roaming monsters (hardcore begins in immediate chaos!)
  if (difficulty === 'hardcore') {
    state.monsters.push(createMonsterUnit('goblin', 21, 38, true));
    state.monsters.push(createMonsterUnit('lobo', 15, 38, true));
  } else {
    const starterSlime = createMonsterUnit('slime', 21, 40, false);
    state.monsters.push(starterSlime);
  }

  // Starter wild animals (rabbits, elk, and pond fish inside inicio!)
  spawnWildAnimalAt(state, 'coelho', 22, 39);
  spawnWildAnimalAt(state, 'coelho', 15, 41);
  spawnWildAnimalAt(state, 'alce', 21, 37);
  spawnWildAnimalAt(state, 'peixe', pondCoords[0][0], pondCoords[0][1]);
  spawnWildAnimalAt(state, 'peixe', pondCoords[3][0], pondCoords[3][1]);

  // Spawn initial bustling cast inside inicio
  const starterParty = createParty(state, false);
  const campFire = state.buildings.find((b) => b.defId === 'fogueira');
  starterParty.campBuildingId = campFire?.id || null;

  if (diff.minimalStart) {
    // Lean rookie crew that starts at level 1, classless
    const h1 = createVisitor(state, 'Aprendiz', starterParty.id, 'Sem Classe', { x: 18, y: 43 });
    const h2 = createVisitor(state, 'Aprendiz', starterParty.id, 'Sem Classe', { x: 19, y: 43 });
    starterParty.memberIds = [h1.id, h2.id];
    const w1 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 17, y: 42 });
    const w2 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 21, y: 42 });
    state.visitors.push(h1, h2, w1, w2);
  } else {
    const p1 = createVisitor(state, 'Aprendiz', starterParty.id, 'Sem Classe', { x: 18, y: 43 });
    const p2 = createVisitor(state, 'Aprendiz', starterParty.id, 'Sem Classe', { x: 17, y: 43 });
    const p3 = createVisitor(state, 'Aprendiz', starterParty.id, 'Sem Classe', { x: 19, y: 43 });
    starterParty.memberIds = [p1.id, p2.id, p3.id];
    state.visitors.push(p1, p2, p3);

    const a1 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 18, y: 45 });
    const a2 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 15, y: 43 });
    const s1 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 18, y: 39 });
    const s2 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 16, y: 39 });
    state.visitors.push(a1, a2, s1, s2);
  }

  recalculateParkPrestige(state);
  addLog(
    state,
    difficulty === 'hardcore' ? 'warning' : 'info',
    difficulty === 'hardcore'
      ? 'MODO HARDCORE! Você começa apenas com uma mina e um bosque, tudo custa caro, monstros atacam sem parar e ressuscitar exige teste de d20!'
      : difficulty === 'bebezinho'
      ? 'Modo Bebezinho ativado! Tudo custa pouquinho e os monstros são bem mansos.'
      : 'Bem-vindo à Cidadela dos Heróis! Os primeiros aventureiros já estão explorando o vale.'
  );
  return state;
}

export function recalculateParkPrestige(state: GameState) {
  let buildingsBonus = 20;
  let closedPenalty = 0;
  for (const b of state.buildings) {
    const def = BUILDINGS[b.defId];
    if (!def) continue;
    const t = state.tiles[b.y]?.[b.x];
    if (!t?.unlocked) continue;
    const tier = Math.max(1, Math.min(4, b.mergeTier || 1));
    const mergeMult = 1 + (tier - 1) * 0.5;
    if (!b.isOpen) {
      // Closed buildings hurt park reputation instead of contributing!
      closedPenalty += def.category === 'dungeon' ? 14 : def.category === 'temple' ? 12 : 8;
      continue;
    }
    if (def.decorPrestige) buildingsBonus += Math.round(def.decorPrestige * mergeMult);
    else if (def.category === 'dungeon') buildingsBonus += Math.round(((def.floors || 1) * 14 + Math.min(40, b.clears * 4)) * mergeMult);
    else if (def.category === 'temple') buildingsBonus += Math.round(28 * mergeMult);
    else if (def.category === 'training') buildingsBonus += Math.round(16 * mergeMult);
    else if (def.category === 'shop') buildingsBonus += Math.round(12 * mergeMult);
    else if (def.category === 'resource') buildingsBonus += Math.round(8 * mergeMult + (b.wildlifeLevel || 0) * 5);
    else if (def.category === 'camp') buildingsBonus += Math.round(8 * mergeMult);
  }

  const rosterAlive = (state.closedRoster || []).filter((v) => v.alive);
  const alive = [
    ...state.visitors.filter((v) => v.alive && !(v.state === 'ON_QUEST' && v.questTimer > 50000)),
    ...rosterAlive,
  ];
  const deadCount = state.visitors.filter((v) => !v.alive).length;
  const legends = alive.filter((v) => v.tier === 'Lenda Viva').length;
  const heroesBonus = legends * 18 + Math.min(120, state.totalDungeonsCleared * 5);

  const bankruptDays = state.bankruptDays || 0;
  const bankruptcyPenalty = bankruptDays * 16;
  const deathPenalty = Math.min(60, deadCount * 8);
  const roamingMonsters = state.monsters.filter((m) => m.respawnTimer <= 0);
  const monsterPenalty = roamingMonsters.reduce(
    (sum, m) => sum + (MONSTER_DEFS[m.kind]?.isCalamity ? 16 : 6),
    0
  );

  let moodPenalty = 0;
  let avgMood = 70;
  let avgHunger = 20;
  if (alive.length > 0) {
    avgMood = alive.reduce((s, v) => s + v.mood, 0) / alive.length;
    avgHunger = alive.reduce((s, v) => s + v.hunger, 0) / alive.length;
    if (avgMood < 55) moodPenalty += Math.round((55 - avgMood) * 0.9);
    if (avgHunger > 60) moodPenalty += Math.round((avgHunger - 60) * 0.8);
  }
  const hs = state.huntStats;
  const huntPenalty =
    hs && hs.failuresNoPrey >= 3 ? Math.min(28, (hs.failuresNoPrey - 2) * 3) : 0;
  const departurePenalty = Math.min(45, (state.departuresCount || 0) * 7);

  // Balanced penalty for underpaying workers in mines, groves, forests, and channelers
  let rawLowWage = 0;
  for (const b of state.buildings) {
    const def = BUILDINGS[b.defId];
    if (!isWorkBuilding(def) || !b.isOpen || !state.tiles[b.y]?.[b.x]?.unlocked) continue;
    const fair = getFairWage(def);
    const wage = getWorkWage(b);
    if (wage < fair) {
      rawLowWage += (fair - wage) * 0.65;
    }
  }
  const lowWagePenalty = Math.min(36, Math.round(rawLowWage));

  const totalBonus = buildingsBonus + heroesBonus;
  const totalPenalty =
    closedPenalty +
    bankruptcyPenalty +
    deathPenalty +
    monsterPenalty +
    moodPenalty +
    huntPenalty +
    departurePenalty +
    lowWagePenalty;

  const finalPrestige = Math.max(0, Math.round(totalBonus - totalPenalty));
  state.parkPrestige = finalPrestige;

  const breakdown: ReputationBreakdown = {
    baseAndBuildings: buildingsBonus,
    adventurersAndClears: heroesBonus,
    penalties: totalPenalty,
    closedPenalty,
    bankruptPenalty: bankruptcyPenalty,
    deathPenalty,
    monsterPenalty,
    moodPenalty,
    huntPenalty,
    departurePenalty,
    lowWagePenalty,
  };
  state.reputationBreakdown = breakdown;

  const ratingReport = computeParkRatingReport(state);
  state.parkRating = ratingReport.average;
}

export function computeParkRatingReport(state: GameState): ParkRatingReport {
  const diff = DIFFICULTIES[state.difficulty];
  const alive = state.visitors.filter((v) => v.alive);
  const deadCount = state.visitors.filter((v) => !v.alive && !v.permanentlyDead).length;
  const openBuildings = state.buildings.filter(
    (b) => b.isOpen && state.tiles[b.y]?.[b.x]?.unlocked
  );
  const avgHeroLevel =
    alive.length > 0 ? alive.reduce((sum, v) => sum + v.level, 0) / alive.length : 1;

  // 1) Preços dos serviços e taxa de entrada
  const tolerance = diff.feeToleranceMult || 1;
  const overpricedServices: Array<{ name: string; fee: number; fair: number; ratio: number }> = [];
  let feeRatioSum = 0;
  let feeCount = 0;
  for (const b of openBuildings) {
    const def = BUILDINGS[b.defId];
    if (!def || def.defaultFee <= 0) continue;
    const fair = Math.max(1, Math.round(def.defaultFee * tolerance));
    const fee = b.fee ?? def.defaultFee;
    const ratio = fee / fair;
    feeRatioSum += ratio;
    feeCount += 1;
    if (ratio > 1.2) {
      overpricedServices.push({
        name: getBuildingDisplayName(b),
        fee,
        fair,
        ratio,
      });
    }
  }
  overpricedServices.sort((a, b) => b.ratio - a.ratio);
  const avgFeeRatio = feeCount > 0 ? feeRatioSum / feeCount : 1;
  let priceImpact = 0;
  let priceSummary = 'Preços dos serviços e da entrada estão equilibrados.';
  let priceSuggestion: string | undefined;
  if (avgFeeRatio > 1.15 || overpricedServices.length > 0) {
    const excessPenalty = Math.max(0, (avgFeeRatio - 1.05) * 32);
    const countPenalty = overpricedServices.length * 2.5;
    priceImpact = -Math.min(28, Math.round(excessPenalty + countPenalty));
    const topNames = overpricedServices
      .slice(0, 2)
      .map((s) => `${s.name} (${formatGold(s.fee)})`)
      .join(', ');
    priceSummary = topNames
      ? `Serviços acima do valor justo: ${topNames}.`
      : 'A média das taxas cobradas está alta para os aventureiros.';
    priceSuggestion = topNames
      ? `Abaixe os preços de ${topNames} e revise a taxa do Portão Real.`
      : 'Abaixe os preços dos serviços e da entrada para recuperar a satisfação.';
  } else if (avgFeeRatio <= 0.88 && feeCount > 0) {
    priceImpact = Math.min(10, Math.round((1 - avgFeeRatio) * 28));
    priceSummary = 'Preços acessíveis agradam os aventureiros.';
  }

  // 2) Inimigos fracos demais / tédio
  const activeMonsters = state.monsters.filter((m) => m.respawnTimer <= 0 && !m.isAquatic);
  const weakMonsters = activeMonsters.filter((m) => m.level <= avgHeroLevel - 2);
  let weakImpact = 0;
  let weakSummary = 'O nível dos inimigos acompanha bem a média dos aventureiros.';
  let weakSuggestion: string | undefined;
  if (weakMonsters.length >= 2 || (activeMonsters.length > 0 && weakMonsters.length / activeMonsters.length >= 0.5 && avgHeroLevel >= 3)) {
    weakImpact = -Math.min(18, Math.round(weakMonsters.length * 2.8));
    weakSummary = `${weakMonsters.length} inimigo(s) estão muito fracos para o nível médio (${avgHeroLevel.toFixed(1)}).`;
    weakSuggestion =
      'Evolua os monstros fracos ou adicione ameaças e masmorras compatíveis com o nível dos heróis.';
  } else if (activeMonsters.length > 0 && weakMonsters.length === 0) {
    weakImpact = 4;
    weakSummary = 'Nenhum excesso de inimigos fracos; os combates rendem boas histórias.';
  }

  // 3) Desafios fortes demais / perigo excessivo
  const strongMonsters = activeMonsters.filter(
    (m) => m.level >= avgHeroLevel + 3 || (m.isCalamity && avgHeroLevel < 6)
  );
  const hardDungeons = openBuildings.filter((b) => {
    const def = BUILDINGS[b.defId];
    return def?.category === 'dungeon' && (def.recommendedMinLevel || 1) >= avgHeroLevel + 3;
  });
  let strongImpact = 0;
  let strongSummary = 'Nenhum desafio excessivamente perigoso no momento.';
  let strongSuggestion: string | undefined;
  if (strongMonsters.length > 0 || hardDungeons.length > 0) {
    const rawStrong = strongMonsters.reduce((sum, m) => sum + (m.isCalamity ? 9 : 4.5), 0) + hardDungeons.length * 3;
    strongImpact = -Math.min(26, Math.round(rawStrong));
    const parts: string[] = [];
    if (strongMonsters.length > 0) parts.push(`${strongMonsters.length} monstro(s) muito forte(s)`);
    if (hardDungeons.length > 0) parts.push(`${hardDungeons.length} masmorra(s) avançada(s)`);
    strongSummary = `${parts.join(' e ')} intimidam heróis de nível médio ${avgHeroLevel.toFixed(1)}.`;
    strongSuggestion =
      'Use o Raio Arcano em invasores fortes, construa treinamentos/lojas ou abra desafios mais leves.';
  }

  // 4) Oferta de alimentos e caça
  const foodBuildings = openBuildings.filter((b) => BUILDINGS[b.defId]?.servesMeal);
  const foodCapacity = foodBuildings.reduce((s, b) => s + getBuildingEffectiveStats(state, b).capacity, 0);
  const preyCount = (state.animals || []).filter((a) => !a.isAquatic).length;
  const avgHunger =
    alive.length > 0 ? alive.reduce((s, v) => s + v.hunger, 0) / alive.length : 15;
  const hasCriadouro = openBuildings.some((b) => b.defId === 'criadouro_caca');
  let foodImpact = 0;
  let foodSummary = 'Oferta de alimentos e caça suficiente para o público.';
  let foodSuggestion: string | undefined;
  if (foodBuildings.length === 0 || avgHunger > 55 || (foodCapacity < alive.length * 0.35 && alive.length >= 6) || (preyCount < 3 && !hasCriadouro)) {
    let pen = 0;
    if (foodBuildings.length === 0) pen += 12;
    else if (foodCapacity < alive.length * 0.35 && alive.length >= 6) pen += 6;
    if (avgHunger > 55) pen += Math.round((avgHunger - 50) * 0.35);
    if (preyCount < 3 && !hasCriadouro) pen += 5;
    foodImpact = -Math.min(24, Math.max(4, pen));
    foodSummary =
      foodBuildings.length === 0
        ? 'Não há taverna ou local aberto servindo refeições.'
        : `Fome média em ${Math.round(avgHunger)}% · capacidade alimentar ${foodCapacity} · caça viva ${preyCount}.`;
    foodSuggestion =
      preyCount < 3 && !hasCriadouro
        ? 'Construa uma Casa de Criação de caça e mais tavernas para alimentar os aventureiros.'
        : 'Construa ou reabra tavernas/cozinhas para ampliar a oferta de alimentos.';
  } else if (avgHunger < 35 && foodBuildings.length > 0) {
    foodImpact = 7;
    foodSummary = `Boa oferta de refeições (${foodBuildings.length} local(is)) e fome baixa (${Math.round(avgHunger)}%).`;
  }

  // 5) Locais para descanso
  const restBuildings = openBuildings.filter((b) => BUILDINGS[b.defId]?.category === 'camp');
  const restCapacity = restBuildings.reduce((s, b) => s + getBuildingEffectiveStats(state, b).capacity, 0);
  const avgEnergy =
    alive.length > 0 ? alive.reduce((s, v) => s + v.energy, 0) / alive.length : 80;
  let restImpact = 0;
  let restSummary = 'Locais para descanso atendem bem os visitantes.';
  let restSuggestion: string | undefined;
  if (restBuildings.length === 0 || avgEnergy < 48 || (restCapacity < alive.length * 0.35 && alive.length >= 6)) {
    let pen = 0;
    if (restBuildings.length === 0) pen += 11;
    else if (restCapacity < alive.length * 0.35 && alive.length >= 6) pen += 6;
    if (avgEnergy < 48) pen += Math.round((50 - avgEnergy) * 0.35);
    restImpact = -Math.min(22, Math.max(4, pen));
    restSummary =
      restBuildings.length === 0
        ? 'Não há acampamento ou pousada aberta para descanso.'
        : `Energia média em ${Math.round(avgEnergy)}% · ${restCapacity} vaga(s) de descanso para ${alive.length} herói(s).`;
    restSuggestion = 'Construa ou amplie acampamentos e pousadas para oferecer mais descanso.';
  } else if (avgEnergy >= 65 && restBuildings.length > 0) {
    restImpact = 6;
    restSummary = `Heróis bem descansados (energia média ${Math.round(avgEnergy)}%) com ${restCapacity} vaga(s).`;
  }

  // 6) Salários dos locais de trabalho
  const lowWageSites: string[] = [];
  let rawWagePen = 0;
  let workSiteCount = 0;
  for (const b of openBuildings) {
    const def = BUILDINGS[b.defId];
    if (!isWorkBuilding(def)) continue;
    workSiteCount += 1;
    const fair = getFairWage(def);
    const wage = getWorkWage(b);
    if (wage < fair) {
      lowWageSites.push(getBuildingDisplayName(b));
      rawWagePen += (fair - wage) * 0.7;
    }
  }
  let wageImpact = 0;
  let wageSummary = 'Nenhum local de trabalho aberto.';
  let wageSuggestion: string | undefined;
  if (lowWageSites.length > 0) {
    wageImpact = -Math.min(18, Math.round(rawWagePen));
    wageSummary = `Salário abaixo do justo em: ${lowWageSites.slice(0, 2).join(', ')}.`;
    wageSuggestion = 'Aumente os salários nos bosques, minas e catalisadores para melhorar o moral.';
  } else if (workSiteCount > 0) {
    wageImpact = 5;
    wageSummary = 'Salários justos nos locais de trabalho mantêm os aventureiros motivados.';
  }

  // 7) Heróis caídos
  let fallenImpact = 0;
  let fallenSummary = 'Nenhum aventureiro aguardando ressurreição.';
  let fallenSuggestion: string | undefined;
  if (deadCount > 0) {
    fallenImpact = -Math.min(20, deadCount * 4);
    fallenSummary = `${deadCount} aventureiro(s) caído(s) aguardam ressurreição.`;
    fallenSuggestion = 'Ressuscite os heróis caídos em um Templo para recuperar a confiança no parque.';
  }

  const factors: RatingFactor[] = [
    { id: 'prices', label: 'Preços e serviços', impact: priceImpact, summary: priceSummary, suggestion: priceSuggestion },
    { id: 'weak_enemies', label: 'Inimigos fracos', impact: weakImpact, summary: weakSummary, suggestion: weakSuggestion },
    { id: 'strong_challenges', label: 'Desafios fortes', impact: strongImpact, summary: strongSummary, suggestion: strongSuggestion },
    { id: 'food', label: 'Oferta de alimentos', impact: foodImpact, summary: foodSummary, suggestion: foodSuggestion },
    { id: 'rest', label: 'Locais de descanso', impact: restImpact, summary: restSummary, suggestion: restSuggestion },
    { id: 'wages', label: 'Salários', impact: wageImpact, summary: wageSummary, suggestion: wageSuggestion },
    { id: 'fallen', label: 'Heróis caídos', impact: fallenImpact, summary: fallenSummary, suggestion: fallenSuggestion },
  ];

  // Calcula a impressão individual de cada aventureiro vivo e faz a média!
  let satisfiedCount = 0;
  let neutralCount = 0;
  let dissatisfiedCount = 0;
  let impressionSum = 0;

  for (const v of alive) {
    const localWeak = activeMonsters.filter((m) => m.level <= v.level - 2).length;
    const localStrong = activeMonsters.filter((m) => m.level >= v.level + 3).length;
    const pricePersonal =
      priceImpact < 0
        ? priceImpact * (v.gold < 60 ? 1.25 : 0.9)
        : priceImpact;
    const weakPersonal = localWeak > 0 ? Math.max(-18, -localWeak * 2.5) : weakImpact > 0 ? weakImpact : 0;
    const strongPersonal = localStrong > 0 ? Math.max(-24, -localStrong * 4.5) : 0;
    const foodPersonal = v.hunger > 55 ? -Math.min(24, (v.hunger - 45) * 0.48) : foodImpact * 0.6;
    const restPersonal = v.energy < 45 ? -Math.min(20, (50 - v.energy) * 0.45) : restImpact * 0.6;
    const blessingBonus = Math.min(8, (v.blessings?.length || 0) * 3);
    const cursePenalty = Math.min(14, (v.curses?.length || 0) * 6);

    // Baseia-se no humor atual + percepção real dos fatores do parque
    const impression = clamp(
      v.mood * 0.55 +
        38 +
        pricePersonal +
        weakPersonal +
        strongPersonal +
        foodPersonal +
        restPersonal +
        wageImpact * 0.65 +
        fallenImpact * 0.55 +
        blessingBonus -
        cursePenalty,
      0,
      100
    );
    impressionSum += impression;
    if (impression >= 68) satisfiedCount += 1;
    else if (impression >= 45) neutralCount += 1;
    else dissatisfiedCount += 1;
  }

  const baseFallback = clamp(
    62 + priceImpact + weakImpact + strongImpact + foodImpact + restImpact + wageImpact + fallenImpact,
    5,
    100
  );
  const average = alive.length > 0 ? Math.round(impressionSum / alive.length) : Math.round(baseFallback);

  const topDissatisfactionCauses = factors
    .filter((f) => f.impact < 0)
    .sort((a, b) => a.impact - b.impact);

  const suggestions = topDissatisfactionCauses
    .map((f) => f.suggestion)
    .filter((s): s is string => Boolean(s));

  return {
    average,
    totalAlive: alive.length,
    satisfiedCount,
    neutralCount,
    dissatisfiedCount,
    factors,
    topDissatisfactionCauses,
    suggestions,
  };
}

export function getDailyUpkeep(state: GameState): number {
  let total = 0;
  for (const b of state.buildings) {
    if (!state.tiles[b.y]?.[b.x]?.unlocked) continue;
    total += getBuildingEffectiveStats(state, b).upkeepPerDay;
  }
  return total;
}

export function isPathTile(tile: Tile | undefined): boolean {
  if (!tile) return false;
  return !!tile.hasPath || !!tile.isBridge;
}

export function getAdjacentPathTiles(
  state: GameState,
  x: number,
  y: number
): Array<{ x: number; y: number }> {
  const dirs = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ];
  const out: Array<{ x: number; y: number }> = [];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    const t = state.tiles[ny]?.[nx];
    if (
      t &&
      (t.unlocked || (nx === state.gatePos.x && ny === state.gatePos.y)) &&
      isPathTile(t) &&
      (t.terrain !== 'water' || t.isBridge)
    ) {
      out.push({ x: nx, y: ny });
    }
  }
  return out;
}

export function hasAdjacentPath(state: GameState, x: number, y: number): boolean {
  return getAdjacentPathTiles(state, x, y).length > 0;
}

function findNearestPathTile(
  state: GameState,
  startX: number,
  startY: number
): { x: number; y: number } | null {
  const sx = clamp(Math.round(startX), 0, GRID_SIZE - 1);
  const sy = clamp(Math.round(startY), 0, GRID_SIZE - 1);
  const startTile = state.tiles[sy]?.[sx];
  if (
    startTile &&
    (startTile.unlocked || (sx === state.gatePos.x && sy === state.gatePos.y)) &&
    isPathTile(startTile)
  ) {
    return { x: sx, y: sy };
  }
  const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const queue: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
  visited[sy * GRID_SIZE + sx] = 1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) continue;
      const ni = ny * GRID_SIZE + nx;
      if (visited[ni]) continue;
      visited[ni] = 1;
      const tile = state.tiles[ny][nx];
      if (!tile.unlocked && !(nx === state.gatePos.x && ny === state.gatePos.y)) continue;
      if (tile.terrain === 'water' && !tile.isBridge) continue;
      if (isPathTile(tile)) return { x: nx, y: ny };
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

function returnVisitorToNearestPath(state: GameState, v: Visitor, label = 'Voltando ao caminho'): boolean {
  if (!v.alive || v.inBoat || v.state === 'IN_BUILDING' || v.state === 'ON_QUEST') return false;
  const cx = clamp(Math.round(v.x), 0, GRID_SIZE - 1);
  const cy = clamp(Math.round(v.y), 0, GRID_SIZE - 1);
  const curTile = state.tiles[cy]?.[cx];
  if (isPathTile(curTile)) return false;
  const nearest = findNearestPathTile(state, v.x, v.y);
  if (!nearest) return false;
  const escapePath = findPath(state, v.x, v.y, nearest.x, nearest.y, true);
  if (escapePath.length > 0) {
    v.path = escapePath;
    v.targetX = nearest.x;
    v.targetY = nearest.y;
    v.targetBuildingId = null;
    v.state = 'WANDERING';
    v.activityLabel = label;
    return true;
  }
  return false;
}

// Fast Dijkstra pathfinding.
// When allowOffPath is false (default), adventurers ONLY walk on paths/bridges.
// Off-path walking is ONLY allowed when hunting animals, fighting monsters, or returning to a path.
function findPath(
  state: GameState,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  allowOffPath = false
): Array<{ x: number; y: number }> {
  const sx = clamp(Math.round(startX), 0, GRID_SIZE - 1);
  const sy = clamp(Math.round(startY), 0, GRID_SIZE - 1);
  const ex = clamp(Math.round(endX), 0, GRID_SIZE - 1);
  const ey = clamp(Math.round(endY), 0, GRID_SIZE - 1);
  if (sx === ex && sy === ey) return [];

  const dist = new Float32Array(GRID_SIZE * GRID_SIZE);
  dist.fill(Infinity);
  const prev = new Int16Array(GRID_SIZE * GRID_SIZE);
  prev.fill(-1);
  const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);

  const idx = (x: number, y: number) => y * GRID_SIZE + x;
  const open: Array<{ x: number; y: number; d: number }> = [{ x: sx, y: sy, d: 0 }];
  dist[idx(sx, sy)] = 0;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (open.length > 0) {
    let bestI = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].d < open[bestI].d) bestI = i;
    }
    const cur = open.splice(bestI, 1)[0];
    const ci = idx(cur.x, cur.y);
    if (visited[ci]) continue;
    visited[ci] = 1;
    if (cur.x === ex && cur.y === ey) break;

    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) continue;
      const ni = idx(nx, ny);
      if (visited[ni]) continue;
      const tile = state.tiles[ny][nx];
      if (!tile.unlocked && !(nx === state.gatePos.x && ny === state.gatePos.y)) continue;
      if (tile.terrain === 'water' && !tile.isBridge) continue;

      const onPath = isPathTile(tile);
      const isGate = nx === state.gatePos.x && ny === state.gatePos.y;
      if (!allowOffPath && !onPath && !isGate) {
        // Strictly restrict normal walking to paths and bridges!
        continue;
      }

      let stepCost = onPath || isGate ? 1.0 : 3.2;
      if (tile.buildingId) {
        const b = state.buildings.find((bb) => bb.id === tile.buildingId);
        const def = b ? BUILDINGS[b.defId] : null;
        // Buraco é sempre obstáculo terrestre intransponível (diferente da água com barco)
        if (b?.defId === 'buraco') continue;
        if (!(nx === ex && ny === ey)) {
          // Árvores e pedras têm colisão sólida!
          const isSolidBlocker =
            !def ||
            def.blocksMovement ||
            def.isObstacle ||
            b?.defId === 'carvalho' ||
            b?.defId === 'cipreste' ||
            b?.defId === 'palmeira' ||
            b?.defId === 'cacto' ||
            b?.defId === 'pedra_grande';
          if (isSolidBlocker && !onPath && !isGate) {
            continue;
          }
          if (def && !def.isSpecial && def.category !== 'camp' && def.id !== 'poco' && def.id !== 'lanterna') {
            stepCost = 14.0;
          }
        }
      }
      const nd = cur.d + stepCost;
      if (nd < dist[ni]) {
        dist[ni] = nd;
        prev[ni] = ci;
        open.push({ x: nx, y: ny, d: nd });
      }
    }
  }

  const endIdx = idx(ex, ey);
  if (prev[endIdx] === -1) return [];

  const result: Array<{ x: number; y: number }> = [];
  let cur = endIdx;
  while (cur !== -1 && cur !== idx(sx, sy)) {
    result.push({ x: cur % GRID_SIZE, y: Math.floor(cur / GRID_SIZE) });
    cur = prev[cur];
  }
  result.reverse();
  return result;
}

function getAdjacentWalkable(state: GameState, x: number, y: number): { x: number; y: number } {
  const pathTiles = getAdjacentPathTiles(state, x, y);
  if (pathTiles.length > 0) return pathTiles[0];
  const dirs = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    const t = state.tiles[ny]?.[nx];
    if (t && t.unlocked && !t.buildingId && (t.terrain !== 'water' || t.isBridge)) return { x: nx, y: ny };
  }
  return { x, y };
}

function isBlockingObstacleAt(state: GameState, tx: number, ty: number): boolean {
  const t = state.tiles[ty]?.[tx];
  if (!t?.buildingId) return false;
  const b = state.buildings.find((bb) => bb.id === t.buildingId);
  if (!b) return false;
  const def = BUILDINGS[b.defId];
  return !!(
    def?.blocksMovement ||
    def?.isObstacle ||
    b.defId === 'carvalho' ||
    b.defId === 'cipreste' ||
    b.defId === 'palmeira' ||
    b.defId === 'cacto' ||
    b.defId === 'pedra_grande' ||
    b.defId === 'buraco'
  );
}

function isWalkableLand(state: GameState, x: number, y: number): boolean {
  const tx = Math.round(x);
  const ty = Math.round(y);
  const t = state.tiles[ty]?.[tx];
  if (!t) return false;
  if (!t.unlocked && !(tx === state.gatePos.x && ty === state.gatePos.y)) return false;
  if (t.terrain === 'water' && !t.isBridge) return false;
  if (isBlockingObstacleAt(state, tx, ty)) return false;
  return true;
}

function getStandOffTile(state: GameState, mon: MonsterUnit, seedIndex: number): { x: number; y: number } {
  const mx = Math.round(mon.x);
  const my = Math.round(mon.y);
  const isWide = (mon.footprint || 1) === 2;
  const ringOffsets: Array<[number, number]> = isWide
    ? [
        [-1, 0],
        [2, 0],
        [0, 1],
        [1, 1],
        [0, -1],
        [1, -1],
        [-1, 1],
        [2, 1],
        [-1, -1],
        [2, -1],
        [0, 2],
        [1, 2],
      ]
    : [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
        [2, 0],
        [-2, 0],
        [0, 2],
        [0, -2],
      ];
  const valid: Array<{ x: number; y: number }> = [];
  for (const [dx, dy] of ringOffsets) {
    const nx = mx + dx;
    const ny = my + dy;
    const t = state.tiles[ny]?.[nx];
    if (!t || !t.unlocked) continue;
    if (mon.isAquatic) {
      if (t.terrain === 'water') valid.push({ x: nx, y: ny });
    } else if ((t.terrain !== 'water' || t.isBridge) && !t.buildingId) {
      valid.push({ x: nx, y: ny });
    }
  }
  if (valid.length === 0) return getAdjacentWalkable(state, mx, my);
  return valid[Math.abs(seedIndex) % valid.length];
}

function findWaterPath(
  state: GameState,
  startX: number,
  startY: number,
  endX: number,
  endY: number
): Array<{ x: number; y: number }> {
  const sx = clamp(Math.round(startX), 0, GRID_SIZE - 1);
  const sy = clamp(Math.round(startY), 0, GRID_SIZE - 1);
  const ex = clamp(Math.round(endX), 0, GRID_SIZE - 1);
  const ey = clamp(Math.round(endY), 0, GRID_SIZE - 1);
  if (sx === ex && sy === ey) return [];
  const idx = (x: number, y: number) => y * GRID_SIZE + x;
  const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const prev = new Int16Array(GRID_SIZE * GRID_SIZE);
  prev.fill(-1);
  const q: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
  visited[idx(sx, sy)] = 1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let found = false;
  while (q.length > 0) {
    const cur = q.shift()!;
    if (cur.x === ex && cur.y === ey) {
      found = true;
      break;
    }
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) continue;
      const ni = idx(nx, ny);
      if (visited[ni]) continue;
      const t = state.tiles[ny][nx];
      if (t.terrain !== 'water') continue;
      visited[ni] = 1;
      prev[ni] = idx(cur.x, cur.y);
      q.push({ x: nx, y: ny });
    }
  }
  if (!found) return [];
  const out: Array<{ x: number; y: number }> = [];
  let cur = idx(ex, ey);
  while (cur !== -1 && cur !== idx(sx, sy)) {
    out.push({ x: cur % GRID_SIZE, y: Math.floor(cur / GRID_SIZE) });
    cur = prev[cur];
  }
  out.reverse();
  return out;
}

function findNearestDockForBoat(
  state: GameState,
  x: number,
  y: number
): { dock: BuildingInstance; waterTile: { x: number; y: number } } | null {
  const docks = state.buildings.filter((b) => BUILDINGS[b.defId]?.isBoatDock);
  let best: { dock: BuildingInstance; waterTile: { x: number; y: number }; d: number } | null = null;
  for (const dock of docks) {
    const wt = getAdjacentWaterTile(state, dock.x, dock.y);
    if (!wt) continue;
    const d = Math.hypot(wt.x - x, wt.y - y);
    if (!best || d < best.d) {
      best = { dock, waterTile: wt, d };
    }
  }
  return best ? { dock: best.dock, waterTile: best.waterTile } : null;
}

function spawnWildAnimalAt(
  state: GameState,
  kind: WildAnimalKind,
  x: number,
  y: number,
  sourceBuildingId?: string,
  initialTier = 1
): WildAnimal | null {
  const tile = state.tiles[Math.round(y)]?.[Math.round(x)];
  if (!tile) return null;
  const isAquatic = kind === 'peixe';
  if (isAquatic && tile.terrain !== 'water') return null;
  if (!isAquatic && (tile.terrain === 'water' || tile.buildingId)) return null;
  if (!Array.isArray(state.animals)) state.animals = [];
  const tier = Math.max(1, Math.min(4, Math.floor(initialTier)));
  const baseName =
    kind === 'coelho' ? 'Coelho Ágil' : kind === 'alce' ? 'Alce da Mata' : 'Truta do Rio';
  const tierPrefix = tier >= 4 ? 'Mítico ' : tier === 3 ? 'Ancião ' : tier === 2 ? 'Veterano ' : '';
  const baseHp = Math.round((kind === 'coelho' ? 18 : kind === 'alce' ? 42 : 16) * (1 + (tier - 1) * 0.45));
  const animal: WildAnimal = {
    id: uid('ani'),
    kind,
    name: `${tierPrefix}${baseName}`,
    x,
    y,
    homeX: x,
    homeY: y,
    hp: baseHp,
    maxHp: baseHp,
    ageSeconds: (tier - 1) * 45,
    renown: (tier - 1) * 18,
    tier,
    hiddenTimer: 0,
    fleeCooldown: 0,
    patrolTimer: randRange(1.5, 4),
    facing: Math.random() < 0.5 ? -1 : 1,
    isAquatic,
    sourceBuildingId,
  };
  state.animals.push(animal);
  return animal;
}

function updateWildAnimals(state: GameState, dt: number) {
  if (!Array.isArray(state.animals)) state.animals = [];
  for (const a of state.animals) {
    a.ageSeconds += dt;
    if (a.hiddenTimer > 0) a.hiddenTimer = Math.max(0, a.hiddenTimer - dt);
    if (a.fleeCooldown > 0) a.fleeCooldown = Math.max(0, a.fleeCooldown - dt);

    // Aging grants renown, HP, and mythic titles!
    const newRenown = Math.floor(a.ageSeconds / 24);
    if (newRenown > a.renown) {
      a.renown = newRenown;
      const newTier = a.renown >= 10 ? 4 : a.renown >= 6 ? 3 : a.renown >= 3 ? 2 : 1;
      if (newTier > a.tier) {
        a.tier = newTier;
        const base = a.kind === 'coelho' ? 'Coelho' : a.kind === 'alce' ? 'Alce' : 'Peixe';
        a.name =
          newTier === 4
            ? `${base} Lendário`
            : newTier === 3
            ? `${base} Ancião`
            : `${base} Esperto`;
        a.maxHp = Math.round(a.maxHp * 1.45);
        a.hp = a.maxHp;
      }
    }

    // Agile evasion: flee and occasionally hide when hunters approach!
    if (a.fleeCooldown <= 0 && !a.isAquatic) {
      const threat = state.visitors.find(
        (v) => v.alive && !v.inBoat && v.state === 'WANDERING' && Math.hypot(v.x - a.x, v.y - a.y) < 2.2
      );
      if (threat && Math.random() < 0.35 * dt * 2.5) {
        const dx = a.x - threat.x;
        const dy = a.y - threat.y;
        const len = Math.hypot(dx, dy) || 1;
        const tx = clamp(Math.round(a.x + (dx / len) * 2.2), 1, GRID_SIZE - 2);
        const ty = clamp(Math.round(a.y + (dy / len) * 2.2), 1, GRID_SIZE - 2);
        const dest = state.tiles[ty]?.[tx];
        if (dest && dest.unlocked && dest.terrain !== 'water' && !dest.buildingId) {
          a.facing = tx >= a.x ? 1 : -1;
          a.x = tx + randRange(-0.2, 0.2);
          a.y = ty + randRange(-0.2, 0.2);
        }
        if (Math.random() < 0.35) a.hiddenTimer = randRange(4, 8);
        a.fleeCooldown = 2.6;
        continue;
      }
    }

    a.patrolTimer -= dt;
    if (a.patrolTimer <= 0) {
      a.patrolTimer = randRange(2.4, 5.2);
      const stepX = Math.round(a.x + pick([-1, 0, 1]));
      const stepY = Math.round(a.y + pick([-1, 0, 1]));
      const nt = state.tiles[stepY]?.[stepX];
      if (
        nt &&
        nt.unlocked &&
        ((a.isAquatic && nt.terrain === 'water') || (!a.isAquatic && nt.terrain !== 'water' && !nt.buildingId))
      ) {
        a.facing = stepX >= a.x ? 1 : -1;
        a.x = stepX + randRange(-0.2, 0.2);
        a.y = stepY + randRange(-0.2, 0.2);
      }
    }
  }
}

function getVisitorPower(v: Visitor): number {
  const tierBonus = v.tier === 'Lenda Viva' ? 28 : v.tier === 'Aventureiro' ? 8 : 0;
  const classInfo = CLASS_INFO[v.advClass];
  const roleMod = classInfo.role === 'dps' ? 1.15 : classInfo.role === 'tank' ? 1.05 : 0.95;
  const strMod = getVisitorAttrMod(v, 'forca');
  const dexMod = getVisitorAttrMod(v, 'destreza');
  const intMod = getVisitorAttrMod(v, 'inteligencia');
  const conMod = getVisitorAttrMod(v, 'constituicao');
  const attrBonus = Math.max(strMod, dexMod, intMod) * 3.5 + conMod * 2;
  let power =
    (v.level * 14 + v.weaponLevel * 12 + v.armorLevel * 8 + v.mountLevel * 7 + tierBonus + attrBonus) *
    roleMod;
  const blessingMult = 1 + v.blessings.reduce((s, b) => s + b.powerBonus, 0);
  const curseMult = 1 - Math.min(0.45, v.curses.reduce((s, c) => s + c.penalty, 0));
  const energyMult = 0.72 + (v.energy / 100) * 0.35;
  const hungerPenalty = v.hunger > 75 ? 0.85 : 1.0;
  const factionMult = v.faction === 'alvorecer' ? 1.12 : 1.0;
  return Math.max(8, power * blessingMult * curseMult * energyMult * hungerPenalty * factionMult);
}

function getMonsterInterest(
  v: Visitor,
  m: MonsterUnit,
  dist: number
): { interested: boolean; canApproach: boolean; score: number } {
  const effectiveLevel = m.level + (m.isCalamity ? 2 : 0);
  const gap = effectiveLevel - v.level;

  if (gap > 0) {
    // Stronger monster: never proactively seek or cross the map to suicide.
    // Interest only exists when practically colliding (self-defense).
    const maxDefenseDist = gap <= 1 ? 1.8 : 1.1;
    const isClose = dist <= maxDefenseDist;
    return {
      interested: isClose,
      canApproach: false,
      score: isClose ? Math.max(1, 10 - gap * 4) : 0,
    };
  }

  // Hero level >= effective monster level: prioritize monsters closest to the hero's level for XP gain!
  const advantage = v.level - effectiveLevel;
  const maxNoticeDist = Math.min(28, 12 + Math.min(advantage, 4) * 3);
  const canApproach = dist <= maxNoticeDist;
  const levelFitBonus =
    advantage <= 2 ? 62 : advantage <= 4 ? 36 : Math.max(10, 26 - (advantage - 4) * 4);
  const xpUrgency = v.level < 20 ? 12 + Math.round((v.xp / Math.max(1, v.xpToNext)) * 12) : 0;
  const score = canApproach
    ? levelFitBonus + xpUrgency + (m.isEvent ? 14 : 0) - dist * 1.4
    : 0;
  return {
    interested: canApproach,
    canApproach,
    score,
  };
}

// =========================================================================
// MONSTER STATS, PLACEMENT, UPGRADES & EVENTS
// =========================================================================
export function createMonsterUnit(
  kind: MonsterKind,
  x: number,
  y: number,
  isEvent: boolean,
  config?: MonsterSpawnConfig
): MonsterUnit {
  const def = MONSTER_DEFS[kind];
  const levelBonus = config ? Math.max(0, Math.floor(config.levelBonus)) : isEvent ? 2 : 0;
  const level = Math.max(1, def.baseLevel + levelBonus);
  const packSize = def.isCalamity
    ? 1
    : config
    ? Math.max(1, Math.floor(config.packSize))
    : isEvent
    ? kind === 'dragao' || kind === 'golem' || kind === 'verme_deserto'
      ? 1
      : 2
    : 1;
  const weaponLevel = config ? Math.max(1, Math.floor(config.weaponLevel)) : isEvent ? 2 : 1;
  const armorLevel = config ? Math.max(1, Math.floor(config.armorLevel)) : isEvent ? 2 : 1;
  const maxHp = Math.round(
    def.baseHp *
      (1 + (level - def.baseLevel) * 0.3) *
      (1 + (armorLevel - 1) * 0.28)
  );
  return {
    id: uid('mon'),
    kind,
    name: isEvent
      ? def.isCalamity
        ? `CALAMIDADE: ${def.name}`
        : `${def.name} Invasor`
      : def.name,
    x,
    y,
    homeX: x,
    homeY: y,
    level,
    packSize,
    weaponLevel,
    armorLevel,
    hp: maxHp,
    maxHp,
    respawnTimer: 0,
    isAquatic: def.isAquatic,
    isCalamity: !!def.isCalamity,
    canFly: !!def.canFly,
    footprint: def.footprint || 1,
    isEvent,
    patrolPhase: Math.random() * Math.PI * 2,
    facing: 1,
    kills: 0,
    defeats: 0,
    ageSeconds: 0,
    damageTimer: def.isCalamity ? 9 : 12,
    stolenGold: 0,
    stolenMaterials: 0,
    stolenEssence: 0,
    buildingsClosedCount: 0,
    investedGold: 0,
  };
}

export const DEFAULT_MONSTER_SPAWN_CONFIG: MonsterSpawnConfig = {
  levelBonus: 0,
  packSize: 1,
  weaponLevel: 1,
  armorLevel: 1,
};

export function getMonsterSpawnCost(kind: MonsterKind, config?: MonsterSpawnConfig): Resources {
  const def = MONSTER_DEFS[kind];
  const cfg = config || DEFAULT_MONSTER_SPAWN_CONFIG;
  const safeLevelBonus = Math.max(0, Math.floor(cfg.levelBonus || 0));
  const effLevel = Math.max(1, def.baseLevel + safeLevelBonus);
  const effPack = def.isCalamity ? 1 : Math.max(1, Math.floor(cfg.packSize || 1));
  const safeWeapon = Math.max(1, Math.floor(cfg.weaponLevel || 1));
  const safeArmor = Math.max(1, Math.floor(cfg.armorLevel || 1));
  const gearSteps = safeWeapon - 1 + (safeArmor - 1);

  const baseLevelEssence = 14 + Math.pow(effLevel, 1.55) * 10;
  const calamityMult = def.isCalamity ? 1.5 : 1;
  const packMult = 1 + (effPack - 1) * 0.72;
  const gearEssence = gearSteps * Math.round(12 + effLevel * 3);
  const totalEssence = Math.round(baseLevelEssence * calamityMult * packMult + gearEssence);

  return {
    gold: 0,
    materials: 0,
    essence: Math.max(20, totalEssence),
  };
}

export function getMonsterSpawnStats(kind: MonsterKind, config?: MonsterSpawnConfig) {
  const def = MONSTER_DEFS[kind];
  const cfg = config || DEFAULT_MONSTER_SPAWN_CONFIG;
  const level = Math.max(1, def.baseLevel + Math.max(0, Math.floor(cfg.levelBonus || 0)));
  const packSize = def.isCalamity ? 1 : Math.max(1, Math.floor(cfg.packSize || 1));
  const weaponLevel = Math.max(1, Math.floor(cfg.weaponLevel || 1));
  const armorLevel = Math.max(1, Math.floor(cfg.armorLevel || 1));
  const maxHp = Math.round(
    def.baseHp * (1 + (level - def.baseLevel) * 0.3) * (1 + (armorLevel - 1) * 0.28)
  );
  const packMult = 1 + (packSize - 1) * 0.7;
  const gearBonus = (weaponLevel - 1) * 22 + (armorLevel - 1) * 16;
  const power = Math.round((def.basePower + (level - def.baseLevel) * 16 + gearBonus) * packMult);
  return { level, packSize, weaponLevel, armorLevel, maxHp, power };
}

export function getMonsterPower(m: MonsterUnit): number {
  const def = MONSTER_DEFS[m.kind];
  const packMult = 1 + (m.packSize - 1) * 0.7;
  const gearBonus = (m.weaponLevel - 1) * 22 + (m.armorLevel - 1) * 16;
  const ageMult = 1 + Math.min(0.65, ((m.ageSeconds || 0) / 160) * 0.65);
  return (def.basePower + (m.level - def.baseLevel) * 16 + gearBonus) * packMult * ageMult;
}

export function getMonsterUpgradeCosts(m: MonsterUnit) {
  return {
    level: { gold: 22 + m.level * 14, materials: 0, essence: Math.max(0, Math.floor(m.level / 4)) },
    pack: { gold: 35 + m.packSize * 28, materials: 0, essence: Math.max(1, Math.ceil(m.packSize / 2)) },
    weapon: { gold: 32 + m.weaponLevel * 22, materials: 1 + Math.floor(m.weaponLevel / 2), essence: Math.max(0, m.weaponLevel - 1) },
    armor: { gold: 32 + m.armorLevel * 22, materials: 1 + Math.floor(m.armorLevel / 2), essence: Math.max(0, m.armorLevel - 1) },
  };
}

export function hasAdjacentWater(state: GameState, x: number, y: number): boolean {
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const t = state.tiles[y + dy]?.[x + dx];
    if (t && t.terrain === 'water') return true;
  }
  return false;
}

function getAdjacentWaterTile(state: GameState, x: number, y: number): { x: number; y: number } | null {
  for (const [dx, dy] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ]) {
    const t = state.tiles[y + dy]?.[x + dx];
    if (t && t.terrain === 'water' && !t.isBridge) return { x: t.x, y: t.y };
  }
  for (const [dx, dy] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ]) {
    const t = state.tiles[y + dy]?.[x + dx];
    if (t && t.terrain === 'water') return { x: t.x, y: t.y };
  }
  return null;
}

export function canPlaceMonster(
  state: GameState,
  kind: MonsterKind,
  x: number,
  y: number,
  config?: MonsterSpawnConfig
): { ok: boolean; reason?: string } {
  const def = MONSTER_DEFS[kind];
  const footprint = def.footprint || 1;
  for (let dx = 0; dx < footprint; dx++) {
    const t = state.tiles[y]?.[x + dx];
    if (!t) return { ok: false, reason: footprint === 2 ? 'Precisa de 2 células livres lado a lado.' : 'Fora do mapa.' };
    if (!t.unlocked) return { ok: false, reason: 'Expanda este setor primeiro.' };
    if (def.isAquatic) {
      if (t.terrain !== 'water') {
        return {
          ok: false,
          reason:
            footprint === 2
              ? 'Calamidade aquática precisa de 2 células de água!'
              : 'Monstros aquáticos devem ficar na água!',
        };
      }
    } else {
      if (t.terrain === 'water') {
        return {
          ok: false,
          reason:
            footprint === 2
              ? 'Calamidade precisa de 2 células de terra livre!'
              : 'Este monstro não pode ficar na água.',
        };
      }
      if (t.buildingId) {
        return {
          ok: false,
          reason:
            footprint === 2
              ? 'Uma das 2 células está ocupada por construção.'
              : 'Há uma construção neste local.',
        };
      }
    }
  }
  const cost = getMonsterSpawnCost(kind, config);
  if (!canAfford(state.resources, cost)) {
    return { ok: false, reason: `Essência insuficiente (precisa de ${cost.essence}e).` };
  }
  return { ok: true };
}

export function placeMonster(
  state: GameState,
  kind: MonsterKind,
  x: number,
  y: number,
  config?: MonsterSpawnConfig
): { ok: boolean; monster?: MonsterUnit; reason?: string } {
  const check = canPlaceMonster(state, kind, x, y, config);
  if (!check.ok) {
    sound.error();
    return check;
  }
  const def = MONSTER_DEFS[kind];
  const cost = getMonsterSpawnCost(kind, config);
  deductResources(state.resources, cost);
  const mon = createMonsterUnit(kind, x, y, false, config);
  mon.investedGold = 0;
  state.monsters.push(mon);
  spawnParticles(state, x, y, 'sparkle', 10, def.accentColor);
  addFloat(state, x, y, `-${cost.essence} Ess.`, '#c084fc', 42);
  addLog(
    state,
    'warning',
    `Ameaça no parque: ${def.name} (Nv.${mon.level}${mon.packSize > 1 ? ` ×${mon.packSize}` : ''}) surgiu! Aventureiros vão priorizar o combate.`
  );
  if (!mon.isAquatic) rallyAdventurersToMonster(state, mon, 5);
  sound.build();
  return { ok: true, monster: mon };
}

export function renameMonster(state: GameState, monsterId: string, name: string): boolean {
  const m = state.monsters.find((x) => x.id === monsterId);
  if (!m) return false;
  const trimmed = name.trim().slice(0, 36);
  if (!trimmed) return false;
  m.name = trimmed;
  return true;
}

export function getLightningEssenceCost(level: number): number {
  return 2 + Math.max(0, Math.floor((level - 1) * 0.6));
}

export function getLightningUpgradeCost(level: number): Resources {
  const lv = Math.max(1, level);
  return {
    gold: 160 + lv * 140,
    materials: 4 + lv * 2,
    essence: 3 + lv * 2,
  };
}

export function upgradeLightning(state: GameState): { ok: boolean; message: string } {
  const cur = state.lightningLevel || 1;
  const cost = getLightningUpgradeCost(cur);
  if (!canAfford(state.resources, cost)) {
    sound.error();
    return { ok: false, message: 'Recursos insuficientes para evoluir o Raio Arcano.' };
  }
  deductResources(state.resources, cost);
  if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'upgrade', `Raio Arcano Nv.${cur + 1}`);
  state.lightningLevel = cur + 1;
  sound.unlockDungeon();
  addLog(state, 'build', `Raio Arcano evoluído para ${state.lightningLevel}d6 de dano!`);
  return { ok: true, message: `Raio Arcano agora causa ${state.lightningLevel}d6 de dano!` };
}

export function getMonsterLightningDC(m: MonsterUnit): number {
  return Math.max(7, Math.min(18, 7 + Math.floor(m.level * 1.1) + (m.isCalamity ? 2 : 0)));
}

export function castLightningOnMonster(state: GameState, monsterId: string): LightningRollResult {
  const idx = state.monsters.findIndex((x) => x.id === monsterId);
  if (idx === -1) {
    return {
      ok: false,
      hit: false,
      crit: false,
      roll: 0,
      dc: 0,
      damage: 0,
      diceRolls: [],
      monsterName: '',
      killed: false,
      remainingHp: 0,
      essenceCost: 0,
      message: 'Monstro não encontrado.',
    };
  }
  const m = state.monsters[idx];
  const level = Math.max(1, state.lightningLevel || 1);
  const essenceCost = getLightningEssenceCost(level);
  if (state.resources.essence < essenceCost) {
    sound.error();
    return {
      ok: false,
      hit: false,
      crit: false,
      roll: 0,
      dc: getMonsterLightningDC(m),
      damage: 0,
      diceRolls: [],
      monsterName: m.name,
      killed: false,
      remainingHp: m.hp,
      essenceCost,
      message: `Essência insuficiente! Requer ${essenceCost} de essência.`,
    };
  }

  state.resources.essence -= essenceCost;
  const dc = getMonsterLightningDC(m);
  const roll = Math.floor(Math.random() * 20) + 1;
  const crit = roll === 20;
  const hit = crit || (roll !== 1 && roll >= dc);

  if (!state.lightningEffects) state.lightningEffects = [];
  state.lightningEffects.push({
    x: m.x,
    y: m.y,
    life: 0,
    maxLife: 0.75,
    crit,
    missed: !hit,
  });

  if (!hit) {
    addFloat(state, m.x, m.y, `ERROU! (d20: ${roll})`, '#cbd5e1', 50);
    addLog(state, 'info', `Raio Arcano errou ${m.name} (d20: ${roll} vs CD ${dc}).`);
    sound.error();
    return {
      ok: true,
      hit: false,
      crit: false,
      roll,
      dc,
      damage: 0,
      diceRolls: [],
      monsterName: m.name,
      killed: false,
      remainingHp: m.hp,
      essenceCost,
      message: `Errou! Rolou ${roll} (CD ${dc}).`,
    };
  }

  const diceRolls: number[] = [];
  let sum = 0;
  for (let i = 0; i < level; i++) {
    const r = Math.floor(Math.random() * 6) + 1;
    diceRolls.push(r);
    sum += r;
  }
  // Escala para ser impactante mesmo em monstros grandes (cada dado vale 1d6 x 12 de HP)
  const damage = Math.round(sum * 12 * (crit ? 2 : 1));
  m.hp = Math.max(0, m.hp - damage);
  spawnParticles(state, m.x, m.y, 'sparkle', crit ? 18 : 12, crit ? '#fde047' : '#7dd3fc');
  addFloat(
    state,
    m.x,
    m.y,
    crit ? `CRÍTICO! -${damage} HP` : `⚡ -${damage} HP`,
    crit ? '#fde047' : '#7dd3fc',
    54
  );
  sound.unlockDungeon();

  let killed = false;
  if (m.hp <= 0) {
    killed = true;
    const def = MONSTER_DEFS[m.kind];
    const bounty = Math.round((def.goldDrop + (m.investedGold || 0) * 0.5) * 0.6);
    state.resources.gold += bounty;
    recordGoldTx(state, bounty, 'bounty', `Espólio do Raio: ${m.name}`);
    state.totalMonstersKilled = (state.totalMonstersKilled || 0) + 1;
    state.lightningKills = (state.lightningKills || 0) + 1;
    if (m.isCalamity) unlockBadge(state, 'calamity_1');
    for (const v of state.visitors) {
      if (v.huntingMonsterId === monsterId) v.huntingMonsterId = null;
    }
    state.monsters.splice(idx, 1);
    if (m.isEvent && !state.monsters.some((x) => x.isEvent)) {
      state.activeEventLabel = null;
    }
    addLog(
      state,
      'victory',
      `⚡ Raio Arcano (${level}d6 = ${sum}${crit ? '×2' : ''}) fulminou ${m.name}! +${formatGold(bounty)} ouro.`
    );
    checkBadges(state);
    recalculateParkPrestige(state);
  } else {
    addLog(
      state,
      'info',
      `⚡ Raio Arcano acertou ${m.name} por ${damage} de dano (d20: ${roll} vs CD ${dc}). Restam ${m.hp} HP.`
    );
  }

  return {
    ok: true,
    hit: true,
    crit,
    roll,
    dc,
    damage,
    diceRolls,
    monsterName: m.name,
    killed,
    remainingHp: killed ? 0 : m.hp,
    essenceCost,
    message: killed
      ? `${m.name} foi fulminado pelo Raio Arcano!`
      : `${m.name} sofreu ${damage} de dano (${m.hp}/${m.maxHp} HP).`,
  };
}

export function removeMonster(state: GameState, monsterId: string): boolean {
  const idx = state.monsters.findIndex((x) => x.id === monsterId);
  if (idx === -1) return false;
  const m = state.monsters[idx];
  if (!m.isEvent) {
    const def = MONSTER_DEFS[m.kind];
    const baseInvested = m.investedGold !== undefined ? m.investedGold : def.cost.gold;
    const refund = Math.round(baseInvested * 0.4);
    state.resources.gold += refund;
    if (refund > 0) recordGoldTx(state, refund, 'refund', `Remoção: ${m.name}`);
  }
  for (const v of state.visitors) {
    if (v.huntingMonsterId === monsterId) v.huntingMonsterId = null;
  }
  state.monsters.splice(idx, 1);
  if (m.isEvent && !state.monsters.some((x) => x.isEvent)) {
    state.activeEventLabel = null;
  }
  sound.build();
  return true;
}

export function upgradeMonsterLevel(state: GameState, monsterId: string): { ok: boolean; message: string } {
  const m = state.monsters.find((x) => x.id === monsterId);
  if (!m) return { ok: false, message: 'Monstro não encontrado.' };
  const cost = getMonsterUpgradeCosts(m).level;
  if (!canAfford(state.resources, cost)) {
    sound.error();
    return { ok: false, message: 'Recursos insuficientes.' };
  }
  const def = MONSTER_DEFS[m.kind];
  deductResources(state.resources, cost);
  if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'upgrade', `Nível do monstro: ${m.name}`);
  m.investedGold = (m.investedGold || 0) + cost.gold;
  m.level += 1;
  m.maxHp += Math.max(32, Math.round(def.baseHp * 0.3));
  m.hp = m.maxHp;
  spawnParticles(state, m.x, m.y, 'sparkle', 8, '#f5d061');
  addFloat(state, m.x, m.y, `Nv. ${m.level}!`, '#ffd966', 40);
  sound.unlockDungeon();
  return { ok: true, message: `${m.name} evoluiu para Nv. ${m.level}!` };
}

export function upgradeMonsterPack(state: GameState, monsterId: string): { ok: boolean; message: string } {
  const m = state.monsters.find((x) => x.id === monsterId);
  if (!m) return { ok: false, message: 'Monstro não encontrado.' };
  if (m.isCalamity) return { ok: false, message: 'Calamidades são titãs solitários (não formam bando).' };
  const cost = getMonsterUpgradeCosts(m).pack;
  if (!canAfford(state.resources, cost)) {
    sound.error();
    return { ok: false, message: 'Recursos insuficientes.' };
  }
  const def = MONSTER_DEFS[m.kind];
  deductResources(state.resources, cost);
  if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'upgrade', `Bando: ${m.name}`);
  m.investedGold = (m.investedGold || 0) + cost.gold;
  m.packSize += 1;
  m.maxHp += Math.max(40, Math.round(def.baseHp * 0.25));
  m.hp = m.maxHp;
  spawnParticles(state, m.x, m.y, 'sparkle', 8, '#ff9c54');
  addFloat(state, m.x, m.y, `Bando ×${m.packSize}!`, '#ffb36b', 42);
  sound.build();
  return { ok: true, message: `Bando de ${m.name} aumentado para ${m.packSize}!` };
}

export function upgradeMonsterGear(
  state: GameState,
  monsterId: string,
  slot: 'weapon' | 'armor'
): { ok: boolean; message: string } {
  const m = state.monsters.find((x) => x.id === monsterId);
  if (!m) return { ok: false, message: 'Monstro não encontrado.' };
  const def = MONSTER_DEFS[m.kind];
  const costs = getMonsterUpgradeCosts(m);
  if (slot === 'weapon') {
    if (!canAfford(state.resources, costs.weapon)) {
      sound.error();
      return { ok: false, message: 'Recursos insuficientes.' };
    }
    deductResources(state.resources, costs.weapon);
    if (costs.weapon.gold > 0) recordGoldTx(state, -costs.weapon.gold, 'upgrade', `Arma: ${m.name}`);
    m.investedGold = (m.investedGold || 0) + costs.weapon.gold;
    m.weaponLevel += 1;
    spawnParticles(state, m.x, m.y, 'sparkle', 6, '#e68c4c');
    addFloat(state, m.x, m.y, `Arma Nv.${m.weaponLevel}`, '#ffad66', 40);
    sound.build();
    return { ok: true, message: `Arma de ${m.name} aprimorada para Nv. ${m.weaponLevel}!` };
  } else {
    if (!canAfford(state.resources, costs.armor)) {
      sound.error();
      return { ok: false, message: 'Recursos insuficientes.' };
    }
    deductResources(state.resources, costs.armor);
    if (costs.armor.gold > 0) recordGoldTx(state, -costs.armor.gold, 'upgrade', `Armadura: ${m.name}`);
    m.investedGold = (m.investedGold || 0) + costs.armor.gold;
    m.armorLevel += 1;
    m.maxHp += Math.max(35, Math.round(def.baseHp * 0.28));
    m.hp = m.maxHp;
    spawnParticles(state, m.x, m.y, 'sparkle', 6, '#90c7ff');
    addFloat(state, m.x, m.y, `Armadura Nv.${m.armorLevel}`, '#a3d1ff', 40);
    sound.build();
    return { ok: true, message: `Armadura de ${m.name} aprimorada para Nv. ${m.armorLevel}!` };
  }
}

function getAliveAverageHeroLevel(state: GameState): number {
  const alive = state.visitors.filter((v) => v.alive);
  if (alive.length === 0) return 1;
  return alive.reduce((sum, v) => sum + v.level, 0) / alive.length;
}

export function ensureEventQueue(state: GameState): MonsterKind[] {
  if (!Array.isArray(state.eventQueue)) {
    state.eventQueue = [];
  }
  const avgHeroLevel = getAliveAverageHeroLevel(state);
  const eligible = EVENT_MONSTER_POOL.filter(
    (e) => state.parkPrestige >= e.minPrestige && avgHeroLevel >= e.minAvgLevel
  ).map((e) => e.kind);
  const pool: MonsterKind[] = eligible.length > 0 ? eligible : ['slime', 'lobo'];
  while (state.eventQueue.length < 5) {
    state.eventQueue.push(pick(pool));
  }
  return state.eventQueue;
}

export function getEventMonsterQueue(state: GameState) {
  const avgHeroLevel = getAliveAverageHeroLevel(state);
  return {
    queue: Array.isArray(state.eventQueue) ? state.eventQueue.slice(0, 8) : [],
    nextTimer: Math.max(0, state.nextEventTimer),
    paused: !!state.eventQueuePaused,
    hasActiveEvent: state.monsters.some((m) => m.isEvent),
    waveCount: state.eventWaveCount || 0,
    avgHeroLevel,
    pool: EVENT_MONSTER_POOL.map((e) => ({
      ...e,
      unlocked: state.parkPrestige >= e.minPrestige && avgHeroLevel >= e.minAvgLevel,
    })),
  };
}

export function toggleEventQueuePause(state: GameState): boolean {
  state.eventQueuePaused = !state.eventQueuePaused;
  return state.eventQueuePaused;
}

export function moveEventQueueItem(state: GameState, index: number, delta: -1 | 1): boolean {
  const q = ensureEventQueue(state);
  const target = index + delta;
  if (index < 0 || index >= q.length || target < 0 || target >= q.length) return false;
  const tmp = q[index];
  q[index] = q[target];
  q[target] = tmp;
  return true;
}

export function removeEventQueueItem(state: GameState, index: number): boolean {
  const q = ensureEventQueue(state);
  if (index < 0 || index >= q.length) return false;
  q.splice(index, 1);
  ensureEventQueue(state);
  return true;
}

export function addEventQueueItem(state: GameState, kind: MonsterKind): boolean {
  if (!MONSTER_DEFS[kind]) return false;
  const q = ensureEventQueue(state);
  q.unshift(kind);
  if (q.length > 10) q.length = 10;
  return true;
}

export function triggerMonsterEvent(state: GameState): boolean {
  const candidates: Tile[] = [];
  for (let y = 1; y < GRID_SIZE - 1; y++) {
    for (let x = 1; x < GRID_SIZE - 1; x++) {
      const t = state.tiles[y][x];
      if (!t.unlocked || t.terrain === 'water' || t.buildingId) continue;
      // Prefer near outer perimeter of unlocked territory
      const nearEdge =
        !state.tiles[y - 1]?.[x]?.unlocked ||
        !state.tiles[y + 1]?.[x]?.unlocked ||
        !state.tiles[y]?.[x - 1]?.unlocked ||
        !state.tiles[y]?.[x + 1]?.unlocked;
      if (nearEdge || Math.random() < 0.15) candidates.push(t);
    }
  }
  if (candidates.length === 0) return false;

  const queue = ensureEventQueue(state);
  const chosenKind: MonsterKind = queue.shift() || 'slime';
  ensureEventQueue(state);
  const chosenDef = MONSTER_DEFS[chosenKind];
  const isWide = (chosenDef.footprint || 1) === 2;
  const validCandidates = isWide
    ? candidates.filter((t) => {
        const right = state.tiles[t.y]?.[t.x + 1];
        return right && right.unlocked && right.terrain !== 'water' && !right.buildingId;
      })
    : candidates;
  const spawnPool = validCandidates.length > 0 ? validCandidates : candidates;

  const isHardcore = state.difficulty === 'hardcore';
  const avgHeroLevel = getAliveAverageHeroLevel(state);
  const nextWave = (state.eventWaveCount || 0) + 1;
  state.eventWaveCount = nextWave;
  const isBossWave = nextWave % 4 === 0 && avgHeroLevel >= 2;
  // Limita invasores conforme prestígio e nível médio dos bandos (sem picos injustos no começo!)
  const maxByProgress = Math.max(
    1,
    Math.floor((avgHeroLevel - 1) * 0.5 + state.parkPrestige / 160)
  );
  const count =
    isBossWave || chosenDef.isCalamity || chosenKind === 'dragao' || chosenKind === 'golem' || chosenKind === 'verme_deserto'
      ? 1
      : isHardcore && state.day >= 3
      ? 2
      : state.parkPrestige > 240 && avgHeroLevel >= 5
      ? 2
      : 1;
  const spawned: MonsterUnit[] = [];

  for (let i = 0; i < count; i++) {
    const spot = pick(spawnPool);
    const mon = createMonsterUnit(chosenKind, spot.x, spot.y, true);
    const bossBump = isBossWave ? 1 : 0;
    const cappedLevel = Math.max(
      1,
      isBossWave
        ? Math.round(avgHeroLevel + (isHardcore ? 2 : 1))
        : Math.min(
            Math.max(1, Math.round(avgHeroLevel + (isHardcore ? 2 : 0))),
            chosenDef.baseLevel + Math.floor(state.parkPrestige / 140)
          )
    );
    mon.level = cappedLevel;
    if (isBossWave && !chosenDef.isCalamity) {
      mon.name = `Chefe ${chosenDef.name}`;
    }
    mon.packSize =
      isBossWave || chosenDef.isCalamity || chosenKind === 'dragao' || chosenKind === 'golem' || chosenKind === 'verme_deserto'
        ? 1
        : Math.min(isHardcore ? 3 : 2, maxByProgress);
    mon.weaponLevel = chosenDef.isCalamity ? 2 : Math.min(3, Math.max(1, Math.floor(avgHeroLevel / 4) + 1 + bossBump));
    mon.armorLevel = chosenDef.isCalamity ? 2 : Math.min(3, Math.max(1, Math.floor(avgHeroLevel / 4) + 1 + bossBump));
    const bossHpMult = isBossWave && !chosenDef.isCalamity ? 1.45 : 1;
    mon.maxHp = Math.round(
      chosenDef.baseHp *
        bossHpMult *
        (0.75 + cappedLevel * 0.16) *
        (1 + (mon.armorLevel - 1) * 0.18) *
        (isHardcore ? 1.15 : state.difficulty === 'bebezinho' ? 0.55 : 0.85)
    );
    mon.hp = mon.maxHp;
    state.monsters.push(mon);
    spawned.push(mon);
    spawnParticles(state, spot.x, spot.y, 'blood', chosenDef.isCalamity || isBossWave ? 16 : 10, chosenDef.isCalamity ? '#d46bff' : isBossWave ? '#ffb347' : '#ff5c45');
    addFloat(
      state,
      isWide ? spot.x + 0.5 : spot.x,
      spot.y,
      chosenDef.isCalamity ? 'CALAMIDADE!' : isBossWave ? `CHEFE Nv.${cappedLevel}!` : 'INVASÃO!',
      chosenDef.isCalamity ? '#f2a6ff' : isBossWave ? '#ffd166' : '#ff6b54',
      chosenDef.isCalamity || isBossWave ? 68 : 52
    );
  }

  const label = chosenDef.isCalamity
    ? `CALAMIDADE: ${chosenDef.name} (Nv.${spawned[0].level})!`
    : isBossWave
    ? `CHEFE DE INVASÃO: ${spawned[0].name} (Nv.${spawned[0].level})!`
    : `Ataque de ${chosenDef.name} (Nv.${spawned[0].level})!`;
  state.activeEventLabel = label;
  state.nextEventTimer = Math.max(18, Math.round(randRange(95, 135) * DIFFICULTIES[state.difficulty].eventIntervalMult));
  addLog(
    state,
    'warning',
    `ONDA ${nextWave}: ${label} (Nível médio do parque: ${avgHeroLevel.toFixed(1)}) ${
      chosenDef.isCalamity || isBossWave
        ? 'Heróis disponíveis foram convocados para o confronto!'
        : 'Aventureiros próximos estão se reunindo para defender o parque!'
    }`
  );
  sound.unlockDungeon();

  // Rally nearby alive land adventurers to surround the threat together!
  rallyAdventurersToMonster(state, spawned[0], chosenDef.isCalamity ? 12 : isBossWave ? 9 : 6);
  return true;
}

function rallyAdventurersToMonster(state: GameState, mon: MonsterUnit, maxCount: number): number {
  if (mon.isAquatic || mon.respawnTimer > 0) return 0;
  const candidates = state.visitors
    .filter((v) => {
      if (
        !v.alive ||
        v.inBoat ||
        v.state === 'IN_BUILDING' ||
        v.state === 'ON_QUEST' ||
        v.state === 'LEAVING' ||
        v.hp < v.maxHp * 0.38 ||
        v.huntingMonsterId === mon.id
      ) {
        return false;
      }
      const d = Math.hypot(v.x - mon.x, v.y - mon.y);
      return getMonsterInterest(v, mon, d).canApproach;
    })
    .sort((a, b) => {
      const ia = getMonsterInterest(a, mon, Math.hypot(a.x - mon.x, a.y - mon.y)).score;
      const ib = getMonsterInterest(b, mon, Math.hypot(b.x - mon.x, b.y - mon.y)).score;
      return ib - ia;
    });

  let rallied = 0;
  for (const v of candidates) {
    if (rallied >= maxCount) break;
    const d = Math.hypot(v.x - mon.x, v.y - mon.y);
    const standOff = getStandOffTile(state, mon, rallied + Math.abs(v.name.charCodeAt(0)));
    const path = findPath(state, v.x, v.y, standOff.x, standOff.y, true);
    if (path.length === 0 && d > 1.9) continue;
    v.huntingMonsterId = mon.id;
    v.targetBuildingId = null;
    v.raidGroupIds = [];
    v.path = path;
    v.state = 'WANDERING';
    v.activityLabel = `Combatendo ${mon.name}!`;
    v.thoughtIcon = 'sword';
    v.thoughtIconTimer = 6;
    rallied += 1;
  }
  return rallied;
}

function killVisitorByMonster(state: GameState, r: Visitor, m: MonsterUnit) {
  const cause = m.name;
  // Hero loses 100% of their gold to the monster!
  const lootedGold = Math.max(0, Math.round(r.gold || 0));
  r.gold = 0;

  let spentOnUpgrade = 0;
  if (lootedGold > 0) {
    const upgradeBudget = Math.floor(lootedGold * 0.5);
    let remainingBudget = upgradeBudget;
    const def = MONSTER_DEFS[m.kind];
    let upgradesBought = 0;
    // Monster spends up to 50% of looted gold to evolve / buy gear!
    for (let safety = 0; safety < 6; safety++) {
      const costs = getMonsterUpgradeCosts(m);
      const candidates: Array<{ kind: 'level' | 'weapon' | 'armor' | 'pack'; cost: number }> = [
        { kind: 'weapon', cost: costs.weapon.gold },
        { kind: 'armor', cost: costs.armor.gold },
        { kind: 'level', cost: costs.level.gold },
      ];
      if (!m.isCalamity) candidates.push({ kind: 'pack', cost: costs.pack.gold });
      const affordable = candidates.filter((c) => c.cost <= remainingBudget).sort((a, b) => a.cost - b.cost);
      if (affordable.length === 0) break;
      const pickUp = affordable[Math.floor(Math.random() * affordable.length)];
      remainingBudget -= pickUp.cost;
      spentOnUpgrade += pickUp.cost;
      upgradesBought += 1;
      if (pickUp.kind === 'level') {
        m.level += 1;
        m.maxHp += Math.max(32, Math.round(def.baseHp * 0.3));
        m.hp = m.maxHp;
      } else if (pickUp.kind === 'weapon') {
        m.weaponLevel += 1;
      } else if (pickUp.kind === 'armor') {
        m.armorLevel += 1;
        m.maxHp += Math.max(18, Math.round(def.baseHp * 0.14));
        m.hp = m.maxHp;
      } else if (pickUp.kind === 'pack') {
        m.packSize += 1;
        m.maxHp += Math.max(24, Math.round(def.baseHp * 0.25));
        m.hp = m.maxHp;
      }
    }
    const keptAsLoot = lootedGold - spentOnUpgrade; // Always >= 50% of lootedGold!
    m.investedGold = (m.investedGold || 0) + keptAsLoot;
    m.lootedHeroGold = (m.lootedHeroGold || 0) + lootedGold;
    if (upgradesBought > 0) {
      m.evolvedFromLoot = (m.evolvedFromLoot || 0) + upgradesBought;
      addFloat(state, m.x, m.y - 0.3, `Evoluiu com ${spentOnUpgrade}o!`, '#ff9466', 54);
    }
    addFloat(state, m.x, m.y, `Saqueou ${lootedGold}o!`, '#ffd966', 44);
  }

  r.alive = false;
  r.hp = 0;
  r.inBoat = false;
  r.huntingMonsterId = null;
  r.state = 'DEAD';
  r.diedAtDay = state.day;
  r.deathCause = cause;
  r.targetBuildingId = null;
  r.path = [];
  r.x = state.graveyardPos.x + randRange(-0.4, 0.4);
  r.y = state.graveyardPos.y + randRange(-0.4, 0.4);
  r.activityLabel = `Caído para ${cause}`;
  r.thoughtIcon = 'dead';
  r.thoughtIconTimer = 999;
  m.kills += 1;
  state.totalDeaths += 1;
  addThought(
    r,
    lootedGold > 0
      ? `Caí para ${cause} e perdi todos os meus ${lootedGold}o... precisarei recomeçar do zero.`
      : `Fui derrotado por ${cause}... aguardo ressurreição.`,
    state.day
  );
  addLog(
    state,
    'death',
    lootedGold > 0
      ? `${r.name} caiu diante de ${cause} e perdeu ${lootedGold}o (${spentOnUpgrade}o usado p/ evoluir, ${lootedGold - spentOnUpgrade}o ficou no espólio)!`
      : `${r.name} caiu diante de ${cause}!`,
    r.id,
    'visitor'
  );
  sound.death();
}

function pushHeroOutsideMonster(state: GameState, r: Visitor, m: MonsterUnit, idx: number) {
  if (!r.alive || r.inBoat) return;
  const dx = r.x - m.x;
  const dy = r.y - m.y;
  const dist = Math.hypot(dx, dy);
  const desired = 1.05 + (idx % 2) * 0.25;
  if (dist < desired) {
    const angle = dist > 0.05 ? Math.atan2(dy, dx) : (idx * Math.PI * 2) / 5;
    const px = m.x + Math.cos(angle) * desired;
    const py = m.y + Math.sin(angle) * desired;
    if (isWalkableLand(state, px, py)) {
      r.x = px;
      r.y = py;
    } else {
      const standOff = getStandOffTile(state, m, idx);
      r.x = standOff.x;
      r.y = standOff.y;
    }
    r.path = [];
  }
}

function resolveMonsterSkirmish(state: GameState, m: MonsterUnit, fighters: Visitor[]) {
  const aliveFighters = fighters.filter((f) => f.alive);
  if (aliveFighters.length === 0) return;

  const def = MONSTER_DEFS[m.kind];
  const diff = DIFFICULTIES[state.difficulty];
  const heroPower =
    aliveFighters.reduce((s, r) => s + getVisitorPower(r), 0) *
    (aliveFighters.length >= 2 ? 1 + Math.min(0.4, (aliveFighters.length - 1) * 0.14) : 1);
  const hpRatio = Math.max(0.25, m.hp / Math.max(1, m.maxHp));
  const monPower = getMonsterPower(m) * (0.45 + 0.55 * hpRatio) * (1.1 + diff.lethalityMult * 0.28);
  const groupBonus = aliveFighters.length >= 2 ? Math.min(4, aliveFighters.length - 1) : 0;
  const dc = Math.max(7, Math.min(23, Math.round(10 + (monPower / Math.max(16, heroPower) - 0.85) * 6)));
  let rollWins = 0;
  for (const r of aliveFighters) {
    const primaryAttr: AttributeKey =
      r.advClass === 'Mago' || r.advClass === 'Bruxo'
        ? 'inteligencia'
        : r.advClass === 'Atirador' || r.advClass === 'Ladrão'
        ? 'destreza'
        : r.advClass === 'Sacerdote'
        ? 'sabedoria'
        : 'forca';
    const roll = recordDiceRoll(state, r, `Combate vs ${m.name}`, primaryAttr, dc, groupBonus, aliveFighters.length >= 2);
    if (roll.success) rollWins += 1;
  }
  const won = rollWins >= Math.ceil(aliveFighters.length / 2);

  aliveFighters.forEach((r, idx) => pushHeroOutsideMonster(state, r, m, idx));

  if (won) {
    m.defeats += 1;
    state.totalMonstersKilled = (state.totalMonstersKilled || 0) + 1;
    if (m.isCalamity) unlockBadge(state, 'calamity_1');
    checkBadges(state);
    const essence = def.essenceDrop * Math.max(1, Math.min(3, Math.ceil(m.packSize / 1.5)));
    state.resources.essence += essence;
    addFloat(state, m.x, m.y, `+${essence} Ess.`, '#9bf07f', 44);
    spawnParticles(state, m.x, m.y, 'sparkle', 10, def.accentColor);
    sound.victory();

    const survivors: Visitor[] = [];
    for (const r of aliveFighters) {
      const dmg = Math.round(
        randRange(18, 36) * (0.75 + monPower / Math.max(16, heroPower)) * (0.85 + diff.lethalityMult * 0.35)
      );
      r.hp = r.hp - Math.min(Math.round(r.maxHp * 0.8), dmg);
      if (r.hp <= 0) {
        if (r.potions > 0 && Math.random() < 0.45) {
          r.potions -= 1;
          r.hp = Math.max(5, Math.round(r.maxHp * 0.22));
        } else {
          killVisitorByMonster(state, r, m);
          continue;
        }
      }
      survivors.push(r);
    }

    const investedBounty = Math.max(0, Math.round(m.investedGold || 0));
    const baseShare = survivors.length > 0 ? Math.floor(investedBounty / survivors.length) : 0;
    let remainder = survivors.length > 0 ? investedBounty % survivors.length : 0;

    for (const r of survivors) {
      const loot = Math.round(def.goldDrop * m.packSize * (0.8 + Math.random() * 0.4));
      const bountyShare = baseShare + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      const totalGain = loot + bountyShare;
      grantVisitorGold(state, r, totalGain, m.name);
      const monBaseLv = MONSTER_DEFS[m.kind]?.baseLevel || 1;
      const monLvScale = 1 + Math.max(0, m.level - monBaseLv) * 0.14;
      r.xp += Math.round(def.xpReward * (m.isEvent ? 1.5 : 1.2) * monLvScale);
      const renownGain = m.isCalamity ? 12 : m.isEvent ? 4 : Math.max(1, Math.floor(m.level / 3));
      r.renown = (r.renown || 0) + renownGain;
      r.prestige += m.isCalamity ? 30 : m.isEvent ? 14 : 5;
      r.monstersDefeated = (r.monstersDefeated || 0) + 1;
      if (r.clanId) {
        const clan = getClanById(state, r.clanId);
        if (clan) {
          clan.monstersKilled += 1;
          recalculateClanPrestige(state);
        }
      }
      if (m.isCalamity) {
        grantEarnedTitle(state, r, 'Matador de Calamidades', 6);
      } else if (m.isEvent) {
        grantEarnedTitle(state, r, 'Defensor da Cidadela', 3);
      } else if (r.monstersDefeated >= 5) {
        grantEarnedTitle(state, r, 'Caçador de Feras', 2);
      }
      r.mood = clamp(r.mood + 10, 0, 100);
      r.huntingMonsterId = null;
      r.thoughtIcon = 'victory';
      r.thoughtIconTimer = 3.5;
      addThought(
        r,
        bountyShare > 0
          ? `Derrotei ${m.name}! (+${loot}o espólio + ${bountyShare}o recompensa, +${renownGain} renome)`
          : `Derrotei ${m.name}! (+${loot}o, +${renownGain} renome)`,
        state.day
      );
      levelUpIfReady(state, r);
      returnVisitorToNearestPath(state, r, 'Voltando ao caminho');
    }

    if (investedBounty > 0 && survivors.length > 0) {
      addFloat(state, m.x, m.y - 0.35, `+${investedBounty}o p/ ${survivors.length} vivo(s)`, '#ffd966', 56);
    }

    // Clear target references for any hero still heading to this monster and send them back to the road
    for (const v of state.visitors) {
      if (v.huntingMonsterId === m.id) {
        v.huntingMonsterId = null;
        if (v.alive) returnVisitorToNearestPath(state, v, 'Voltando ao caminho');
      }
    }

    // Permanently remove monster & always record the event in the park chronicle
    const ageStr = `${Math.max(1, Math.floor(m.ageSeconds || 0))}s`;
    const killNote = m.kills > 0 ? ` · abateu ${m.kills} herói(s)` : '';
    const stolenGold = m.stolenGold || 0;
    const stolenMat = m.stolenMaterials || 0;
    const stolenEss = m.stolenEssence || 0;
    const stealNote =
      stolenGold > 0 || stolenMat > 0 || stolenEss > 0
        ? ` · roubou ${stolenGold}o/${stolenMat}m/${stolenEss}e`
        : '';
    const bountyNote =
      investedBounty > 0
        ? survivors.length > 0
          ? ` · ${investedBounty}o investido distribuído entre ${survivors.length} sobrevivente(s)`
          : ` · ${investedBounty}o investido não reclamado (sem sobreviventes)`
        : '';
    addLog(
      state,
      'victory',
      `${m.isEvent ? 'Evento contido: ' : 'Monstro derrotado: '}${aliveFighters.length} herói(s) eliminaram ${m.name} em ${ageStr}${killNote}${stealNote}${bountyNote}. (+${essence} Essência)`
    );
    state.monsters = state.monsters.filter((x) => x.id !== m.id);
    if (m.isEvent && !state.monsters.some((x) => x.isEvent)) {
      state.activeEventLabel = null;
      state.parkPrestige += 12;
      addLog(state, 'victory', 'Evento de monstros encerrado! O parque ganhou +12 de prestígio.');
    }
  } else {
    addFloat(state, m.x, m.y, `Monstro venceu!`, '#f0715b', 44);
    spawnParticles(state, m.x, m.y, 'blood', 10, '#c94035');
    for (const r of aliveFighters) {
      r.huntingMonsterId = null;
      const lethal = (m.isEvent ? 0.62 : 0.48) * diff.lethalityMult * (r.potions > 0 ? 0.72 : 1);
      if (r.potions > 0 && Math.random() < 0.75) r.potions -= 1;
      if (Math.random() < clamp(lethal, 0.14, 0.85)) {
        killVisitorByMonster(state, r, m);
      } else {
        r.hp = Math.max(4, Math.round(r.maxHp * 0.18));
        r.mood = clamp(r.mood - 18, 5, 100);
        r.activityLabel = `Recuando de ${m.name}`;
        addThought(r, `Tive que recuar diante de ${m.name}!`, state.day);
        returnVisitorToNearestPath(state, r, 'Recuando ao caminho');
      }
    }
  }
}

function getOpenBuildings(state: GameState, predicate: (def: BuildingDef, b: BuildingInstance) => boolean): BuildingInstance[] {
  return state.buildings.filter((b) => {
    const def = BUILDINGS[b.defId];
    if (!def || !b.isOpen || def.isSpecial) return false;
    const t = state.tiles[b.y]?.[b.x];
    if (!t?.unlocked) return false;
    // Must touch at least one cobblestone path or bridge cell on any orthogonal side!
    if (!hasAdjacentPath(state, b.x, b.y)) return false;
    return predicate(def, b);
  });
}

/** Finds the dominant clan owning a nearby territory anchor (clan hall or conquered dungeon) around (x, y). */
function getDominantClanNear(
  state: GameState,
  x: number,
  y: number,
  maxRadius = 14
): { clanId: string; dist: number } | null {
  if (!state.clans || state.clans.length === 0) return null;
  let bestClanId: string | null = null;
  let bestDist = maxRadius;
  for (const b of state.buildings) {
    if (!b.clanId || !getClanById(state, b.clanId)) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d <= bestDist) {
      bestDist = d;
      bestClanId = b.clanId;
    }
  }
  return bestClanId ? { clanId: bestClanId, dist: bestDist } : null;
}

function chooseDungeonForVisitor(state: GameState, v: Visitor): BuildingInstance | null {
  const dungeons = getOpenBuildings(state, (def) => def.category === 'dungeon');
  if (dungeons.length === 0) return null;
  const localTerritory =
    v.clanId && state.clans && state.clans.length > 0
      ? getDominantClanNear(state, v.x, v.y, 14)
      : null;
  const inRivalArea = !!localTerritory && localTerritory.clanId !== v.clanId;
  const wantsLevelUp = v.level < 20;
  const xpProgress = clamp(v.xp / Math.max(1, v.xpToNext), 0, 1);
  const moneyNeed = v.gold < 120 ? 1.5 : v.gold < 260 ? 1.0 : 0.45;

  const scored = dungeons
    .map((b) => {
      const def = BUILDINGS[b.defId];
      const dStats = getDungeonEffectiveStats(b, state.day);
      const effectiveMinL = dStats.recommendedMinLevel;
      const effectiveMaxL = Math.max(
        effectiveMinL + 2,
        (def.recommendedMaxLevel || 4) +
          Math.floor((b.extraFloors || 0) * 0.5) +
          Math.floor((b.bossLevelBonus || 0) * 0.5) +
          (dStats.isConvertedRuins ? Math.min(1, Math.floor(dStats.ruinDayBonus / 2)) : 0)
      );

      // Hard rule: never pick a dungeon whose level is too high for the adventurer!
      if (v.level < effectiveMinL) return null;
      // Classless beginners only dare the simplest level-1 dungeons
      if (v.advClass === 'Sem Classe' && effectiveMinL > 1) return null;
      if (b.fee > v.gold) return null;

      let score = 48;
      if (v.level >= effectiveMinL && v.level <= effectiveMaxL) {
        // Sweet spot for leveling up! Prefer appropriate dungeons with better XP reward.
        score += 70 + (wantsLevelUp ? Math.round(10 + xpProgress * 12) : 0);
        score += Math.min(28, dStats.xpReward / 18);
      } else {
        // Too easy for hero's level: low progression value compared to an appropriate dungeon
        score -= (v.level - effectiveMaxL) * 14;
      }
      if (def.recommendedTier?.includes(v.tier)) score += 20;
      score += (def.floors || 1) * 3;

      // Increasing treasure (and dropped victim gold hoard) strongly attracts gold-seeking adventurers!
      const treasureAttraction =
        dStats.treasureLevel * 14 +
        Math.min(28, (b.hoardGold || 0) / 18) +
        Math.max(0, dStats.rewardMax - (def.rewardGoldMax || 80)) * 0.12;
      score += treasureAttraction * moneyNeed;

      // Subtle proximity influence: nearby dungeons are mildly favored over distant ones
      const dist = Math.hypot(b.x - v.x, b.y - v.y);
      score += clamp(12 - dist * 0.75, -9, 12);

      // Clan conquest urge: unclaimed dungeons strongly draw heroes to finish & raise their clan flag!
      // Rival dungeons also strongly draw raiders, especially inside rival territory.
      if (v.clanId && state.clans && state.clans.length > 0) {
        if (!b.clanId) {
          score += 52;
        } else if (b.clanId !== v.clanId) {
          score += 44;
          if (inRivalArea) {
            score += localTerritory && b.clanId === localTerritory.clanId ? 16 : 8;
          }
        } else {
          score -= 18;
        }
      }
      return { b, score: score + Math.random() * 14 };
    })
    .filter((entry): entry is { b: BuildingInstance; score: number } => !!entry);

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  return scored[0].score > 0 ? scored[0].b : null;
}

function sendVisitorToBuilding(state: GameState, v: Visitor, b: BuildingInstance, label: string, waitForParty = false) {
  const pathTiles = getAdjacentPathTiles(state, b.x, b.y);
  if (pathTiles.length === 0) {
    v.targetBuildingId = null;
    v.state = 'WANDERING';
    v.activityLabel = 'Construção sem caminho';
    v.activityTimer = 1.5;
    return;
  }

  // If currently standing on grass/off-path, return to nearest path tile first!
  const curTile = state.tiles[clamp(Math.round(v.y), 0, GRID_SIZE - 1)]?.[clamp(Math.round(v.x), 0, GRID_SIZE - 1)];
  if (!isPathTile(curTile)) {
    returnVisitorToNearestPath(state, v, 'Voltando ao caminho');
    v.activityTimer = 0.6;
    return;
  }

  // Pick the shortest path along cobblestone/bridges to ANY adjacent path cell of this building!
  let bestAdj = pathTiles[0];
  let bestPath: Array<{ x: number; y: number }> | null = null;
  for (const adj of pathTiles) {
    if (Math.round(v.x) === adj.x && Math.round(v.y) === adj.y) {
      bestAdj = adj;
      bestPath = [];
      break;
    }
    const candidate = findPath(state, v.x, v.y, adj.x, adj.y, false);
    if (candidate.length > 0 && (!bestPath || candidate.length < bestPath.length)) {
      bestAdj = adj;
      bestPath = candidate;
    }
  }

  if (bestPath === null) {
    v.targetBuildingId = null;
    v.state = 'WANDERING';
    v.activityLabel = 'Sem caminho conectado';
    v.activityTimer = 1.5;
    return;
  }

  v.targetBuildingId = b.id;
  v.targetX = bestAdj.x;
  v.targetY = bestAdj.y;
  v.path = bestPath;
  v.state = waitForParty ? 'WAITING_PARTY' : 'WALKING_TO_BUILDING';
  v.activityLabel = label;
  v.waitTimer = 0;
}

function sendVisitorOnQuest(state: GameState, v: Visitor) {
  v.targetBuildingId = null;
  v.state = 'LEAVING';
  v.wantsToLeave = false;
  v.activityLabel = 'Partindo em missão externa';
  v.thoughtIcon = 'quest';
  v.thoughtIconTimer = 4;
  v.path = findPath(state, v.x, v.y, state.gatePos.x, state.gatePos.y);
  v.questTimer = 0;
  addThought(v, 'Saí para uma missão nas terras distantes para juntar ouro.', state.day);
}

function chooseNextAction(state: GameState, v: Visitor) {
  if (!v.alive) return;
  const party = v.partyId ? state.parties.find((p) => p.id === v.partyId) : null;
  const feeTol = DIFFICULTIES[state.difficulty].feeToleranceMult;

  // Leave permanently on low mood, severe hunger, or park mismanagement crisis!
  const severeCrisis = (state.bankruptDays || 0) > 0 && state.parkRating < 38;
  if (
    (v.parkTime > 120 && v.mood < 28) ||
    (v.parkTime > 90 && v.hunger > 88) ||
    (severeCrisis && v.parkTime > 65 && Math.random() < 0.28)
  ) {
    v.wantsToLeave = true;
    v.state = 'LEAVING';
    v.activityLabel =
      v.hunger > 85
        ? 'Indo embora por fome'
        : severeCrisis
        ? 'Indo embora pela crise do parque'
        : 'Deixando o parque insatisfeito';
    addThought(
      v,
      severeCrisis
        ? 'Este parque está falido e mal gerido. Vou partir!'
        : v.hunger > 85
        ? 'Estou passando fome aqui. Vou procurar outro lugar.'
        : 'Estou muito desanimado com a cidadela. Estou partindo.',
      state.day
    );
    v.path = findPath(state, v.x, v.y, state.gatePos.x, state.gatePos.y);
    return;
  }

  // 0a. Clan enlistment & switching (heroes actively desire to join a clan and feel frustrated if they can't!)
  if (state.clans && state.clans.length > 0 && v.parkTime > 6) {
    if (!v.clanId && Math.random() < 0.52) {
      const hall = chooseBestClanHallForVisitor(state, v);
      if (hall) {
        const clan = getClanById(state, hall.clanId);
        v.desireLabel = `Alistar-se no clã ${clan?.name || ''}`;
        sendVisitorToBuilding(state, v, hall, `Alistando-se em ${clan?.name || 'clã'}`);
        v.thoughtIcon = 'camp';
        v.thoughtIconTimer = 3.5;
        return;
      } else {
        const anyOpenHall = state.buildings.some((b) => b.defId === 'sede_cla' && !!b.clanId && b.isOpen);
        v.mood = clamp(v.mood - (anyOpenHall ? 2.5 : 3.5), 5, 100);
        v.desireLabel = anyOpenHall
          ? 'Frustrado: taxa de clã alta demais'
          : 'Frustrado: sem Sede de Clã aberta';
        if (Math.random() < 0.3) {
          addThought(
            v,
            anyOpenHall
              ? 'Quero muito entrar em um clã, mas a taxa de alistamento está cara demais!'
              : 'Quero fazer parte de um clã, mas não há nenhuma Sede de Clã aberta!',
            state.day
          );
        }
      }
    } else if (v.clanId && v.clanWantsSwitch && (v.clanSwitchCooldown || 0) <= state.day && Math.random() < 0.46) {
      const newHall = chooseBestClanHallForVisitor(state, v, v.clanId);
      if (newHall) {
        const targetClan = getClanById(state, newHall.clanId);
        addThought(v, `Meu clã atual não me representa mais. Vou tentar entrar em ${targetClan?.name || 'outro clã'}!`, state.day);
        v.desireLabel = `Trocar para ${targetClan?.name || 'outro clã'}`;
        sendVisitorToBuilding(state, v, newHall, `Trocando para ${targetClan?.name || 'novo clã'}`);
        v.thoughtIcon = 'camp';
        v.thoughtIconTimer = 3.5;
        return;
      }
    } else if (v.clanId && Math.random() < 0.08) {
      const specialClanBld = getOpenBuildings(
        state,
        (def, b) =>
          !!def.isClanBuilding &&
          def.id !== 'sede_cla' &&
          b.clanId === v.clanId
      );
      if (specialClanBld.length > 0) {
        const chosen = pick(specialClanBld);
        sendVisitorToBuilding(state, v, chosen, `Visitando ${BUILDINGS[chosen.defId].shortName}`);
        return;
      }
    }
  }

  // 0. Fight active land monsters ONLY when level-appropriate (interest increases with v.level >= m.level)
  if (!v.inBoat && v.hp >= v.maxHp * 0.42) {
    const interestedMonsters = state.monsters
      .filter((m) => !m.isAquatic && m.respawnTimer <= 0)
      .map((m) => {
        const d = Math.hypot(m.x - v.x, m.y - v.y);
        const interest = getMonsterInterest(v, m, d);
        return { m, d, interest };
      })
      .filter((entry) => entry.interest.canApproach && entry.interest.interested)
      .sort((a, b) => b.interest.score - a.interest.score);

    for (const { m: mon, d, interest } of interestedMonsters) {
      // Classless beginners prefer training/working over detouring to fight unless right beside a weaker foe
      if (v.advClass === 'Sem Classe' && v.level <= mon.level && d > 2.5) continue;
      const pursueChance = clamp(interest.score / 100, 0.3, 0.96);
      if (Math.random() > pursueChance) continue;
      const standOff = getStandOffTile(state, mon, Math.abs(v.name.charCodeAt(0) + v.level));
      const path = findPath(state, v.x, v.y, standOff.x, standOff.y, true);
      if (path.length > 0 || d <= 1.95) {
        v.huntingMonsterId = mon.id;
        v.targetBuildingId = null;
        v.raidGroupIds = [];
        v.path = path;
        v.state = 'WANDERING';
        v.desireLabel = `Enfrentar ${mon.name} (Nv.${mon.level})`;
        v.activityLabel = `Combatendo ${mon.name}!`;
        v.thoughtIcon = 'sword';
        v.thoughtIconTimer = 5;
        return;
      }
    }
  }

  // 0b. Use cooked meal from inventory if hungry!
  if (v.hunger > 55 && (v.cookedMeals || 0) > 0) {
    v.cookedMeals -= 1;
    v.hunger = clamp(v.hunger - 58, 0, 100);
    v.energy = clamp(v.energy + 18, 0, 100);
    v.mood = clamp(v.mood + 10, 0, 100);
    v.desireLabel = 'Comendo refeição assada';
    addThought(v, 'Comi minha refeição assada e recuperei as forças!', state.day);
    return;
  }

  // 0c. Raw meat in bag? Roast it at a fogueira!
  if ((v.rawMeat || 0) > 0 && v.hunger > 35) {
    const fires = getOpenBuildings(state, (def) => def.id === 'fogueira');
    if (fires.length > 0) {
      sendVisitorToBuilding(state, v, pick(fires), 'Assando caça na fogueira');
      v.desireLabel = 'Assar carne na fogueira';
      v.thoughtIcon = 'camp';
      v.thoughtIconTimer = 3.5;
      return;
    }
  }

  // 1. Out of gold (or carrying debt)? Go on external quest to earn more!
  if ((v.gold < 30 || (v.debtGold || 0) > 60) && Math.random() < 0.78) {
    v.desireLabel = v.debtGold > 0 ? `Quitar dívida (${v.debtGold}o)` : 'Juntar ouro em missão';
    if (party) {
      // Notify party members who are free and also low on gold
      for (const mid of party.memberIds) {
        const m = state.visitors.find((x) => x.id === mid);
        if (m && m.alive && m.state === 'WANDERING' && m.gold < 65) {
          sendVisitorOnQuest(state, m);
        }
      }
      party.activity = 'questing';
    }
    sendVisitorOnQuest(state, v);
    return;
  }

  // 2. Injured, hungry, or exhausted -> Meals / Campground / Hunt / Fish!
  if (v.hp < v.maxHp * 0.65 || v.energy < 42 || v.hunger > 55) {
    // Hungry? Try hunting or fishing first sometimes!
    if (v.hunger > 58 && !v.inBoat && Math.random() < (v.advClass === 'Caçador' ? 0.62 : 0.36)) {
      if (!state.huntStats) state.huntStats = getDefaultHuntStats();
      // Fishing requires a rod!
      if (v.hasFishingRod && Math.random() < 0.42) {
        const fish = (state.animals || []).find((a) => a.isAquatic && a.hiddenTimer <= 0);
        if (fish) {
          state.huntStats.attempts += 1;
          const factionFishBonus = v.faction === 'mata' ? 2 : 0;
          const roll = recordDiceRoll(
            state,
            v,
            `Pescar ${fish.name}`,
            'sabedoria',
            10 + fish.tier * 2,
            (getVisitorAttrMod(v, 'destreza') > 0 ? 1 : 0) + factionFishBonus
          );
          if (roll.success) {
            state.huntStats.successes += 1;
            state.huntStats.fishCaught += 1;
            v.rawMeat = (v.rawMeat || 0) + 1;
            v.renown = (v.renown || 0) + fish.tier * 2;
            v.prestige += fish.tier * 2;
            v.animalsHunted = (v.animalsHunted || 0) + 1;
            state.animals = state.animals.filter((x) => x.id !== fish.id);
            v.desireLabel = 'Pescou um peixe! Assar na fogueira';
            addThought(v, `Pesquei um ${fish.name} (+${fish.tier * 2} renome)!`, state.day);
            addFloat(state, v.x, v.y, `Pescou ${fish.name}!`, '#7fd8ff', 42);
            return;
          } else {
            state.huntStats.failuresRoll += 1;
            addThought(v, `O peixe escapou da minha linha (d20: ${roll.die}).`, state.day);
          }
        }
      }
      // Hunt land prey (rabbits / elk)
      const prey = (state.animals || [])
        .filter((a) => !a.isAquatic && a.hiddenTimer <= 0)
        .sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y))[0];
      state.huntStats.attempts += 1;
      if (prey) {
        const path = findPath(state, v.x, v.y, Math.round(prey.x), Math.round(prey.y), true);
        if (path.length > 0 || Math.hypot(prey.x - v.x, prey.y - v.y) < 1.8) {
          v.huntingAnimalId = prey.id;
          v.path = path;
          v.desireLabel = `Caçar ${prey.name}`;
          v.activityLabel = `Caçando ${prey.name}`;
          v.thoughtIcon = 'sword';
          v.thoughtIconTimer = 3.5;
          return;
        }
      }
      state.huntStats.failuresNoPrey += 1;
      addThought(v, `Procurei caça pela floresta, mas não achei nenhuma presa...`, state.day);
    }

    v.desireLabel =
      v.hunger > 55 ? 'Comer uma refeição' : v.energy < 42 ? 'Descansar' : 'Curar ferimentos';
    const camps = getOpenBuildings(state, (def, b) => def.category === 'camp' && b.fee <= v.gold * 1.1);
    if (camps.length > 0) {
      let chosenCamp: BuildingInstance | undefined;
      if (v.hunger > 55) {
        chosenCamp =
          camps.find((c) => BUILDINGS[c.defId]?.servesMeal && c.defId === 'estalagem') ||
          camps.find((c) => c.defId === 'taberna') ||
          camps.find((c) => c.defId === 'cozinha') ||
          pick(camps);
      } else if (party?.campBuildingId) {
        chosenCamp = camps.find((c) => c.id === party.campBuildingId);
      }
      if (!chosenCamp) {
        chosenCamp =
          v.hp < v.maxHp * 0.55
            ? camps.find((c) => c.defId === 'estalagem' || c.defId === 'tenda') || pick(camps)
            : v.mood < 68
            ? camps.find((c) => c.defId === 'taberna') || pick(camps)
            : pick(camps);
        if (party) party.campBuildingId = chosenCamp.id;
      }
      v.lastCampId = chosenCamp.id;
      const def = BUILDINGS[chosenCamp.defId];
      sendVisitorToBuilding(state, v, chosenCamp, `Indo para ${def.shortName}`);
      v.thoughtIcon = 'camp';
      v.thoughtIconTimer = 3.5;
      return;
    }
  }

  // 3. Cursed or unblessed? Visit a Temple!
  if (v.curses.length > 0 || (v.blessings.length === 0 && Math.random() < (v.tier === 'Lenda Viva' ? 0.35 : 0.18))) {
    const temples = getOpenBuildings(state, (def, b) => def.category === 'temple' && b.fee <= v.gold);
    if (temples.length > 0) {
      const temple = pick(temples);
      sendVisitorToBuilding(state, v, temple, `Buscando ${BUILDINGS[temple.defId].shortName}`);
      v.thoughtIcon = 'temple';
      v.thoughtIconTimer = 3.5;
      return;
    }
  }

  // 4. Shopping (potions, weapons, armor, mounts, boat rental!) — solo even if in a party!
  // Proximity subtly boosts both the urge to stop by and which eligible shop is chosen.
  const shops = getOpenBuildings(state, (def, b) => {
    if (def.category !== 'shop') return false;
    if (b.fee > v.gold || b.fee > def.defaultFee * 1.65 * feeTol) return false;
    if (def.isBoatDock) return hasAdjacentWater(state, b.x, b.y);
    if (def.shopKind === 'potion') return v.potions < 3;
    if (def.shopKind === 'weapon') return v.weaponLevel < 3;
    if (def.shopKind === 'armor') return v.armorLevel < 3;
    if (def.shopKind === 'mount') return v.mountLevel < 4 && v.tier !== 'Aprendiz';
    if (def.shopKind === 'relics') return !v.hasFishingRod || (v.statGear || []).length < 3;
    return false;
  });
  if (shops.length > 0) {
    const weightedShops = shops.map((s) => {
      const dist = Math.hypot(s.x - v.x, s.y - v.y);
      return { shop: s, dist, weight: 1 + clamp(1 - dist / 24, 0, 1) * 1.1 };
    });
    const nearestDist = weightedShops.reduce((m, w) => Math.min(m, w.dist), Infinity);
    const shopChance = 0.32 + clamp(1 - nearestDist / 14, 0, 1) * 0.14;
    if (Math.random() < shopChance) {
      const totalW = weightedShops.reduce((sum, w) => sum + w.weight, 0);
      let roll = Math.random() * totalW;
      let shop = weightedShops[0].shop;
      for (const item of weightedShops) {
        roll -= item.weight;
        if (roll <= 0) {
          shop = item.shop;
          break;
        }
      }
      const sDef = BUILDINGS[shop.defId];
      sendVisitorToBuilding(
        state,
        v,
        shop,
        sDef.isBoatDock ? 'Alugando barco' : `Comprando em ${sDef.shortName}`
      );
      v.thoughtIcon = sDef.isBoatDock ? 'coin' : 'shop';
      v.thoughtIconTimer = 3;
      return;
    }
  }

  // 4b. Work in resource installations (mina_ouro, bosque, canalizador_arcano, floresta, mina_gemas)
  // Resources ONLY come from adventurers working for wages; balance interest across gold/wood/essence needs!
  const workSites = getOpenBuildings(state, (def) => isWorkBuilding(def));
  if (workSites.length > 0) {
    const isBroke = v.gold < 65;
    const isApprentice = v.tier === 'Aprendiz' || v.level <= 2;
    const isMid = !isApprentice && v.level <= 5;
    const needGold = state.resources.gold < 350;
    const needMaterials = state.resources.materials < 30;
    const needEssence = state.resources.essence < 12;

    const scored = workSites
      .map((b) => {
        const wDef = BUILDINGS[b.defId];
        const wage = getWorkWage(b);
        const fair = getFairWage(wDef);
        const ratio = fair > 0 ? wage / fair : 1;
        let chance = 0;
        let needBoost = 0;
        if (wage <= 0) {
          chance = 0;
        } else {
          if (wDef.workGoldYield && needGold) needBoost += 0.22;
          if ((wDef.woodYield || wDef.workMaterialsYield) && needMaterials) needBoost += 0.24;
          if (wDef.workEssenceYield && needEssence) needBoost += 0.24;

          if (isBroke) {
            chance = clamp(0.58 + ratio * 0.36 + needBoost * 0.4, 0.45, 0.96);
          } else if (isApprentice) {
            const base = ratio < 0.5 ? 0.18 : ratio < 0.85 ? 0.48 : ratio < 1 ? 0.65 : 0.84;
            chance = clamp(base + needBoost * 0.5, 0.15, 0.94);
          } else if (isMid) {
            const base = ratio < 0.65 ? 0.1 : ratio < 1 ? 0.32 : 0.54;
            chance = clamp(base + needBoost * 0.55, 0.08, 0.82);
          } else {
            const base = ratio >= 1.15 ? 0.32 : ratio >= 0.9 ? 0.16 : 0.04;
            chance = clamp(base + needBoost * 0.45, 0, 0.65);
          }
        }
        const effCap = Math.max(1, getBuildingEffectiveStats(state, b).capacity);
        const openRatio = clamp(1 - b.occupantIds.length / effCap, 0.2, 1.0);
        const weight = wage <= 0 ? 0 : Math.max(0.15, (ratio * 1.15 + needBoost * 2.2) * openRatio);
        return { b, chance, weight, wage, fair };
      })
      .filter((x) => x.chance > 0 && x.weight > 0);

    if (scored.length > 0) {
      const totalWeight = scored.reduce((sum, x) => sum + x.weight, 0);
      let roll = Math.random() * totalWeight;
      let pickedSite = scored[0];
      for (const item of scored) {
        roll -= item.weight;
        if (roll <= 0) {
          pickedSite = item;
          break;
        }
      }
      if (Math.random() < pickedSite.chance) {
        const wDef = BUILDINGS[pickedSite.b.defId];
        v.desireLabel = isBroke ? 'Trabalhar para juntar ouro' : `Trabalhar em ${wDef.shortName}`;
        sendVisitorToBuilding(state, v, pickedSite.b, `Trabalhando em ${wDef.shortName}`);
        v.thoughtIcon = 'coin';
        v.thoughtIconTimer = 3.5;
        return;
      }
    }
  }

  // 4c. Tavern drinks & quest board contracts!
  const taverns = getOpenBuildings(state, (def, b) => def.id === 'taberna' && b.fee <= v.gold);
  if (taverns.length > 0 && Math.random() < (v.gold < 110 ? 0.34 : 0.22)) {
    const tav = pick(taverns);
    sendVisitorToBuilding(state, v, tav, 'Indo à Taberna (bebidas e missões)');
    v.thoughtIcon = 'camp';
    v.thoughtIconTimer = 3.5;
    return;
  }

  // 4d. Friendly/Wagered Duel if allowed by park rules!
  if (state.parkRules?.allowDuels && !v.inBoat && v.hp >= v.maxHp * 0.7 && v.energy >= 40 && Math.random() < 0.14) {
    const rival = state.visitors.find(
      (o) =>
        o.alive &&
        !o.inBoat &&
        o.id !== v.id &&
        o.state === 'WANDERING' &&
        o.hp >= o.maxHp * 0.65 &&
        Math.hypot(o.x - v.x, o.y - v.y) < 3.4
    );
    if (rival) {
      resolveDuel(state, v, rival);
      return;
    }
  }

  // 5. Training (strongly prioritized for classless beginners and heroes seeking level-up)
  const xpProgress = clamp(v.xp / Math.max(1, v.xpToNext), 0, 1);
  const trainChance =
    v.advClass === 'Sem Classe'
      ? 0.78
      : v.tier === 'Aprendiz'
      ? 0.62
      : v.level < 20
      ? 0.36 + xpProgress * 0.14
      : 0.25;
  if (Math.random() < trainChance) {
    const trainings = getOpenBuildings(state, (def, b) => def.category === 'training' && b.fee <= v.gold);
    if (trainings.length > 0) {
      const prefKind = CLASS_INFO[v.advClass].preferredTraining;
      const preferred = trainings.filter((t) => BUILDINGS[t.defId].trainingKind === prefKind);
      const chosen = preferred.length > 0 && Math.random() < 0.72 ? pick(preferred) : pick(trainings);
      v.desireLabel = v.advClass === 'Sem Classe' ? 'Treinar para ganhar classe' : 'Subir de nível e evoluir';
      sendVisitorToBuilding(state, v, chosen, `Treinando em ${BUILDINGS[chosen.defId].shortName}`);
      v.thoughtIcon = 'train';
      v.thoughtIconTimer = 3;
      return;
    }
  }

  // 6. Challenge a level-appropriate Dungeon!
  // Boosted by: level-up desire, high treasure/hoard lure, unclaimed clan flags, and rival territory!
  const openDungeons = getOpenBuildings(state, (def) => def.category === 'dungeon');
  const curTerritory =
    v.clanId && state.clans && state.clans.length > 0
      ? getDominantClanNear(state, v.x, v.y, 14)
      : null;
  const inRivalTerritory = !!curTerritory && curTerritory.clanId !== v.clanId;
  const eligibleDungeons = openDungeons.filter((b) => {
    const st = getDungeonEffectiveStats(b, state.day);
    if (v.level < st.recommendedMinLevel) return false;
    if (v.advClass === 'Sem Classe' && st.recommendedMinLevel > 1) return false;
    return b.fee <= v.gold;
  });
  const hasUnclaimedTarget = !!v.clanId && eligibleDungeons.some((b) => !b.clanId);
  const hasRivalTarget = !!v.clanId && eligibleDungeons.some((b) => b.clanId && b.clanId !== v.clanId);
  const hasRichTreasure = eligibleDungeons.some(
    (b) => (b.treasureLevel || 0) > 0 || (b.hoardGold || 0) >= 50
  );
  const baseDungeonChance =
    v.advClass === 'Sem Classe' ? 0.3 : v.level <= 3 ? 0.48 : 0.6;
  const dungeonChance = clamp(
    baseDungeonChance +
      (inRivalTerritory ? 0.1 : 0) +
      (hasUnclaimedTarget ? 0.14 : hasRivalTarget ? 0.1 : 0) +
      (hasRichTreasure ? (v.gold < 150 ? 0.16 : 0.08) : 0) +
      (v.level < 20 ? 0.06 : 0),
    0,
    0.94
  );
  if (v.hp >= v.maxHp * 0.6 && v.energy >= 36 && Math.random() < dungeonChance) {
    const dungeon = chooseDungeonForVisitor(state, v);
    if (dungeon) {
      const dDef = BUILDINGS[dungeon.defId];
      const dStats = getDungeonEffectiveStats(dungeon, state.day);
      const myClan = v.clanId ? getClanById(state, v.clanId) : null;
      if (myClan && !dungeon.clanId) {
        v.desireLabel = `Conquistar ${dDef.shortName} p/ ${myClan.name}`;
        if (Math.random() < 0.38) {
          addThought(
            v,
            `${dDef.shortName} está sem domínio! Vou vencê-la e hastear a bandeira de ${myClan.name}!`,
            state.day
          );
        }
      } else if (myClan && dungeon.clanId && dungeon.clanId !== myClan.id) {
        const rivalClan = getClanById(state, dungeon.clanId);
        v.desireLabel = `Tomar ${dDef.shortName} de ${rivalClan?.name || 'rival'}`;
        if (Math.random() < 0.38) {
          addThought(
            v,
            `Hora de tomar ${dDef.shortName}${rivalClan ? ` de ${rivalClan.name}` : ''} para o clã ${myClan.name}!`,
            state.day
          );
        }
      } else if (v.gold < 160 && (dStats.treasureLevel > 0 || (dungeon.hoardGold || 0) >= 40)) {
        v.desireLabel = `Buscar tesouro em ${dDef.shortName}`;
      } else if (v.level < 20) {
        v.desireLabel = `Subir de nível em ${dDef.shortName}`;
      }
      // Living legends complain if max dungeon is too easy
      if (v.tier === 'Lenda Viva' && dStats.floors < 4) {
        addThought(v, `A ${dDef.name} é simples demais para uma Lenda Viva...`, state.day);
        v.mood = clamp(v.mood - 6, 10, 100);
      }
      // Check if in a party and rally teammates
      if (party) {
        const freeMembers = party.memberIds
          .map((id) => state.visitors.find((x) => x.id === id))
          .filter(
            (m): m is Visitor =>
              !!m &&
              m.alive &&
              m.id !== v.id &&
              (m.state === 'WANDERING' || m.state === 'WALKING_TO_BUILDING') &&
              m.hp >= m.maxHp * 0.55 &&
              m.gold >= dungeon.fee * 0.5
          );
        const groupIds = [v.id, ...freeMembers.map((m) => m.id)];
        v.raidGroupIds = groupIds;
        party.plannedDungeonId = dungeon.id;
        party.activity = 'raiding';
        sendVisitorToBuilding(state, v, dungeon, `Reunindo bando p/ ${dDef.shortName}`, freeMembers.length > 0);
        for (const m of freeMembers) {
          m.raidGroupIds = groupIds;
          sendVisitorToBuilding(state, m, dungeon, `Rumo à ${dDef.shortName}`, true);
        }
      } else {
        // Solo adventurers may team up with another wandering adventurer!
        const ally = state.visitors.find(
          (other) =>
            other.alive &&
            other.id !== v.id &&
            other.state === 'WANDERING' &&
            other.hp >= other.maxHp * 0.6 &&
            Math.abs(
              (other.tier === 'Lenda Viva' ? 3 : other.tier === 'Aventureiro' ? 2 : 1) -
                (v.tier === 'Lenda Viva' ? 3 : v.tier === 'Aventureiro' ? 2 : 1)
            ) <= 1
        );
        if (ally && dStats.floors >= 3 && Math.random() < 0.65) {
          const groupIds = [v.id, ally.id];
          v.raidGroupIds = groupIds;
          ally.raidGroupIds = groupIds;
          sendVisitorToBuilding(state, v, dungeon, `Expedição à ${dDef.shortName}`, true);
          sendVisitorToBuilding(state, ally, dungeon, `Apoiando em ${dDef.shortName}`, true);
        } else {
          v.raidGroupIds = [v.id];
          sendVisitorToBuilding(state, v, dungeon, `Desafiando ${dDef.shortName}`);
        }
      }
      v.thoughtIcon = 'sword';
      v.thoughtIconTimer = 4;
      return;
    } else if (openDungeons.length > 0 && v.level < 20) {
      // Frustration when all open dungeons are above the hero's level!
      const allTooHigh = openDungeons.every((b) => getDungeonEffectiveStats(b, state.day).recommendedMinLevel > v.level);
      if (allTooHigh) {
        v.mood = clamp(v.mood - 3, 5, 100);
        v.desireLabel = 'Buscar masmorra do meu nível p/ evoluir';
        if (Math.random() < 0.35) {
          addThought(v, 'As masmorras abertas são fortes demais para o meu nível. Preciso evoluir antes!', state.day);
        }
      }
    } else if (v.tier === 'Lenda Viva') {
      addThought(v, 'Não há masmorras desafiadoras abertas neste parque!', state.day);
      v.mood = clamp(v.mood - 8, 10, 100);
    }
  }

  // 7. Wander around a scenic cobblestone path or bridge tile
  const wanderTiles: Tile[] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const t = state.tiles[y][x];
      if (t.unlocked && isPathTile(t) && (t.terrain !== 'water' || t.isBridge)) wanderTiles.push(t);
    }
  }
  if (wanderTiles.length > 0) {
    let chosenPath: Array<{ x: number; y: number }> = [];
    let chosenDest = wanderTiles[0];
    for (let tries = 0; tries < 6; tries++) {
      const dest = pick(wanderTiles);
      const p = findPath(state, v.x, v.y, dest.x, dest.y, false);
      if (p.length > 0) {
        chosenPath = p;
        chosenDest = dest;
        break;
      }
    }
    if (chosenPath.length > 0) {
      v.targetX = chosenDest.x;
      v.targetY = chosenDest.y;
      v.path = chosenPath;
      v.state = 'WANDERING';
      v.activityLabel = 'Passeando pelo parque';
      v.activityTimer = randRange(3, 6);
    } else {
      returnVisitorToNearestPath(state, v, 'Voltando ao caminho');
      v.activityTimer = 1.5;
    }
  }
}

function checkDungeonUnlocks(state: GameState) {
  for (const dId of DUNGEON_ORDER) {
    if (state.unlockedDungeons.includes(dId)) continue;
    const status = getDungeonUnlockStatus(state, dId);
    if (status.unlocked) {
      state.unlockedDungeons.push(dId);
      const def = BUILDINGS[dId];
      addLog(
        state,
        'unlock',
        `Nova masmorra desbloqueada: ${def.name} (${def.floors} andares — Chefe: ${def.bossName})!`
      );
      sound.unlockDungeon();
    }
  }
}

function chargeVisitor(state: GameState, v: Visitor, b: BuildingInstance, amount: number): boolean {
  const pay = Math.max(0, Math.round(amount));
  if (pay === 0) return true;
  if (v.gold < pay) return false;
  v.gold -= pay;
  v.totalSpent += pay;
  b.totalRevenue += pay;
  state.resources.gold += pay;
  state.totalRevenue += pay;
  recordGoldTx(state, pay, 'fee', `${getBuildingDisplayName(b)} · ${v.name}`);
  addFloat(state, b.x, b.y, `+${pay} Ouro`, '#f4c95d', 42);
  if (Math.random() < 0.45) sound.coin();
  return true;
}

const ALL_ATTRIBUTE_KEYS: AttributeKey[] = [
  'forca',
  'constituicao',
  'destreza',
  'inteligencia',
  'carisma',
  'sabedoria',
];

function getLevelUpAttributes(advClass: AdventurerClass, level: number): [AttributeKey, AttributeKey] {
  switch (advClass) {
    case 'Guerreiro':
      return ['forca', 'constituicao'];
    case 'Mercenário':
      return ['forca', 'destreza'];
    case 'Mago':
      return ['inteligencia', 'sabedoria'];
    case 'Bruxo':
      return ['inteligencia', 'carisma'];
    case 'Sacerdote':
      return ['sabedoria', 'constituicao'];
    case 'Bardo':
      return ['carisma', 'destreza'];
    case 'Atirador':
      return ['destreza', 'sabedoria'];
    case 'Ladrão':
      return ['destreza', 'carisma'];
    case 'Caçador':
      return ['destreza', 'constituicao'];
    case 'Alquimista':
      return ['inteligencia', 'destreza'];
    default: {
      const a = ALL_ATTRIBUTE_KEYS[(level - 1) % ALL_ATTRIBUTE_KEYS.length];
      const b = ALL_ATTRIBUTE_KEYS[(level + 1) % ALL_ATTRIBUTE_KEYS.length];
      return [a, b];
    }
  }
}

function levelUpIfReady(
  state: GameState,
  v: Visitor,
  trainingKind?: 'combat' | 'arcane' | 'ranged' | 'alchemy' | 'attribute'
) {
  while (v.xp >= v.xpToNext && v.level < 20) {
    v.xp -= v.xpToNext;
    v.level += 1;
    v.xpToNext = Math.round(45 + v.level * 55);

    // Choose a class upon reaching level 2 if still classless!
    let graduatedClass: AdventurerClass | null = null;
    if (v.advClass === 'Sem Classe' && v.level >= 2) {
      let chosen: AdventurerClass;
      if (trainingKind === 'arcane') chosen = pick(['Mago', 'Sacerdote', 'Bardo', 'Bruxo']);
      else if (trainingKind === 'ranged') chosen = pick(['Atirador', 'Ladrão', 'Caçador']);
      else if (trainingKind === 'alchemy') chosen = 'Alquimista';
      else chosen = pick(['Guerreiro', 'Mercenário', 'Caçador']);
      v.advClass = chosen;
      v.tier = 'Aventureiro';
      v.cloakColor = CLASS_INFO[chosen].color;
      v.weaponName = CLASS_INFO[chosen].weapons[0];
      v.armorName = CLASS_INFO[chosen].armors[0];
      v.prestige += 5;
      v.renown = (v.renown || 0) + 1;
      graduatedClass = chosen;
    }

    // Improve attributes on every single level-up!
    if (!v.attributes) v.attributes = rollAttributes3d6();
    const [attr1, attr2] = getLevelUpAttributes(v.advClass, v.level);
    const gainedLabels: string[] = [];
    if (v.attributes[attr1] < 30) {
      v.attributes[attr1] += 1;
      gainedLabels.push(`+1 ${ATTR_SHORT[attr1]}`);
    }
    if (attr2 !== attr1 && v.attributes[attr2] < 30) {
      v.attributes[attr2] += 1;
      gainedLabels.push(`+1 ${ATTR_SHORT[attr2]}`);
    }

    const conBonus = Math.max(0, getAttrMod(v.attributes.constituicao));
    v.maxHp += 11 + conBonus * 2 + (CLASS_INFO[v.advClass].role === 'tank' ? 5 : 0);
    v.hp = v.maxHp;

    const attrSummary = gainedLabels.length > 0 ? ` (${gainedLabels.join(', ')})` : '';

    if (graduatedClass) {
      addThought(v, `Tornei-me ${graduatedClass}${attrSummary}! Minha jornada começou.`, state.day);
      addLog(state, 'info', `${v.name} graduou-se como ${graduatedClass} (Nv. ${v.level})${attrSummary}!`, v.id, 'visitor');
      addFloat(state, v.x, v.y, `Classe: ${graduatedClass}!`, '#f4d36e', 46);
    } else if (v.tier === 'Aventureiro' && v.level >= 8 && v.prestige >= 180) {
      v.tier = 'Lenda Viva';
      v.renown = (v.renown || 0) + 10;
      grantEarnedTitle(state, v, 'Lenda Viva', 5);
      addThought(v, `Meu nome agora ecoa entre as Lendas Vivas${attrSummary}!`, state.day);
      addLog(state, 'legend', `${v.name} tornou-se uma Lenda Viva do parque!`, v.id, 'visitor');
    } else {
      addThought(v, `Alcancei o Nível ${v.level}${attrSummary}!`, state.day);
      addFloat(state, v.x, v.y, `Nv. ${v.level}! ${gainedLabels.join(' ')}`, '#8ee08a', 42);
      if (v.level === 5) {
        v.renown = (v.renown || 0) + 3;
        v.prestige += 8;
        grantEarnedTitle(state, v, 'Veterano', 1);
      } else if (v.level === 10) {
        v.renown = (v.renown || 0) + 6;
        grantEarnedTitle(state, v, 'Campeão do Vale', 4);
      }
    }
    spawnParticles(state, v.x, v.y, 'sparkle', 8, '#f5d061');
  }
}

function handleVisitorDeath(state: GameState, v: Visitor, b: BuildingInstance, cause: string) {
  // Hero loses 100% of their gold to the dungeon!
  const lootedGold = Math.max(0, Math.round(v.gold || 0));
  v.gold = 0;
  let evolvedNote = '';
  if (lootedGold > 0 && BUILDINGS[b.defId]?.category === 'dungeon') {
    const halfForHoard = Math.ceil(lootedGold * 0.5);
    const halfForEvolution = lootedGold - halfForHoard;
    b.hoardGold = (b.hoardGold || 0) + halfForHoard;
    b.lootBankGold = (b.lootBankGold || 0) + halfForEvolution;
    b.totalHeroGoldLooted = (b.totalHeroGoldLooted || 0) + lootedGold;
    const upgradeThreshold = 110 + (b.bossLevelBonus || 0) * 85;
    if ((b.lootBankGold || 0) >= upgradeThreshold) {
      b.lootBankGold -= upgradeThreshold;
      if (Math.random() < 0.65) {
        b.bossLevelBonus = (b.bossLevelBonus || 0) + 1;
        evolvedNote = ' · Chefe evoluiu com o saque!';
      } else {
        b.trapLevel = (b.trapLevel || 0) + 1;
        evolvedNote = ' · Armadilhas reforçadas com o saque!';
      }
      addFloat(state, b.x, b.y - 0.3, `Masmorra evoluiu!`, '#ff9466', 54);
    }
  }

  v.alive = false;
  v.hp = 0;
  v.state = 'DEAD';
  v.diedAtDay = state.day;
  v.deathCause = cause;
  v.deathBuildingId = b.id;
  v.targetBuildingId = null;
  v.path = [];
  v.x = state.graveyardPos.x + randRange(-0.4, 0.4);
  v.y = state.graveyardPos.y + randRange(-0.4, 0.4);
  v.activityLabel = `Caído em ${cause}`;
  v.thoughtIcon = 'dead';
  v.thoughtIconTimer = 999;
  b.deaths += 1;
  state.totalDeaths += 1;
  addThought(
    v,
    lootedGold > 0
      ? `Caí diante de ${cause} e perdi ${lootedGold}o... precisarei trabalhar para recomeçar.`
      : `Caí diante de ${cause}... aguardo ressurreição.`,
    state.day
  );
  addLog(
    state,
    'death',
    lootedGold > 0
      ? `${v.name} caiu diante de ${cause} e perdeu ${lootedGold}o (50% no tesouro da masmorra, 50% p/ evolução)${evolvedNote}`
      : `${v.name} (${v.advClass} Nv.${v.level}) caiu diante de ${cause}!`,
    v.id,
    'visitor'
  );
  addFloat(state, b.x, b.y, `${v.name} caiu!`, '#ef6c6c', 48);
  spawnParticles(state, b.x, b.y, 'spirit', 10, '#9cc9cf');
  sound.death();
}

export function resurrectVisitor(state: GameState, visitorId: string, templeId: string): { ok: boolean; message: string } {
  const v = state.visitors.find((x) => x.id === visitorId);
  if (!v || v.alive) return { ok: false, message: 'Aventureiro não está caído.' };
  if (v.permanentlyDead) {
    return { ok: false, message: `${v.name} sofreu morte definitiva e sua alma não pode mais retornar.` };
  }
  const temple = state.buildings.find((b) => b.id === templeId);
  if (!temple) return { ok: false, message: 'Templo inválido.' };
  const def = BUILDINGS[temple.defId];
  if (!def || !def.canResurrect) {
    return { ok: false, message: 'Esta estrutura não realiza ressurreição.' };
  }

  // Hardcore mode: requires a d20 resurrection check (CON + temple bonus vs DC 12). Failure = permanent death!
  const diff = DIFFICULTIES[state.difficulty];
  let rollNote = '';
  if (diff.requiresResurrectRoll) {
    const dc = diff.resurrectDc ?? 12;
    const templeBonus =
      def.deity === 'fenix' ? 2 : def.deity === 'solaris' || def.deity === 'noctra' ? 1 : 0;
    const roll = recordDiceRoll(
      state,
      v,
      `Ressurreição em ${def.shortName}`,
      'constituicao',
      dc,
      templeBonus
    );
    const critLabel = roll.critical === 'crit' ? ' [CRÍTICO!]' : roll.critical === 'fumble' ? ' [FALHA CRÍTICA!]' : '';
    rollNote = ` [d20: ${roll.die} + CON ${roll.modifier >= 0 ? `+${roll.modifier}` : roll.modifier} + templo +${templeBonus} = ${roll.total} vs CD ${dc}${critLabel}]`;
    if (!roll.success) {
      v.permanentlyDead = true;
      v.deathCause = `${v.deathCause || 'Combate'} · falhou no d20 (${roll.total}/${dc})`;
      addThought(v, `O ritual em ${def.name} falhou${rollNote}. Minha alma partiu para sempre.`, state.day);
      addLog(
        state,
        'death',
        `MORTE DEFINITIVA: ${v.name} falhou no teste de ressurreição em ${def.name}${rollNote}!`,
        v.id,
        'visitor'
      );
      addFloat(state, temple.x, temple.y, `d20: ${roll.die} — FALHOU!`, '#ff5252', 52);
      spawnParticles(state, temple.x, temple.y, 'spirit', 16, '#8a1f1f');
      sound.death();
      recalculateParkPrestige(state);
      return { ok: false, message: `O ritual falhou${rollNote}! ${v.name} sofreu morte definitiva.` };
    }
  }

  // FREE resurrection! Heroes already lost their gold to the killer and must work to rebuild.
  v.alive = true;
  v.resurrectionCount += 1;
  state.totalResurrections += 1;

  // Apply temple-specific penalty
  const lvlLoss = def.resurrectLevelLoss || 0;
  if (lvlLoss > 0 && v.level > 1) {
    v.level = Math.max(1, v.level - lvlLoss);
    v.maxHp = Math.max(45, v.maxHp - 13 * lvlLoss);
    v.xp = 0;
    v.xpToNext = v.level * 95;
  }
  const prestigeLoss = def.resurrectPrestigeLoss || 0;
  v.prestige = Math.max(0, v.prestige - prestigeLoss);
  if (v.tier === 'Lenda Viva' && v.level < 7) v.tier = 'Aventureiro';

  let cursedNote = '';
  if (def.resurrectCurseChance && Math.random() < def.resurrectCurseChance) {
    const c = pick(CURSE_NAMES);
    v.curses.push({ name: c.name, penalty: c.penalty, source: def.deityName || def.name });
    cursedNote = ` (contraiu ${c.name})`;
  } else if (def.removesCurse && v.curses.length > 0 && def.deity !== 'noctra') {
    v.curses = [];
  }

  v.hp = Math.round(v.maxHp * 0.72);
  v.energy = 60;
  v.mood = clamp(v.mood + 18, 35, 95);
  v.x = temple.x;
  v.y = temple.y + 0.6;
  v.state = 'WANDERING';
  v.diedAtDay = null;
  v.deathBuildingId = null;
  v.activityLabel = `Ressuscitado em ${def.shortName} (grátis)`;
  v.desireLabel = v.gold < 40 ? 'Trabalhar para recomeçar' : 'Recuperar forças';
  v.thoughtIcon = 'temple';
  v.thoughtIconTimer = 5;
  const debtNote = '';
  temple.totalVisits += 1;

  addThought(
    v,
    `Retornei da morte no ${def.name} (${v.resurrectionCount}ª ressurreição)${cursedNote}${debtNote}${rollNote}.`,
    state.day
  );
  addLog(
    state,
    'resurrect',
    `${v.name} foi ressuscitado no ${def.name} (${v.resurrectionCount}×)${cursedNote}${debtNote}${rollNote}!`,
    v.id,
    'visitor'
  );
  addFloat(state, temple.x, temple.y, rollNote ? `d20 SUCESSO! Voltou!` : `Ressuscitado!`, '#9fe6ff', 48);
  spawnParticles(state, temple.x, temple.y, 'sparkle', 14, '#7fd8ff');
  sound.resurrect();
  recalculateParkPrestige(state);
  return { ok: true, message: `${v.name} voltou à vida no ${def.name} (grátis)${cursedNote}${rollNote}.` };
}

function resolveDungeonRaid(state: GameState, dungeon: BuildingInstance, raiders: Visitor[]) {
  const def = BUILDINGS[dungeon.defId];
  const aliveRaiders = raiders.filter((r) => r.alive);
  if (aliveRaiders.length === 0) return;

  dungeon.raidFlash = 1.6;
  const dStats = getDungeonEffectiveStats(dungeon, state.day);
  const floors = dStats.floors;
  const boss = `${def.bossName || 'Chefe Sombrio'}${dStats.bossLevelBonus > 0 ? ` Nv.${dStats.bossLevel}` : ''}`;
  const diff = DIFFICULTIES[state.difficulty];

  // Trap check (d20 + Destreza / Sabedoria) for each raider
  for (const r of aliveRaiders) {
    const trapAttr: AttributeKey = getVisitorAttrMod(r, 'destreza') >= getVisitorAttrMod(r, 'sabedoria') ? 'destreza' : 'sabedoria';
    const trapRoll = recordDiceRoll(state, r, `Armadilha em ${def.shortName}`, trapAttr, dStats.trapDc, aliveRaiders.length >= 2 ? 1 : 0, aliveRaiders.length >= 2);
    if (!trapRoll.success) {
      const trapDmg = Math.max(4, Math.round((8 + floors * 2 + dStats.trapLevel * 3) * diff.lethalityMult));
      r.hp = Math.max(4, r.hp - trapDmg);
    }
  }

  // Calculate combined power with class synergy bonus!
  const roles = new Set(aliveRaiders.map((r) => CLASS_INFO[r.advClass].role));
  let synergyMult = 1.0;
  if (roles.has('tank')) synergyMult += 0.14;
  if (roles.has('healer')) synergyMult += 0.18;
  if (roles.has('support')) synergyMult += 0.12;
  if (aliveRaiders.length >= 2) synergyMult += Math.min(0.35, (aliveRaiders.length - 1) * 0.12);

  const avgPower =
    (aliveRaiders.reduce((s, r) => s + getVisitorPower(r), 0) / aliveRaiders.length) * synergyMult;
  const challengeRating = dStats.challengeRating;
  const successRatio = avgPower / Math.max(20, challengeRating);
  const dc = clamp(Math.round(12 + (challengeRating / Math.max(18, avgPower) - 0.9) * 5), 7, 22);
  let wins = 0;
  for (const r of aliveRaiders) {
    const atkAttr: AttributeKey =
      r.advClass === 'Mago' || r.advClass === 'Bruxo'
        ? 'inteligencia'
        : r.advClass === 'Atirador' || r.advClass === 'Ladrão'
        ? 'destreza'
        : 'forca';
    const roll = recordDiceRoll(state, r, `Chefe ${def.shortName}`, atkAttr, dc, aliveRaiders.length >= 2 ? 2 : 0, aliveRaiders.length >= 2);
    if (roll.success) wins += 1;
  }
  const won = wins >= Math.ceil(aliveRaiders.length / 2);

  // Check if mixed band raid for nice chronicle note
  const distinctParties = new Set(aliveRaiders.map((r) => r.partyId || r.id));
  const raidDesc =
    aliveRaiders.length > 1
      ? `${aliveRaiders.length} heróis${distinctParties.size > 1 ? ' (aliança)' : ''}`
      : aliveRaiders[0].name;

  if (won) {
    dungeon.clears += 1;
    state.totalDungeonsCleared += 1;
    const essence = dStats.essenceDrop;
    state.resources.essence += essence;
    addFloat(state, dungeon.x, dungeon.y, `Vitória! +${essence} Ess.`, '#9bf07f', 50);
    spawnParticles(state, dungeon.x, dungeon.y, 'sparkle', 14, def.accentColor);
    sound.victory();

    const perReward = randRange(dStats.rewardMin, dStats.rewardMax);
    const hoardBonus = Math.max(0, Math.round(dungeon.hoardGold || 0));
    const hoardShareBase = aliveRaiders.length > 0 ? Math.floor(hoardBonus / aliveRaiders.length) : 0;
    let hoardRem = aliveRaiders.length > 0 ? hoardBonus % aliveRaiders.length : 0;
    if (hoardBonus > 0) dungeon.hoardGold = 0;

    for (const r of aliveRaiders) {
      const dmgPct = clamp(randRange(0.24, 0.52) * (1 / Math.max(0.55, successRatio)) * diff.lethalityMult, 0.12, 0.82);
      r.hp = Math.max(5, Math.round(r.hp - r.maxHp * dmgPct));
      if (r.hp < r.maxHp * 0.35 && r.potions > 0) {
        r.potions -= 1;
        r.hp = Math.min(r.maxHp, r.hp + Math.round(r.maxHp * 0.3));
      }
      const myHoard = hoardShareBase + (hoardRem > 0 ? 1 : 0);
      if (hoardRem > 0) hoardRem -= 1;
      const loot = Math.round(perReward * (1 + Math.random() * 0.25)) + myHoard;
      grantVisitorGold(state, r, loot, def.name);
      r.xp += dStats.xpReward;
      r.prestige += (def.prestigeReward || 10) + dStats.bossLevelBonus * 4 + dStats.extraFloors * 2;
      r.renown = (r.renown || 0) + 2 + Math.floor(dStats.bossLevelBonus / 2);
      r.dungeonsCleared += 1;
      if (r.dungeonsCleared === 1) {
        grantEarnedTitle(state, r, 'Explorador das Profundezas', 1);
      } else if (r.dungeonsCleared >= 5) {
        grantEarnedTitle(state, r, 'Mestre das Masmorras', 3);
      }
      r.energy = clamp(r.energy - randRange(16, 28), 10, 100);
      r.hunger = clamp(r.hunger + randRange(12, 22), 0, 100);
      r.mood = clamp(r.mood + 18, 0, 100);
      r.thoughtIcon = 'victory';
      r.thoughtIconTimer = 4.5;
      addThought(
        r,
        myHoard > 0
          ? `Venci ${boss} em ${def.name}! (+${loot}o, incl. ${myHoard}o de vítimas anteriores)`
          : `Venci ${boss} em ${def.name}! (+${loot} ouro)`,
        state.day
      );
      levelUpIfReady(state, r);
      // Small chance of curse in deep dungeons
      if (floors >= 5 && Math.random() < 0.24 * diff.lethalityMult) {
        const curse = pick(CURSE_NAMES);
        if (!r.curses.some((c) => c.name === curse.name)) {
          r.curses.push({ name: curse.name, penalty: curse.penalty, source: def.name });
        }
      }
    }
    addLog(
      state,
      'victory',
      `${raidDesc} derrotou ${boss} em ${def.name}! (+${essence} Essência${hoardBonus > 0 ? ` · +${hoardBonus}o do tesouro de vítimas` : ''})`,
      dungeon.id,
      'building'
    );
    // Clan territorial dominion: dungeon falls under the banner of the victorious clan!
    if (state.clans && state.clans.length > 0) {
      const clanRaider = aliveRaiders.find((r) => r.clanId && getClanById(state, r.clanId));
      if (clanRaider && clanRaider.clanId) {
        const prevClanId = dungeon.clanId;
        const winClan = getClanById(state, clanRaider.clanId)!;
        if (prevClanId !== winClan.id) {
          dungeon.clanId = winClan.id;
          dungeon.conqueredAtDay = state.day;
          winClan.dungeonsConquered += 1;
          const prevClan = prevClanId ? getClanById(state, prevClanId) : null;
          addFloat(state, dungeon.x, dungeon.y - 0.55, `⚑ ${winClan.name}!`, winClan.color, 64);
          addLog(
            state,
            'victory',
            prevClan
              ? `DOMÍNIO: ${winClan.name} tomou ${def.name} das mãos de ${prevClan.name}!`
              : `DOMÍNIO: ${winClan.name} conquistou ${def.name} e hasteou sua bandeira!`,
            dungeon.id,
            'building'
          );
          recalculateClanPrestige(state);
        }
      }
    }
    checkDungeonUnlocks(state);
    recalculateParkPrestige(state);
  } else {
    dungeon.failures += 1;
    addFloat(state, dungeon.x, dungeon.y, `Recuo!`, '#f0945b', 44);
    spawnParticles(state, dungeon.x, dungeon.y, 'blood', 10, '#c4453a');

    let anyDied = false;
    for (const r of aliveRaiders) {
      const lethalRisk = (def.danger || 0.25) * diff.lethalityMult * (1 / Math.max(0.45, successRatio)) * (r.potions > 0 ? 0.72 : 1);
      if (r.potions > 0 && Math.random() < 0.7) {
        r.potions -= 1;
      }
      if (Math.random() < clamp(lethalRisk * 0.78, 0.18, 0.85)) {
        handleVisitorDeath(state, r, dungeon, `${boss} (${def.name})`);
        anyDied = true;
      } else {
        r.hp = Math.max(4, Math.round(r.maxHp * randRange(0.08, 0.22)));
        r.energy = clamp(r.energy - 32, 5, 100);
        r.mood = clamp(r.mood - 20, 5, 100);
        r.xp += Math.round(dStats.xpReward * 0.32);
        levelUpIfReady(state, r);
        if (Math.random() < 0.35) {
          const curse = pick(CURSE_NAMES);
          r.curses.push({ name: curse.name, penalty: curse.penalty, source: boss });
        }
        addThought(r, `Quase caí diante de ${boss}... preciso descansar ou me equipar.`, state.day);
      }
    }
    if (!anyDied) {
      addLog(state, 'warning', `${raidDesc} recuou ferido da ${def.name}.`, dungeon.id, 'building');
    }
  }

  // Exit surviving raiders
  for (const r of aliveRaiders) {
    if (!r.alive) continue;
    const adj = getAdjacentWalkable(state, dungeon.x, dungeon.y);
    r.x = adj.x + randRange(-0.2, 0.2);
    r.y = adj.y + randRange(-0.2, 0.2);
    r.state = 'WANDERING';
    r.targetBuildingId = null;
    r.raidGroupIds = [];
    r.activityTimer = 1.4;
    r.activityLabel = won ? 'Celebrando a vitória' : 'Recuperando o fôlego';
  }
  dungeon.occupantIds = dungeon.occupantIds.filter((id) => !raiders.some((r) => r.id === id));
}

function resolveDuel(state: GameState, a: Visitor, b: Visitor) {
  if (!state.parkRules?.allowDuels || !a.alive || !b.alive || a.id === b.id) return;
  if (!state.huntStats) state.huntStats = getDefaultHuntStats();

  const tax = Math.max(0, Math.round(state.parkRules.duelTaxGold || 0));
  if (tax > 0) {
    const aPay = Math.min(a.gold, Math.ceil(tax / 2));
    const bPay = Math.min(b.gold, Math.floor(tax / 2));
    a.gold -= aPay;
    b.gold -= bPay;
    const collected = aPay + bPay;
    if (collected > 0) {
      state.resources.gold += collected;
      state.totalRevenue += collected;
      recordGoldTx(state, collected, 'duel', `Taxa de duelo (${a.name} vs ${b.name})`);
      state.huntStats.duelTaxCollected = (state.huntStats.duelTaxCollected || 0) + collected;
    }
  }
  state.huntStats.duelsHeld = (state.huntStats.duelsHeld || 0) + 1;

  const attrFor = (v: Visitor): AttributeKey =>
    v.advClass === 'Mago' || v.advClass === 'Bruxo'
      ? 'inteligencia'
      : v.advClass === 'Atirador' || v.advClass === 'Ladrão' || v.advClass === 'Caçador'
      ? 'destreza'
      : 'forca';

  const aAttr = attrFor(a);
  const bAttr = attrFor(b);
  const aClanBonus = a.clanId && hasClanBuilding(state, a.clanId, 'quartel_cla') ? 2 : 0;
  const bClanBonus = b.clanId && hasClanBuilding(state, b.clanId, 'quartel_cla') ? 2 : 0;
  const aRoll = recordDiceRoll(
    state,
    a,
    `Duelo vs ${b.name}`,
    aAttr,
    12 + Math.floor(b.level / 2),
    (a.faction === 'sombra' ? 2 : 0) + aClanBonus
  );
  const bRoll = recordDiceRoll(
    state,
    b,
    `Duelo vs ${a.name}`,
    bAttr,
    12 + Math.floor(a.level / 2),
    (b.faction === 'sombra' ? 2 : 0) + bClanBonus
  );
  const aScore = aRoll.total + getVisitorPower(a) * 0.08;
  const bScore = bRoll.total + getVisitorPower(b) * 0.08;

  const winner = aScore >= bScore ? a : b;
  const loser = winner.id === a.id ? b : a;

  const wasRivalMatch =
    (winner.rivalId === loser.id || loser.rivalId === winner.id);

  winner.duelsWon = (winner.duelsWon || 0) + 1;
  if (winner.duelsWon >= 3) {
    grantEarnedTitle(state, winner, 'Duelista Invicto', 2);
  }
  loser.duelsLost = (loser.duelsLost || 0) + 1;

  // Clan 1v1 dispute tracking
  if (winner.clanId && loser.clanId && winner.clanId !== loser.clanId) {
    const wClan = getClanById(state, winner.clanId);
    const lClan = getClanById(state, loser.clanId);
    if (wClan && lClan) {
      wClan.duelsWon += 1;
      lClan.duelsLost += 1;
      recalculateClanPrestige(state);
      evaluateClanLoyalty(state, winner);
      evaluateClanLoyalty(state, loser);
    }
  }
  winner.xp += wasRivalMatch ? 62 : 44;
  loser.xp += 24;
  winner.renown = (winner.renown || 0) + (wasRivalMatch ? 4 : 2);
  winner.prestige += wasRivalMatch ? 8 : 5;
  winner.mood = clamp(winner.mood + (wasRivalMatch ? 20 : 14), 0, 100);
  loser.mood = clamp(loser.mood - (wasRivalMatch ? 12 : 6), 0, 100);
  winner.energy = clamp(winner.energy - 10, 5, 100);
  loser.energy = clamp(loser.energy - 14, 5, 100);
  loser.hp = Math.max(8, Math.round(loser.hp - loser.maxHp * 0.16));

  if (wasRivalMatch) {
    winner.rivalWins = (winner.rivalWins || 0) + 1;
    loser.rivalLosses = (loser.rivalLosses || 0) + 1;
  } else if (
    winner.faction &&
    loser.faction &&
    winner.faction !== loser.faction &&
    !winner.rivalId &&
    !loser.rivalId
  ) {
    winner.rivalId = loser.id;
    winner.rivalName = loser.name;
    winner.rivalWins = 1;
    winner.rivalLosses = 0;
    loser.rivalId = winner.id;
    loser.rivalName = winner.name;
    loser.rivalWins = 0;
    loser.rivalLosses = 1;
    addLog(
      state,
      'warning',
      `RIVALIDADE: ${winner.name} (${FACTIONS[winner.faction].shortName}) e ${loser.name} (${FACTIONS[loser.faction].shortName}) tornaram-se rivais!`,
      winner.id,
      'visitor'
    );
  }

  let betNote = '';
  if (state.parkRules.allowDuelBets) {
    const goldWager = Math.min(25, loser.gold);
    if (goldWager > 0) {
      loser.gold -= goldWager;
      grantVisitorGold(state, winner, goldWager, `Aposta de duelo`);
      betNote = ` (+${goldWager}o de aposta)`;
    }
    if ((loser.statGear || []).length > 0 && Math.random() < 0.28) {
      const idx = Math.floor(Math.random() * loser.statGear.length);
      const [betItem] = loser.statGear.splice(idx, 1);
      if (!winner.statGear) winner.statGear = [];
      if (!winner.statGear.some((g) => g.id === betItem.id)) {
        winner.statGear.push(betItem);
        betNote += ` + [${betItem.name}]`;
      }
    }
  }

  addThought(
    winner,
    `${wasRivalMatch ? 'Bati meu rival' : 'Venci um duelo contra'} ${loser.name}${betNote}!`,
    state.day
  );
  addThought(
    loser,
    `${wasRivalMatch ? 'Perdi para meu rival' : 'Perdi um duelo contra'} ${winner.name}. Vou treinar mais!`,
    state.day
  );
  addLog(
    state,
    wasRivalMatch ? 'legend' : 'info',
    `${wasRivalMatch ? 'DUELO DE RIVAIS' : 'Duelo'}: ${winner.name} venceu ${loser.name}${betNote}${tax > 0 ? ` (taxa parque: ${tax}o)` : ''}.`,
    winner.id,
    'visitor'
  );
  addFloat(state, winner.x, winner.y, wasRivalMatch ? `Venceu Rival!` : `Venceu Duelo!`, '#f4d36e', 44);
  spawnParticles(state, winner.x, winner.y, 'sparkle', wasRivalMatch ? 10 : 6, '#f5d061');
  levelUpIfReady(state, winner);
  winner.activityTimer = 1.4;
  loser.activityTimer = 1.4;
}

function resolveAnimalHunt(state: GameState, hunter: Visitor, animal: WildAnimal) {
  if (!state.huntStats) state.huntStats = getDefaultHuntStats();
  hunter.huntingAnimalId = null;
  if (!Array.isArray(state.animals)) return;
  const stillExists = state.animals.find((x) => x.id === animal.id);
  if (!stillExists) {
    state.huntStats.failuresNoPrey += 1;
    addThought(hunter, `A presa fugiu antes que eu chegasse...`, state.day);
    return;
  }

  // Group bonus! Allies nearby make hunting much easier
  const helpers = state.visitors.filter(
    (o) =>
      o.alive &&
      !o.inBoat &&
      o.id !== hunter.id &&
      (o.partyId && o.partyId === hunter.partyId
        ? Math.hypot(o.x - animal.x, o.y - animal.y) < 5.2
        : Math.hypot(o.x - animal.x, o.y - animal.y) < 3.0)
  );
  const isGroup = helpers.length > 0;
  const classBonus = hunter.advClass === 'Caçador' ? 3 : hunter.advClass === 'Atirador' ? 2 : 0;
  const factionHuntBonus = hunter.faction === 'mata' ? 2 : 0;
  const groupBonus = Math.min(6, helpers.length * 2);
  const dc = (animal.kind === 'coelho' ? 11 : 13) + (animal.tier - 1) * 2;
  const roll = recordDiceRoll(
    state,
    hunter,
    `Caçar ${animal.name}`,
    'destreza',
    dc,
    classBonus + groupBonus + factionHuntBonus,
    isGroup
  );

  if (roll.success) {
    state.huntStats.successes += 1;
    const meatGain = (animal.kind === 'alce' ? 2 : 1) + (animal.tier >= 3 ? 1 : 0);
    const renownGain = (animal.kind === 'alce' ? 4 : 2) + animal.renown + animal.tier * 2;
    const goldDrop = animal.tier >= 2 ? animal.tier * 12 + animal.renown * 3 : 0;
    hunter.rawMeat = (hunter.rawMeat || 0) + meatGain;
    hunter.animalsHunted = (hunter.animalsHunted || 0) + 1;
    hunter.renown = (hunter.renown || 0) + renownGain;
    hunter.prestige += renownGain;
    hunter.xp += 28 + animal.tier * 18;
    hunter.mood = clamp(hunter.mood + 12, 0, 100);
    if (goldDrop > 0) {
      grantVisitorGold(state, hunter, goldDrop, `Troféu de ${animal.name}`);
    }
    state.animals = state.animals.filter((x) => x.id !== animal.id);
    addFloat(state, hunter.x, hunter.y, `Caçou ${animal.name}! +${meatGain}🍖`, '#9bf07f', 44);
    spawnParticles(state, animal.x, animal.y, 'sparkle', 6, '#f4c95d');
    if (animal.tier >= 2) {
      addLog(
        state,
        'victory',
        `${hunter.name} abateu o lendário ${animal.name} (+${renownGain} renome${goldDrop > 0 ? `, +${goldDrop}o` : ''})!`,
        hunter.id,
        'visitor'
      );
      if (animal.tier >= 3) {
        grantEarnedTitle(state, hunter, 'Caçador Lendário', 3);
      }
    }
    addThought(
      hunter,
      `Abati ${animal.name}${isGroup ? ' em grupo' : ''} (${ATTR_SHORT.destreza} d20:${roll.die}). Preciso de uma fogueira!`,
      state.day
    );
    hunter.desireLabel = 'Assar carne na fogueira';
    levelUpIfReady(state, hunter);
  } else {
    state.huntStats.failuresRoll += 1;
    animal.hiddenTimer = randRange(5, 9);
    animal.fleeCooldown = 4.0;
    addFloat(state, animal.x, animal.y, `Escapou!`, '#f0945b', 38);
    addThought(hunter, `${animal.name} foi ágil demais e se escondeu (d20:${roll.die} < ${dc}).`, state.day);
  }
  hunter.activityTimer = 1.0;
  returnVisitorToNearestPath(state, hunter, 'Voltando ao caminho');
}

function finishBuildingVisit(state: GameState, v: Visitor, b: BuildingInstance) {
  const def = BUILDINGS[b.defId];
  if (!def) return;

  b.occupantIds = b.occupantIds.filter((id) => id !== v.id);
  v.targetBuildingId = null;
  v.inParkActionCount += 1;

  if (isWorkBuilding(def)) {
    const eff = getBuildingEffectiveStats(state, b);
    const wage = eff.workWage;
    const fair = eff.fairWage;
    if (state.resources.gold >= wage) {
      state.resources.gold -= wage;
      grantVisitorGold(state, v, wage, def.shortName);
      b.totalWagesPaid = (b.totalWagesPaid || 0) + wage;
      if (wage > 0) recordGoldTx(state, -wage, 'wage', `Salário: ${getBuildingDisplayName(b)} (${v.name})`);

      const hasLimit = eff.resourceLimit > 0;
      const gainedParts: string[] = [];
      let extractedNow = 0;
      if (eff.workGoldYield > 0) {
        const gain = hasLimit ? Math.min(eff.workGoldYield, eff.resourceRemaining) : eff.workGoldYield;
        if (gain > 0) {
          state.resources.gold += gain;
          b.totalProducedGold = (b.totalProducedGold || 0) + gain;
          b.totalRevenue += gain;
          state.totalRevenue += gain;
          recordGoldTx(state, gain, 'mine_work', `Extração: ${getBuildingDisplayName(b)} (${v.name})`);
          gainedParts.push(`+${gain}o`);
          if (hasLimit) extractedNow += gain;
        }
      }
      if (eff.workMaterialsYield > 0) {
        const gain = hasLimit ? Math.min(eff.workMaterialsYield, eff.resourceRemaining) : eff.workMaterialsYield;
        if (gain > 0) {
          state.resources.materials += gain;
          b.woodGathered = (b.woodGathered || 0) + gain;
          b.totalProducedMaterials = (b.totalProducedMaterials || 0) + gain;
          gainedParts.push(`+${gain}m`);
          if (hasLimit) extractedNow += gain;
        }
      }
      if (eff.workEssenceYield > 0) {
        const gain = hasLimit ? Math.min(eff.workEssenceYield, eff.resourceRemaining) : eff.workEssenceYield;
        if (gain > 0) {
          state.resources.essence += gain;
          b.totalProducedEssence = (b.totalProducedEssence || 0) + gain;
          gainedParts.push(`+${gain}e`);
          if (hasLimit) extractedNow += gain;
        }
      }

      if (gainedParts.length > 0) {
        addFloat(state, b.x, b.y, gainedParts.join(' '), def.accentColor, 44);
      }

      // Wage satisfaction impact (low wage hurts worker mood!)
      if (wage < fair) {
        const drop = clamp(Math.round((fair - wage) * 0.8), 3, 14);
        v.mood = clamp(v.mood - drop, 5, 100);
        addThought(v, `Trabalhei em ${def.shortName} por apenas ${wage}o (justo: ${fair}o). Salário muito baixo!`, state.day);
      } else {
        v.mood = clamp(v.mood + (wage >= fair + 6 ? 6 : 2), 5, 100);
        addThought(v, `Trabalhei em ${def.shortName} (${gainedParts.join(' ')}) e recebi ${wage}o!`, state.day);
      }

      v.energy = clamp(v.energy - 8, 5, 100);
      v.hunger = clamp(v.hunger + 6, 0, 100);

      // Work hazard (ambush in woods / cave-in in mines / arcane surge in channeler)
      const danger = def.workDanger ?? def.woodDanger ?? 0;
      if (danger > 0 && Math.random() < danger) {
        const diff = DIFFICULTIES[state.difficulty];
        const hazardAttr: AttributeKey =
          def.id === 'canalizador_arcano' ? 'inteligencia' : def.woodYield ? 'destreza' : 'constituicao';
        const evade = recordDiceRoll(state, v, `Imprevisto em ${def.shortName}`, hazardAttr, 11);
        const rawDmg = Math.round(randRange(6, 16) * diff.lethalityMult);
        const dmg = evade.success ? Math.max(2, Math.round(rawDmg * 0.4)) : rawDmg;
        v.hp = Math.max(8, v.hp - dmg);
        v.xp += 32;
        addFloat(state, b.x, b.y, evade.success ? `Esquivou! -${dmg} HP` : `Acidente! -${dmg} HP`, '#f0945b', 50);
        addThought(v, `Sofri um imprevisto trabalhando em ${def.shortName}!`, state.day);
        levelUpIfReady(state, v);
      } else {
        v.xp += 26;
        levelUpIfReady(state, v);
      }

      // Finite reserve depletion warning (50%) & ruin dungeon conversion (100%)
      if (hasLimit && extractedNow > 0) {
        const prevExtracted = getBuildingResourceExtracted(b, def);
        const nextExtracted = Math.min(eff.resourceLimit, prevExtracted + extractedNow);
        b.resourceExtracted = nextExtracted;
        const unitLabel = def.resourceUnit || '';
        const remaining = Math.max(0, eff.resourceLimit - nextExtracted);

        if (!b.resourceHalfWarned && nextExtracted >= eff.resourceLimit * 0.5 && remaining > 0) {
          b.resourceHalfWarned = true;
          addLog(
            state,
            'warning',
            `Atenção: ${getBuildingDisplayName(b)} chegou à metade dos recursos (${nextExtracted}/${eff.resourceLimit}${unitLabel}). Menos aventureiros poderão extrair ao mesmo tempo!`,
            b.id,
            'building'
          );
          addFloat(state, b.x, b.y - 0.35, '⚠ Metade da reserva!', '#f59e0b', 52);
          sound.error();
        }

        if (remaining <= 0 && def.ruinDungeonId && BUILDINGS[def.ruinDungeonId]) {
          const oldName = getBuildingDisplayName(b);
          const ruinDef = BUILDINGS[def.ruinDungeonId];
          b.defId = ruinDef.id;
          b.isConvertedRuins = true;
          b.convertedAtDay = state.day;
          b.mergeTier = 1;
          b.fee = ruinDef.defaultFee;
          b.isOpen = true;
          b.woodWage = undefined;
          b.extraFloors = 0;
          b.bossLevelBonus = 0;
          b.treasureLevel = 0;
          b.trapLevel = 0;
          b.clears = 0;
          b.failures = 0;
          b.deaths = 0;
          b.resourceExtracted = undefined;
          b.resourceHalfWarned = undefined;
          b.raidFlash = 1.4;

          // Safely eject any remaining workers & cancel pending workers walking to this site
          for (const occId of [...b.occupantIds]) {
            const worker = state.visitors.find((x) => x.id === occId);
            if (worker) {
              const exitSpot = getAdjacentWalkable(state, b.x, b.y);
              worker.x = exitSpot.x + randRange(-0.18, 0.18);
              worker.y = exitSpot.y + randRange(-0.18, 0.18);
              worker.targetBuildingId = null;
              worker.state = 'WANDERING';
              worker.activityTimer = 1.0;
              worker.activityLabel = 'Fugindo da ruína';
              addThought(worker, `${oldName} esgotou e virou a masmorra ${ruinDef.name}!`, state.day);
            }
          }
          b.occupantIds = [];
          for (const walker of state.visitors) {
            if (walker.state === 'WALKING_TO_BUILDING' && walker.targetBuildingId === b.id) {
              walker.targetBuildingId = null;
              walker.state = 'WANDERING';
              walker.path = [];
              walker.activityTimer = 0.8;
              walker.activityLabel = 'Local virou masmorra';
            }
          }

          const ruinStats = getDungeonEffectiveStats(b, state.day);
          addThought(v, `Fui o último trabalhador! ${oldName} colapsou em ${ruinDef.name}!`, state.day);
          spawnParticles(state, b.x, b.y, 'smoke', 16, ruinDef.accentColor);
          addFloat(state, b.x, b.y - 0.3, `${ruinDef.name} Nv.${ruinStats.bossLevel}!`, '#f59e0b', 58);
          addLog(
            state,
            'warning',
            `${oldName} esgotou todos os recursos e virou "${ruinDef.name}" (${ruinStats.floors} and., Chefe Nv.${ruinStats.bossLevel}, escalada pelo Dia ${state.day})!`,
            b.id,
            'building'
          );
          sound.unlockDungeon();
          recalculateParkPrestige(state);
        }
      }
    } else {
      v.mood = clamp(v.mood - 6, 5, 100);
      addThought(v, `O parque está sem ouro para pagar meu salário em ${def.shortName}.`, state.day);
    }
  } else if (def.isClanBuilding && b.clanId) {
    const clan = getClanById(state, b.clanId);
    if (clan) {
      if (def.id === 'sede_cla') {
        const switching = !!v.clanId && v.clanId !== clan.id;
        if (!v.clanId || (switching && v.clanWantsSwitch)) {
          if (v.gold >= clan.enlistFee) {
            const oldClan = v.clanId ? getClanById(state, v.clanId) : null;
            v.gold -= clan.enlistFee;
            clan.treasury += clan.enlistFee;
            v.clanId = clan.id;
            v.clanJoinedAtDay = state.day;
            v.clanLoyalty = 84;
            v.clanWantsSwitch = false;
            v.clanSwitchCooldown = state.day + 2;
            v.cloakColor = clan.color;
            v.mood = clamp(v.mood + 14, 0, 100);
            addFloat(state, b.x, b.y, `⚑ ${clan.name}`, clan.color, 52);
            addThought(
              v,
              oldClan
                ? `Deixei ${oldClan.name} e me alistei em ${clan.name} (${clan.enlistFee}o)!`
                : `Me alistei no clã ${clan.name} pela taxa de ${clan.enlistFee}o!`,
              state.day
            );
            addLog(
              state,
              'info',
              oldClan
                ? `${v.name} deixou ${oldClan.name} e se alistou em ${clan.name} (+${clan.enlistFee}o ao cofre do clã).`
                : `${v.name} se alistou no clã ${clan.name} (+${clan.enlistFee}o ao cofre do clã).`,
              v.id,
              'visitor'
            );
            sound.coin();
            recalculateClanPrestige(state);
          }
        } else {
          v.mood = clamp(v.mood + 8, 0, 100);
          v.energy = clamp(v.energy + 22, 0, 100);
          addThought(v, `Descansei e conversei com irmãos de ${clan.name}.`, state.day);
        }
      } else if (def.id === 'estandarte_cla') {
        v.mood = clamp(v.mood + 20, 0, 100);
        v.clanLoyalty = clamp((v.clanLoyalty ?? 75) + 12, 0, 100);
        addThought(v, `O Estandarte de ${clan.name} inspirou minha coragem!`, state.day);
      } else if (def.id === 'quartel_cla') {
        v.xp += 55;
        v.mood = clamp(v.mood + 10, 0, 100);
        levelUpIfReady(state, v);
        addThought(v, `Treinei técnicas de guerra no Salão de ${clan.name}!`, state.day);
      } else if (def.id === 'camara_tesouro_cla') {
        v.mood = clamp(v.mood + 18, 0, 100);
        v.clanLoyalty = clamp((v.clanLoyalty ?? 75) + 16, 0, 100);
        addThought(v, `A Cidadela Dourada de ${clan.name} me dá orgulho!`, state.day);
      }
    }
  } else if (def.category === 'camp') {
    if (def.id === 'fogueira') {
      v.energy = clamp(v.energy + 36, 0, 100);
      v.hp = clamp(v.hp + v.maxHp * 0.28, 0, v.maxHp);
      if ((v.rawMeat || 0) > 0) {
        const cooked = v.rawMeat;
        v.rawMeat = 0;
        v.cookedMeals = (v.cookedMeals || 0) + cooked;
        addFloat(state, b.x, b.y, `Assou ${cooked} refeição!`, '#ffb366', 48);
        addThought(v, `Assei ${cooked} carne(s) de caça na fogueira!`, state.day);
      }
      if ((v.cookedMeals || 0) > 0 && v.hunger > 30) {
        v.cookedMeals -= 1;
        v.hunger = clamp(v.hunger - 62, 0, 100);
      } else {
        v.hunger = clamp(v.hunger - 22, 0, 100);
      }
      v.mood = clamp(v.mood + 14, 0, 100);
      addThought(v, 'Boa fogueira e prosa com o bando!', state.day);
    } else if (def.id === 'tenda') {
      v.energy = clamp(v.energy + 58, 0, 100);
      v.hp = v.maxHp;
      v.mood = clamp(v.mood + 16, 0, 100);
      addThought(v, 'Sono reparador na tenda. Pronto para outra aventura.', state.day);
    } else if (def.id === 'estalagem') {
      v.energy = 100;
      v.hunger = 0;
      v.hp = v.maxHp;
      v.mood = clamp(v.mood + 26, 0, 100);
      addFloat(state, b.x, b.y, 'Refeição & Sono!', '#ffd066', 44);
      addThought(v, 'Banquete quente e cama macia na Estalagem!', state.day);
    } else if (def.id === 'taberna') {
      v.energy = clamp(v.energy + 48, 0, 100);
      v.hunger = clamp(v.hunger - 68, 0, 100);
      v.hp = clamp(v.hp + v.maxHp * 0.35, 0, v.maxHp);
      v.mood = clamp(v.mood + 26, 0, 100);
      addFloat(state, b.x, b.y, 'Caneca & Prato!', '#ffd066', 44);
      if (v.gold < 110 && Math.random() < 0.65) {
        addThought(v, 'Bebi uma caneca dourada na Taberna e aceitei um contrato no mural!', state.day);
        sendVisitorOnQuest(state, v);
        return;
      } else if (Math.random() < 0.45) {
        const chaCheck = recordDiceRoll(state, v, 'Negociar contrato na Taberna', 'carisma', 11);
        const bountyBase = Math.round(randRange(30, 65) + v.level * 6);
        const bounty = chaCheck.success ? Math.round(bountyBase * 1.35) : bountyBase;
        grantVisitorGold(state, v, bounty, 'Contrato da Taberna');
        v.xp += 18;
        levelUpIfReady(state, v);
        addFloat(state, b.x, b.y, `Contrato +${bounty}o`, '#ffe082', 54);
        addThought(v, `Cumpri um bico do mural da Taberna e ganhei ${bounty}o!`, state.day);
      } else {
        addThought(v, 'Cerveja amanteigada, refeição e boas histórias no Barril Dourado!', state.day);
      }
    } else {
      v.hunger = 0;
      v.energy = clamp(v.energy + 28, 0, 100);
      v.hp = clamp(v.hp + v.maxHp * 0.2, 0, v.maxHp);
      v.mood = clamp(v.mood + 18, 0, 100);
      addThought(v, 'O ensopado da cozinha de campanha está impecável!', state.day);
    }
  } else if (def.isBoatDock) {
    // Sell a fishing rod if visitor lacks one and can afford it
    if (!v.hasFishingRod && v.gold >= 22) {
      v.gold -= 22;
      v.hasFishingRod = true;
      b.totalRevenue += 22;
      state.resources.gold += 22;
      state.totalRevenue += 22;
      recordGoldTx(state, 22, 'fee', `Vara de Pesca (${v.name})`);
      addFloat(state, b.x, b.y, '+Vara de Pesca', '#7fd8ff', 48);
      addThought(v, 'Comprei uma vara de pesca no Cais!', state.day);
    }
    const waterAdj = getAdjacentWaterTile(state, b.x, b.y);
    if (waterAdj) {
      const awakened = getAwakenedTurtle(state);
      const goToTurtle = !!(awakened && awakened.slots.length > 0 && Math.random() < 0.72);
      v.inBoat = true;
      v.boatReturning = false;
      v.targetTurtleId = goToTurtle ? awakened!.id : null;
      v.boatTimer = goToTurtle ? 45 : randRange(18, 28);
      v.x = waterAdj.x;
      v.y = waterAdj.y;
      v.path = [];
      v.state = 'WANDERING';
      v.activityTimer = 0.2;
      v.activityLabel = goToTurtle ? 'Navegando até a ilha móvel' : 'Navegando de barco';
      v.desireLabel = goToTurtle ? 'Visitar a ilha sobre o casco' : 'Navegar pelas águas';
      v.mood = clamp(v.mood + 16, 0, 100);
      addThought(
        v,
        goToTurtle
          ? 'Parti de barco para visitar o santuário sobre as ondas!'
          : 'Aluguei um barco para explorar as águas do parque!',
        state.day
      );
      return;
    }
  } else if (def.category === 'shop') {
    if (def.shopKind === 'potion') {
      v.potions = Math.min(5, v.potions + 1);
      v.hp = clamp(v.hp + v.maxHp * 0.15, 0, v.maxHp);
      addThought(v, 'Comprei uma poção fresca de cura.', state.day);
    } else if (def.shopKind === 'weapon') {
      v.weaponLevel = Math.min(3, v.weaponLevel + 1);
      v.weaponName = CLASS_INFO[v.advClass].weapons[v.weaponLevel - 1];
      addThought(v, `Nova arma adquirida: ${v.weaponName}!`, state.day);
      spawnParticles(state, b.x, b.y, 'sparkle', 6, '#e68c4c');
    } else if (def.shopKind === 'armor') {
      v.armorLevel = Math.min(3, v.armorLevel + 1);
      v.armorName = CLASS_INFO[v.advClass].armors[v.armorLevel - 1];
      v.maxHp += 18;
      v.hp = Math.min(v.maxHp, v.hp + 18);
      addThought(v, `Nova armadura: ${v.armorName}!`, state.day);
    } else if (def.shopKind === 'mount') {
      v.mountLevel = Math.min(4, v.mountLevel + 1);
      v.mountName = MOUNT_NAMES[v.mountLevel];
      v.prestige += 12;
      addThought(v, `Agora cavalgo com um ${v.mountName}!`, state.day);
    } else if (def.shopKind === 'relics') {
      if (!v.hasFishingRod && Math.random() < 0.55) {
        v.hasFishingRod = true;
        addFloat(state, b.x, b.y, '+Vara de Pesca', '#7fd8ff', 44);
        addThought(v, 'Comprei uma vara de pesca na Loja de Relíquias!', state.day);
      } else {
        const ownedNames = new Set((v.statGear || []).map((g) => g.name));
        const candidates = STAT_GEAR_POOL.filter((g) => !ownedNames.has(g.name));
        if (candidates.length > 0) {
          const item = pick(candidates);
          if (!v.statGear) v.statGear = [];
          v.statGear.push({ id: uid('gear'), ...item });
          if (item.attribute === 'constituicao') {
            v.maxHp += item.bonus * 5;
            v.hp += item.bonus * 5;
          }
          addFloat(state, b.x, b.y, `+${item.name}`, '#d8a6ff', 46);
          addThought(v, `Equipei ${item.name} (+${item.bonus} ${ATTR_SHORT[item.attribute]})!`, state.day);
        }
      }
    }
    v.mood = clamp(v.mood + 10, 0, 100);
  } else if (def.category === 'training') {
    if (def.trainingKind === 'attribute' && def.trainingAttribute) {
      const attr = def.trainingAttribute;
      const curVal = v.attributes?.[attr] ?? 10;
      const dc = clamp(9 + Math.floor((curVal - 8) * 0.7), 8, 18);
      const roll = recordDiceRoll(state, v, `Treinar ${ATTR_SHORT[attr]}`, attr, dc);
      if (roll.success && curVal < 22) {
        if (!v.attributes) v.attributes = rollAttributes3d6();
        v.attributes[attr] = curVal + 1;
        if (attr === 'constituicao') {
          v.maxHp += 8;
          v.hp = Math.min(v.maxHp, v.hp + 8);
        }
        addFloat(state, b.x, b.y, `+1 ${ATTR_SHORT[attr]}!`, '#8ee08a', 46);
        addThought(v, `Meu treino elevou ${ATTR_SHORT[attr]} para ${v.attributes[attr]}!`, state.day);
        spawnParticles(state, b.x, b.y, 'sparkle', 6, def.accentColor);
      } else {
        addThought(v, `Pratiquei ${ATTR_SHORT[attr]} em ${def.shortName} (d20:${roll.die}).`, state.day);
      }
      v.xp += 52;
    } else {
      const match = def.trainingKind === CLASS_INFO[v.advClass].preferredTraining;
      v.xp += match ? 80 : 54;
      addThought(v, `Treino proveitoso em ${def.name}.`, state.day);
    }
    v.energy = clamp(v.energy - 14, 10, 100);
    v.mood = clamp(v.mood + 9, 0, 100);
    levelUpIfReady(state, v, def.trainingKind);
  } else if (def.category === 'temple') {
    if (def.removesCurse && v.curses.length > 0) {
      v.curses = [];
      addThought(v, `${def.deityName || def.name} purificou minhas maldições!`, state.day);
    }
    if (def.blessingName && def.deity) {
      v.blessings = v.blessings.filter((bl) => bl.deity !== def.deity);
      v.blessings.push({
        deity: def.deity,
        name: def.blessingName,
        powerBonus: def.deity === 'fenix' ? 0.2 : def.deity === 'noctra' ? 0.16 : 0.12,
        defenseBonus: def.deity === 'sylvanis' ? 0.16 : def.deity === 'solaris' ? 0.14 : 0.08,
        expiresAtDay: state.day + 3,
      });
    }
    v.hp = v.maxHp;
    v.mood = clamp(v.mood + 16, 0, 100);
    spawnParticles(state, b.x, b.y, 'sparkle', 8, def.accentColor);
    if (Math.random() < 0.25) {
      state.resources.essence += 1;
      addFloat(state, b.x, b.y, '+1 Ess.', '#8fe8ff', 42);
    }
  }

  const adj = getAdjacentWalkable(state, b.x, b.y);
  v.x = adj.x + randRange(-0.18, 0.18);
  v.y = adj.y + randRange(-0.18, 0.18);
  v.state = 'WANDERING';
  v.activityTimer = 1.1;
  v.activityLabel = 'Decidindo próximo passo';
}

function chargeGateEntryFee(state: GameState, count: number) {
  const gate = state.buildings.find((b) => b.defId === 'portao_real');
  if (!gate || count <= 0) return;
  const fee = Math.max(0, Math.round(gate.fee || 0));
  if (fee <= 0) return;
  const total = fee * count;
  state.resources.gold += total;
  gate.totalRevenue += total;
  gate.totalVisits += count;
  state.totalRevenue += total;
  recordGoldTx(state, total, 'gate', `Taxa de Entrada (${count} herói${count > 1 ? 's' : ''})`);
  addFloat(state, state.gatePos.x, state.gatePos.y, `+${formatGold(total)}`, '#f5d276', 44);
}

export interface VisitorAttractionBreakdown {
  attraction: number;
  prestigeFactor: number;
  ratingFactor: number;
  gatePriceFactor: number;
  challengeFactor: number;
  fairGateFee: number;
  maxPop: number;
  nextIntervalMin: number;
  nextIntervalMax: number;
  partyChance: number;
  bigPartyChance: number;
}

/**
 * Evaluates how appealing the park is to incoming adventurers using prestige,
 * reputation (parkRating), entrance gate fee fairness, available challenges,
 * and escalating hidden crowd thresholds (up to 500 visitors).
 */
export function computeVisitorAttraction(state: GameState): VisitorAttractionBreakdown {
  const prestige = Math.max(0, state.parkPrestige || 0);
  const rating = clamp(state.parkRating ?? 65, 0, 100);
  const gate = state.buildings.find((b) => b.defId === 'portao_real');
  const gateFee = Math.max(0, Math.round(gate?.fee || 0));

  const openUnlocked = state.buildings.filter(
    (b) => b.isOpen && state.tiles[b.y]?.[b.x]?.unlocked && !BUILDINGS[b.defId]?.isSpecial
  );
  const openNonDecor = openUnlocked.filter((b) => BUILDINGS[b.defId]?.category !== 'decor').length;
  const openDungeons = openUnlocked.filter((b) => BUILDINGS[b.defId]?.category === 'dungeon');
  const campCount = openUnlocked.filter((b) => BUILDINGS[b.defId]?.category === 'camp').length;
  const clanHallBuildings = openUnlocked.filter((b) => b.defId === 'sede_cla' && !!b.clanId);
  const clanHallCount = clanHallBuildings.length;
  const activeMonsters = state.monsters.filter((m) => m.respawnTimer <= 0).length;

  // High-level dungeon check (for 200+ crowd selectivity)
  const highLevelDungeonCount = openDungeons.filter((d) => {
    const dDef = BUILDINGS[d.defId];
    const dStats = getDungeonEffectiveStats(d, state.day);
    const minLv =
      (dStats.recommendedMinLevel || dDef?.recommendedMinLevel || 1) +
      Math.floor((d.extraFloors || 0) * 0.5);
    return minLv >= 5 || dStats.bossLevel >= 6 || dStats.floors >= 4;
  }).length;

  // Turtle Island unlocked check (for 300+ crowd selectivity — silent rule)
  const hasTurtleIsland = !!state.seaUnlocked && !!getAwakenedTurtle(state);

  // Active multi-clan dungeon warfare check (for 400..500 crowd selectivity — silent rule)
  const clans = state.clans || [];
  const activeClanIds = new Set(
    clanHallBuildings
      .map((b) => b.clanId)
      .filter((cid): cid is string => !!cid && clans.some((c) => c.id === cid))
  );
  const conqueredDungeons = openDungeons.filter(
    (d) => !!d.clanId && clans.some((c) => c.id === d.clanId)
  );
  const clansHoldingDungeons = new Set(conqueredDungeons.map((d) => d.clanId!)).size;
  const hasActiveClanWar =
    activeClanIds.size >= 4 &&
    clansHoldingDungeons >= 3 &&
    conqueredDungeons.length >= 4;

  // 1. Prestige factor (0.05 .. 1.95)
  const prestigeFactor = clamp(Math.pow(prestige / 180, 0.72), 0.05, 1.95);

  // 2. Reputation / satisfaction factor (0.1 .. 1.3)
  const ratingFactor = clamp(rating / 80, 0.1, 1.3);

  // 3. Gate entrance price fairness vs park value
  const fairGateFee = clamp(Math.round(12 + prestige / 26 + openNonDecor * 1.4), 12, 95);
  const feeRatio = fairGateFee > 0 ? gateFee / fairGateFee : 1;
  let gatePriceFactor: number;
  if (gateFee <= 0) gatePriceFactor = 1.38;
  else if (feeRatio <= 0.65) gatePriceFactor = 1.28;
  else if (feeRatio <= 1.05) gatePriceFactor = 1.06;
  else if (feeRatio <= 1.45) gatePriceFactor = 0.78;
  else if (feeRatio <= 1.95) gatePriceFactor = 0.48;
  else gatePriceFactor = 0.24;

  // 4. Challenges (dungeons, floor variety, active monsters & clan rivalries)
  const floorSum = openDungeons.reduce((s, d) => s + (BUILDINGS[d.defId]?.floors || 1), 0);
  const tierVariety = new Set(openDungeons.map((d) => BUILDINGS[d.defId]?.recommendedMinLevel || 1)).size;
  let challengeFactor = 0.48;
  if (openDungeons.length > 0) {
    challengeFactor =
      0.72 +
      Math.min(0.45, openDungeons.length * 0.11) +
      Math.min(0.28, floorSum * 0.025) +
      Math.min(0.18, tierVariety * 0.05);
  }
  challengeFactor += Math.min(0.2, activeMonsters * 0.045);
  if (clans.length > 0 && clanHallCount > 0) challengeFactor += 0.12;
  challengeFactor += Math.min(0.22, clansHoldingDungeons * 0.06);
  challengeFactor = clamp(challengeFactor, 0.42, 1.95);

  const baseAppeal = (0.46 + prestigeFactor * 0.92) * (0.42 + ratingFactor * 0.82);
  const attraction = clamp(baseAppeal * gatePriceFactor * challengeFactor, 0.18, 4.5);

  // Silent tiered population ceiling (up to 500 alive adventurers)
  let tierCeiling = 80;
  if (rating >= 58 && prestige >= 90) {
    tierCeiling = 199;
  }
  if (rating >= 75 && highLevelDungeonCount >= 2) {
    tierCeiling = 299;
    if (hasTurtleIsland) {
      tierCeiling = 399;
      if (hasActiveClanWar && rating >= 78) {
        tierCeiling = 500;
      }
    }
  }

  // Soft target population inside the unlocked tier ceiling
  const basePop =
    12 +
    prestige / 6 +
    campCount * 4 +
    clanHallCount * 8 +
    openDungeons.length * 6 +
    conqueredDungeons.length * 8;
  const turtleBonus = hasTurtleIsland ? 120 : 0;
  const clanWarBonus = hasActiveClanWar ? 140 : clansHoldingDungeons * 15;
  const rawMaxPop = Math.round(
    (basePop + turtleBonus + clanWarBonus) * clamp(0.45 + attraction * 0.55, 0.45, 1.55)
  );
  const maxPop = clamp(Math.min(rawMaxPop, tierCeiling), 6, 500);

  // Spawn interval shrinks strongly for booming parks so filling toward 200-500 feels lively
  const alive = state.visitors.filter((v) => v.alive).length;
  const crowdingDrag = alive >= 300 ? 0.92 : alive >= 200 ? 0.96 : 1.0;
  const effectiveAttr = Math.max(0.18, attraction * crowdingDrag);
  const nextIntervalMin = clamp(Math.round((13.5 / Math.pow(effectiveAttr, 0.95)) * 10) / 10, 1.0, 24);
  const nextIntervalMax = clamp(Math.round((19.5 / Math.pow(effectiveAttr, 0.9)) * 10) / 10, 2.2, 34);

  const partyChance = clamp(0.22 + attraction * 0.24, 0.18, 0.85);
  const bigPartyChance = clamp((attraction - 0.75) * 0.28, 0, 0.65);

  return {
    attraction,
    prestigeFactor,
    ratingFactor,
    gatePriceFactor,
    challengeFactor,
    fairGateFee,
    maxPop,
    nextIntervalMin,
    nextIntervalMax,
    partyChance,
    bigPartyChance,
  };
}

function canAdventurerAcceptEntry(state: GameState, alive: number): boolean {
  if (alive >= 500) return false;
  const rating = clamp(state.parkRating ?? 65, 0, 100);
  const prestige = Math.max(0, state.parkPrestige || 0);

  // 0..79: accepts baseline park appeal
  if (alive < 80) return true;

  // 80..199: demands steadily better reputation & prestige as crowd grows
  const midNeedRating = 58 + ((alive - 80) / 120) * 16; // 58 -> 74
  const midNeedPrestige = 90 + ((alive - 80) / 120) * 90; // 90 -> 180
  if (alive < 200) {
    return rating >= midNeedRating && prestige >= midNeedPrestige;
  }

  // 200+: high satisfaction + at least 2 high-level open dungeons
  const openDungeons = state.buildings.filter(
    (b) =>
      b.isOpen &&
      state.tiles[b.y]?.[b.x]?.unlocked &&
      BUILDINGS[b.defId]?.category === 'dungeon'
  );
  const highLevelCount = openDungeons.filter((d) => {
    const dDef = BUILDINGS[d.defId];
    const dStats = getDungeonEffectiveStats(d, state.day);
    const minLv =
      (dStats.recommendedMinLevel || dDef?.recommendedMinLevel || 1) +
      Math.floor((d.extraFloors || 0) * 0.5);
    return minLv >= 5 || dStats.bossLevel >= 6 || dStats.floors >= 4;
  }).length;
  if (rating < 75 || highLevelCount < 2) return false;

  // 300+: Turtle Island must be unlocked
  if (alive >= 300) {
    const hasTurtleIsland = !!state.seaUnlocked && !!getAwakenedTurtle(state);
    if (!hasTurtleIsland) return false;
  }

  // 400..499 (pushing to 500): many clans actively disputing dungeon dominions
  if (alive >= 400) {
    if (rating < 78) return false;
    const clans = state.clans || [];
    const activeClanIds = new Set(
      state.buildings
        .filter(
          (b) =>
            b.defId === 'sede_cla' &&
            b.isOpen &&
            state.tiles[b.y]?.[b.x]?.unlocked &&
            !!b.clanId &&
            clans.some((c) => c.id === b.clanId)
        )
        .map((b) => b.clanId!)
    );
    const conqueredDungeons = openDungeons.filter(
      (d) => !!d.clanId && clans.some((c) => c.id === d.clanId)
    );
    const clansHoldingDungeons = new Set(conqueredDungeons.map((d) => d.clanId!)).size;
    if (activeClanIds.size < 4 || clansHoldingDungeons < 3 || conqueredDungeons.length < 4) {
      return false;
    }
  }

  return true;
}

function spawnIncomingVisitors(state: GameState) {
  const alive = state.visitors.filter((v) => v.alive).length;
  const appeal = computeVisitorAttraction(state);
  if (alive >= appeal.maxPop || !canAdventurerAcceptEntry(state, alive)) return;

  const remainingSlots = appeal.maxPop - alive;
  const roll = Math.random();
  let entered = 0;

  if (remainingSlots >= 2 && roll < appeal.partyChance) {
    const party = createParty(state, false);
    const wantsBig = remainingSlots >= 3 && Math.random() < appeal.bigPartyChance;
    let targetCount = 2;
    if (wantsBig) {
      if (appeal.attraction >= 2.2 && remainingSlots >= 6 && Math.random() < 0.35) targetCount = 6;
      else if (appeal.attraction >= 1.8 && remainingSlots >= 5 && Math.random() < 0.45) targetCount = 5;
      else if (remainingSlots >= 4 && Math.random() < 0.4) targetCount = 4;
      else targetCount = 3;
    }
    const count = Math.min(remainingSlots, targetCount);
    for (let i = 0; i < count; i++) {
      const v = createVisitor(state, 'Aprendiz', party.id);
      party.memberIds.push(v.id);
      state.visitors.push(v);
      entered += 1;
    }
    addLog(state, 'info', `O bando iniciante "${party.name}" adentrou os portões (${count} heróis, Nv. 1).`, party.id, 'party');
  } else {
    const v = createVisitor(state, 'Aprendiz', null);
    state.visitors.push(v);
    entered += 1;
  }

  chargeGateEntryFee(state, entered);
  const newAlive = state.visitors.filter((v) => v.alive).length;
  if (newAlive > (state.peakVisitors || 0)) state.peakVisitors = newAlive;
  checkBadges(state);
}

export function closeAndEmptyPark(state: GameState) {
  if (state.gameOver || state.parkClosed) return;
  state.parkClosed = true;
  if (!Array.isArray(state.closedRoster)) state.closedRoster = [];

  for (const b of state.buildings) {
    b.occupantIds = [];
  }

  for (const v of state.visitors) {
    if (!v.alive) continue;
    // Remove boat gently so they can walk out immediately
    if (v.inBoat) {
      v.inBoat = false;
      v.boatReturning = false;
      v.boatTimer = 0;
      const dry = getAdjacentWalkable(state, Math.round(v.x), Math.round(v.y));
      v.x = dry.x;
      v.y = dry.y;
    }
    v.state = 'LEAVING';
    v.wantsToLeave = false;
    v.targetBuildingId = null;
    v.huntingMonsterId = null;
    v.huntingAnimalId = null;
    v.duelOpponentId = null;
    v.raidGroupIds = [];
    v.activityLabel = 'Saindo (parque fechado)';
    v.desireLabel = 'Aguardando reabertura';
    const pathOut = findPath(state, v.x, v.y, state.gatePos.x, state.gatePos.y, true);
    v.path = pathOut;
  }

  addLog(
    state,
    'info',
    'Parque fechado para reforma! Aventureiros saindo. Dias, manutenção e gastos foram pausados.'
  );
  sound.build();
}

export function evacuateParkImmediately(state: GameState) {
  if (!state.parkClosed) {
    closeAndEmptyPark(state);
  }
  if (!Array.isArray(state.closedRoster)) state.closedRoster = [];
  for (const b of state.buildings) {
    b.occupantIds = [];
  }
  const remaining: Visitor[] = [];
  for (const v of state.visitors) {
    if (v.alive) {
      v.inBoat = false;
      v.boatReturning = false;
      v.boatTimer = 0;
      v.path = [];
      v.targetBuildingId = null;
      v.huntingMonsterId = null;
      v.huntingAnimalId = null;
      v.duelOpponentId = null;
      v.raidGroupIds = [];
      v.wantsToLeave = false;
      v.state = 'WANDERING';
      state.closedRoster.push(v);
    } else {
      remaining.push(v);
    }
  }
  state.visitors = remaining;
  addLog(state, 'info', 'Todos os aventureiros saíram com segurança. O parque está vazio para reforma.');
  sound.build();
}

export function reopenPark(state: GameState) {
  if (!state.parkClosed) return;
  state.parkClosed = false;
  state.paused = false;

  // Resume any visitors still walking out
  for (const v of state.visitors) {
    if (!v.alive) continue;
    if (v.state === 'LEAVING') {
      v.state = 'WANDERING';
      v.wantsToLeave = false;
      v.activityLabel = 'Explorando novamente!';
      v.desireLabel = 'Explorar masmorras e caçar';
      v.activityTimer = randRange(0.4, 1.4);
      v.path = [];
    }
  }

  // Bring safely evacuated adventurers back through the Portão Real
  const roster = Array.isArray(state.closedRoster) ? state.closedRoster : [];
  if (roster.length > 0) {
    const entry = getAdjacentWalkable(state, state.gatePos.x, state.gatePos.y);
    for (const v of roster) {
      v.x = entry.x + randRange(-0.4, 0.4);
      v.y = Math.max(0, entry.y + randRange(-0.5, 0.1));
      v.state = 'WANDERING';
      v.wantsToLeave = false;
      v.path = [];
      v.activityLabel = 'Retornou após reabertura!';
      v.desireLabel = 'Explorar masmorras e caçar';
      v.activityTimer = randRange(0.5, 2.2);
      state.visitors.push(v);
    }
    state.closedRoster = [];
  }

  state.nextVisitorTimer = Math.min(state.nextVisitorTimer, 4);
  addLog(state, 'info', 'Parque reaberto! Os dias voltaram a contar e os aventureiros retornaram.');
  sound.expand();
}

export function stepSimulation(state: GameState, rawDt: number) {
  if (state.gameOver) return;
  const dt = Math.min(rawDt, 0.08) * (state.paused ? 0 : state.speed);

  // Calm remodeling mode: zero day progress, zero upkeep, zero spending, zero combat/hunger!
  if (state.parkClosed) {
    const animDt = Math.min(rawDt, 0.08);
    if (!Array.isArray(state.closedRoster)) state.closedRoster = [];
    const stillHere: Visitor[] = [];
    for (const v of state.visitors) {
      if (!v.alive) {
        stillHere.push(v);
        continue;
      }
      const nearGate = Math.hypot(v.x - state.gatePos.x, v.y - state.gatePos.y) <= 2.3;
      if (nearGate) {
        v.path = [];
        v.targetBuildingId = null;
        v.state = 'WANDERING';
        v.wantsToLeave = false;
        state.closedRoster.push(v);
        continue;
      }
      if (v.path.length > 0) {
        const next = v.path[0];
        const dx = next.x - v.x;
        const dy = next.y - v.y;
        const dist = Math.hypot(dx, dy);
        const step = 2.6 * animDt;
        if (dist <= step) {
          v.x = next.x;
          v.y = next.y;
          v.path.shift();
        } else {
          v.x += (dx / dist) * step;
          v.y += (dy / dist) * step;
        }
        v.facing = dx - dy >= 0 ? 1 : -1;
        v.walkPhase += animDt * 6.5;
      } else {
        const toGate = findPath(state, v.x, v.y, state.gatePos.x, state.gatePos.y, true);
        if (toGate.length > 0) {
          v.path = toGate;
        } else {
          // Safely exit if surrounded by player edits during remodeling
          v.path = [];
          v.state = 'WANDERING';
          v.wantsToLeave = false;
          state.closedRoster.push(v);
          continue;
        }
      }
      stillHere.push(v);
    }
    state.visitors = stillHere;

    // Keep giant sea turtles drifting calmly even while remodeling
    updateGiantTurtles(state, animDt * 0.5);

    // Keep visual feedback particles/floating texts decaying smoothly while building
    for (const ft of state.floatingTexts) {
      ft.life += animDt;
      ft.z += animDt * 18;
    }
    state.floatingTexts = state.floatingTexts.filter((ft) => ft.life < ft.maxLife);
    for (const p of state.particles) {
      p.life += animDt;
      p.x += p.vx * animDt;
      p.y += p.vy * animDt;
      p.z += p.vz * animDt;
      p.alpha = 1 - p.life / p.maxLife;
    }
    state.particles = state.particles.filter((p) => p.life < p.maxLife);
    if (state.lightningEffects && state.lightningEffects.length > 0) {
      for (const fx of state.lightningEffects) fx.life += animDt;
      state.lightningEffects = state.lightningEffects.filter((fx) => fx.life < fx.maxLife);
    }
    return;
  }

  if (dt <= 0) return;

  state.timeElapsed += dt;
  state.dayProgress += dt / DAY_DURATION_SEC;

  // Update colossal sea turtles in the outer ocean ring
  updateGiantTurtles(state, dt);

  // Update wild animals (agility, hiding, aging renown)
  updateWildAnimals(state, dt);

  // Ambient particles & passive production (mines, gem mines, arcane channelers, wildlife breeders)
  for (const b of state.buildings) {
    if (b.raidFlash > 0) b.raidFlash = Math.max(0, b.raidFlash - dt);
    if (!state.tiles[b.y]?.[b.x]?.unlocked) continue;
    const bDef = BUILDINGS[b.defId];
    if (bDef?.passiveIntervalSec && b.isOpen) {
      const eff = getBuildingEffectiveStats(state, b);
      b.prodTimer = (b.prodTimer ?? eff.passiveIntervalSec) - dt;
      if (b.prodTimer <= 0) {
        b.prodTimer = eff.passiveIntervalSec;
        const mat = eff.passiveMaterials;
        const ess = eff.passiveEssence;
        // Zero ouro passivo: apenas materiais/essência/caça podem ser produzidos passivamente.
        if (mat > 0) {
          state.resources.materials += mat;
          b.totalProducedMaterials = (b.totalProducedMaterials || 0) + mat;
        }
        if (ess > 0) {
          state.resources.essence += ess;
          b.totalProducedEssence = (b.totalProducedEssence || 0) + ess;
        }
        if (bDef.wildlifeBreedKind === 'land') {
          const landCount = (state.animals || []).filter((a) => !a.isAquatic).length;
          if (landCount < eff.wildlifeCap) {
            const adj = getAdjacentWalkable(state, b.x, b.y);
            const elkChance = Math.min(0.75, 0.36 + (b.wildlifeLevel || 0) * 0.08 + ((b.mergeTier || 1) - 1) * 0.06);
            const initTier = Math.random() < eff.elderChance ? (Math.random() < 0.28 ? 3 : 2) : 1;
            const spawned = spawnWildAnimalAt(
              state,
              Math.random() < elkChance ? 'alce' : 'coelho',
              adj.x + randRange(-0.2, 0.2),
              adj.y + randRange(-0.2, 0.2),
              b.id,
              initTier
            );
            if (spawned) {
              b.totalSpawnedWildlife = (b.totalSpawnedWildlife || 0) + 1;
              addFloat(state, b.x, b.y, `+${spawned.name}`, '#9bf07f', 44);
            }
          }
        } else if (bDef.wildlifeBreedKind === 'fish') {
          const fishCount = (state.animals || []).filter((a) => a.isAquatic).length;
          if (fishCount < eff.wildlifeCap) {
            // Find any water tile within 5 tiles of the hatchery
            let waterSpot: { x: number; y: number } | null = getAdjacentWaterTile(state, b.x, b.y);
            if (!waterSpot) {
              for (let r = 2; r <= 5 && !waterSpot; r++) {
                for (let dy = -r; dy <= r && !waterSpot; dy++) {
                  for (let dx = -r; dx <= r && !waterSpot; dx++) {
                    const wt = state.tiles[b.y + dy]?.[b.x + dx];
                    if (wt && wt.unlocked && wt.terrain === 'water') waterSpot = { x: wt.x, y: wt.y };
                  }
                }
              }
            }
            if (waterSpot) {
              const initTier = Math.random() < eff.elderChance ? (Math.random() < 0.28 ? 3 : 2) : 1;
              const spawned = spawnWildAnimalAt(state, 'peixe', waterSpot.x, waterSpot.y, b.id, initTier);
              if (spawned) {
                b.totalSpawnedWildlife = (b.totalSpawnedWildlife || 0) + 1;
                addFloat(state, b.x, b.y, `+${spawned.name}`, '#7fd8ff', 44);
              }
            }
          }
        }
        const parts: string[] = [];
        if (mat > 0) parts.push(`+${mat}m`);
        if (ess > 0) parts.push(`+${ess}e`);
        if (parts.length > 0) {
          addFloat(state, b.x, b.y, parts.join(' '), bDef.accentColor, 46);
        }
        spawnParticles(state, b.x, b.y, 'sparkle', 4, bDef.accentColor);
      }
    }
    if (b.defId === 'fogueira' && Math.random() < dt * 7) {
      spawnParticles(state, b.x, b.y, Math.random() < 0.65 ? 'ember' : 'smoke', 1, Math.random() < 0.65 ? '#ff9f43' : '#9c9286');
    } else if (b.defId === 'masmorra_lodo' && Math.random() < dt * 4) {
      spawnParticles(state, b.x, b.y, 'slime', 1, '#79d152');
    } else if ((b.defId === 'biblioteca_magia' || b.defId === 'canalizador_arcano') && Math.random() < dt * 3.2) {
      spawnParticles(state, b.x, b.y, 'sparkle', 1, b.defId === 'canalizador_arcano' ? '#b37dff' : '#78b7ff');
    } else if ((b.defId === 'altar_fenix' || b.defId === 'masmorra_piramide_sol') && Math.random() < dt * 4) {
      spawnParticles(state, b.x, b.y, 'ember', 1, '#ff7340');
    } else if (b.defId === 'cemiterio' && state.visitors.some((v) => !v.alive) && Math.random() < dt * 3) {
      spawnParticles(state, b.x, b.y, 'spirit', 1, '#9be0e8');
    }
  }

  // New day rollover
  if (state.dayProgress >= 1) {
    state.dayProgress -= 1;
    state.day += 1;
    const diff = DIFFICULTIES[state.difficulty];
    let totalUpkeep = 0;
    for (const b of state.buildings) {
      if (!state.tiles[b.y]?.[b.x]?.unlocked) continue;
      const bUpkeep = getBuildingEffectiveStats(state, b).upkeepPerDay;
      if (bUpkeep <= 0) continue;
      b.totalUpkeepPaid = (b.totalUpkeepPaid || 0) + bUpkeep;
      totalUpkeep += bUpkeep;
    }
    // Permite que o saldo fique NEGATIVO por causa da manutenção!
    state.resources.gold = Math.round(state.resources.gold - totalUpkeep);
    if (totalUpkeep > 0) {
      recordGoldTx(state, -totalUpkeep, 'upkeep', `Manutenção diária (Dia ${state.day})`);
    }
    const insolvent = state.resources.gold < 0;
    state.resources.materials += diff.materialGainPerDay;
    if (insolvent) {
      state.bankruptDays = (state.bankruptDays || 0) + 1;
      const remaining = Math.max(0, state.resources.gold - BANKRUPTCY_DEBT_THRESHOLD);
      addLog(
        state,
        'warning',
        `Dia ${state.day}: DÍVIDA! Saldo negativo (${formatGold(state.resources.gold)}) após manutenção de ${formatGold(totalUpkeep)}. Margem até falência (${formatGold(BANKRUPTCY_DEBT_THRESHOLD)}): ${formatGold(remaining)}.`
      );
      for (const v of state.visitors) {
        if (v.alive) v.mood = clamp(v.mood - 6, 0, 100);
      }
      if (!state.isTutorial && state.resources.gold <= BANKRUPTCY_DEBT_THRESHOLD) {
        state.gameOver = true;
        state.gameOverReason = 'bankruptcy';
        state.paused = true;
        state.debtAlertStage = 4;
        addLog(
          state,
          'warning',
          `GAME OVER (FALÊNCIA): A dívida atingiu ${formatGold(BANKRUPTCY_DEBT_THRESHOLD)} de ouro e o parque encerrou as atividades!`
        );
        sound.error();
      }
    } else {
      if ((state.bankruptDays || 0) > 0) {
        state.bankruptDays = Math.max(0, (state.bankruptDays || 0) - 1);
      }
      addLog(
        state,
        'info',
        `Dia ${state.day}: +${diff.materialGainPerDay} materiais · manutenção -${formatGold(totalUpkeep)} ouro.`
      );
    }
    checkBadges(state);
    // Daily clan progression: fixed prestige recalculated from live dominion/buildings + treasury income + loyalty checks
    if (state.clans && state.clans.length > 0) {
      for (const clan of state.clans) {
        let dailyGoldBonus = 0;
        for (const cb of state.buildings) {
          if (cb.clanId !== clan.id || !cb.isOpen) continue;
          if (cb.defId === 'camara_tesouro_cla') dailyGoldBonus += 40;
        }
        if (dailyGoldBonus > 0) clan.treasury += dailyGoldBonus;
      }
      recalculateClanPrestige(state);
      for (const v of state.visitors) {
        if (v.alive && v.clanId) evaluateClanLoyalty(state, v);
      }
    }
    // Snapshot previous day's financial history before starting new day
    const totalRevAll = state.buildings.reduce((s, b) => s + Math.round(b.totalRevenue || 0), 0);
    const totalExpAll = state.buildings.reduce(
      (s, b) => s + Math.round((b.totalUpkeepPaid || 0) + (b.totalWagesPaid || 0)),
      0
    );
    const prevHist = Array.isArray(state.dailyHistory) ? state.dailyHistory : [];
    const lastEntry = prevHist[prevHist.length - 1];
    const dayRev = lastEntry ? Math.max(0, totalRevAll - (state.dailyRevenueAccum ?? totalRevAll)) : Math.max(0, totalRevAll);
    const dayExp = lastEntry
      ? Math.max(0, totalExpAll - (state.dailyExpenseAccum ?? totalExpAll))
      : Math.max(0, totalExpAll);

    // Expire old blessings
    for (const v of state.visitors) {
      v.blessings = v.blessings.filter((bl) => bl.expiresAtDay >= state.day);
    }
    recalculateParkPrestige(state);

    // Seasons disabled: keep constant sunny daylight
    state.season = 'primavera';
    state.weather = 'sol';

    const histEntry: DailyHistoryEntry = {
      day: state.day,
      gold: Math.round(state.resources.gold),
      revenue: Math.round(dayRev),
      expenses: Math.round(dayExp + totalUpkeep),
      profit: Math.round(dayRev - (dayExp + totalUpkeep)),
      prestige: state.parkPrestige,
      aliveCount: state.visitors.filter((v) => v.alive).length,
    };
    state.dailyRevenueAccum = totalRevAll;
    state.dailyExpenseAccum = totalExpAll;
    state.dailyHistory = [...prevHist.slice(-13), histEntry];

    // Clan messenger notice arriving between day 6 and day 8 (randomized per game, no day number title)
    const noticeDay = state.clanNoticeDay || 7;
    if (!state.isTutorial && state.day === noticeDay && !state.clanDay7NoticeShown) {
      addLog(
        state,
        'legend',
        'Mensageiro do Vale: Os Clãs podem acelerar o crescimento do seu parque! Abra Gerenciar → Clãs para fundar ou conhecer o sistema.'
      );
      sound.unlockDungeon();
    }
  }

  // Visitor spawning scaled by prestige, reputation, gate fee fairness & available challenges
  state.nextVisitorTimer -= dt;
  if (state.nextVisitorTimer <= 0) {
    spawnIncomingVisitors(state);
    const appeal = computeVisitorAttraction(state);
    state.nextVisitorTimer = randRange(appeal.nextIntervalMin, appeal.nextIntervalMax);
  }

  // Periodic Monster Event spawning (respects pause toggle; hardcore allows chaotic multi-wave attacks!)
  if (!state.eventQueuePaused && !state.isTutorial) {
    state.nextEventTimer -= dt;
    if (state.nextEventTimer <= 0) {
      const activeEvents = state.monsters.filter((m) => m.isEvent).length;
      const maxConcurrent = state.difficulty === 'hardcore' ? 4 : 1;
      if (activeEvents < maxConcurrent) {
        triggerMonsterEvent(state);
      } else {
        state.nextEventTimer = state.difficulty === 'hardcore' ? 14 : 30;
      }
    }
  }

  // Update Monsters (gentle patrol + escalating sabotage/theft/building closure over time)
  for (const m of state.monsters) {
    if (m.respawnTimer > 0) {
      m.respawnTimer = 0;
    }
    m.ageSeconds = (m.ageSeconds || 0) + dt;
    m.damageTimer = (m.damageTimer ?? 12) - dt;

    if (m.damageTimer <= 0) {
      const age = m.ageSeconds;
      const scale = 1 + Math.min(2.4, age / 45);
      // Escalating faster raids the longer the monster remains alive!
      m.damageTimer = Math.max(5.5, 13 - Math.min(7, age / 25));

      // Steal gold, and increasingly materials & essence (softened on early days so Lv.1 parks recover fairly)
      const earlyMult = state.day <= 3 && m.level <= 2 ? 0.65 : 1;
      const wantGold = Math.round((6 + m.level * 4.5 * m.packSize) * scale * earlyMult);
      const takenGold = Math.min(state.resources.gold, wantGold);
      if (takenGold > 0) {
        state.resources.gold -= takenGold;
        recordGoldTx(state, -takenGold, 'theft', `Saque: ${m.name}`);
        m.stolenGold = (m.stolenGold || 0) + takenGold;
        addFloat(state, m.x, m.y, `-${takenGold}o!`, '#ff6b54', 44);
      }

      if ((age >= 18 || m.level >= 3) && state.resources.materials > 0) {
        const wantMat = age >= 55 ? 2 : 1;
        const takenMat = Math.min(state.resources.materials, wantMat);
        state.resources.materials -= takenMat;
        m.stolenMaterials = (m.stolenMaterials || 0) + takenMat;
        addFloat(state, m.x, m.y - 0.25, `-${takenMat}m!`, '#f2b86d', 52);
      }

      if ((age >= 38 || m.kind === 'necromante' || m.kind === 'dragao' || m.kind === 'serpente') && state.resources.essence > 0) {
        state.resources.essence -= 1;
        m.stolenEssence = (m.stolenEssence || 0) + 1;
      }

      // Removida a mecânica de monstros fecharem instalações por terror!
      if (takenGold > 0) {
        addLog(
          state,
          'warning',
          `${m.name} continua solto e roubou ${formatGold(takenGold)} de ouro do parque!`
        );
      }

      // Urgently re-rally available adventurers whenever a monster causes damage
      if (!m.isAquatic) rallyAdventurersToMonster(state, m, 3);
    }

    m.patrolPhase += dt * (m.isCalamity ? 0.38 : 0.65);
    const amp = m.isCalamity ? 0.16 : m.isAquatic ? 0.35 : 0.45;
    const targetX = m.homeX + Math.cos(m.patrolPhase) * amp;
    const targetY = m.homeY + Math.sin(m.patrolPhase * 0.8) * amp;
    const tx = Math.round(targetX);
    const ty = Math.round(targetY);
    const isWide = (m.footprint || 1) === 2;
    const tile = state.tiles[ty]?.[tx];
    const tile2 = isWide ? state.tiles[ty]?.[tx + 1] : tile;
    const canPass =
      tile &&
      tile.unlocked &&
      tile2 &&
      tile2.unlocked &&
      (m.canFly
        ? true
        : (m.isAquatic && tile.terrain === 'water' && tile2.terrain === 'water') ||
          (!m.isAquatic &&
            tile.terrain !== 'water' &&
            tile2.terrain !== 'water' &&
            !isBlockingObstacleAt(state, tx, ty) &&
            (!isWide || !isBlockingObstacleAt(state, tx + 1, ty)) &&
            !tile.buildingId &&
            !tile2.buildingId));
    if (canPass) {
      m.facing = targetX >= m.x ? 1 : -1;
      m.x = targetX;
      m.y = targetY;
    }
  }

  // Optional auto-resurrect by temples (disabled on Hardcore where players must consciously roll d20!)
  if (state.autoResurrect && !DIFFICULTIES[state.difficulty].requiresResurrectRoll) {
    const fallen = state.visitors.find((v) => !v.alive && !v.permanentlyDead);
    if (fallen) {
      const temples = getOpenBuildings(state, (def) => !!def.canResurrect);
      if (temples.length > 0) {
        resurrectVisitor(state, fallen.id, temples[0].id);
      }
    }
  }

  // Escalating debt alerts & Game Over checks
  if (state.mode === 'PLAYING' && !state.isTutorial) {
    const aliveVisitors = state.visitors.filter((v) => v.alive);
    const prevDebtStage = state.debtAlertStage || 0;
    const newDebtStage = getDebtAlertStage(state.resources.gold);

    if (newDebtStage >= 4 || state.resources.gold <= BANKRUPTCY_DEBT_THRESHOLD) {
      state.debtAlertStage = 4;
      state.gameOver = true;
      state.gameOverReason = 'bankruptcy';
      state.paused = true;
      addLog(
        state,
        'warning',
        `GAME OVER (FALÊNCIA): Sua dívida atingiu ${formatGold(BANKRUPTCY_DEBT_THRESHOLD)} de ouro!`
      );
      sound.error();
      return;
    }

    if (newDebtStage !== prevDebtStage) {
      state.debtAlertStage = newDebtStage;
      if (newDebtStage > prevDebtStage) {
        const tips = getDebtRecoveryTips(state);
        const remaining = Math.max(0, state.resources.gold - BANKRUPTCY_DEBT_THRESHOLD);
        if (newDebtStage === 3) {
          addLog(
            state,
            'warning',
            `RISCO CRÍTICO DE FALÊNCIA (${formatGold(state.resources.gold)})! Falta apenas ${formatGold(remaining)} para perder o jogo. Dica: ${tips[0]}`
          );
          sound.error();
        } else if (newDebtStage === 2) {
          addLog(
            state,
            'warning',
            `ALERTA GRAVE DE DÍVIDA (${formatGold(state.resources.gold)})! Metade do limite até falência (${formatGold(BANKRUPTCY_DEBT_THRESHOLD)}). Dica: ${tips[0]}`
          );
        }
      }
    }

    if (
      aliveVisitors.length === 0 &&
      (state.peakVisitors || 0) > 0 &&
      (state.departuresCount || 0) > 0
    ) {
      state.gameOver = true;
      state.gameOverReason = 'all_abandoned';
      state.paused = true;
      addLog(state, 'warning', 'GAME OVER: Todos os aventureiros abandonaram o parque!');
      return;
    }
  }

  // Update visitors
  for (const v of state.visitors) {
    if (!v.alive) continue;
    v.parkTime += dt;
    v.hunger = clamp(v.hunger + dt * 0.42, 0, 100);
    // Eat carried cooked meal if hungry
    if (v.hunger > 68 && (v.cookedMeals || 0) > 0) {
      v.cookedMeals -= 1;
      v.hunger = clamp(v.hunger - 60, 0, 100);
      v.mood = clamp(v.mood + 10, 0, 100);
      addThought(v, 'Comi uma refeição assada que carregava na mochila!', state.day);
    }
    if (v.thoughtIconTimer > 0) {
      v.thoughtIconTimer -= dt;
      if (v.thoughtIconTimer <= 0) v.thoughtIcon = null;
    }
    // Keep RCT2-style desire label current
    if (!v.inBoat && v.state === 'WANDERING' && !v.huntingMonsterId && !v.huntingAnimalId) {
      if (v.hp < v.maxHp * 0.45) v.desireLabel = 'Curar ferimentos';
      else if (v.hunger > 62) v.desireLabel = (v.rawMeat || 0) > 0 ? 'Assar carne na fogueira' : 'Comer uma refeição';
      else if (v.energy < 38) v.desireLabel = 'Descansar';
      else if ((v.debtGold || 0) > 0) v.desireLabel = `Pagar dívida (${v.debtGold}o)`;
      else if (v.mood < 52) v.desireLabel = 'Beber na Taberna';
      else if (state.clans && state.clans.length > 0 && !v.clanId) v.desireLabel = 'Entrar em um clã';
      else if (!v.desireLabel) {
        v.desireLabel =
          v.advClass === 'Sem Classe'
            ? 'Treinar para ganhar classe'
            : v.level < 3
            ? 'Subir de nível e evoluir'
            : 'Explorar masmorras e subir de nível';
      }
    }

    if (v.state === 'ON_QUEST') {
      v.questTimer -= dt;
      if (v.questTimer <= 0) {
        const diff = DIFFICULTIES[state.difficulty];
        const earned = Math.round(randRange(110, 210) * (1 + v.level * 0.14) * diff.questRewardMult);
        grantVisitorGold(state, v, earned, 'Missão externa');
        v.questsCompleted += 1;
        v.renown = (v.renown || 0) + 1;
        v.prestige += 3;
        v.xp += 65;
        v.mood = clamp(v.mood + 10, 0, 100);
        // Tithe of scarce materials back to the park!
        const matTithe = Math.random() < 0.72 ? 1 + (v.tier === 'Lenda Viva' ? 1 : 0) : 0;
        if (matTithe > 0) state.resources.materials += matTithe;
        v.x = state.gatePos.x;
        v.y = state.gatePos.y - 0.8;
        v.state = 'WANDERING';
        v.activityLabel = 'Retornou de missão!';
        v.activityTimer = 1.2;
        v.thoughtIcon = 'coin';
        v.thoughtIconTimer = 4;
        addThought(v, `Voltei de missão com ${earned} de ouro!`, state.day);
        if (matTithe > 0) {
          addFloat(state, state.gatePos.x, state.gatePos.y - 0.5, `+${matTithe} Mat.`, '#d4b47c', 40);
        }
        levelUpIfReady(state, v);
      }
      continue;
    }

    if (v.state === 'IN_BUILDING') {
      v.activityTimer -= dt;
      if (v.activityTimer <= 0) {
        const b = state.buildings.find((bb) => bb.id === v.targetBuildingId);
        if (!b) {
          v.state = 'WANDERING';
          continue;
        }
        const def = BUILDINGS[b.defId];
        if (def.category === 'dungeon') {
          const group = (v.raidGroupIds.length > 0 ? v.raidGroupIds : [v.id])
            .map((id) => state.visitors.find((x) => x.id === id))
            .filter((x): x is Visitor => !!x && x.alive && x.targetBuildingId === b.id && x.state === 'IN_BUILDING');
          // Only leader resolves once group is done
          if (group.length === 0 || group[0].id === v.id) {
            resolveDungeonRaid(state, b, group.length > 0 ? group : [v]);
          }
        } else {
          finishBuildingVisit(state, v, b);
        }
      }
      continue;
    }

    // Visiting a building on top of the awakened giant turtle's shell!
    if (v.onTurtleId) {
      const turtle = (state.turtles || []).find((tt) => tt.id === v.onTurtleId && tt.status === 'awakened');
      if (!turtle) {
        v.onTurtleId = null;
        v.inBoat = true;
        v.boatReturning = true;
        continue;
      }
      v.x = turtle.x;
      v.y = turtle.y;
      v.turtleVisitTimer = (v.turtleVisitTimer ?? 4) - dt;
      if (v.turtleVisitTimer <= 0) {
        const slot = turtle.slots.find((s) => s.slotIndex === v.turtleSlotIndex) || turtle.slots[0];
        if (slot) {
          const sDef = BUILDINGS[slot.buildingDefId];
          if (sDef && v.gold >= slot.fee) {
            v.gold -= slot.fee;
            slot.totalRevenue += slot.fee;
            slot.totalVisits += 1;
            state.resources.gold += slot.fee;
            state.totalRevenue += slot.fee;
            if (slot.fee > 0) recordGoldTx(state, slot.fee, 'fee', `Ilha Móvel: ${sDef.shortName}`);
            v.mood = clamp(v.mood + 22, 0, 100);
            v.energy = clamp(v.energy + 25, 0, 100);
            v.xp += 35;
            v.hp = v.maxHp;
            levelUpIfReady(state, v);
          }
        }
        v.onTurtleId = null;
        v.turtleSlotIndex = null;
        v.targetTurtleId = null;
        v.inBoat = true;
        v.boatReturning = true;
        v.boatTimer = 45;
        v.path = [];
        v.activityLabel = 'Voltando de barco ao porto';
      }
      continue;
    }

    // Sailing in a rented boat! Must return to a harbor/boat dock (cais_barcos) to disembark.
    if (v.inBoat) {
      // Sailing out to board the awakened giant turtle island!
      if (v.targetTurtleId && !v.boatReturning) {
        const turtle = (state.turtles || []).find((tt) => tt.id === v.targetTurtleId && tt.status === 'awakened');
        if (!turtle || turtle.slots.length === 0) {
          v.targetTurtleId = null;
          v.boatReturning = true;
        } else {
          const dx = turtle.x - v.x;
          const dy = turtle.y - v.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 3.6) {
            const slot = pick(turtle.slots);
            v.inBoat = false;
            v.onTurtleId = turtle.id;
            v.turtleSlotIndex = slot.slotIndex;
            v.turtleVisitTimer = 5.5;
            v.x = turtle.x;
            v.y = turtle.y;
            v.path = [];
            v.activityLabel = `Na ilha: ${BUILDINGS[slot.buildingDefId]?.shortName || ''}`;
            continue;
          }
          const boatSpd = 3.1;
          v.facing = dx >= 0 ? 1 : -1;
          v.x += (dx / dist) * boatSpd * dt;
          v.y += (dy / dist) * boatSpd * dt;
          continue;
        }
      }

      v.boatTimer = (v.boatTimer ?? 15) - dt;
      // Check skirmish with aquatic monsters!
      const aqua = state.monsters.find(
        (m) => m.isAquatic && m.respawnTimer <= 0 && Math.hypot(m.x - v.x, m.y - v.y) < 1.35
      );
      if (aqua && getMonsterInterest(v, aqua, Math.hypot(aqua.x - v.x, aqua.y - v.y)).interested) {
        resolveMonsterSkirmish(state, aqua, [v]);
        if (!v.alive) continue;
      }
      if (v.boatTimer <= 0 && !v.boatReturning) {
        v.boatReturning = true;
        v.activityLabel = 'Retornando ao porto';
        v.desireLabel = 'Devolver barco no porto';
        v.path = [];
      }
      if (v.boatReturning) {
        const dockInfo = findNearestDockForBoat(state, v.x, v.y);
        if (!dockInfo) {
          // Fallback only if no harbor exists at all on the map
          const dockLand = getAdjacentWalkable(state, Math.round(v.x), Math.round(v.y));
          v.inBoat = false;
          v.boatReturning = false;
          v.x = dockLand.x;
          v.y = dockLand.y;
          v.path = [];
          v.state = 'WANDERING';
          v.activityTimer = 0.8;
          v.activityLabel = 'Desembarcou do barco';
          continue;
        }
        // If outside the inner 0..47 grid (returning from the outer sea), sail smoothly straight toward the dock water tile first!
        if (v.x < 0 || v.x > GRID_SIZE - 1 || v.y < 0 || v.y > GRID_SIZE - 1) {
          const dx = dockInfo.waterTile.x - v.x;
          const dy = dockInfo.waterTile.y - v.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.6) {
            v.facing = dx >= 0 ? 1 : -1;
            v.x += (dx / dist) * 3.1 * dt;
            v.y += (dy / dist) * 3.1 * dt;
            continue;
          }
        }
        if (Math.hypot(dockInfo.waterTile.x - v.x, dockInfo.waterTile.y - v.y) < 0.78) {
          const land = getAdjacentWalkable(state, dockInfo.dock.x, dockInfo.dock.y);
          v.inBoat = false;
          v.boatReturning = false;
          v.x = land.x;
          v.y = land.y;
          v.path = [];
          v.state = 'WANDERING';
          v.activityTimer = 0.8;
          v.activityLabel = 'Entregou o barco no porto';
          addThought(v, `Entreguei o barco em ${BUILDINGS[dockInfo.dock.defId].shortName}.`, state.day);
          continue;
        }
        if (v.path.length === 0) {
          const wPath = findWaterPath(state, v.x, v.y, dockInfo.waterTile.x, dockInfo.waterTile.y);
          if (wPath.length > 0) {
            v.path = wPath;
          } else {
            // Water pool disconnected from dock; safely warp to dock tile only if impossible to sail
            const land = getAdjacentWalkable(state, dockInfo.dock.x, dockInfo.dock.y);
            v.inBoat = false;
            v.boatReturning = false;
            v.x = land.x;
            v.y = land.y;
            v.path = [];
            v.state = 'WANDERING';
            v.activityLabel = 'Retornou ao porto';
            continue;
          }
        }
      }
      if (v.path.length > 0) {
        const next = v.path[0];
        const dx = next.x - v.x;
        const dy = next.y - v.y;
        const dist = Math.hypot(dx, dy);
        const step = (v.boatReturning ? 0.62 : 0.42) * dt;
        if (dist <= step) {
          v.x = next.x;
          v.y = next.y;
          v.path.shift();
        } else {
          v.x += (dx / dist) * step;
          v.y += (dy / dist) * step;
        }
        v.facing = dx - dy >= 0 ? 1 : -1;
        v.walkPhase += dt * 2.6;
      } else if (!v.boatReturning) {
        const waterNeighbors: Array<{ x: number; y: number }> = [];
        const cx = Math.round(v.x);
        const cy = Math.round(v.y);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nt = state.tiles[cy + dy]?.[cx + dx];
          if (nt && nt.terrain === 'water') waterNeighbors.push({ x: nt.x, y: nt.y });
        }
        if (waterNeighbors.length > 0) v.path = [pick(waterNeighbors)];
      }
      continue;
    }

    // Never allow non-boat visitors (including mounted/Griffin riders) to stay on water or inside a buraco pit
    if (!isWalkableLand(state, v.x, v.y)) {
      const curTile = state.tiles[Math.round(v.y)]?.[Math.round(v.x)];
      const onBuraco =
        curTile?.buildingId &&
        state.buildings.find((bb) => bb.id === curTile.buildingId)?.defId === 'buraco';
      if ((curTile && curTile.terrain === 'water' && !curTile.isBridge) || onBuraco) {
        const dry = getAdjacentWalkable(state, Math.round(v.x), Math.round(v.y));
        v.x = dry.x;
        v.y = dry.y;
        v.path = [];
      }
    }

    // Move along path if any
    if (v.path.length > 0) {
      const next = v.path[0];
      const dx = next.x - v.x;
      const dy = next.y - v.y;
      const dist = Math.hypot(dx, dy);
      // Calmer movement pace on foot and on mounts so characters are easy to follow
      const speed = (0.56 + v.mountLevel * 0.05) * (v.tier === 'Lenda Viva' ? 1.05 : 1.0);
      const step = speed * dt;
      let nextX = v.x;
      let nextY = v.y;
      let reachedNode = false;
      if (dist <= step) {
        nextX = next.x;
        nextY = next.y;
        reachedNode = true;
      } else {
        nextX = v.x + (dx / dist) * step;
        nextY = v.y + (dy / dist) * step;
      }

      // Hard block entering water tiles without a bridge OR buraco obstacle tiles
      if (!isWalkableLand(state, nextX, nextY)) {
        const nextTile = state.tiles[Math.round(nextY)]?.[Math.round(nextX)];
        const nextIsBuraco =
          nextTile?.buildingId &&
          state.buildings.find((bb) => bb.id === nextTile.buildingId)?.defId === 'buraco';
        if ((nextTile && nextTile.terrain === 'water' && !nextTile.isBridge) || nextIsBuraco) {
          v.path = [];
          continue;
        }
      }

      // Prevent walking directly inside a monster sprite — cluster around it instead
      const blockingMon = state.monsters.find((m) => {
        if (m.isAquatic || m.respawnTimer > 0) return false;
        const cx = (m.footprint || 1) === 2 ? m.x + 0.5 : m.x;
        const rad = (m.footprint || 1) === 2 ? 1.28 : 0.88;
        return Math.hypot(cx - nextX, m.y - nextY) < rad;
      });
      if (blockingMon) {
        const bcx = (blockingMon.footprint || 1) === 2 ? blockingMon.x + 0.5 : blockingMon.x;
        const pushRad = (blockingMon.footprint || 1) === 2 ? 1.42 : 1.02;
        const awayX = nextX - bcx;
        const awayY = nextY - blockingMon.y;
        const awayLen = Math.hypot(awayX, awayY) || 1;
        const ringX = bcx + (awayX / awayLen) * pushRad;
        const ringY = blockingMon.y + (awayY / awayLen) * pushRad;
        if (isWalkableLand(state, ringX, ringY)) {
          v.x = ringX;
          v.y = ringY;
        }
        v.path = [];
      } else {
        v.x = nextX;
        v.y = nextY;
        if (reachedNode) v.path.shift();
      }
      v.facing = dx - dy >= 0 ? 1 : -1;
      v.walkPhase += dt * 4.8;

      // Engage active land monster if passing close and appropriate for level (or explicitly hunting it)
      if (v.state === 'WANDERING') {
        if (v.huntingAnimalId) {
          const prey = (state.animals || []).find((a) => a.id === v.huntingAnimalId && !a.isAquatic);
          if (prey && Math.hypot(prey.x - v.x, prey.y - v.y) < 1.9) {
            v.path = [];
            resolveAnimalHunt(state, v, prey);
            continue;
          }
        }
        const targetMon = state.monsters.find((m) => {
          if (m.isAquatic || m.respawnTimer > 0) return false;
          const mcx = (m.footprint || 1) === 2 ? m.x + 0.5 : m.x;
          const reach = (m.footprint || 1) === 2 ? 2.2 : 1.65;
          const d = Math.hypot(mcx - v.x, m.y - v.y);
          if (v.huntingMonsterId !== m.id && !getMonsterInterest(v, m, d).interested) return false;
          return (
            d < reach &&
            (v.huntingMonsterId === m.id || (m.isEvent && d < reach) || d < ((m.footprint || 1) === 2 ? 1.8 : 1.2))
          );
        });
        if (targetMon) {
          const allies = state.visitors.filter((other) => {
            if (!other.alive || other.inBoat || other.state === 'IN_BUILDING' || other.state === 'ON_QUEST') {
              return false;
            }
            const od = Math.hypot(other.x - targetMon.x, other.y - targetMon.y);
            if (od >= 2.9) return false;
            return other.huntingMonsterId === targetMon.id || od < 1.8 || getMonsterInterest(other, targetMon, od).canApproach;
          });
          resolveMonsterSkirmish(state, targetMon, allies.length > 0 ? allies : [v]);
        }
      }
      continue;
    }

    // Reached destination
    if (v.state === 'ENTERING') {
      v.state = 'WANDERING';
      v.activityTimer = 0.8;
    } else if (v.state === 'LEAVING') {
      const nearGate = Math.hypot(v.x - state.gatePos.x, v.y - state.gatePos.y) <= 2.4;
      if (!nearGate) {
        const toGate = findPath(state, v.x, v.y, state.gatePos.x, state.gatePos.y, false);
        if (toGate.length > 0) {
          v.path = toGate;
          continue;
        }
        if (returnVisitorToNearestPath(state, v, 'Voltando ao caminho')) {
          continue;
        }
      }
      if (v.wantsToLeave) {
        // Permanently departs park (consequence of mismanagement/low mood/hunger)
        if (v.questTimer < 50000) {
          state.departuresCount = (state.departuresCount || 0) + 1;
          addLog(state, 'warning', `${v.name} abandonou o parque (${v.activityLabel || 'insatisfeito'}).`, v.id, 'visitor');
          recalculateParkPrestige(state);
        }
        v.state = 'ON_QUEST';
        v.questTimer = 999999;
      } else {
        v.state = 'ON_QUEST';
        v.questTimer = randRange(18, 28);
        v.activityLabel = 'Em missão externa';
      }
    } else if (v.state === 'WALKING_TO_BUILDING' || v.state === 'WAITING_PARTY') {
      const b = state.buildings.find((bb) => bb.id === v.targetBuildingId);
      if (!b || !b.isOpen) {
        v.state = 'WANDERING';
        v.targetBuildingId = null;
        v.raidGroupIds = [];
        v.activityTimer = 0.5;
        continue;
      }
      const def = BUILDINGS[b.defId];

      // Party synchronization at dungeon gate
      if (v.state === 'WAITING_PARTY' && def.category === 'dungeon') {
        v.waitTimer += dt;
        const allies = v.raidGroupIds
          .map((id) => state.visitors.find((x) => x.id === id))
          .filter((x): x is Visitor => !!x && x.alive && x.targetBuildingId === b.id);
        const allArrived = allies.every((a) => a.path.length === 0 || a.state === 'IN_BUILDING');
        if (!allArrived && v.waitTimer < 8) {
          v.activityLabel = 'Aguardando bando no portão';
          continue;
        }
        // Enter together!
        for (const a of allies) {
          if (a.state === 'IN_BUILDING') continue;
          if (!chargeVisitor(state, a, b, b.fee)) {
            a.state = 'WANDERING';
            a.targetBuildingId = null;
            a.raidGroupIds = [];
            continue;
          }
          a.state = 'IN_BUILDING';
          a.activityTimer = def.category === 'dungeon' ? getDungeonEffectiveStats(b).duration : def.serviceDuration;
          a.activityLabel = `Explorando ${def.name}`;
          if (!b.occupantIds.includes(a.id)) b.occupantIds.push(a.id);
          b.totalVisits += 1;
        }
        continue;
      }

      // Check capacity (scaled by merge tier!)
      const bCap = getBuildingEffectiveStats(state, b).capacity;
      if (b.occupantIds.length >= bCap) {
        v.waitTimer += dt;
        if (v.waitTimer > 6) {
          v.mood = clamp(v.mood - 4, 0, 100);
          v.state = 'WANDERING';
          v.targetBuildingId = null;
          v.activityTimer = 1;
        }
        continue;
      }

      if (!chargeVisitor(state, v, b, b.fee)) {
        addThought(v, `Não tenho ouro para ${def.name}.`, state.day);
        v.state = 'WANDERING';
        v.targetBuildingId = null;
        v.activityTimer = 1;
        continue;
      }

      b.occupantIds.push(v.id);
      b.totalVisits += 1;
      v.state = 'IN_BUILDING';
      v.activityTimer = def.category === 'dungeon' ? getDungeonEffectiveStats(b).duration : def.serviceDuration;
      v.activityLabel =
        isWorkBuilding(def)
          ? `Trabalhando em ${def.shortName}`
          : def.isBoatDock
          ? `Alugando barco`
          : def.category === 'dungeon'
          ? `Explorando ${def.name}`
          : def.category === 'camp'
          ? `Descansando em ${def.shortName}`
          : def.category === 'training'
          ? `Treinando em ${def.shortName}`
          : def.category === 'temple'
          ? `Orando em ${def.shortName}`
          : `Comprando em ${def.shortName}`;
    } else if (v.state === 'WANDERING') {
      if (v.huntingAnimalId) {
        const prey = (state.animals || []).find((a) => a.id === v.huntingAnimalId && !a.isAquatic);
        if (prey) {
          if (Math.hypot(prey.x - v.x, prey.y - v.y) < 2.3) {
            resolveAnimalHunt(state, v, prey);
          } else {
            const p = findPath(state, v.x, v.y, Math.round(prey.x), Math.round(prey.y), true);
            if (p.length > 0) v.path = p;
            else {
              v.huntingAnimalId = null;
              returnVisitorToNearestPath(state, v, 'Voltando ao caminho');
            }
          }
          continue;
        }
        v.huntingAnimalId = null;
        returnVisitorToNearestPath(state, v, 'Voltando ao caminho');
      }
      if (v.huntingMonsterId) {
        const mon = state.monsters.find((m) => m.id === v.huntingMonsterId && m.respawnTimer <= 0);
        if (mon) {
          const distToMon = Math.hypot(mon.x - v.x, mon.y - v.y);
          if (distToMon < 1.95) {
            pushHeroOutsideMonster(state, v, mon, Math.abs(v.name.charCodeAt(0) + v.level));
            const allies = state.visitors.filter(
              (other) =>
                other.alive &&
                !other.inBoat &&
                other.state !== 'IN_BUILDING' &&
                other.state !== 'ON_QUEST' &&
                Math.hypot(other.x - mon.x, other.y - mon.y) < 3.0
            );
            resolveMonsterSkirmish(state, mon, allies.length > 0 ? allies : [v]);
          } else {
            const standOff = getStandOffTile(state, mon, Math.abs(v.name.charCodeAt(0) + v.level));
            const path = findPath(state, v.x, v.y, standOff.x, standOff.y, true);
            if (path.length > 0) {
              v.path = path;
            } else {
              v.huntingMonsterId = null;
              returnVisitorToNearestPath(state, v, 'Voltando ao caminho');
            }
          }
          continue;
        }
        v.huntingMonsterId = null;
        returnVisitorToNearestPath(state, v, 'Voltando ao caminho');
      }
      // Never leave idle wandering heroes stranded on grass/sand — always head back to nearest path!
      if (!v.inBoat) {
        const curTile = state.tiles[clamp(Math.round(v.y), 0, GRID_SIZE - 1)]?.[clamp(Math.round(v.x), 0, GRID_SIZE - 1)];
        if (!isPathTile(curTile)) {
          if (returnVisitorToNearestPath(state, v, 'Voltando ao caminho')) {
            continue;
          }
        }
      }
      v.activityTimer -= dt;
      if (v.activityTimer <= 0) {
        chooseNextAction(state, v);
      }
    }
  }

  // Prune permanently departed visitors
  state.visitors = state.visitors.filter((v) => !(v.state === 'ON_QUEST' && v.questTimer > 50000));

  // Update floating texts
  for (const ft of state.floatingTexts) {
    ft.life += dt;
    ft.z += dt * 18;
  }
  state.floatingTexts = state.floatingTexts.filter((ft) => ft.life < ft.maxLife);

  // Update particles
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.alpha = 1 - p.life / p.maxLife;
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);

  // Update lightning strike beam effects
  if (state.lightningEffects && state.lightningEffects.length > 0) {
    for (const fx of state.lightningEffects) {
      fx.life += dt;
    }
    state.lightningEffects = state.lightningEffects.filter((fx) => fx.life < fx.maxLife);
  }
}

// === Player Build & Park Actions ===

export function placePath(
  state: GameState,
  x: number,
  y: number,
  pathStyle: PathThemeId = 'stone'
): boolean {
  const t = state.tiles[y]?.[x];
  if (!t || !t.unlocked || t.buildingId) return false;
  if (t.terrain === 'water') {
    if (t.isBridge) return false;
    const cost = { gold: PATH_COST.gold * 2, materials: PATH_COST.materials + 1, essence: 0 };
    if (!canAfford(state.resources, cost)) return false;
    deductResources(state.resources, cost);
    if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'build', 'Ponte');
    t.isBridge = true;
    t.hasPath = true;
    sound.build();
    return true;
  }
  if (t.hasPath) {
    const currentStyle: PathThemeId = t.pathStyle || 'stone';
    if (currentStyle === pathStyle) return false;
    const restyleCost = { gold: PATH_COST.gold, materials: 0, essence: 0 };
    if (!canAfford(state.resources, restyleCost)) return false;
    deductResources(state.resources, restyleCost);
    const label = PATH_THEME_MAP[pathStyle]?.name || pathStyle;
    if (restyleCost.gold > 0) recordGoldTx(state, -restyleCost.gold, 'build', `Caminho: ${label}`);
    t.pathStyle = pathStyle;
    sound.build();
    return true;
  }
  if (!canAfford(state.resources, PATH_COST)) return false;
  deductResources(state.resources, PATH_COST);
  const label = PATH_THEME_MAP[pathStyle]?.name || pathStyle;
  if (PATH_COST.gold > 0) recordGoldTx(state, -PATH_COST.gold, 'build', `Caminho: ${label}`);
  t.hasPath = true;
  t.pathStyle = pathStyle;
  sound.build();
  return true;
}

export function placeWater(state: GameState, x: number, y: number): boolean {
  const t = state.tiles[y]?.[x];
  if (!t || !t.unlocked || t.terrain === 'water' || t.buildingId || t.hasPath) return false;
  if (!canAfford(state.resources, WATER_COST)) return false;
  deductResources(state.resources, WATER_COST);
  if (WATER_COST.gold > 0) recordGoldTx(state, -WATER_COST.gold, 'build', 'Água');
  t.terrain = 'water';
  t.flowerVariant = 0;
  // Gently relocate any non-boat visitor currently standing on the newly flooded tile
  for (const v of state.visitors) {
    if (v.alive && !v.inBoat && Math.round(v.x) === x && Math.round(v.y) === y) {
      const dry = getAdjacentWalkable(state, x, y);
      v.x = dry.x;
      v.y = dry.y;
      v.path = [];
    }
  }
  sound.build();
  return true;
}

export function isFloorTerrain(terrain: TerrainType): boolean {
  return terrain !== 'water';
}

export function placeFloor(state: GameState, x: number, y: number, floor: FloorThemeId): boolean {
  const t = state.tiles[y]?.[x];
  if (!t || !t.unlocked || t.terrain === 'water' || t.terrain === floor || t.buildingId || t.hasPath) {
    return false;
  }
  if (!canAfford(state.resources, FLOOR_COST)) return false;
  deductResources(state.resources, FLOOR_COST);
  const label = FLOOR_THEME_MAP[floor]?.name || floor;
  if (FLOOR_COST.gold > 0) recordGoldTx(state, -FLOOR_COST.gold, 'build', `Piso: ${label}`);
  t.terrain = floor;
  t.flowerVariant = Math.random() < 0.24 ? 1 : 0;
  sound.build();
  return true;
}

export function placeSand(state: GameState, x: number, y: number): boolean {
  return placeFloor(state, x, y, 'sand');
}

export function canPlaceBuilding(
  state: GameState,
  defId: string,
  x: number,
  y: number,
  clanId?: string | null
): { ok: boolean; reason?: string } {
  const def = BUILDINGS[defId];
  if (!def || def.isSpecial) return { ok: false, reason: 'Construção inválida.' };
  const t = state.tiles[y]?.[x];
  if (!t) return { ok: false, reason: 'Fora do mapa.' };
  if (!t.unlocked) return { ok: false, reason: 'Expanda este setor primeiro.' };
  if (t.terrain === 'water') return { ok: false, reason: 'Não é possível construir sobre a água.' };
  if (t.buildingId) {
    const existing = state.buildings.find((bb) => bb.id === t.buildingId);
    if (existing?.defId === 'buraco') {
      return { ok: false, reason: 'Não é possível construir sobre um buraco.' };
    }
    return { ok: false, reason: 'Terreno já ocupado.' };
  }
  if (def.isClanBuilding) {
    const clan = getClanById(state, clanId);
    if (!clan) return { ok: false, reason: 'Selecione um clã na aba Clãs primeiro.' };
    if ((def.clanPrestigeReq || 0) > clan.prestige) {
      return {
        ok: false,
        reason: `Requer ${def.clanPrestigeReq} de prestígio do clã (atual: ${clan.prestige}).`,
      };
    }
    if ((def.clanTreasuryCost || 0) > 0) {
      if (clan.treasury < (def.clanTreasuryCost || 0)) {
        return {
          ok: false,
          reason: `O cofre de ${clan.name} precisa de ${def.clanTreasuryCost}o (tem ${Math.round(clan.treasury)}o).`,
        };
      }
      return { ok: true };
    }
  }
  if (def.isBoatDock && !hasAdjacentWater(state, x, y)) {
    return { ok: false, reason: 'O Cais de Barcos precisa ficar ao lado da água!' };
  }
  if (def.category === 'dungeon') {
    const unlock = getDungeonUnlockStatus(state, defId);
    if (!unlock.unlocked) return { ok: false, reason: `Requer: ${unlock.reqLabel}` };
  }
  if (def.minReputation && state.parkPrestige < def.minReputation) {
    return {
      ok: false,
      reason: `Requer ${def.minReputation} de reputação (atual: ${state.parkPrestige}).`,
    };
  }
  const cost = getBuildingCost(def, state.difficulty);
  if (!canAfford(state.resources, cost)) return { ok: false, reason: 'Recursos insuficientes.' };
  return { ok: true };
}

export function canMoveBuildingTo(
  state: GameState,
  buildingId: string,
  x: number,
  y: number
): { ok: boolean; reason?: string } {
  const b = state.buildings.find((bb) => bb.id === buildingId);
  if (!b) return { ok: false, reason: 'Instalação não encontrada.' };
  const def = BUILDINGS[b.defId];
  if (!def) return { ok: false, reason: 'Instalação inválida.' };
  if (b.defId === 'portao_real') {
    return { ok: false, reason: 'Esta estrutura não pode ser movida.' };
  }
  const sourceTile = state.tiles[b.y]?.[b.x];
  if (!sourceTile?.unlocked) {
    return { ok: false, reason: 'Expanda este setor primeiro para mover este elemento.' };
  }
  const t = state.tiles[y]?.[x];
  if (!t) return { ok: false, reason: 'Fora do mapa.' };
  if (!t.unlocked) return { ok: false, reason: 'Expanda este setor primeiro.' };
  if (t.terrain === 'water') return { ok: false, reason: 'Não é possível posicionar sobre a água.' };
  if (t.buildingId && t.buildingId !== b.id) return { ok: false, reason: 'Espaço já ocupado.' };
  if (def.isBoatDock && !hasAdjacentWater(state, x, y)) {
    return { ok: false, reason: 'O Cais de Barcos precisa ficar ao lado da água!' };
  }
  return { ok: true };
}

export function moveBuilding(
  state: GameState,
  buildingId: string,
  x: number,
  y: number
): { ok: boolean; reason?: string } {
  const check = canMoveBuildingTo(state, buildingId, x, y);
  if (!check.ok) {
    sound.error();
    return check;
  }
  const b = state.buildings.find((bb) => bb.id === buildingId)!;
  if (b.x === x && b.y === y) {
    return { ok: true };
  }
  const oldTile = state.tiles[b.y]?.[b.x];
  if (oldTile && oldTile.buildingId === b.id) {
    oldTile.buildingId = null;
  }
  b.x = x;
  b.y = y;
  state.tiles[y][x].buildingId = b.id;
  if (b.defId === 'cemiterio') {
    state.graveyardPos = { x, y };
  }
  // Keep occupants inside the moved building and re-route approaching heroes
  for (const v of state.visitors) {
    if (v.targetBuildingId === b.id) {
      if (v.state === 'IN_BUILDING') {
        v.x = x;
        v.y = y;
        v.targetX = x;
        v.targetY = y;
      } else {
        v.path = [];
        v.targetX = x;
        v.targetY = y;
      }
    }
  }
  spawnParticles(state, x, y, 'sparkle', 10, '#f4d36e');
  addFloat(state, x, y, 'Reposicionado!', '#ffe082', 42);
  sound.build();
  return { ok: true };
}

export function canMoveVisitorTo(
  state: GameState,
  visitorId: string,
  x: number,
  y: number
): { ok: boolean; reason?: string } {
  const v = state.visitors.find((vv) => vv.id === visitorId);
  if (!v || !v.alive) return { ok: false, reason: 'Aventureiro não disponível.' };
  const sourceTile = state.tiles[Math.round(v.y)]?.[Math.round(v.x)];
  if (!sourceTile?.unlocked) {
    return { ok: false, reason: 'Expanda este setor primeiro para mover este aventureiro.' };
  }
  const t = state.tiles[y]?.[x];
  if (!t) return { ok: false, reason: 'Fora do mapa.' };
  if (!t.unlocked) return { ok: false, reason: 'Expanda este setor primeiro.' };
  if (t.terrain === 'water' && !t.isBridge && !v.inBoat) {
    return { ok: false, reason: 'Aventureiros a pé não podem ficar na água (só de barco pelo porto).' };
  }
  if (t.buildingId) {
    const existing = state.buildings.find((bb) => bb.id === t.buildingId);
    if (existing?.defId === 'buraco') {
      return { ok: false, reason: 'Buracos são obstáculos intransponíveis.' };
    }
    return { ok: false, reason: 'Espaço ocupado por uma instalação.' };
  }
  return { ok: true };
}

export function moveVisitor(
  state: GameState,
  visitorId: string,
  x: number,
  y: number
): { ok: boolean; reason?: string } {
  const check = canMoveVisitorTo(state, visitorId, x, y);
  if (!check.ok) {
    sound.error();
    return check;
  }
  const v = state.visitors.find((vv) => vv.id === visitorId)!;
  v.x = x;
  v.y = y;
  v.targetX = x;
  v.targetY = y;
  v.path = [];
  v.state = 'WANDERING';
  v.targetBuildingId = null;
  v.huntingMonsterId = null;
  v.huntingAnimalId = null;
  v.duelOpponentId = null;
  v.activityLabel = 'Reposicionado';
  v.activityTimer = 0.6;
  const t = state.tiles[y][x];
  if (v.inBoat && t.terrain !== 'water') {
    v.inBoat = false;
    v.boatReturning = false;
  }
  spawnParticles(state, x, y, 'sparkle', 8, '#9fe6ff');
  addFloat(state, x, y, 'Movido!', '#9fe6ff', 38);
  sound.coin();
  return { ok: true };
}

export function placeBuilding(
  state: GameState,
  defId: string,
  x: number,
  y: number,
  clanId?: string | null
): { ok: boolean; building?: BuildingInstance; reason?: string; merged?: boolean } {
  const check = canPlaceBuilding(state, defId, x, y, clanId);
  if (!check.ok) {
    sound.error();
    return check;
  }
  const def = BUILDINGS[defId];
  const clan = def.isClanBuilding ? getClanById(state, clanId) : null;
  const usesClanTreasury = !!(def.isClanBuilding && (def.clanTreasuryCost || 0) > 0 && clan);

  if (usesClanTreasury && clan) {
    clan.treasury -= def.clanTreasuryCost || 0;
  } else {
    const cost = getBuildingCost(def, state.difficulty);
    deductResources(state.resources, cost);
    if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'build', `Construção: ${def.shortName}`);
  }

  // Auto-merge with an adjacent identical building (same defId, tier < 4), NEVER for decor/trees/clan buildings!
  if (!def.isSpecial && def.category !== 'decor' && !def.isClanBuilding) {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const nt = state.tiles[y + dy]?.[x + dx];
      if (!nt?.buildingId) continue;
      const neighbor = state.buildings.find((bb) => bb.id === nt.buildingId);
      if (neighbor && neighbor.defId === defId && (neighbor.mergeTier || 1) < 4) {
        const nextTier = Math.min(4, (neighbor.mergeTier || 1) + 1);
        neighbor.mergeTier = nextTier;
        const eff = getBuildingEffectiveStats(state, neighbor);
        spawnParticles(state, neighbor.x, neighbor.y, 'sparkle', 14, '#ffd86b');
        addFloat(state, neighbor.x, neighbor.y, `Fusão Nv.${nextTier}!`, '#ffd86b', 54);
        addLog(
          state,
          'build',
          `Fusão automática! ${def.name} evoluiu para Nv.${nextTier} (${eff.upkeepPerDay}o/dia).`,
          neighbor.id,
          'building'
        );
        sound.victory();
        recalculateParkPrestige(state);
        return { ok: true, building: neighbor, merged: true };
      }
    }
  }

  const b = placeStarterBuilding(state, defId, x, y);
  if (!b) return { ok: false, reason: 'Falha ao posicionar.' };
  b.builtAtDay = state.day;
  if (def.isClanBuilding && clan) {
    b.clanId = clan.id;
    b.bannerColor = clan.color;
    recalculateClanPrestige(state);
    spawnParticles(state, x, y, 'sparkle', 12, clan.color);
    addFloat(
      state,
      x,
      y,
      usesClanTreasury ? `${clan.name} (-${def.clanTreasuryCost}o clã)` : `${clan.name}: Sede!`,
      clan.color,
      46
    );
    addLog(
      state,
      'build',
      `Clã ${clan.name} ergueu ${def.name}!`,
      b.id,
      'building'
    );
  } else {
    const cost = getBuildingCost(def, state.difficulty);
    spawnParticles(state, x, y, 'sparkle', 8, '#f0d28b');
    addFloat(state, x, y, `-${cost.gold} Ouro`, '#f2b86d', 40);
    addLog(state, 'build', `Construído: ${def.name}.`, b.id, 'building');
  }
  sound.build();
  recalculateParkPrestige(state);
  return { ok: true, building: b };
}

export function demolishAt(state: GameState, x: number, y: number): boolean {
  const t = state.tiles[y]?.[x];
  if (!t || !t.unlocked) return false;
  if (t.buildingId) {
    const b = state.buildings.find((bb) => bb.id === t.buildingId);
    if (!b) return false;
    const def = BUILDINGS[b.defId];
    if (def?.isSpecial) {
      sound.error();
      return false;
    }
    // Refund 45% of gold & materials
    if (def) {
      const cost = getBuildingCost(def, state.difficulty);
      const refundGold = Math.round(cost.gold * 0.45);
      state.resources.gold += refundGold;
      state.resources.materials += Math.round(cost.materials * 0.45);
      if (refundGold > 0) recordGoldTx(state, refundGold, 'refund', `Demolição: ${def.shortName}`);
      addFloat(state, x, y, `+${refundGold} Ouro`, '#d9b56c', 36);
    }
    // Release occupants
    for (const v of state.visitors) {
      if (v.targetBuildingId === b.id && v.alive) {
        v.targetBuildingId = null;
        v.state = 'WANDERING';
        v.raidGroupIds = [];
      }
    }
    state.buildings = state.buildings.filter((bb) => bb.id !== b.id);
    t.buildingId = null;
    sound.build();
    recalculateClanPrestige(state);
    recalculateParkPrestige(state);
    return true;
  }
  if (t.hasPath || t.isBridge) {
    t.hasPath = false;
    t.isBridge = false;
    const refund = Math.round(PATH_COST.gold * 0.5);
    state.resources.gold += refund;
    if (refund > 0) recordGoldTx(state, refund, 'refund', 'Demolição: Caminho');
    return true;
  }
  if (t.terrain !== 'grass') {
    const hasMon = state.monsters.some((m) => {
      const mhx = Math.round(m.homeX);
      const mhy = Math.round(m.homeY);
      return (mhx === x || ((m.footprint || 1) === 2 && mhx + 1 === x)) && mhy === y;
    });
    if (!hasMon) {
      t.terrain = 'grass';
      return true;
    }
  }
  return false;
}

export function expandSector(state: GameState, sectorId: string): { ok: boolean; reason?: string } {
  const sector = state.sectors.find((s) => s.id === sectorId);
  if (!sector) return { ok: false, reason: 'Setor não encontrado.' };
  if (sector.unlocked) return { ok: false, reason: 'Setor já desbloqueado.' };
  if (!isSectorAvailable(state, sector)) {
    return { ok: false, reason: 'Expanda um setor vizinho primeiro.' };
  }
  const cost = getSectorCost(sector, state.difficulty);
  if (!canAfford(state.resources, cost)) {
    sound.error();
    return { ok: false, reason: 'Recursos insuficientes para expansão.' };
  }
  deductResources(state.resources, cost);
  if (cost.gold > 0) recordGoldTx(state, -cost.gold, 'expansion', `Expansão: ${sector.name}`);
  sector.unlocked = true;
  for (let y = sector.minY; y <= sector.maxY; y++) {
    for (let x = sector.minX; x <= sector.maxX; x++) {
      state.tiles[y][x].unlocked = true;
    }
  }
  addLog(state, 'unlock', `Parque expandido: ${sector.name}!`);
  sound.expand();
  recalculateParkPrestige(state);
  return { ok: true };
}



export function makeSnapshot(state: GameState): UISnapshot {
  const alive = state.visitors.filter((v) => v.alive && !(v.state === 'ON_QUEST' && v.questTimer > 50000));
  const dead = state.visitors.filter((v) => !v.alive);
  return {
    parkName: state.parkName || 'Cidadela dos Heróis',
    mode: state.mode,
    difficulty: state.difficulty,
    paused: state.paused,
    speed: state.speed,
    day: state.day,
    dayProgress: state.dayProgress,
    resources: { ...state.resources },
    parkPrestige: state.parkPrestige,
    parkRating: state.parkRating,
    aliveCount: alive.length,
    deadCount: dead.length,
    favoriteCount: state.visitors.filter((v) => v.isFavorite).length,
    legendCount: alive.filter((v) => v.tier === 'Lenda Viva').length,
    apprenticeCount: alive.filter((v) => v.tier === 'Aprendiz').length,
    partyCount: state.parties.filter((p) =>
      p.memberIds.some((id) => state.visitors.find((v) => v.id === id && v.alive))
    ).length,
    onQuestCount: alive.filter((v) => v.state === 'ON_QUEST').length,
    totalRevenue: state.totalRevenue,
    totalDungeonsCleared: state.totalDungeonsCleared,
    totalDeaths: state.totalDeaths,
    totalResurrections: state.totalResurrections,
    autoResurrect: state.autoResurrect,
    unlockedDungeons: [...state.unlockedDungeons],
    buildings: state.buildings.map((b) => ({ ...b, occupantIds: [...b.occupantIds] })),
    monsters: state.monsters.map((m) => ({ ...m })),
    animals: (state.animals || []).map((a) => ({ ...a })),
    visitors: state.visitors.map((v) => ({
      ...v,
      attributes: v.attributes ? { ...v.attributes } : rollAttributes3d6(),
      diceRolls: Array.isArray(v.diceRolls) ? [...v.diceRolls] : [],
      statGear: Array.isArray(v.statGear) ? v.statGear.map((g) => ({ ...g })) : [],
      blessings: [...v.blessings],
      curses: [...v.curses],
      thoughts: [...v.thoughts],
    })),
    parties: state.parties.map((p) => ({ ...p, memberIds: [...p.memberIds] })),
    sectors: state.sectors.map((s) => ({ ...s, cost: { ...s.cost } })),
    logs: state.logs.slice(0, 50),
    activeEventLabel: state.activeEventLabel,
    eventQueuePaused: !!state.eventQueuePaused,
    parkRules: state.parkRules ? { ...state.parkRules } : getDefaultParkRules(),
    huntStats: state.huntStats ? { ...state.huntStats } : getDefaultHuntStats(),
    dailyUpkeep: getDailyUpkeep(state),
    materialGainPerDay: DIFFICULTIES[state.difficulty].materialGainPerDay,
    bankruptDays: state.bankruptDays || 0,
    departuresCount: state.departuresCount || 0,
    reputationBreakdown: state.reputationBreakdown ? { ...state.reputationBreakdown } : undefined,
    season: state.season || getSeasonForDay(state.day),
    weather: state.weather || 'sol',
    dailyHistory: Array.isArray(state.dailyHistory) ? state.dailyHistory.slice(-14) : [],
    lightningLevel: state.lightningLevel || 1,
    lightningKills: state.lightningKills || 0,
    peakVisitors: state.peakVisitors || alive.length,
    totalMonstersKilled: state.totalMonstersKilled || 0,
    debtAlertStage: getDebtAlertStage(state.resources.gold),
    gameOver: !!state.gameOver,
    gameOverReason: state.gameOverReason || null,
    parkClosed: !!state.parkClosed,
    evacuatingCount: state.parkClosed ? alive.length : 0,
    closedRosterCount: Array.isArray(state.closedRoster) ? state.closedRoster.length : 0,
    unlockedBadges: Array.isArray(state.unlockedBadges) ? [...state.unlockedBadges] : [],
    tutorialDismissed: !!state.tutorialDismissed,
    clanCount: (state.clans || []).length,
    showClanOverlay: !!state.showClanOverlay,
    clanDay7NoticePending:
      !state.isTutorial && state.day >= (state.clanNoticeDay || 7) && !state.clanDay7NoticeShown,
    isTutorial: !!state.isTutorial,
    tutorialId: state.tutorialId,
  };
}

export function unlockBadge(state: GameState, badgeId: string) {
  if (!Array.isArray(state.unlockedBadges)) state.unlockedBadges = [];
  if (state.unlockedBadges.includes(badgeId)) return;
  const def = BADGE_DEFS.find((b) => b.id === badgeId);
  if (!def) return;
  state.unlockedBadges.push(badgeId);
  addLog(state, 'legend', `🏅 Emblema conquistado: ${def.name}! (${def.description})`);
}

export function getBadgeProgress(state: UISnapshot | GameState, badgeId: string): number {
  const closedCount =
    'closedRosterCount' in state
      ? state.closedRosterCount
      : Array.isArray(state.closedRoster)
      ? state.closedRoster.length
      : 0;
  const alive =
    state.visitors.filter((v) => v.alive && !(v.state === 'ON_QUEST' && v.questTimer > 50000)).length +
    closedCount;
  switch (badgeId) {
    case 'pop_25':
    case 'pop_100':
    case 'pop_500':
    case 'pop_1000':
      return Math.max(state.peakVisitors || 0, alive);
    case 'gold_5k':
    case 'gold_25k':
      return Math.max(0, Math.round(state.resources.gold));
    case 'dungeons_5':
    case 'dungeons_25':
      return state.totalDungeonsCleared || 0;
    case 'monsters_10':
    case 'monsters_50':
      return state.totalMonstersKilled || 0;
    case 'lightning_kill':
      return state.lightningKills || 0;
    case 'calamity_1':
      return state.unlockedBadges?.includes('calamity_1') ? 1 : 0;
    case 'merge_tier4':
      return state.buildings.some((b) => (b.mergeTier || 1) >= 4) ? 1 : 0;
    case 'survive_day10':
    case 'survive_day30':
      return state.day || 1;
    default:
      return 0;
  }
}

export function checkBadges(state: GameState) {
  for (const b of BADGE_DEFS) {
    if (getBadgeProgress(state, b.id) >= b.goal) {
      unlockBadge(state, b.id);
    }
  }
}

function getSlotKey(slot: 1 | 2 | 3): string {
  return `${SAVE_SLOT_PREFIX}${slot}`;
}

function hydrateLoadedState(parsed: GameState): GameState | null {
  if (!parsed || !parsed.tiles || !parsed.buildings) return null;
  parsed.floatingTexts = [];
  parsed.particles = [];
  parsed.lightningEffects = [];
  if (!parsed.parkName) parsed.parkName = 'Cidadela dos Heróis';
  if (!parsed.monsters) parsed.monsters = [];
  if (!Array.isArray(parsed.animals)) parsed.animals = [];
  if (parsed.nextEventTimer === undefined) parsed.nextEventTimer = 95;
  if (parsed.activeEventLabel === undefined) parsed.activeEventLabel = null;
  if (parsed.eventQueuePaused === undefined) parsed.eventQueuePaused = false;
  if (!parsed.eventQueue) parsed.eventQueue = [];
  if (!Array.isArray(parsed.clans)) parsed.clans = [];
  if (parsed.showClanOverlay === undefined) parsed.showClanOverlay = false;
  if (parsed.seaUnlocked === undefined) parsed.seaUnlocked = false;
  if (!Array.isArray(parsed.turtles) || parsed.turtles.length === 0) {
    parsed.turtles = createInitialGiantTurtles();
  } else if (
    !hasLinguisticTower(parsed) &&
    parsed.turtles.every((tt) => !Array.isArray(tt.slots) || tt.slots.length === 0)
  ) {
    // Enforce discovery order on saves where the sea/turtles were unlocked without the tower
    parsed.seaUnlocked = false;
    for (const tt of parsed.turtles) {
      tt.status = 'sleeping';
      tt.sinkingProgress = 0;
    }
  }
  if (!parsed.parkRules) parsed.parkRules = getDefaultParkRules();
  if (!parsed.huntStats) parsed.huntStats = getDefaultHuntStats();
  if (parsed.bankruptDays === undefined) parsed.bankruptDays = 0;
  if (parsed.departuresCount === undefined) parsed.departuresCount = 0;
  if (parsed.lightningLevel === undefined) parsed.lightningLevel = 1;
  if (parsed.lightningKills === undefined) parsed.lightningKills = 0;
  if (parsed.peakVisitors === undefined) parsed.peakVisitors = (parsed.visitors || []).filter((v) => v.alive).length;
  if (parsed.totalMonstersKilled === undefined) parsed.totalMonstersKilled = 0;
  if (parsed.debtAlertStage === undefined) parsed.debtAlertStage = getDebtAlertStage(parsed.resources?.gold || 0);
  if (parsed.gameOver === undefined) parsed.gameOver = false;
  if (parsed.gameOverReason === undefined) parsed.gameOverReason = null;
  if ((parsed.gameOverReason as string) === 'hr_takeovers') parsed.gameOverReason = 'bankruptcy';
  if (parsed.parkClosed === undefined) parsed.parkClosed = false;
  if (!Array.isArray(parsed.closedRoster)) parsed.closedRoster = [];
  if (!Array.isArray(parsed.unlockedBadges)) parsed.unlockedBadges = [];
  parsed.unlockedBadges = parsed.unlockedBadges.filter((id) => id !== 'hr_survivor');
  // Migrate away legacy HR buildings/tiles safely
  parsed.buildings = parsed.buildings.filter((b) => (b.defId as string) !== 'departamento_rh');
  for (const row of parsed.tiles) {
    if (!Array.isArray(row)) continue;
    for (const tile of row) {
      if (tile && 'seizedByHR' in tile) {
        delete (tile as { seizedByHR?: boolean }).seizedByHR;
      }
      if (tile?.buildingId && !parsed.buildings.some((b) => b.id === tile.buildingId)) {
        tile.buildingId = null;
      }
    }
  }
  if (parsed.clanNoticeDay === undefined) {
    parsed.clanNoticeDay = 6 + Math.floor(Math.random() * 3);
  }
  // Migrate buildings
  for (const b of parsed.buildings) {
    if (b.totalUpkeepPaid === undefined) b.totalUpkeepPaid = 0;
    if (b.totalWagesPaid === undefined) b.totalWagesPaid = 0;
    if (b.extraFloors === undefined) b.extraFloors = 0;
    if (b.bossLevelBonus === undefined) b.bossLevelBonus = 0;
    if (b.treasureLevel === undefined) b.treasureLevel = 0;
    if (b.trapLevel === undefined) b.trapLevel = 0;
    if (b.hoardGold === undefined) b.hoardGold = 0;
    if (b.lootBankGold === undefined) b.lootBankGold = 0;
    if (b.totalHeroGoldLooted === undefined) b.totalHeroGoldLooted = 0;
    if (b.mergeTier === undefined) b.mergeTier = 1;
    if (b.wildlifeLevel === undefined) b.wildlifeLevel = BUILDINGS[b.defId]?.wildlifeBreedKind ? 0 : undefined;
    if (isWorkBuilding(BUILDINGS[b.defId]) && b.woodWage === undefined) {
      b.woodWage = BUILDINGS[b.defId].defaultWorkWage ?? BUILDINGS[b.defId].defaultWoodWage ?? 16;
    }
  }
  // Ensure flying flags are hydrated on monsters
  for (const m of parsed.monsters) {
    if (m.canFly === undefined) m.canFly = !!MONSTER_DEFS[m.kind]?.canFly;
  }
  // Migrate visitors and rescue anyone stuck in water without a boat
  for (const v of parsed.visitors || []) {
    if (!v.attributes) v.attributes = rollAttributes3d6();
    if (!Array.isArray(v.diceRolls)) v.diceRolls = [];
    if (!Array.isArray(v.statGear)) v.statGear = [];
    if (v.hasFishingRod === undefined) v.hasFishingRod = false;
    if (v.rawMeat === undefined) v.rawMeat = 0;
    if (v.cookedMeals === undefined) v.cookedMeals = 0;
    if (v.debtGold === undefined) v.debtGold = 0;
    if (v.renown === undefined) v.renown = 0;
    if (v.animalsHunted === undefined) v.animalsHunted = 0;
    if (v.duelsWon === undefined) v.duelsWon = 0;
    if (v.duelsLost === undefined) v.duelsLost = 0;
    if (!v.faction) v.faction = pickFactionForClass(v.advClass);
    if (v.boatReturning === undefined) v.boatReturning = false;
    if (v.alive && !v.inBoat && v.state !== 'ON_QUEST' && v.state !== 'IN_BUILDING') {
      const curTile = parsed.tiles[Math.round(v.y)]?.[Math.round(v.x)];
      if (curTile && curTile.terrain === 'water' && !curTile.isBridge) {
        const dry = getAdjacentWalkable(parsed, Math.round(v.x), Math.round(v.y));
        v.x = dry.x;
        v.y = dry.y;
        v.path = [];
      }
    }
  }
  if (!parsed.season) parsed.season = getSeasonForDay(parsed.day || 1);
  if (!parsed.weather) parsed.weather = 'sol';
  if (!Array.isArray(parsed.dailyHistory)) parsed.dailyHistory = [];
  for (const p of parsed.parties || []) {
    if (!p.faction) p.faction = pick(FACTION_ORDER);
  }
  ensureEventQueue(parsed);
  return parsed;
}

export function getSaveSlotsMeta(): SaveSlotMeta[] {
  const slots: Array<1 | 2 | 3> = [1, 2, 3];
  return slots.map((slot) => {
    try {
      const raw =
        localStorage.getItem(getSlotKey(slot)) || (slot === 1 ? localStorage.getItem(SAVE_KEY) : null);
      if (!raw) return { slot, exists: false };
      const parsed = JSON.parse(raw) as GameState & { __savedAt?: number };
      if (!parsed || !parsed.tiles) return { slot, exists: false };
      return {
        slot,
        exists: true,
        parkName: parsed.parkName || 'Cidadela dos Heróis',
        day: parsed.day || 1,
        gold: Math.round(parsed.resources?.gold || 0),
        aliveCount: (parsed.visitors || []).filter((v) => v.alive).length,
        difficulty: parsed.difficulty || 'normal',
        savedAt: parsed.__savedAt,
      };
    } catch {
      return { slot, exists: false };
    }
  });
}

export function isBuildingConnectedToGate(state: GameState, buildingId: string): boolean {
  const target = state.buildings.find((b) => b.id === buildingId);
  if (!target) return false;
  const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const queue: Array<[number, number]> = [[state.gatePos.x, state.gatePos.y]];
  const idx = (x: number, y: number) => y * GRID_SIZE + x;
  visited[idx(state.gatePos.x, state.gatePos.y)] = 1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length > 0) {
    const [cx, cy] = queue.shift()!;
    if (Math.abs(cx - target.x) + Math.abs(cy - target.y) === 1) {
      return true;
    }
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) continue;
      const ni = idx(nx, ny);
      if (visited[ni]) continue;
      const t = state.tiles[ny][nx];
      if (!t.unlocked && !(nx === state.gatePos.x && ny === state.gatePos.y)) continue;
      if (!isPathTile(t) && !(nx === state.gatePos.x && ny === state.gatePos.y)) continue;
      visited[ni] = 1;
      queue.push([nx, ny]);
    }
  }
  return false;
}

export function saveGame(state: GameState, slot: 1 | 2 | 3 = 1): boolean {
  if (state.isTutorial) return false;
  try {
    const clean = {
      ...state,
      floatingTexts: [],
      particles: [],
      lightningEffects: [],
      __savedAt: Date.now(),
    };
    const json = JSON.stringify(clean);
    localStorage.setItem(getSlotKey(slot), json);
    if (slot === 1) localStorage.setItem(SAVE_KEY, json);
    return true;
  } catch {
    return false;
  }
}

export function hasSavedGame(): boolean {
  try {
    return (
      !!localStorage.getItem(SAVE_KEY) ||
      !!localStorage.getItem(getSlotKey(1)) ||
      !!localStorage.getItem(getSlotKey(2)) ||
      !!localStorage.getItem(getSlotKey(3))
    );
  } catch {
    return false;
  }
}

export function loadSavedGame(slot?: 1 | 2 | 3): GameState | null {
  try {
    const raw = slot
      ? localStorage.getItem(getSlotKey(slot)) || (slot === 1 ? localStorage.getItem(SAVE_KEY) : null)
      : localStorage.getItem(getSlotKey(1)) ||
        localStorage.getItem(SAVE_KEY) ||
        localStorage.getItem(getSlotKey(2)) ||
        localStorage.getItem(getSlotKey(3));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    return hydrateLoadedState(parsed);
  } catch {
    return null;
  }
}

export function clearSavedGame(slot?: 1 | 2 | 3) {
  try {
    if (slot) {
      localStorage.removeItem(getSlotKey(slot));
      if (slot === 1) localStorage.removeItem(SAVE_KEY);
    } else {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(getSlotKey(1));
      localStorage.removeItem(getSlotKey(2));
      localStorage.removeItem(getSlotKey(3));
    }
  } catch {
    // ignore
  }
}

export function exportSaveJson(state: GameState): string {
  return JSON.stringify(
    {
      ...state,
      floatingTexts: [],
      particles: [],
      lightningEffects: [],
      __savedAt: Date.now(),
    },
    null,
    2
  );
}

export function importSaveJson(raw: string): GameState | null {
  try {
    const parsed = JSON.parse(raw) as GameState;
    return hydrateLoadedState(parsed);
  } catch {
    return null;
  }
}
