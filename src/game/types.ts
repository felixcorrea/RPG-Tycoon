export type AttributeKey =
  | 'forca'
  | 'constituicao'
  | 'destreza'
  | 'inteligencia'
  | 'carisma'
  | 'sabedoria';

export interface Attributes {
  forca: number;
  constituicao: number;
  destreza: number;
  inteligencia: number;
  carisma: number;
  sabedoria: number;
}

export interface DiceRollEntry {
  id: string;
  day: number;
  action: string;
  attribute: AttributeKey;
  die: number;
  modifier: number;
  bonus: number;
  total: number;
  dc: number;
  success: boolean;
  isGroup?: boolean;
  critical?: 'crit' | 'fumble';
}

export interface StatGearItem {
  id: string;
  name: string;
  attribute: AttributeKey;
  bonus: number;
}

export type WildAnimalKind = 'coelho' | 'alce' | 'peixe';

export interface WildAnimal {
  id: string;
  kind: WildAnimalKind;
  name: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  hp: number;
  maxHp: number;
  ageSeconds: number;
  renown: number; // grows with time alive!
  tier: number; // 1..4 based on renown
  hiddenTimer: number; // >0 when hiding from hunters
  fleeCooldown: number;
  patrolTimer: number;
  facing: number;
  isAquatic: boolean;
  sourceBuildingId?: string;
}

export interface ParkRules {
  allowDuels: boolean;
  allowDuelBets: boolean;
  duelTaxGold: number;
}

export interface HuntStats {
  attempts: number;
  successes: number;
  failuresNoPrey: number;
  failuresRoll: number;
  fishCaught: number;
  duelsHeld: number;
  duelTaxCollected: number;
}

export type Difficulty = 'bebezinho' | 'easy' | 'normal' | 'hard' | 'hardcore';

export type GameMode = 'TITLE' | 'PLAYING';

export type ToolMode = 'inspect' | 'move' | 'path' | 'water' | 'floor' | 'sand' | 'demolish' | 'expand' | 'build';

export type HeldEntity =
  | { type: 'visitor'; id: string }
  | { type: 'building'; id: string }
  | null;

export type BuildingCategory =
  | 'camp'
  | 'shop'
  | 'training'
  | 'temple'
  | 'dungeon'
  | 'resource'
  | 'decor';

export type MonsterKind =
  | 'slime'
  | 'lobo'
  | 'esqueleto'
  | 'goblin'
  | 'orc'
  | 'mumia'
  | 'serpente'
  | 'escorpiao'
  | 'necromante'
  | 'verme_deserto'
  | 'golem'
  | 'kraken'
  | 'dragao'
  | 'colosso_areia'
  | 'leviata'
  | 'behemoth'
  | 'lobo_tundra'
  | 'yeti_ancestral'
  | 'golem_geada'
  | 'dragao_glacial';

export type AdventurerTier = 'Aprendiz' | 'Aventureiro' | 'Lenda Viva';

export type AdventurerClass =
  | 'Sem Classe'
  | 'Mago'
  | 'Guerreiro'
  | 'Bardo'
  | 'Atirador'
  | 'Sacerdote'
  | 'Ladrão'
  | 'Caçador'
  | 'Bruxo'
  | 'Alquimista'
  | 'Mercenário';

export type Race =
  | 'Humano'
  | 'Elfo'
  | 'Anão'
  | 'Orc'
  | 'Meio-Fera'
  | 'Halfling'
  | 'Draconato'
  | 'Tiefling';

export type Gender = 'Feminino' | 'Masculino' | 'Não-binário';

export type DeityId = 'solaris' | 'sylvanis' | 'noctra' | 'fenix';

export type FactionId = 'alvorecer' | 'sombra' | 'mata';

export type SeasonId = 'primavera' | 'verao' | 'outono' | 'inverno';

export type ClanEmblemId =
  | 'wolf'
  | 'lion'
  | 'bear'
  | 'eagle'
  | 'stag'
  | 'fox'
  | 'serpent'
  | 'dragon'
  | 'owl'
  | 'boar';

export interface Clan {
  id: string;
  name: string;
  color: string;
  emblem: ClanEmblemId;
  enlistFee: number;
  taxRate: number; // 0..40 (% collected from members' loot)
  treasury: number;
  prestige: number;
  monstersKilled: number;
  duelsWon: number;
  duelsLost: number;
  dungeonsConquered: number;
  createdAtDay: number;
}

export interface GiantTurtleSlot {
  slotIndex: number;
  buildingDefId: string;
  customName?: string;
  fee: number;
  totalRevenue: number;
  totalVisits: number;
  builtAtDay: number;
}

export type GiantTurtleZone = 'north' | 'east' | 'south' | 'west';

export type GiantTurtleVariant = 'jade' | 'obsidian' | 'coral' | 'glacial';

export interface GiantTurtle {
  id: string;
  name: string;
  zone: GiantTurtleZone;
  variant?: GiantTurtleVariant;
  scale?: number; // e.g. 0.84..1.16 so turtles vary in size
  orbitProgress: number; // 0..1 around the outer ocean ring
  x: number;
  y: number;
  facing: number; // -1 left, 1 right
  status: 'sleeping' | 'awakened' | 'sinking' | 'gone';
  sinkingProgress: number; // 0..1
  glyphSeed: number;
  slots: GiantTurtleSlot[];
}

export type WeatherId = 'sol' | 'chuva' | 'neblina' | 'tempestade' | 'neve';

export interface DailyHistoryEntry {
  day: number;
  gold: number;
  revenue: number;
  expenses: number;
  profit: number;
  prestige: number;
  aliveCount: number;
}

export type TerrainType =
  | 'grass'
  | 'water'
  | 'meadow'
  | 'dirt'
  | 'sand'
  | 'snow'
  | 'swamp'
  | 'ash'
  | 'mystic'
  | 'jungle';

export type FloorThemeId =
  | 'grass'
  | 'sand'
  | 'snow'
  | 'swamp'
  | 'dirt'
  | 'ash'
  | 'mystic'
  | 'jungle';

export interface FloorThemeDef {
  id: FloorThemeId;
  name: string;
  description: string;
  swatch: string;
  accent: string;
  previewFill: string;
  previewStroke: string;
  cliffRight: string;
  cliffLeft: string;
  cliffRim: string;
  matchingPathId?: PathThemeId;
}

export type PathThemeId =
  | 'stone'
  | 'wood'
  | 'dirt_road'
  | 'marble'
  | 'cobble_dark'
  | 'moss'
  | 'grass_trail'
  | 'jungle'
  | 'sand'
  | 'ice'
  | 'swamp'
  | 'ash'
  | 'mystic';

export interface PathThemeDef {
  id: PathThemeId;
  name: string;
  subtitle?: string;
  swatch: string;
  accent: string;
  previewFill: string;
  previewStroke: string;
  minimap: string;
  matchesFloor?: FloorThemeId;
}

export type GateThemeId =
  | 'royal'
  | 'glacial'
  | 'jungle'
  | 'desert'
  | 'volcanic'
  | 'swamp'
  | 'mystic'
  | 'timber';

export type GateArchStyle = 'castle' | 'triumph' | 'citadel';

export interface GateThemeDef {
  id: GateThemeId;
  name: string;
  description: string;
  swatch: string;
  accent: string;
  stoneLight: string;
  stoneMid: string;
  stoneDark: string;
  stoneShade: string;
  roofLight: string;
  roofMid: string;
  roofDark: string;
  roofDeep: string;
  trimGold: string;
  banner: string;
  bannerAccent: string;
  torch: string;
  torchCore: string;
  archDark: string;
  bars: string;
  fxColor: string;
}

export interface Resources {
  gold: number;
  materials: number;
  essence: number;
}

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  subtitle: string;
  starting: Resources;
  expansionCostMult: number;
  buildCostMult: number;
  upkeepMult: number;
  materialGainPerDay: number;
  lethalityMult: number;
  questRewardMult: number;
  feeToleranceMult: number;
  resourceScarcityLabel: string;
  eventIntervalMult: number;
  requiresResurrectRoll?: boolean;
  resurrectDc?: number;
  minimalStart?: boolean;
}

export interface DungeonUnlockReq {
  dungeonType: string;
  minClears: number;
  label: string;
}

export interface BuildingDef {
  id: string;
  name: string;
  shortName: string;
  category: BuildingCategory;
  description: string;
  cost: Resources;
  upkeepPerDay: number;
  defaultFee: number;
  capacity: number;
  serviceDuration: number; // seconds at 1x
  isSpecial?: boolean; // gate, graveyard
  // Gameplay tags
  deity?: DeityId;
  deityName?: string;
  blessingName?: string;
  removesCurse?: boolean;
  canResurrect?: boolean;
  resurrectCost?: Resources;
  resurrectLevelLoss?: number;
  resurrectPrestigeLoss?: number;
  resurrectCurseChance?: number;
  // Dungeon specifics
  floors?: number;
  bossName?: string;
  recommendedMinLevel?: number;
  recommendedMaxLevel?: number;
  recommendedTier?: AdventurerTier[];
  danger?: number; // 0..1 base lethality scale
  rewardGoldMin?: number;
  rewardGoldMax?: number;
  essenceDrop?: number;
  xpReward?: number;
  prestigeReward?: number;
  unlockReq?: DungeonUnlockReq;
  // Shop/Training specifics
  shopKind?: 'potion' | 'weapon' | 'armor' | 'mount' | 'relics';
  gearTier?: number;
  trainingKind?: 'combat' | 'arcane' | 'ranged' | 'alchemy' | 'attribute';
  trainingAttribute?: AttributeKey;
  preferredClasses?: AdventurerClass[];
  decorPrestige?: number;
  // Wood gathering, mines, arcane channelers, wildlife breeders & boats
  woodYield?: number;
  defaultWoodWage?: number;
  woodDanger?: number;
  workGoldYield?: number;
  workMaterialsYield?: number;
  workEssenceYield?: number;
  defaultWorkWage?: number;
  fairWage?: number;
  workDanger?: number;
  passiveIntervalSec?: number;
  passiveGold?: number;
  passiveMaterials?: number;
  passiveEssence?: number;
  isBoatDock?: boolean;
  servesMeal?: boolean;
  sellsFishingRod?: boolean;
  wildlifeBreedKind?: 'land' | 'fish';
  minReputation?: number;
  isObstacle?: boolean;
  blocksMovement?: boolean;
  // Finite resource reserves & conversion into medium-difficulty ruined dungeon
  resourceLimit?: number;
  resourceUnit?: 'o' | 'm' | 'e';
  ruinDungeonId?: string;
  isConvertedRuins?: boolean;
  // Clan system buildings
  isClanBuilding?: boolean;
  clanPrestigeReq?: number;
  clanTreasuryCost?: number;
  clanBonusPrestigeDaily?: number;
  clanBonusPrestigeFixed?: number;
  accentColor: string;
}

export interface Tile {
  x: number;
  y: number;
  terrain: TerrainType;
  unlocked: boolean;
  sectorId: string;
  hasPath: boolean;
  pathStyle?: PathThemeId;
  buildingId: string | null;
  flowerVariant: number;
  grassShade: number;
  isBridge?: boolean;
}

export interface ExpansionSector {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cost: Resources;
  unlocked: boolean;
  requires?: string[];
  description: string;
}

export interface BuildingInstance {
  id: string;
  defId: string;
  customName?: string;
  x: number;
  y: number;
  fee: number;
  isOpen: boolean;
  occupantIds: string[];
  totalVisits: number;
  totalRevenue: number;
  totalUpkeepPaid?: number;
  totalWagesPaid?: number;
  // Dungeon stats & customizable upgrades
  clears: number;
  failures: number;
  deaths: number;
  extraFloors?: number;
  bossLevelBonus?: number;
  treasureLevel?: number;
  trapLevel?: number;
  hoardGold?: number;
  lootBankGold?: number;
  totalHeroGoldLooted?: number;
  // Customization
  bannerColor?: string;
  gateTheme?: GateThemeId;
  gateStyle?: GateArchStyle;
  // Wood gathering settings (for bosque / floresta)
  woodWage?: number;
  woodGathered?: number;
  // Resource production (mines / arcane channeler / wildlife breeders)
  prodTimer?: number;
  totalProducedGold?: number;
  totalProducedMaterials?: number;
  totalProducedEssence?: number;
  totalSpawnedWildlife?: number;
  wildlifeLevel?: number;
  // Universal building merge (1 = base, 2..4 = fused upgraded tiers)
  mergeTier?: number;
  // Finite resource tracking & ruin conversion
  resourceExtracted?: number;
  resourceHalfWarned?: boolean;
  isConvertedRuins?: boolean;
  convertedAtDay?: number;
  // Clan ownership / territorial dominion (dungeons conquered or clan halls/structures)
  clanId?: string | null;
  conqueredAtDay?: number;
  // Closed by monster event alert / manual reason
  closedByEvent?: boolean;
  closedReason?: string;
  // Visual state
  raidFlash: number;
  builtAtDay: number;
}

export interface MonsterDef {
  kind: MonsterKind;
  name: string;
  description: string;
  cost: Resources;
  baseLevel: number;
  baseHp: number;
  basePower: number;
  isAquatic: boolean;
  isDesert?: boolean;
  isCalamity?: boolean;
  canFly?: boolean;
  footprint?: 1 | 2;
  essenceDrop: number;
  goldDrop: number;
  xpReward: number;
  accentColor: string;
}

export interface MonsterUnit {
  id: string;
  kind: MonsterKind;
  name: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  level: number;
  packSize: number; // uncapped
  weaponLevel: number; // uncapped
  armorLevel: number; // uncapped
  hp: number;
  maxHp: number;
  respawnTimer: number; // >0 when defeated and recovering
  isAquatic: boolean;
  isCalamity?: boolean;
  canFly?: boolean;
  footprint?: 1 | 2;
  isEvent: boolean;
  patrolPhase: number;
  facing: number;
  kills: number;
  defeats: number;
  ageSeconds?: number;
  damageTimer?: number;
  stolenGold?: number;
  stolenMaterials?: number;
  stolenEssence?: number;
  buildingsClosedCount?: number;
  investedGold?: number;
  lootedHeroGold?: number;
  evolvedFromLoot?: number;
  customTint?: string;
}

export interface MonsterSpawnConfig {
  levelBonus: number;
  packSize: number;
  weaponLevel: number;
  armorLevel: number;
}

export type VisitorState =
  | 'ENTERING'
  | 'WANDERING'
  | 'WALKING_TO_BUILDING'
  | 'WAITING_PARTY'
  | 'IN_BUILDING'
  | 'ON_QUEST'
  | 'DEAD'
  | 'LEAVING';

export interface Blessing {
  deity: DeityId;
  name: string;
  powerBonus: number;
  defenseBonus: number;
  expiresAtDay: number;
}

export interface Curse {
  name: string;
  penalty: number;
  source: string;
}

export interface ThoughtEntry {
  text: string;
  day: number;
}

export interface Visitor {
  id: string;
  name: string;
  race: Race;
  gender: Gender;
  tier: AdventurerTier;
  advClass: AdventurerClass;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  energy: number;
  hunger: number; // 0 = satisfied, 100 = starving
  mood: number; // 0..100
  gold: number;
  prestige: number;
  // Equipment
  weaponLevel: number;
  weaponName: string;
  armorLevel: number;
  armorName: string;
  mountLevel: number;
  mountName: string;
  potions: number;
  // RPG Attributes (3d6) & Dice Rolls (shown only when selected)
  attributes: Attributes;
  diceRolls: DiceRollEntry[];
  statGear: StatGearItem[];
  // Inventory & Survival
  hasFishingRod: boolean;
  rawMeat: number;
  cookedMeals: number;
  debtGold: number;
  customTitle?: string;
  customTitleIsManual?: boolean;
  earnedTitleRank?: number;
  // Buffs & debuffs
  blessings: Blessing[];
  curses: Curse[];
  // Life & death
  alive: boolean;
  permanentlyDead?: boolean;
  isFavorite?: boolean;
  resurrectionCount: number;
  diedAtDay: number | null;
  deathCause: string | null;
  deathBuildingId: string | null;
  // Stats
  dungeonsCleared: number;
  questsCompleted: number;
  monstersDefeated?: number;
  animalsHunted?: number;
  duelsWon?: number;
  duelsLost?: number;
  renown?: number;
  faction?: FactionId;
  rivalId?: string | null;
  rivalName?: string | null;
  rivalWins?: number;
  rivalLosses?: number;
  totalSpent: number;
  // Party
  partyId: string | null;
  // Spatial / movement
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  path: Array<{ x: number; y: number }>;
  walkPhase: number;
  facing: number; // -1 left, 1 right
  inBoat?: boolean;
  boatTimer?: number;
  boatReturning?: boolean;
  targetTurtleId?: string | null;
  onTurtleId?: string | null;
  turtleSlotIndex?: number | null;
  turtleVisitTimer?: number;
  huntingMonsterId?: string | null;
  huntingAnimalId?: string | null;
  duelOpponentId?: string | null;
  // AI state
  state: VisitorState;
  targetBuildingId: string | null;
  activityTimer: number;
  activityLabel: string;
  desireLabel?: string;
  waitTimer: number;
  questTimer: number;
  raidGroupIds: string[];
  lastCampId: string | null;
  thoughtIcon: string | null;
  thoughtIconTimer: number;
  thoughts: ThoughtEntry[];
  // Visual colors
  cloakColor: string;
  hairColor: string;
  skinColor: string;
  wantsToLeave: boolean;
  parkTime: number;
  inParkActionCount: number;
  // Clan affiliation & loyalty
  clanId?: string | null;
  clanJoinedAtDay?: number;
  clanLoyalty?: number;
  clanWantsSwitch?: boolean;
  clanSwitchCooldown?: number;
}

export interface Party {
  id: string;
  name: string;
  bannerColor: string;
  isLegendary: boolean;
  faction?: FactionId;
  memberIds: string[];
  campBuildingId: string | null;
  plannedDungeonId: string | null;
  activity: 'camping' | 'exploring' | 'raiding' | 'questing';
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'ember' | 'smoke' | 'sparkle' | 'blood' | 'slime' | 'spirit';
}

export interface LogEntry {
  id: string;
  day: number;
  kind: 'victory' | 'death' | 'resurrect' | 'unlock' | 'legend' | 'quest' | 'build' | 'info' | 'warning';
  message: string;
  targetId?: string;
  targetType?: 'visitor' | 'building' | 'party';
}

export type SelectedEntity =
  | { type: 'visitor'; id: string }
  | { type: 'building'; id: string }
  | { type: 'monster'; id: string }
  | { type: 'sector'; id: string }
  | { type: 'tile'; x: number; y: number }
  | null;

export interface ReputationBreakdown {
  baseAndBuildings: number;
  adventurersAndClears: number;
  penalties: number;
  closedPenalty: number;
  bankruptPenalty: number;
  deathPenalty: number;
  monsterPenalty: number;
  moodPenalty: number;
  huntPenalty: number;
  departurePenalty: number;
  lowWagePenalty: number;
}

export interface GameState {
  version: number;
  parkName: string;
  mode: GameMode;
  difficulty: Difficulty;
  paused: boolean;
  speed: 1 | 2 | 3;
  day: number;
  dayProgress: number; // 0..1
  timeElapsed: number;
  resources: Resources;
  parkPrestige: number;
  parkRating: number; // 0..100
  reputationBreakdown?: ReputationBreakdown;
  bankruptDays?: number;
  departuresCount?: number;
  gridSize: number;
  tiles: Tile[][];
  sectors: ExpansionSector[];
  buildings: BuildingInstance[];
  monsters: MonsterUnit[];
  animals: WildAnimal[];
  visitors: Visitor[];
  parties: Party[];
  floatingTexts: FloatingText[];
  particles: Particle[];
  logs: LogEntry[];
  unlockedDungeons: string[];
  autoResurrect: boolean;
  totalRevenue: number;
  totalDungeonsCleared: number;
  totalDeaths: number;
  totalResurrections: number;
  nextVisitorTimer: number;
  nextEventTimer: number;
  activeEventLabel: string | null;
  eventQueue?: MonsterKind[];
  eventQueuePaused?: boolean;
  eventWaveCount?: number;
  clans?: Clan[];
  showClanOverlay?: boolean;
  clanDay7NoticeShown?: boolean;
  clanNoticeDay?: number;
  seaUnlocked?: boolean;
  turtles?: GiantTurtle[];
  parkRules: ParkRules;
  huntStats: HuntStats;
  dailyUpkeepPaidDay: number;
  season?: SeasonId;
  weather?: WeatherId;
  dailyRevenueAccum?: number;
  dailyExpenseAccum?: number;
  dailyHistory?: DailyHistoryEntry[];
  lightningLevel?: number;
  lightningKills?: number;
  peakVisitors?: number;
  totalMonstersKilled?: number;
  unlockedBadges?: string[];
  debtWarningShown?: boolean;
  debtAlertStage?: number;
  gameOver?: boolean;
  gameOverReason?: 'bankruptcy' | 'all_abandoned' | null;
  parkClosed?: boolean;
  closedRoster?: Visitor[];
  tutorialDismissed?: boolean;
  isTutorial?: boolean;
  tutorialId?: TutorialScenarioId;
  lightningEffects?: LightningStrikeEffect[];
  startingGold?: number;
  goldTransactions?: GoldTransaction[];
  goldTotals?: Partial<Record<GoldTxCategory, number>>;
  gatePos: { x: number; y: number };
  graveyardPos: { x: number; y: number };
}

export type TutorialScenarioId =
  | 'entrada_economia'
  | 'recursos_trabalho'
  | 'caminhos_expansao'
  | 'satisfacao'
  | 'ressurreicao'
  | 'masmorras_monstros'
  | 'clas_dominios';

export interface TutorialProgressFlags {
  adjustedGateFee: boolean;
  adjustedServiceFee: boolean;
  placedPathsCount: number;
  inspectedVisitor: boolean;
  openedRatingModal: boolean;
  openedFallenTab: boolean;
  inspectedDungeon: boolean;
  placedMonster: boolean;
  castedLightning: boolean;
  expandedSector: boolean;
  toggledClanOverlay?: boolean;
  resurrectedCount: number;
  baselineGoldIncome: number;
  baselineMonstersKilled: number;
  baselineWorkVisits: number;
  baselineBuildingIds: string[];
  targetBuildingId?: string;
}

export type GoldTxCategory =
  | 'gate'
  | 'fee'
  | 'duel'
  | 'debt_repaid'
  | 'mine_work'
  | 'bounty'
  | 'refund'
  | 'wage'
  | 'upkeep'
  | 'build'
  | 'expansion'
  | 'upgrade'
  | 'monster'
  | 'theft'
  | 'clan';

export interface GoldTransaction {
  id: string;
  day: number;
  amount: number; // + entrada, - saída
  category: GoldTxCategory;
  label: string;
}

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
  category: 'population' | 'wealth' | 'combat' | 'park';
  goal: number;
  icon: 'users' | 'coins' | 'swords' | 'skull' | 'zap' | 'crown' | 'building' | 'calendar' | 'briefcase';
}

export interface LightningStrikeEffect {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  crit?: boolean;
  missed?: boolean;
}

export interface LightningRollResult {
  ok: boolean;
  hit: boolean;
  crit: boolean;
  roll: number;
  dc: number;
  damage: number;
  diceRolls: number[];
  monsterName: string;
  killed: boolean;
  remainingHp: number;
  essenceCost: number;
  message: string;
}

export interface SaveSlotMeta {
  slot: 1 | 2 | 3;
  exists: boolean;
  parkName?: string;
  day?: number;
  gold?: number;
  aliveCount?: number;
  difficulty?: Difficulty;
  savedAt?: number;
}

export type RatingFactorId =
  | 'prices'
  | 'weak_enemies'
  | 'strong_challenges'
  | 'food'
  | 'rest'
  | 'wages'
  | 'fallen';

export interface RatingFactor {
  id: RatingFactorId;
  label: string;
  impact: number;
  summary: string;
  suggestion?: string;
}

export interface ParkRatingReport {
  average: number;
  totalAlive: number;
  satisfiedCount: number;
  neutralCount: number;
  dissatisfiedCount: number;
  factors: RatingFactor[];
  topDissatisfactionCauses: RatingFactor[];
  suggestions: string[];
}

export interface UISnapshot {
  parkName: string;
  mode: GameMode;
  difficulty: Difficulty;
  paused: boolean;
  speed: 1 | 2 | 3;
  day: number;
  dayProgress: number;
  resources: Resources;
  parkPrestige: number;
  parkRating: number;
  bankruptDays: number;
  departuresCount: number;
  aliveCount: number;
  deadCount: number;
  favoriteCount: number;
  legendCount: number;
  apprenticeCount: number;
  partyCount: number;
  onQuestCount: number;
  totalRevenue: number;
  totalDungeonsCleared: number;
  totalDeaths: number;
  totalResurrections: number;
  autoResurrect: boolean;
  unlockedDungeons: string[];
  buildings: BuildingInstance[];
  monsters: MonsterUnit[];
  animals: WildAnimal[];
  visitors: Visitor[];
  parties: Party[];
  sectors: ExpansionSector[];
  logs: LogEntry[];
  activeEventLabel: string | null;
  eventQueuePaused: boolean;
  parkRules: ParkRules;
  huntStats: HuntStats;
  dailyUpkeep: number;
  materialGainPerDay: number;
  reputationBreakdown?: ReputationBreakdown;
  season: SeasonId;
  weather: WeatherId;
  dailyHistory: DailyHistoryEntry[];
  lightningLevel: number;
  lightningKills: number;
  peakVisitors: number;
  totalMonstersKilled: number;
  unlockedBadges: string[];
  debtAlertStage: number;
  gameOver: boolean;
  gameOverReason: 'bankruptcy' | 'all_abandoned' | null;
  parkClosed: boolean;
  evacuatingCount: number;
  closedRosterCount: number;
  tutorialDismissed: boolean;
  isTutorial?: boolean;
  tutorialId?: TutorialScenarioId;
  clanCount?: number;
  showClanOverlay?: boolean;
  clanDay7NoticePending?: boolean;
}
