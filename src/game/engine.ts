import {
  ATTR_SHORT,
  BUILDINGS,
  CLASS_INFO,
  CURSE_NAMES,
  DAYS_PER_SEASON,
  DIFFICULTIES,
  DUNGEON_ORDER,
  EVENT_MONSTER_POOL,
  FACTION_ORDER,
  FACTIONS,
  FIRST_NAMES_F,
  FIRST_NAMES_M,
  FIRST_NAMES_NB,
  GENDERS,
  GRID_SIZE,
  HAIR_COLORS,
  INITIAL_SECTORS,
  LEGENDARY_PARTY_TEMPLATES,
  MONSTER_DEFS,
  MOUNT_NAMES,
  PARTY_TEMPLATES,
  PATH_COST,
  PLAYABLE_CLASSES,
  RACES,
  RACE_SKIN_COLORS,
  SAND_COST,
  SEASON_ORDER,
  SEASONS,
  STAT_GEAR_POOL,
  SURNAMES,
  WATER_COST,
  WEATHERS,
} from './catalog';
import { sound } from './sound';
import {
  AdventurerClass,
  AdventurerTier,
  AttributeKey,
  Attributes,
  BuildingDef,
  BuildingInstance,
  DailyHistoryEntry,
  DiceRollEntry,
  Difficulty,
  ExpansionSector,
  FactionId,
  GameState,
  Gender,
  HuntStats,
  LogEntry,
  MonsterKind,
  MonsterSpawnConfig,
  MonsterUnit,
  ParkRules,
  Party,
  SeasonId,
  WeatherId,
  Race,
  ReputationBreakdown,
  Resources,
  Tile,
  UISnapshot,
  Visitor,
  WildAnimal,
  WildAnimalKind,
} from './types';

const SAVE_KEY = 'cidadela_dos_herois_save_v2';
const DAY_DURATION_SEC = 102; // Slower, more comfortable in-game day pace at 1x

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

export function getSeasonForDay(day: number): SeasonId {
  const idx = Math.floor(Math.max(0, day - 1) / DAYS_PER_SEASON) % SEASON_ORDER.length;
  return SEASON_ORDER[idx];
}

export function pickWeatherForSeason(season: SeasonId): WeatherId {
  const r = Math.random();
  if (season === 'inverno') {
    if (r < 0.42) return 'neve';
    if (r < 0.62) return 'neblina';
    return 'sol';
  }
  if (season === 'outono') {
    if (r < 0.34) return 'chuva';
    if (r < 0.54) return 'neblina';
    if (r < 0.64) return 'tempestade';
    return 'sol';
  }
  if (season === 'primavera') {
    if (r < 0.28) return 'chuva';
    if (r < 0.38) return 'neblina';
    return 'sol';
  }
  // verao
  if (r < 0.14) return 'tempestade';
  if (r < 0.24) return 'chuva';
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

function grantVisitorGold(state: GameState, v: Visitor, amount: number, sourceLabel?: string) {
  const gain = Math.max(0, Math.round(amount));
  if (gain <= 0) return;
  v.gold += gain;
  if (v.debtGold && v.debtGold > 0 && v.gold > 0) {
    const payBack = Math.min(v.debtGold, v.gold);
    v.gold -= payBack;
    v.debtGold -= payBack;
    state.resources.gold += payBack;
    state.totalRevenue += payBack;
    if (v.debtGold <= 0) {
      addThought(v, `Quitei toda a minha dívida de ressurreição com o parque!`, state.day);
      addLog(state, 'info', `${v.name} quitou sua dívida de ressurreição (+${payBack}o ao parque).`, v.id, 'visitor');
    } else if (sourceLabel) {
      addThought(v, `Paguei ${payBack}o da minha dívida (resta ${v.debtGold}o).`, state.day);
    }
  }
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
  return true;
}

export function setBuildingBannerColor(state: GameState, buildingId: string, color?: string): boolean {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return false;
  b.bannerColor = color || undefined;
  return true;
}

export function setMonsterTint(state: GameState, monsterId: string, color?: string): boolean {
  const m = state.monsters.find((x) => x.id === monsterId);
  if (!m) return false;
  m.customTint = color || undefined;
  return true;
}

export function getDungeonEffectiveStats(b: BuildingInstance) {
  const def = BUILDINGS[b.defId];
  const mergeTier = Math.max(1, Math.min(4, b.mergeTier || 1));
  const mergeBonusFloors = mergeTier - 1;
  const extraFloors = b.extraFloors || 0;
  const bossLevelBonus = b.bossLevelBonus || 0;
  const treasureLevel = b.treasureLevel || 0;
  const trapLevel = b.trapLevel || 0;
  const floors = (def?.floors || 2) + extraFloors + mergeBonusFloors;
  const bossLevel = (def?.recommendedMinLevel || 1) + 1 + bossLevelBonus + Math.floor(mergeBonusFloors * 0.7);
  const duration = Math.round((def?.serviceDuration || 10) + extraFloors * 3.8 + mergeBonusFloors * 1.5);
  const rewardMult = 1 + treasureLevel * 0.28 + extraFloors * 0.14 + mergeBonusFloors * 0.25;
  const trapDc = 10 + Math.floor(floors * 0.8) + trapLevel * 2;
  return {
    floors,
    extraFloors,
    bossLevel,
    bossLevelBonus,
    treasureLevel,
    trapLevel,
    duration,
    rewardMult,
    trapDc,
    rewardMin: Math.round((def?.rewardGoldMin || 40) * rewardMult),
    rewardMax: Math.round((def?.rewardGoldMax || 80) * rewardMult),
    essenceDrop: (def?.essenceDrop || 1) + Math.floor((treasureLevel + extraFloors + mergeBonusFloors) / 2),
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

export function getBuildingEffectiveStats(state: GameState, b: BuildingInstance) {
  const def = BUILDINGS[b.defId];
  const mergeTier = Math.max(1, Math.min(4, b.mergeTier || 1));
  const wildlifeLevel = Math.max(0, b.wildlifeLevel || 0);
  const diffMult = DIFFICULTIES[state.difficulty].upkeepMult;
  const seasonDef = SEASONS[state.season || getSeasonForDay(state.day)];
  const baseUpkeep = def?.upkeepPerDay || 0;
  const upkeepPerDay =
    baseUpkeep > 0 || wildlifeLevel > 0
      ? Math.round((baseUpkeep * (1 + (mergeTier - 1) * 0.55) + wildlifeLevel * 3) * diffMult)
      : 0;
  const baseCap = def?.capacity || 1;
  const capacity = baseCap + (mergeTier - 1) * Math.max(1, Math.ceil(baseCap * 0.6));
  const yieldMult = 1 + (mergeTier - 1) * 0.75;
  const woodSeasonMult = b.defId === 'bosque' || b.defId === 'floresta' ? seasonDef.woodMult : 1;
  const mineSeasonMult = b.defId === 'mina_ouro' || b.defId === 'mina_gemas' ? seasonDef.mineMult : 1;
  const woodYield = def?.woodYield ? Math.round(def.woodYield * yieldMult * woodSeasonMult) : 0;
  const workGoldYield = def?.workGoldYield ? Math.round(def.workGoldYield * yieldMult * mineSeasonMult) : 0;
  const workMaterialsYield = def?.workMaterialsYield
    ? Math.round(def.workMaterialsYield * yieldMult * woodSeasonMult)
    : woodYield;
  const workEssenceYield = def?.workEssenceYield
    ? Math.max(def.workEssenceYield, Math.round(def.workEssenceYield * yieldMult))
    : 0;
  const workSite = isWorkBuilding(def);
  const fairWage = getFairWage(def);
  const workWage = getWorkWage(b);
  const isLowWage = workSite && b.isOpen && workWage < fairWage;
  const shopSeasonMult = def?.category === 'shop' ? seasonDef.shopMult : 1;
  const passiveGold = def?.passiveGold
    ? Math.round(def.passiveGold * (1 + (mergeTier - 1) * 0.7) * mineSeasonMult * shopSeasonMult)
    : 0;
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
  if (!def || def.isSpecial) return null;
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
    if (!other || other.id === b.id) continue;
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
  if (!def || def.isSpecial) return { ok: false, message: 'Esta estrutura não pode ser fundida.' };
  const source = sourceId
    ? state.buildings.find((x) => x.id === sourceId)
    : findMergeCandidate(state, target);
  if (!source || source.id === target.id || source.defId !== target.defId) {
    return { ok: false, message: 'Nenhuma construção idêntica adjacente disponível para fundir.' };
  }
  const tTier = target.mergeTier || 1;
  const sTier = source.mergeTier || 1;
  if (tTier >= 4) return { ok: false, message: 'Esta construção já está no nível máximo de fusão (Nv.4).' };

  const newTier = Math.min(4, Math.max(tTier, sTier) + 1);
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
  const costs = getDungeonUpgradeCosts(b);
  const cost = costs[kind];
  if (!canAfford(state.resources, cost)) {
    sound.error();
    return { ok: false, message: 'Recursos insuficientes.' };
  }
  deductResources(state.resources, cost);
  if (kind === 'floor') {
    b.extraFloors = (b.extraFloors || 0) + 1;
    const st = getDungeonEffectiveStats(b);
    addFloat(state, b.x, b.y, `+1 Andar (${st.floors}a)`, '#ffd066', 48);
    sound.build();
    return { ok: true, message: `${getBuildingDisplayName(b)} agora tem ${st.floors} andares (${st.duration}s)!` };
  }
  if (kind === 'boss') {
    b.bossLevelBonus = (b.bossLevelBonus || 0) + 1;
    const st = getDungeonEffectiveStats(b);
    addFloat(state, b.x, b.y, `Chefe Nv.${st.bossLevel}`, '#ff8066', 48);
    sound.build();
    return { ok: true, message: `Chefe elevado para Nv. ${st.bossLevel}!` };
  }
  if (kind === 'treasure') {
    b.treasureLevel = (b.treasureLevel || 0) + 1;
    addFloat(state, b.x, b.y, `Tesouro Nv.${b.treasureLevel}`, '#ffe082', 48);
    sound.build();
    return { ok: true, message: `Tesouros aprimorados para Nv. ${b.treasureLevel}!` };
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
  if (!sector.requires || sector.requires.length === 0) return true;
  return sector.requires.every((reqId) => state.sectors.find((s) => s.id === reqId)?.unlocked);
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

export function getWoodInterestLabel(wage: number, fairWage = 14): string {
  if (wage <= 0) return 'Sem pagamento! Heróis recusam e reputação cai.';
  if (wage < Math.round(fairWage * 0.6)) return `Salário muito baixo (justo: ${fairWage}o) · forte insatisfação e queda na reputação.`;
  if (wage < fairWage) return `Abaixo do justo (${fairWage}o) · leve insatisfação e penalidade na reputação.`;
  if (wage < fairWage + 8) return `Salário justo (${fairWage}o+) · atrai iniciantes e heróis sem ouro.`;
  return 'Salário generoso · alta procura e bom humor dos trabalhadores!';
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

function buildInitialTiles(sectors: ExpansionSector[]): Tile[][] {
  const tiles: Tile[][] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      const sector =
        sectors.find((s) => x >= s.minX && x <= s.maxX && y >= s.minY && y <= s.maxY) || sectors[0];
      // Scenic winding brook along the west edge of the central valley inside 48x48 world
      const brookCenter = 16.4 + Math.sin(y * 0.24) * 1.85;
      const isWater = Math.abs(x - brookCenter) < 0.8 && y >= 1 && y <= GRID_SIZE - 2;
      const noise = Math.sin(x * 1.7 + y * 2.3) * 0.5 + Math.cos(x * 0.9 - y * 1.1) * 0.5;
      row.push({
        x,
        y,
        terrain: isWater ? 'water' : noise > 0.35 ? 'meadow' : 'grass',
        unlocked: sector.unlocked,
        sectorId: sector.id,
        hasPath: false,
        buildingId: null,
        flowerVariant: (x * 7 + y * 13) % 11 === 0 ? ((x + y) % 3) + 1 : 0,
        grassShade: (Math.sin(x * 3.1 + y * 2.7) + 1) * 0.5,
      });
    }
    tiles.push(row);
  }
  return tiles;
}

function placeStarterBuilding(state: GameState, defId: string, x: number, y: number): BuildingInstance | null {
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

function createVisitor(
  state: GameState,
  tier: AdventurerTier,
  partyId: string | null,
  preferredClass?: AdventurerClass,
  spawnAt?: { x: number; y: number }
): Visitor {
  const gender = pick(GENDERS);
  const race = pick(RACES);
  const name = generateName(gender);
  const skinColor = pick(RACE_SKIN_COLORS[race]);
  const hairColor = pick(HAIR_COLORS);

  const isApprentice = tier === 'Aprendiz';
  const isLegend = tier === 'Lenda Viva';

  const advClass: AdventurerClass = isApprentice
    ? 'Sem Classe'
    : preferredClass || pick(PLAYABLE_CLASSES);
  const classInfo = CLASS_INFO[advClass];

  const level = isApprentice
    ? 1
    : isLegend
    ? Math.floor(randRange(8, 12))
    : Math.floor(randRange(2, 6));

  const weaponLevel = isApprentice ? 1 : isLegend ? 3 : Math.random() < 0.45 ? 2 : 1;
  const armorLevel = isApprentice ? 1 : isLegend ? 3 : Math.random() < 0.35 ? 2 : 1;
  const mountLevel = isLegend ? (Math.random() < 0.55 ? 4 : 3) : Math.random() < 0.25 && !isApprentice ? 1 : 0;

  const attributes = rollAttributes3d6();
  const conMod = getAttrMod(attributes.constituicao);
  const maxHp = Math.max(30, 40 + level * 13 + conMod * 5 + (classInfo.role === 'tank' ? 16 : 0) + armorLevel * 7);
  const gold = isApprentice
    ? Math.floor(randRange(75, 130))
    : isLegend
    ? Math.floor(randRange(380, 680))
    : Math.floor(randRange(165, 290));
  const prestige = isApprentice
    ? Math.floor(randRange(0, 12))
    : isLegend
    ? Math.floor(randRange(260, 520))
    : Math.floor(randRange(35, 120));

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
    xpToNext: level * 90,
    hp: maxHp,
    maxHp,
    energy: Math.floor(randRange(72, 100)),
    hunger: Math.floor(randRange(8, 34)),
    mood: Math.floor(randRange(68, 92)),
    gold,
    prestige,
    weaponLevel,
    weaponName: classInfo.weapons[Math.min(weaponLevel - 1, classInfo.weapons.length - 1)],
    armorLevel,
    armorName: classInfo.armors[Math.min(armorLevel - 1, classInfo.armors.length - 1)],
    mountLevel,
    mountName: MOUNT_NAMES[mountLevel],
    potions: isApprentice ? 1 : isLegend ? 3 : 1 + Math.floor(Math.random() * 2),
    attributes,
    diceRolls: [],
    statGear: [],
    hasFishingRod: Math.random() < (advClass === 'Caçador' ? 0.65 : 0.16),
    rawMeat: 0,
    cookedMeals: Math.random() < 0.25 ? 1 : 0,
    debtGold: 0,
    blessings: isLegend
      ? [{ deity: 'solaris', name: 'Bênção Solar', powerBonus: 0.14, defenseBonus: 0.12, expiresAtDay: state.day + 4 }]
      : [],
    curses: [],
    alive: true,
    resurrectionCount: 0,
    diedAtDay: null,
    deathCause: null,
    deathBuildingId: null,
    dungeonsCleared: isLegend ? Math.floor(randRange(6, 14)) : isApprentice ? 0 : Math.floor(randRange(0, 3)),
    questsCompleted: isLegend ? Math.floor(randRange(10, 22)) : Math.floor(randRange(0, 4)),
    monstersDefeated: 0,
    animalsHunted: 0,
    duelsWon: 0,
    duelsLost: 0,
    renown: isLegend ? Math.floor(randRange(18, 45)) : 0,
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
    desireLabel: 'Explorar o vale',
    waitTimer: 0,
    questTimer: 0,
    raidGroupIds: [],
    lastCampId: null,
    thoughtIcon: isLegend ? 'crown' : null,
    thoughtIconTimer: isLegend ? 5 : 0,
    thoughts: [
      {
        text: isApprentice
          ? 'Cheguei para treinar e descobrir minha vocação!'
          : isLegend
          ? 'Busco uma masmorra digna de minha lenda!'
          : 'Bom lugar para acampar, equipar e buscar glória.',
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

function createParty(state: GameState, isLegendary: boolean): Party {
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

  const gatePos = { x: 23, y: 29 };
  const graveyardPos = { x: 19, y: 20 };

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
    gatePos,
    graveyardPos,
  };
  ensureEventQueue(state);

  // Carve main cobblestone road network inside central valley (x:18..29, y:18..29)
  for (let y = 20; y <= 29; y++) {
    state.tiles[y][23].hasPath = true;
    state.tiles[y][24].hasPath = y >= 23 && y <= 26;
  }
  for (let x = 19; x <= 28; x++) {
    state.tiles[24][x].hasPath = true;
  }
  for (let x = 20; x <= 27; x++) {
    state.tiles[21][x].hasPath = true;
  }
  state.tiles[27][22].hasPath = true;
  state.tiles[27][25].hasPath = true;
  state.tiles[26][22].hasPath = true;
  state.tiles[26][25].hasPath = true;
  state.tiles[25][22].hasPath = true;
  state.tiles[25][25].hasPath = true;
  state.tiles[23][22].hasPath = true;
  state.tiles[23][26].hasPath = true;
  state.tiles[22][23].hasPath = true;
  state.tiles[22][26].hasPath = true;
  state.tiles[20][19].hasPath = true;
  state.tiles[20][20].hasPath = true;

  // Charming wooden bridge on west road approach where brook crosses y=24
  for (let x = 0; x < GRID_SIZE; x++) {
    if (state.tiles[24][x].terrain === 'water') {
      state.tiles[24][x].isBridge = true;
    }
  }

  // Starter fixed structures
  placeStarterBuilding(state, 'portao_real', gatePos.x, gatePos.y);
  placeStarterBuilding(state, 'cemiterio', graveyardPos.x, graveyardPos.y);

  // Starter small scenic pond in west-south meadow (ready for a Cais de Barcos!)
  for (const [wx, wy] of [
    [19, 25],
    [20, 25],
    [19, 26],
    [20, 26],
  ]) {
    state.tiles[wy][wx].terrain = 'water';
    state.tiles[wy][wx].flowerVariant = 0;
  }

  if (diff.minimalStart) {
    // Hardcore: ONLY a gold mine and a wood grove (bosque)!
    placeStarterBuilding(state, 'mina_ouro', 21, 23);
    placeStarterBuilding(state, 'bosque', 28, 23);
  } else {
    // Campground zone (southeast)
    placeStarterBuilding(state, 'fogueira', 26, 26);
    placeStarterBuilding(state, 'tenda', 27, 25);
    placeStarterBuilding(state, 'tenda', 27, 27);

    // Market & training (center)
    placeStarterBuilding(state, 'loja_pocoes', 21, 25);
    placeStarterBuilding(state, 'arena_combate', 25, 22);
    placeStarterBuilding(state, 'biblioteca_magia', 21, 22);

    // Temple of Solaris (west-north)
    placeStarterBuilding(state, 'templo_solaris', 20, 23);

    // First dungeon: Cripta dos Goblins (north road!)
    placeStarterBuilding(state, 'masmorra_goblins', 23, 19);

    // Starter wood-gathering grove (bosque) on the east edge
    placeStarterBuilding(state, 'bosque', 28, 23);
  }

  // Scenery & atmosphere
  placeStarterBuilding(state, 'carvalho', 19, 27);
  placeStarterBuilding(state, 'carvalho', 28, 20);
  placeStarterBuilding(state, 'carvalho', 28, 28);
  placeStarterBuilding(state, 'cipreste', 18, 22);
  placeStarterBuilding(state, 'cipreste', 22, 19);
  placeStarterBuilding(state, 'cipreste', 24, 19);
  placeStarterBuilding(state, 'lanterna', 22, 27);
  placeStarterBuilding(state, 'lanterna', 24, 24);
  placeStarterBuilding(state, 'lanterna', 22, 21);
  placeStarterBuilding(state, 'poco', 24, 25);

  // Natural Desert & Oasis zone in outer SE/S territories + small dune edge near starting border
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const t = state.tiles[y][x];
      if (t.terrain === 'water' || t.hasPath || t.buildingId) continue;
      // Big desert expanse covering southern-east sectors (x >= 31, y >= 28)
      const distDesert = Math.hypot((x - 41) / 11, (y - 39) / 11);
      if (distDesert + Math.sin(x * 0.4 + y * 0.3) * 0.12 < 1.05) {
        t.terrain = 'sand';
        t.flowerVariant = Math.random() < 0.25 ? 1 : 0;
        // Tiny natural oasis pond inside the desert expanse
        if (Math.hypot(x - 39, y - 38) < 2.2) {
          t.terrain = 'water';
          t.flowerVariant = 0;
        }
      }
    }
  }

  // Organic randomized wild groves & desert flora across locked expansion plots
  const seedA = Math.random() * 100;
  const seedB = Math.random() * 100;
  for (let y = 1; y < GRID_SIZE - 1; y++) {
    for (let x = 1; x < GRID_SIZE - 1; x++) {
      const t = state.tiles[y][x];
      if (!t.unlocked && t.terrain !== 'water' && !t.buildingId && x !== 23) {
        if (t.terrain === 'sand') {
          const nearWater = hasAdjacentWater(state, x, y);
          if (nearWater && Math.random() < 0.45) {
            placeStarterBuilding(state, 'palmeira', x, y);
          } else if (Math.random() < 0.055) {
            placeStarterBuilding(state, Math.random() < 0.78 ? 'cacto' : 'obelisco_deserto', x, y);
          }
        } else {
          const grove =
            Math.sin(x * 0.27 + seedA) * Math.cos(y * 0.23 + seedB) +
            Math.sin((x + y) * 0.14 + seedB) * 0.55;
          const density = grove > 0.32 ? 0.30 : grove > -0.15 ? 0.08 : 0.025;
          if (Math.random() < density) {
            placeStarterBuilding(state, Math.random() < 0.60 ? 'carvalho' : 'cipreste', x, y);
          }
        }
      }
    }
  }

  // Starter roaming monsters (hardcore begins in immediate chaos!)
  if (difficulty === 'hardcore') {
    state.monsters.push(createMonsterUnit('goblin', 27, 21, true));
    state.monsters.push(createMonsterUnit('lobo', 20, 21, true));
  } else {
    const starterSlime = createMonsterUnit('slime', 28, 22, false);
    state.monsters.push(starterSlime);
  }

  // Starter wild animals (rabbits, elk, and pond fish)
  spawnWildAnimalAt(state, 'coelho', 28, 24);
  spawnWildAnimalAt(state, 'coelho', 27, 22);
  spawnWildAnimalAt(state, 'alce', 29, 25);
  spawnWildAnimalAt(state, 'peixe', 19, 25);
  spawnWildAnimalAt(state, 'peixe', 20, 26);

  // Spawn initial bustling cast
  const starterParty = createParty(state, false);
  const campFire = state.buildings.find((b) => b.defId === 'fogueira');
  starterParty.campBuildingId = campFire?.id || null;

  if (diff.minimalStart) {
    // Lean crew that immediately works the gold mine & bosque while surviving chaos
    const h1 = createVisitor(state, 'Aventureiro', starterParty.id, 'Guerreiro', { x: 24, y: 24 });
    const h2 = createVisitor(state, 'Aventureiro', starterParty.id, 'Atirador', { x: 25, y: 23 });
    starterParty.memberIds = [h1.id, h2.id];
    const w1 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 22, y: 23 });
    const w2 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 27, y: 23 });
    state.visitors.push(h1, h2, w1, w2);
  } else {
    const p1 = createVisitor(state, 'Aventureiro', starterParty.id, 'Guerreiro', { x: 25, y: 24 });
    const p2 = createVisitor(state, 'Aventureiro', starterParty.id, 'Mago', { x: 24, y: 24 });
    const p3 = createVisitor(state, 'Aventureiro', starterParty.id, 'Sacerdote', { x: 26, y: 25 });
    starterParty.memberIds = [p1.id, p2.id, p3.id];
    state.visitors.push(p1, p2, p3);

    const a1 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 23, y: 27 });
    const a2 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 22, y: 25 });
    const s1 = createVisitor(state, 'Aventureiro', null, 'Atirador', { x: 23, y: 22 });
    const s2 = createVisitor(state, 'Aventureiro', null, 'Ladrão', { x: 21, y: 24 });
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

  const alive = state.visitors.filter((v) => v.alive && !(v.state === 'ON_QUEST' && v.questTimer > 50000));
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

  if (alive.length > 0) {
    const healthPenalty =
      closedPenalty * 0.6 +
      bankruptcyPenalty * 0.9 +
      Math.min(28, deadCount * 4) +
      Math.min(22, monsterPenalty * 0.45) +
      Math.min(18, huntPenalty * 0.5) +
      Math.min(18, (state.departuresCount || 0) * 2.5) +
      Math.min(14, lowWagePenalty * 0.45);
    state.parkRating = Math.round(
      clamp(avgMood * 0.85 + Math.min(24, finalPrestige * 0.08) - healthPenalty, 5, 100)
    );
  } else {
    state.parkRating = Math.round(clamp(45 - totalPenalty * 0.5, 5, 100));
  }
}

export function getDailyUpkeep(state: GameState): number {
  let total = 0;
  for (const b of state.buildings) {
    if (!state.tiles[b.y]?.[b.x]?.unlocked) continue;
    total += getBuildingEffectiveStats(state, b).upkeepPerDay;
  }
  return total;
}

// Fast BFS pathfinding preferring cobblestone paths
function findPath(state: GameState, startX: number, startY: number, endX: number, endY: number): Array<{ x: number; y: number }> {
  const sx = clamp(Math.round(startX), 0, GRID_SIZE - 1);
  const sy = clamp(Math.round(startY), 0, GRID_SIZE - 1);
  const ex = clamp(Math.round(endX), 0, GRID_SIZE - 1);
  const ey = clamp(Math.round(endY), 0, GRID_SIZE - 1);
  if (sx === ex && sy === ey) return [];

  // Use Dijkstra-lite with tiny queue (grid is 24x24 = 576 tiles, super fast!)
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
      // Avoid walking straight through buildings unless it's the destination
      let stepCost = tile.hasPath || tile.isBridge ? 1.0 : 3.2;
      if (tile.buildingId && !(nx === ex && ny === ey)) {
        const b = state.buildings.find((bb) => bb.id === tile.buildingId);
        const def = b ? BUILDINGS[b.defId] : null;
        if (def && !def.isSpecial && def.category !== 'camp' && def.id !== 'poco' && def.id !== 'lanterna') {
          stepCost = 14.0;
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
    if (t && t.unlocked && t.hasPath && (t.terrain !== 'water' || t.isBridge)) return { x: nx, y: ny };
  }
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    const t = state.tiles[ny]?.[nx];
    if (t && t.unlocked && !t.buildingId && (t.terrain !== 'water' || t.isBridge)) return { x: nx, y: ny };
  }
  return { x, y };
}

function isWalkableLand(state: GameState, x: number, y: number): boolean {
  const tx = Math.round(x);
  const ty = Math.round(y);
  const t = state.tiles[ty]?.[tx];
  if (!t) return false;
  if (!t.unlocked && !(tx === state.gatePos.x && ty === state.gatePos.y)) return false;
  return t.terrain !== 'water' || !!t.isBridge;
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

function isMonsterAppropriateForVisitor(v: Visitor, m: MonsterUnit): boolean {
  if (m.isCalamity) {
    return v.tier === 'Lenda Viva' || v.level >= 7;
  }
  const maxAllowedLevel = v.tier === 'Aprendiz' ? 2 : v.level + 3;
  return m.level <= maxAllowedLevel;
}

// =========================================================================
// MONSTER STATS, PLACEMENT, UPGRADES & EVENTS
// =========================================================================
function createMonsterUnit(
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
  const effPack = def.isCalamity ? 1 : Math.max(1, Math.floor(cfg.packSize || 1));
  const safeWeapon = Math.max(1, Math.floor(cfg.weaponLevel || 1));
  const safeArmor = Math.max(1, Math.floor(cfg.armorLevel || 1));
  const lvlGold = safeLevelBonus * 10;
  const lvlEss = Math.floor(safeLevelBonus / 4);
  const packGold = (effPack - 1) * 32;
  const packEss = Math.floor((effPack - 1) / 2);
  const gearSteps = safeWeapon - 1 + (safeArmor - 1);
  const gearGold = gearSteps * 28;
  const gearMat = Math.ceil(gearSteps * 0.5);
  const gearEss = Math.floor(gearSteps / 2);
  return {
    gold: def.cost.gold + lvlGold + packGold + gearGold,
    materials: def.cost.materials + gearMat,
    essence: def.cost.essence + lvlEss + packEss + gearEss,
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
    return { ok: false, reason: 'Recursos insuficientes.' };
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
  mon.investedGold = cost.gold;
  state.monsters.push(mon);
  spawnParticles(state, x, y, 'sparkle', 10, def.accentColor);
  addFloat(state, x, y, `-${cost.gold}o`, '#f2b86d', 36);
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

export function removeMonster(state: GameState, monsterId: string): boolean {
  const idx = state.monsters.findIndex((x) => x.id === monsterId);
  if (idx === -1) return false;
  const m = state.monsters[idx];
  if (!m.isEvent) {
    const def = MONSTER_DEFS[m.kind];
    const baseInvested = m.investedGold !== undefined ? m.investedGold : def.cost.gold;
    state.resources.gold += Math.round(baseInvested * 0.4);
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

export function ensureEventQueue(state: GameState): MonsterKind[] {
  if (!Array.isArray(state.eventQueue)) {
    state.eventQueue = [];
  }
  const eligible = EVENT_MONSTER_POOL.filter((e) => state.parkPrestige >= e.minPrestige).map(
    (e) => e.kind
  );
  const pool: MonsterKind[] = eligible.length > 0 ? eligible : ['slime', 'lobo'];
  while (state.eventQueue.length < 5) {
    state.eventQueue.push(pick(pool));
  }
  return state.eventQueue;
}

export function getEventMonsterQueue(state: GameState) {
  return {
    queue: Array.isArray(state.eventQueue) ? state.eventQueue.slice(0, 8) : [],
    nextTimer: Math.max(0, state.nextEventTimer),
    paused: !!state.eventQueuePaused,
    hasActiveEvent: state.monsters.some((m) => m.isEvent),
    pool: EVENT_MONSTER_POOL.map((e) => ({
      ...e,
      unlocked: state.parkPrestige >= e.minPrestige,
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

  const diffCfg = DIFFICULTIES[state.difficulty];
  const isHardcore = state.difficulty === 'hardcore';
  const count =
    chosenDef.isCalamity || chosenKind === 'dragao' || chosenKind === 'golem' || chosenKind === 'verme_deserto'
      ? 1
      : isHardcore || state.parkPrestige > 190
      ? 2
      : 1;
  const spawned: MonsterUnit[] = [];

  for (let i = 0; i < count; i++) {
    const spot = pick(spawnPool);
    const mon = createMonsterUnit(chosenKind, spot.x, spot.y, true);
    const prestigeBonus = Math.floor(state.parkPrestige / 80);
    mon.level = mon.level + prestigeBonus + (isHardcore ? 1 : 0);
    mon.packSize =
      chosenDef.isCalamity || chosenKind === 'dragao' || chosenKind === 'golem' || chosenKind === 'verme_deserto'
        ? 1
        : state.parkPrestige > 210 || isHardcore
        ? 3
        : 2;
    mon.weaponLevel = chosenDef.isCalamity ? 3 : state.parkPrestige > 200 || isHardcore ? 3 : 2;
    mon.armorLevel = chosenDef.isCalamity ? 3 : state.parkPrestige > 160 || isHardcore ? 3 : 2;
    mon.maxHp = Math.round(mon.maxHp * (chosenDef.isCalamity ? 1.25 : 1.35 + prestigeBonus * 0.2) * (isHardcore ? 1.2 : 1));
    mon.hp = mon.maxHp;
    state.monsters.push(mon);
    spawned.push(mon);
    spawnParticles(state, spot.x, spot.y, 'blood', chosenDef.isCalamity ? 16 : 10, chosenDef.isCalamity ? '#d46bff' : '#ff5c45');
    addFloat(
      state,
      isWide ? spot.x + 0.5 : spot.x,
      spot.y,
      chosenDef.isCalamity ? 'CALAMIDADE!' : 'INVASÃO!',
      chosenDef.isCalamity ? '#f2a6ff' : '#ff6b54',
      chosenDef.isCalamity ? 68 : 52
    );
  }

  const label = chosenDef.isCalamity
    ? `CALAMIDADE: ${chosenDef.name}!`
    : `Ataque de ${chosenDef.name}!`;
  state.activeEventLabel = label;
  state.nextEventTimer = Math.max(18, Math.round(randRange(95, 135) * diffCfg.eventIntervalMult));
  addLog(
    state,
    'warning',
    `EVENTO: ${label} ${chosenDef.isCalamity ? 'Todos os heróis disponíveis foram convocados!' : 'Aventureiros próximos estão se reunindo para defender o parque!'}`
  );
  sound.unlockDungeon();

  // Rally nearby alive land adventurers to surround the threat together!
  rallyAdventurersToMonster(state, spawned[0], chosenDef.isCalamity ? 12 : 6);
  return true;
}

function rallyAdventurersToMonster(state: GameState, mon: MonsterUnit, maxCount: number): number {
  if (mon.isAquatic || mon.respawnTimer > 0) return 0;
  const candidates = state.visitors
    .filter(
      (v) =>
        v.alive &&
        !v.inBoat &&
        v.state !== 'IN_BUILDING' &&
        v.state !== 'ON_QUEST' &&
        v.state !== 'LEAVING' &&
        v.hp >= v.maxHp * 0.3 &&
        v.huntingMonsterId !== mon.id &&
        isMonsterAppropriateForVisitor(v, mon)
    )
    .sort((a, b) => Math.hypot(a.x - mon.x, a.y - mon.y) - Math.hypot(b.x - mon.x, b.y - mon.y));

  let rallied = 0;
  for (const v of candidates) {
    if (rallied >= maxCount) break;
    const d = Math.hypot(v.x - mon.x, v.y - mon.y);
    const standOff = getStandOffTile(state, mon, rallied + Math.abs(v.name.charCodeAt(0)));
    const path = findPath(state, v.x, v.y, standOff.x, standOff.y);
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
  const monPower = getMonsterPower(m) * (1.28 + diff.lethalityMult * 0.34);
  const groupBonus = aliveFighters.length >= 2 ? Math.min(4, aliveFighters.length - 1) : 0;
  const dc = Math.max(8, Math.min(24, Math.round(11 + (monPower / Math.max(16, heroPower) - 0.85) * 6)));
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
      r.xp += def.xpReward * (m.isEvent ? 1.4 : 1);
      r.prestige += m.isEvent ? 14 : 5;
      r.monstersDefeated = (r.monstersDefeated || 0) + 1;
      r.mood = clamp(r.mood + 10, 0, 100);
      r.huntingMonsterId = null;
      r.thoughtIcon = 'victory';
      r.thoughtIconTimer = 3.5;
      addThought(
        r,
        bountyShare > 0
          ? `Derrotei ${m.name}! (+${loot}o espólio + ${bountyShare}o recompensa)`
          : `Derrotei ${m.name}! (+${loot}o)`,
        state.day
      );
      levelUpIfReady(state, r);
    }

    if (investedBounty > 0 && survivors.length > 0) {
      addFloat(state, m.x, m.y - 0.35, `+${investedBounty}o p/ ${survivors.length} vivo(s)`, '#ffd966', 56);
    }

    // Clear target references for any hero still heading to this monster
    for (const v of state.visitors) {
      if (v.huntingMonsterId === m.id) v.huntingMonsterId = null;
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
    return predicate(def, b);
  });
}

function chooseDungeonForVisitor(state: GameState, v: Visitor): BuildingInstance | null {
  const dungeons = getOpenBuildings(state, (def) => def.category === 'dungeon');
  if (dungeons.length === 0) return null;
  const scored = dungeons.map((b) => {
    const def = BUILDINGS[b.defId];
    const minL = def.recommendedMinLevel || 1;
    const maxL = def.recommendedMaxLevel || 4;
    let score = 50;
    if (v.level >= minL && v.level <= maxL + 1) score += 60;
    else if (v.level < minL) score -= (minL - v.level) * 28;
    else score -= (v.level - maxL) * 14;
    if (def.recommendedTier?.includes(v.tier)) score += 30;
    if (b.fee > v.gold) score -= 200;
    // Slight preference for deeper dungeon when strong
    score += (def.floors || 1) * 4;
    return { b, score: score + Math.random() * 18 };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].score > 0 ? scored[0].b : null;
}

function sendVisitorToBuilding(state: GameState, v: Visitor, b: BuildingInstance, label: string, waitForParty = false) {
  const adj = getAdjacentWalkable(state, b.x, b.y);
  const path = findPath(state, v.x, v.y, adj.x, adj.y);
  if (path.length === 0 && Math.hypot(v.x - adj.x, v.y - adj.y) > 1.8) {
    v.targetBuildingId = null;
    v.state = 'WANDERING';
    v.activityLabel = 'Sem ponte até lá';
    v.activityTimer = 1.5;
    return;
  }
  v.targetBuildingId = b.id;
  v.targetX = adj.x;
  v.targetY = adj.y;
  v.path = path;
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

  // 0. HIGHEST CALIBRATED PRIORITY: Fight active land monsters appropriate to hero level/tier!
  if (!v.inBoat) {
    const activeLandMonsters = state.monsters.filter(
      (m) => !m.isAquatic && m.respawnTimer <= 0 && isMonsterAppropriateForVisitor(v, m)
    );
    if (activeLandMonsters.length > 0 && v.hp >= v.maxHp * 0.38) {
      activeLandMonsters.sort((a, b) => {
        if (a.isEvent !== b.isEvent) return a.isEvent ? -1 : 1;
        return Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y);
      });
      for (const mon of activeLandMonsters) {
        const d = Math.hypot(mon.x - v.x, mon.y - v.y);
        const standOff = getStandOffTile(state, mon, Math.abs(v.name.charCodeAt(0) + v.level));
        const path = findPath(state, v.x, v.y, standOff.x, standOff.y);
        if (path.length > 0 || d <= 1.95) {
          v.huntingMonsterId = mon.id;
          v.targetBuildingId = null;
          v.raidGroupIds = [];
          v.path = path;
          v.state = 'WANDERING';
          v.desireLabel = `Defendendo contra ${mon.name}`;
          v.activityLabel = `Combatendo ${mon.name}!`;
          v.thoughtIcon = 'sword';
          v.thoughtIconTimer = 5;
          return;
        }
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
          const weatherBonus = WEATHERS[state.weather || 'sol'].fishBonus;
          const factionFishBonus = v.faction === 'mata' ? 2 : 0;
          const roll = recordDiceRoll(
            state,
            v,
            `Pescar ${fish.name}`,
            'sabedoria',
            10 + fish.tier * 2,
            (getVisitorAttrMod(v, 'destreza') > 0 ? 1 : 0) + weatherBonus + factionFishBonus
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
        const path = findPath(state, v.x, v.y, Math.round(prey.x), Math.round(prey.y));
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
  if (Math.random() < 0.36) {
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
      const shop = pick(shops);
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

  // 4b. Work in resource installations (bosque, floresta, mina_ouro, mina_gemas, canalizador_arcano)
  // Broke heroes (especially newly arrived or recently resurrected with 0 gold!) prioritize working!
  const workSites = getOpenBuildings(state, (def) => isWorkBuilding(def));
  if (workSites.length > 0) {
    const isBroke = v.gold < 55;
    const isApprentice = v.tier === 'Aprendiz' || v.level <= 2;
    const isMid = !isApprentice && v.level <= 5;
    const scored = workSites
      .map((b) => {
        const wDef = BUILDINGS[b.defId];
        const wage = getWorkWage(b);
        const fair = getFairWage(wDef);
        const ratio = fair > 0 ? wage / fair : 1;
        let chance = 0;
        if (wage <= 0) {
          chance = 0;
        } else if (isBroke) {
          // Heroes with little/no gold need to work from the bottom!
          chance = clamp(0.45 + ratio * 0.42, 0.35, 0.94);
        } else if (isApprentice) {
          chance = ratio < 0.6 ? 0.14 : ratio < 1 ? 0.38 : 0.68;
        } else if (isMid) {
          chance = ratio < 0.75 ? 0.06 : ratio < 1 ? 0.2 : 0.38;
        } else {
          chance = ratio >= 1.2 ? 0.2 : ratio >= 1 ? 0.08 : 0;
        }
        return { b, chance, wage, fair };
      })
      .filter((x) => x.chance > 0);
    if (scored.length > 0) {
      scored.sort((a, b) => b.wage - a.wage);
      const topPick = scored[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * scored.length)];
      if (Math.random() < topPick.chance) {
        const wDef = BUILDINGS[topPick.b.defId];
        v.desireLabel = isBroke ? 'Trabalhar para juntar ouro' : `Trabalhar em ${wDef.shortName}`;
        sendVisitorToBuilding(state, v, topPick.b, `Trabalhando em ${wDef.shortName}`);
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

  // 5. Training (prefer matching class or attribute training)
  if (Math.random() < (v.tier === 'Aprendiz' ? 0.5 : 0.28)) {
    const trainings = getOpenBuildings(state, (def, b) => def.category === 'training' && b.fee <= v.gold);
    if (trainings.length > 0) {
      const prefKind = CLASS_INFO[v.advClass].preferredTraining;
      const preferred = trainings.filter((t) => BUILDINGS[t.defId].trainingKind === prefKind);
      const chosen = preferred.length > 0 && Math.random() < 0.7 ? pick(preferred) : pick(trainings);
      sendVisitorToBuilding(state, v, chosen, `Treinando em ${BUILDINGS[chosen.defId].shortName}`);
      v.thoughtIcon = 'train';
      v.thoughtIconTimer = 3;
      return;
    }
  }

  // 6. Challenge a Dungeon! (Party coordinates or solo/cross-party raid!)
  if (v.hp >= v.maxHp * 0.6 && v.energy >= 36 && Math.random() < 0.55) {
    const dungeon = chooseDungeonForVisitor(state, v);
    if (dungeon) {
      const dDef = BUILDINGS[dungeon.defId];
      // Living legends complain if max dungeon is too easy
      if (v.tier === 'Lenda Viva' && (dDef.floors || 1) < 4) {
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
        if (ally && (dDef.floors || 1) >= 3 && Math.random() < 0.65) {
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
    } else if (v.tier === 'Lenda Viva') {
      addThought(v, 'Não há masmorras desafiadoras abertas neste parque!', state.day);
      v.mood = clamp(v.mood - 8, 10, 100);
    }
  }

  // 7. Wander around a scenic cobblestone tile
  const wanderTiles: Tile[] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const t = state.tiles[y][x];
      if (t.unlocked && t.hasPath && t.terrain !== 'water') wanderTiles.push(t);
    }
  }
  if (wanderTiles.length > 0) {
    const dest = pick(wanderTiles);
    v.targetX = dest.x;
    v.targetY = dest.y;
    v.path = findPath(state, v.x, v.y, dest.x, dest.y);
    v.state = 'WANDERING';
    v.activityLabel = 'Passeando pelo parque';
    v.activityTimer = randRange(3, 6);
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
  addFloat(state, b.x, b.y, `+${pay} Ouro`, '#f4c95d', 42);
  if (Math.random() < 0.45) sound.coin();
  return true;
}

function levelUpIfReady(
  state: GameState,
  v: Visitor,
  trainingKind?: 'combat' | 'arcane' | 'ranged' | 'alchemy' | 'attribute'
) {
  while (v.xp >= v.xpToNext && v.level < 20) {
    v.xp -= v.xpToNext;
    v.level += 1;
    v.xpToNext = Math.round(v.level * 95);
    v.maxHp += 13 + (CLASS_INFO[v.advClass].role === 'tank' ? 5 : 0);
    v.hp = v.maxHp;

    // Apprentice chooses a class upon reaching level 2!
    if (v.tier === 'Aprendiz' && v.level >= 2) {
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
      addThought(v, `Tornei-me ${chosen}! Minha jornada começou.`, state.day);
      addLog(state, 'info', `${v.name} graduou-se como ${chosen} (Nv. ${v.level})!`, v.id, 'visitor');
      addFloat(state, v.x, v.y, `Classe: ${chosen}!`, '#f4d36e', 46);
    } else if (v.tier === 'Aventureiro' && v.level >= 8 && v.prestige >= 210) {
      v.tier = 'Lenda Viva';
      addThought(v, 'Meu nome agora ecoa entre as Lendas Vivas!', state.day);
      addLog(state, 'legend', `${v.name} tornou-se uma Lenda Viva do parque!`, v.id, 'visitor');
      addFloat(state, v.x, v.y, 'Lenda Viva!', '#ffd86b', 50);
    } else {
      addFloat(state, v.x, v.y, `Nv. ${v.level}!`, '#8ee08a', 40);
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
  const dStats = getDungeonEffectiveStats(dungeon);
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
  const challengeRating = dStats.bossLevel * 20 + floors * 16 + dStats.bossLevelBonus * 14;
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
      r.xp += Math.round((def.xpReward || 60) * (1 + dStats.extraFloors * 0.15 + dStats.bossLevelBonus * 0.2));
      r.prestige += (def.prestigeReward || 10) + dStats.bossLevelBonus * 4 + dStats.extraFloors * 2;
      r.renown = (r.renown || 0) + 2 + Math.floor(dStats.bossLevelBonus / 2);
      r.dungeonsCleared += 1;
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
        r.xp += Math.round((def.xpReward || 50) * 0.3);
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
  const aRoll = recordDiceRoll(
    state,
    a,
    `Duelo vs ${b.name}`,
    aAttr,
    12 + Math.floor(b.level / 2),
    a.faction === 'sombra' ? 2 : 0
  );
  const bRoll = recordDiceRoll(
    state,
    b,
    `Duelo vs ${a.name}`,
    bAttr,
    12 + Math.floor(a.level / 2),
    b.faction === 'sombra' ? 2 : 0
  );
  const aScore = aRoll.total + getVisitorPower(a) * 0.08;
  const bScore = bRoll.total + getVisitorPower(b) * 0.08;

  const winner = aScore >= bScore ? a : b;
  const loser = winner.id === a.id ? b : a;

  const wasRivalMatch =
    (winner.rivalId === loser.id || loser.rivalId === winner.id);

  winner.duelsWon = (winner.duelsWon || 0) + 1;
  loser.duelsLost = (loser.duelsLost || 0) + 1;
  winner.xp += wasRivalMatch ? 42 : 28;
  loser.xp += 14;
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
  const seasonHuntBonus = SEASONS[state.season || getSeasonForDay(state.day)].huntBonus;
  const groupBonus = Math.min(6, helpers.length * 2);
  const dc = (animal.kind === 'coelho' ? 11 : 13) + (animal.tier - 1) * 2;
  const roll = recordDiceRoll(
    state,
    hunter,
    `Caçar ${animal.name}`,
    'destreza',
    dc,
    classBonus + groupBonus + factionHuntBonus + seasonHuntBonus,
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
    hunter.xp += 18 + animal.tier * 12;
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

      const gainedParts: string[] = [];
      if (eff.workGoldYield > 0) {
        state.resources.gold += eff.workGoldYield;
        b.totalProducedGold = (b.totalProducedGold || 0) + eff.workGoldYield;
        b.totalRevenue += eff.workGoldYield;
        state.totalRevenue += eff.workGoldYield;
        gainedParts.push(`+${eff.workGoldYield}o`);
      }
      if (eff.workMaterialsYield > 0) {
        state.resources.materials += eff.workMaterialsYield;
        b.woodGathered = (b.woodGathered || 0) + eff.workMaterialsYield;
        b.totalProducedMaterials = (b.totalProducedMaterials || 0) + eff.workMaterialsYield;
        gainedParts.push(`+${eff.workMaterialsYield}m`);
      }
      if (eff.workEssenceYield > 0) {
        state.resources.essence += eff.workEssenceYield;
        b.totalProducedEssence = (b.totalProducedEssence || 0) + eff.workEssenceYield;
        gainedParts.push(`+${eff.workEssenceYield}e`);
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
        v.xp += 22;
        addFloat(state, b.x, b.y, evade.success ? `Esquivou! -${dmg} HP` : `Acidente! -${dmg} HP`, '#f0945b', 50);
        addThought(v, `Sofri um imprevisto trabalhando em ${def.shortName}!`, state.day);
        levelUpIfReady(state, v);
      } else {
        v.xp += 18;
        levelUpIfReady(state, v);
      }
    } else {
      v.mood = clamp(v.mood - 6, 5, 100);
      addThought(v, `O parque está sem ouro para pagar meu salário em ${def.shortName}.`, state.day);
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
      addFloat(state, b.x, b.y, '+Vara de Pesca', '#7fd8ff', 48);
      addThought(v, 'Comprei uma vara de pesca no Cais!', state.day);
    }
    const waterAdj = getAdjacentWaterTile(state, b.x, b.y);
    if (waterAdj) {
      v.inBoat = true;
      v.boatReturning = false;
      v.boatTimer = randRange(18, 28);
      v.x = waterAdj.x;
      v.y = waterAdj.y;
      v.path = [];
      v.state = 'WANDERING';
      v.activityTimer = 0.2;
      v.activityLabel = 'Navegando de barco';
      v.desireLabel = 'Navegar pelas águas';
      v.mood = clamp(v.mood + 16, 0, 100);
      addThought(v, 'Aluguei um barco para explorar as águas do parque!', state.day);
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
      v.xp += 34;
    } else {
      const match = def.trainingKind === CLASS_INFO[v.advClass].preferredTraining;
      v.xp += match ? 56 : 36;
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

function spawnIncomingVisitors(state: GameState) {
  const alive = state.visitors.filter((v) => v.alive).length;
  const maxPop = clamp(12 + Math.floor(state.parkPrestige / 16) + state.buildings.filter((b) => BUILDINGS[b.defId]?.category === 'camp').length * 2, 12, 46);
  if (alive >= maxPop) return;

  const canSpawnLegend = state.parkPrestige >= 110 || state.unlockedDungeons.includes('masmorra_orcs');
  const roll = Math.random();

  if (canSpawnLegend && roll < 0.24) {
    // Living Legend (possibly with a legendary party!)
    if (Math.random() < 0.55) {
      const party = createParty(state, true);
      const count = 2 + (Math.random() < 0.45 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const v = createVisitor(state, 'Lenda Viva', party.id);
        party.memberIds.push(v.id);
        state.visitors.push(v);
      }
      addLog(state, 'legend', `O bando lendário "${party.name}" chegou ao parque!`, party.id, 'party');
    } else {
      const v = createVisitor(state, 'Lenda Viva', null);
      state.visitors.push(v);
      addLog(state, 'legend', `A Lenda Viva ${v.name} (${v.advClass} Nv.${v.level}) chegou em busca de desafios!`, v.id, 'visitor');
    }
  } else if (roll < 0.62) {
    // Regular party of 2-3 adventurers
    const party = createParty(state, false);
    const count = 2 + (Math.random() < 0.4 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const v = createVisitor(state, i === count - 1 && Math.random() < 0.35 ? 'Aprendiz' : 'Aventureiro', party.id);
      party.memberIds.push(v.id);
      state.visitors.push(v);
    }
    addLog(state, 'info', `O bando "${party.name}" adentrou os portões.`, party.id, 'party');
  } else {
    // Solo apprentice or adventurer
    const tier: AdventurerTier = Math.random() < 0.48 ? 'Aprendiz' : 'Aventureiro';
    const v = createVisitor(state, tier, null);
    state.visitors.push(v);
  }
}

export function stepSimulation(state: GameState, rawDt: number) {
  const dt = Math.min(rawDt, 0.08) * (state.paused ? 0 : state.speed);
  if (dt <= 0) return;

  state.timeElapsed += dt;
  state.dayProgress += dt / DAY_DURATION_SEC;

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
        const g = eff.passiveGold;
        const mat = eff.passiveMaterials;
        const ess = eff.passiveEssence;
        if (g > 0) {
          state.resources.gold += g;
          b.totalProducedGold = (b.totalProducedGold || 0) + g;
          b.totalRevenue += g;
          state.totalRevenue += g;
        }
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
        if (g > 0) parts.push(`+${g}o`);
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
    const insolvent = state.resources.gold < totalUpkeep;
    state.resources.gold = Math.max(0, state.resources.gold - totalUpkeep);
    state.resources.materials += diff.materialGainPerDay;
    if (insolvent) {
      state.bankruptDays = (state.bankruptDays || 0) + 1;
      addLog(
        state,
        'warning',
        `Dia ${state.day}: INADIMPLÊNCIA! Caixa insuficiente para pagar ${totalUpkeep}o de manutenção. Reputação caiu e aventureiros podem partir!`
      );
      for (const v of state.visitors) {
        if (v.alive) v.mood = clamp(v.mood - 6, 0, 100);
      }
    } else {
      if ((state.bankruptDays || 0) > 0) {
        state.bankruptDays = Math.max(0, (state.bankruptDays || 0) - 1);
      }
      addLog(
        state,
        'info',
        `Dia ${state.day}: +${diff.materialGainPerDay} materiais · manutenção -${totalUpkeep} ouro.`
      );
    }
    // Snapshot previous day's financial history before starting new day
    const prevSeason = state.season || getSeasonForDay(state.day);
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

    // Update season & weather!
    const newSeason = getSeasonForDay(state.day);
    state.season = newSeason;
    state.weather = pickWeatherForSeason(newSeason);
    if (newSeason !== prevSeason) {
      const sDef = SEASONS[newSeason];
      addLog(
        state,
        'info',
        `Nova estação: ${sDef.label}! (${sDef.effectLabel})`
      );
      addFloat(state, state.gatePos.x, state.gatePos.y - 1, `${sDef.label}!`, '#ffe082', 52);
    }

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
  }

  // Visitor spawning
  state.nextVisitorTimer -= dt;
  if (state.nextVisitorTimer <= 0) {
    spawnIncomingVisitors(state);
    state.nextVisitorTimer = randRange(10, 16);
  }

  // Periodic Monster Event spawning (respects pause toggle; hardcore allows chaotic multi-wave attacks!)
  if (!state.eventQueuePaused) {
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

      // Steal gold, and increasingly materials & essence
      const wantGold = Math.round((8 + m.level * 5 * m.packSize) * scale);
      const takenGold = Math.min(state.resources.gold, wantGold);
      if (takenGold > 0) {
        state.resources.gold -= takenGold;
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

      // Close nearby open buildings out of terror/sabotage (never basic resource facilities; max 2 per monster)
      const closedCount = m.buildingsClosedCount || 0;
      const canCloseMore = closedCount < 2;
      const terrorRadius = 3.8 + Math.min(2.2, age / 50);
      const threatened = canCloseMore
        ? state.buildings
            .filter((b) => {
              const def = BUILDINGS[b.defId];
              if (
                !def ||
                !b.isOpen ||
                def.isSpecial ||
                def.category === 'decor' ||
                def.category === 'resource' ||
                !!def.woodYield ||
                !!def.passiveIntervalSec
              ) {
                return false;
              }
              return Math.hypot(b.x - m.x, b.y - m.y) <= terrorRadius;
            })
            .sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))
        : [];

      if (canCloseMore && threatened.length > 0) {
        const targetB = threatened[0];
        targetB.isOpen = false;
        targetB.closedByEvent = true;
        m.buildingsClosedCount = (m.buildingsClosedCount || 0) + 1;
        const bDef = BUILDINGS[targetB.defId];
        // Safely evacuate occupants so they don't get stuck inside a closed building
        if (bDef?.category !== 'dungeon') {
          for (const occId of [...targetB.occupantIds]) {
            const occ = state.visitors.find((vv) => vv.id === occId);
            if (occ && occ.alive) {
              const adj = getAdjacentWalkable(state, targetB.x, targetB.y);
              occ.x = adj.x;
              occ.y = adj.y;
              occ.state = 'WANDERING';
              occ.targetBuildingId = null;
              occ.activityLabel = `Fugiu de ${m.name}!`;
            }
          }
          targetB.occupantIds = [];
        }
        addFloat(state, targetB.x, targetB.y, 'FECHADO!', '#ff5c45', 50);
        spawnParticles(state, targetB.x, targetB.y, 'smoke', 6, '#3a2c2c');
        addLog(
          state,
          'warning',
          `${m.name} aterrorizou ${getBuildingDisplayName(targetB)} (fechado) e saqueou recursos!`,
          targetB.id,
          'building'
        );
      } else if (takenGold > 0) {
        addLog(
          state,
          'warning',
          `${m.name} continua solto e roubou ${takenGold}o do parque!`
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
    if (
      tile &&
      tile.unlocked &&
      tile2 &&
      tile2.unlocked &&
      ((m.isAquatic && tile.terrain === 'water' && tile2.terrain === 'water') ||
        (!m.isAquatic && tile.terrain !== 'water' && tile2.terrain !== 'water' && !tile.buildingId && !tile2.buildingId))
    ) {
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

  // Update visitors
  const activeSeasonDef = SEASONS[state.season || getSeasonForDay(state.day)];
  for (const v of state.visitors) {
    if (!v.alive) continue;
    v.parkTime += dt;
    v.hunger = clamp(v.hunger + dt * 0.42 * activeSeasonDef.hungerMult, 0, 100);
    if (activeSeasonDef.energyDrainMult > 1.05 && v.state === 'WANDERING') {
      v.energy = clamp(v.energy - dt * 0.14 * (activeSeasonDef.energyDrainMult - 1), 0, 100);
    }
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
      else if (!v.desireLabel) v.desireLabel = 'Explorar masmorras e caçar';
    }

    if (v.state === 'ON_QUEST') {
      v.questTimer -= dt;
      if (v.questTimer <= 0) {
        const diff = DIFFICULTIES[state.difficulty];
        const earned = Math.round(randRange(110, 210) * (1 + v.level * 0.14) * diff.questRewardMult);
        grantVisitorGold(state, v, earned, 'Missão externa');
        v.questsCompleted += 1;
        v.xp += 35;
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

    // Sailing in a rented boat! Must return to a harbor/boat dock (cais_barcos) to disembark.
    if (v.inBoat) {
      v.boatTimer = (v.boatTimer ?? 15) - dt;
      // Check skirmish with aquatic monsters!
      const aqua = state.monsters.find(
        (m) => m.isAquatic && m.respawnTimer <= 0 && Math.hypot(m.x - v.x, m.y - v.y) < 1.35
      );
      if (aqua && isMonsterAppropriateForVisitor(v, aqua)) {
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

    // Never allow non-boat visitors (including mounted/Griffin riders) to stay on water
    if (!isWalkableLand(state, v.x, v.y)) {
      const curTile = state.tiles[Math.round(v.y)]?.[Math.round(v.x)];
      if (curTile && curTile.terrain === 'water' && !curTile.isBridge) {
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

      // Hard block entering water tiles without a bridge (even on winged mounts)
      if (!isWalkableLand(state, nextX, nextY)) {
        const nextTile = state.tiles[Math.round(nextY)]?.[Math.round(nextX)];
        if (nextTile && nextTile.terrain === 'water' && !nextTile.isBridge) {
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
          if (v.huntingMonsterId !== m.id && !isMonsterAppropriateForVisitor(v, m)) return false;
          const mcx = (m.footprint || 1) === 2 ? m.x + 0.5 : m.x;
          const reach = (m.footprint || 1) === 2 ? 2.2 : 1.65;
          const d = Math.hypot(mcx - v.x, m.y - v.y);
          return (
            d < reach &&
            (v.huntingMonsterId === m.id || (m.isEvent && d < reach) || d < ((m.footprint || 1) === 2 ? 1.8 : 1.2))
          );
        });
        if (targetMon) {
          const allies = state.visitors.filter(
            (other) =>
              other.alive &&
              !other.inBoat &&
              other.state !== 'IN_BUILDING' &&
              other.state !== 'ON_QUEST' &&
              Math.hypot(other.x - targetMon.x, other.y - targetMon.y) < 2.9
          );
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
            const p = findPath(state, v.x, v.y, Math.round(prey.x), Math.round(prey.y));
            if (p.length > 0) v.path = p;
            else v.huntingAnimalId = null;
          }
          continue;
        }
        v.huntingAnimalId = null;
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
            const path = findPath(state, v.x, v.y, standOff.x, standOff.y);
            if (path.length > 0) {
              v.path = path;
            } else {
              v.huntingMonsterId = null;
            }
          }
          continue;
        }
        v.huntingMonsterId = null;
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
}

// === Player Build & Park Actions ===

export function placePath(state: GameState, x: number, y: number): boolean {
  const t = state.tiles[y]?.[x];
  if (!t || !t.unlocked || t.hasPath || t.buildingId) return false;
  if (t.terrain === 'water') {
    if (t.isBridge) return false;
    const cost = { gold: PATH_COST.gold * 2, materials: PATH_COST.materials + 1, essence: 0 };
    if (!canAfford(state.resources, cost)) return false;
    deductResources(state.resources, cost);
    t.isBridge = true;
    t.hasPath = true;
    sound.build();
    return true;
  }
  if (!canAfford(state.resources, PATH_COST)) return false;
  deductResources(state.resources, PATH_COST);
  t.hasPath = true;
  sound.build();
  return true;
}

export function placeWater(state: GameState, x: number, y: number): boolean {
  const t = state.tiles[y]?.[x];
  if (!t || !t.unlocked || t.terrain === 'water' || t.buildingId || t.hasPath) return false;
  if (!canAfford(state.resources, WATER_COST)) return false;
  deductResources(state.resources, WATER_COST);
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

export function placeSand(state: GameState, x: number, y: number): boolean {
  const t = state.tiles[y]?.[x];
  if (!t || !t.unlocked || t.terrain === 'water' || t.terrain === 'sand' || t.buildingId || t.hasPath) return false;
  if (!canAfford(state.resources, SAND_COST)) return false;
  deductResources(state.resources, SAND_COST);
  t.terrain = 'sand';
  t.flowerVariant = Math.random() < 0.25 ? 1 : 0;
  sound.build();
  return true;
}

export function canPlaceBuilding(state: GameState, defId: string, x: number, y: number): { ok: boolean; reason?: string } {
  const def = BUILDINGS[defId];
  if (!def || def.isSpecial) return { ok: false, reason: 'Construção inválida.' };
  const t = state.tiles[y]?.[x];
  if (!t) return { ok: false, reason: 'Fora do mapa.' };
  if (!t.unlocked) return { ok: false, reason: 'Expanda este setor primeiro.' };
  if (t.terrain === 'water') return { ok: false, reason: 'Não é possível construir sobre a água.' };
  if (t.buildingId) return { ok: false, reason: 'Terreno já ocupado.' };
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
    return { ok: false, reason: 'O Portão Real não pode ser movido.' };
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
    return { ok: false, reason: 'Aventureiros a pé não podem ficar na água.' };
  }
  if (t.buildingId) return { ok: false, reason: 'Espaço ocupado por uma instalação.' };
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
  y: number
): { ok: boolean; building?: BuildingInstance; reason?: string; merged?: boolean } {
  const check = canPlaceBuilding(state, defId, x, y);
  if (!check.ok) {
    sound.error();
    return check;
  }
  const def = BUILDINGS[defId];
  const cost = getBuildingCost(def, state.difficulty);
  deductResources(state.resources, cost);

  // Auto-merge with an adjacent identical building (same defId, tier < 4)!
  if (!def.isSpecial) {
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
  spawnParticles(state, x, y, 'sparkle', 8, '#f0d28b');
  addFloat(state, x, y, `-${cost.gold} Ouro`, '#f2b86d', 40);
  addLog(state, 'build', `Construído: ${def.name}.`, b.id, 'building');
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
      state.resources.gold += Math.round(cost.gold * 0.45);
      state.resources.materials += Math.round(cost.materials * 0.45);
      addFloat(state, x, y, `+${Math.round(cost.gold * 0.45)} Ouro`, '#d9b56c', 36);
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
    recalculateParkPrestige(state);
    return true;
  }
  if (t.hasPath || t.isBridge) {
    t.hasPath = false;
    t.isBridge = false;
    state.resources.gold += Math.round(PATH_COST.gold * 0.5);
    return true;
  }
  if (t.terrain === 'water' || t.terrain === 'sand') {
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
  };
}

export function saveGame(state: GameState) {
  try {
    const clean = {
      ...state,
      floatingTexts: [],
      particles: [],
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function hasSavedGame(): boolean {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}

export function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !parsed.tiles || !parsed.buildings) return null;
    parsed.floatingTexts = [];
    parsed.particles = [];
    if (!parsed.parkName) parsed.parkName = 'Cidadela dos Heróis';
    if (!parsed.monsters) parsed.monsters = [];
    if (!Array.isArray(parsed.animals)) parsed.animals = [];
    if (parsed.nextEventTimer === undefined) parsed.nextEventTimer = 95;
    if (parsed.activeEventLabel === undefined) parsed.activeEventLabel = null;
    if (parsed.eventQueuePaused === undefined) parsed.eventQueuePaused = false;
    if (!Array.isArray(parsed.eventQueue)) parsed.eventQueue = [];
    if (!parsed.parkRules) parsed.parkRules = getDefaultParkRules();
    if (!parsed.huntStats) parsed.huntStats = getDefaultHuntStats();
    if (parsed.bankruptDays === undefined) parsed.bankruptDays = 0;
    if (parsed.departuresCount === undefined) parsed.departuresCount = 0;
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
  } catch {
    return null;
  }
}

export function clearSavedGame() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}
