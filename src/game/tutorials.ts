import {
  BUILDINGS,
  CLASS_INFO,
  GRID_SIZE,
  INITIAL_SECTORS,
} from './catalog';
import {
  buildInitialTiles,
  createMonsterUnit,
  createParty,
  createVisitor,
  isBuildingConnectedToGate,
  placeStarterBuilding,
  recalculateParkPrestige,
} from './engine';
import {
  AdventurerClass,
  ExpansionSector,
  GameState,
  TutorialProgressFlags,
  TutorialScenarioId,
} from './types';

export interface TutorialScenarioDef {
  id: TutorialScenarioId;
  order: number;
  title: string;
  shortTitle: string;
  summary: string;
  conceptTip: string;
  iconKey: 'coins' | 'pickaxe' | 'route' | 'smile' | 'heart' | 'swords' | 'shield';
  stepsCount: number;
}

export interface EvaluatedTutorialStep {
  id: string;
  label: string;
  hint: string;
  done: boolean;
}

const TUTORIAL_DONE_KEY = 'rpg_tycoon_2_tutorials_done_v1';

export const TUTORIAL_SCENARIOS: TutorialScenarioDef[] = [
  {
    id: 'entrada_economia',
    order: 1,
    title: 'Entrada e Preços',
    shortTitle: 'Entrada & Preços',
    summary: 'Ajuste o valor do Portão Real, calibre preços e veja o ouro entrar.',
    conceptTip: 'Cada ouro vem do ingresso e dos serviços cobrados. Preço justo traz movimento constante.',
    iconKey: 'coins',
    stepsCount: 3,
  },
  {
    id: 'recursos_trabalho',
    order: 2,
    title: 'Mina, Bosque e Canalizador',
    shortTitle: 'Recursos & Trabalho',
    summary: 'Construa Mina, Bosque e Canalizador, veja o trabalho pago e uma reserva esgotar em ruína.',
    conceptTip: 'Heróis trabalham por salário e cada jazida tem reserva finita (10.000o Mina, 5.000m Bosque, 2.000e Canalizador). Na metade, caem as vagas simultâneas; ao esgotar, vira masmorra média sem melhorias. Fundir antes preserva a proporção extraída.',
    iconKey: 'pickaxe',
    stepsCount: 5,
  },
  {
    id: 'caminhos_expansao',
    order: 3,
    title: 'Caminhos e Expansão',
    shortTitle: 'Caminhos & Expansão',
    summary: 'Ligue o portão a uma instalação isolada (até sobre água) e expanda o terreno.',
    conceptTip: 'Caminhos ligam o portão às instalações. Sobre água, criam pontes automaticamente.',
    iconKey: 'route',
    stepsCount: 3,
  },
  {
    id: 'satisfacao',
    order: 4,
    title: 'Satisfação dos Aventureiros',
    shortTitle: 'Satisfação',
    summary: 'Descubra o que incomoda os heróis, construa apoio e equilibre as taxas.',
    conceptTip: 'Fome, cansaço e preços abusivos derrubam a avaliação e fazem heróis irem embora.',
    iconKey: 'smile',
    stepsCount: 3,
  },
  {
    id: 'ressurreicao',
    order: 5,
    title: 'Reviver Aventureiros',
    shortTitle: 'Ressurreição',
    summary: 'Localize heróis caídos no santuário e reviva-os em um Templo.',
    conceptTip: 'Heróis derrotados descansam no Santuário dos Caídos até serem revividos em um Templo.',
    iconKey: 'heart',
    stepsCount: 2,
  },
  {
    id: 'masmorras_monstros',
    order: 6,
    title: 'Masmorras e Monstros',
    shortTitle: 'Masmorras & Monstros',
    summary: 'Entenda os desafios do parque, invoque um monstro e use o Raio Arcano.',
    conceptTip: 'Masmorras e monstros testam os heróis: vencê-los dá ouro, XP e essência; falhar pode matá-los.',
    iconKey: 'swords',
    stepsCount: 3,
  },
  {
    id: 'clas_dominios',
    order: 7,
    title: 'Clãs e Territórios',
    shortTitle: 'Clãs & Territórios',
    summary: 'Funde um clã, construa sua Sede, veja heróis se alistarem e ative a Visão dos Clãs.',
    conceptTip: 'Clãs reúnem aventureiros, cobram taxas, disputam masmorras com suas bandeiras e desbloqueiam construções exclusivas por prestígio.',
    iconKey: 'shield',
    stepsCount: 4,
  },
];

export function getTutorialDef(id: TutorialScenarioId): TutorialScenarioDef {
  return TUTORIAL_SCENARIOS.find((t) => t.id === id) || TUTORIAL_SCENARIOS[0];
}

export function getNextTutorialId(id: TutorialScenarioId): TutorialScenarioId | null {
  const idx = TUTORIAL_SCENARIOS.findIndex((t) => t.id === id);
  if (idx < 0 || idx >= TUTORIAL_SCENARIOS.length - 1) return null;
  return TUTORIAL_SCENARIOS[idx + 1].id;
}

export function loadCompletedTutorials(): TutorialScenarioId[] {
  try {
    const raw = localStorage.getItem(TUTORIAL_DONE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markTutorialCompleted(id: TutorialScenarioId): TutorialScenarioId[] {
  try {
    const existing = new Set(loadCompletedTutorials());
    existing.add(id);
    const list = Array.from(existing);
    localStorage.setItem(TUTORIAL_DONE_KEY, JSON.stringify(list));
    return list;
  } catch {
    return [];
  }
}

function makeFlatTutorialBase(
  id: TutorialScenarioId,
  parkName: string,
  resources: { gold: number; materials: number; essence: number },
  prestige: number
): GameState {
  const sectors: ExpansionSector[] = INITIAL_SECTORS.map((s) => ({ ...s, cost: { ...s.cost } }));
  const tiles = buildInitialTiles(sectors);

  // Clean, obstacle-free grass across the starting edge plot (x:12..23, y:36..47)
  for (let y = 36; y <= 47; y++) {
    for (let x = 12; x <= 23; x++) {
      tiles[y][x].terrain = 'grass';
      tiles[y][x].hasPath = false;
      tiles[y][x].isBridge = false;
      tiles[y][x].buildingId = null;
      tiles[y][x].flowerVariant = (x * 7 + y * 13) % 5 === 0 ? 1 : 0;
    }
  }

  const gatePos = { x: 18, y: GRID_SIZE - 1 };
  const graveyardPos = { x: 14, y: 42 };

  const state: GameState = {
    version: 2,
    parkName,
    mode: 'PLAYING',
    difficulty: 'easy',
    paused: false,
    speed: 1,
    day: 1,
    dayProgress: 0.25,
    timeElapsed: 0,
    resources: { ...resources },
    startingGold: resources.gold,
    goldTransactions: [],
    goldTotals: {},
    parkPrestige: prestige,
    parkRating: 70,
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
    nextVisitorTimer: 4,
    nextEventTimer: 99999,
    activeEventLabel: null,
    eventQueue: [],
    eventQueuePaused: true,
    parkRules: {
      allowDuels: true,
      allowDuelBets: true,
      duelTaxGold: 5,
    },
    huntStats: {
      attempts: 0,
      successes: 0,
      failuresNoPrey: 0,
      failuresRoll: 0,
      fishCaught: 0,
      duelsHeld: 0,
      duelTaxCollected: 0,
    },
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
        gold: resources.gold,
        revenue: 0,
        expenses: 0,
        profit: 0,
        prestige,
        aliveCount: 0,
      },
    ],
    lightningLevel: 2,
    lightningKills: 0,
    peakVisitors: 4,
    totalMonstersKilled: 0,
    gameOver: false,
    gameOverReason: null,
    unlockedBadges: [],
    debtWarningShown: true,
    debtAlertStage: 0,
    clanDay7NoticeShown: true,
    tutorialDismissed: true,
    isTutorial: true,
    tutorialId: id,
    lightningEffects: [],
    gatePos,
    graveyardPos,
  };

  return state;
}

function carveLinePath(state: GameState, x1: number, y1: number, x2: number, y2: number) {
  const dx = Math.sign(x2 - x1);
  const dy = Math.sign(y2 - y1);
  let x = x1;
  let y = y1;
  for (let i = 0; i < GRID_SIZE * 2; i++) {
    const t = state.tiles[y]?.[x];
    if (t) {
      t.hasPath = true;
      if (t.terrain === 'water') t.isBridge = true;
    }
    if (x === x2 && y === y2) break;
    if (x !== x2) x += dx;
    else if (y !== y2) y += dy;
  }
}

export function createTutorialGameState(id: TutorialScenarioId): {
  state: GameState;
  flags: TutorialProgressFlags;
} {
  let state: GameState;
  let targetBuildingId: string | undefined;

  if (id === 'entrada_economia') {
    state = makeFlatTutorialBase(
      id,
      'Tutorial: Entrada & Preços',
      { gold: 1400, materials: 40, essence: 10 },
      120
    );
    carveLinePath(state, 18, 47, 18, 39);
    carveLinePath(state, 15, 43, 21, 43);
    const gate = placeStarterBuilding(state, 'portao_real', 18, 47);
    if (gate) gate.fee = 0;
    const fire = placeStarterBuilding(state, 'fogueira', 16, 42);
    if (fire) fire.fee = 45;
    const potion = placeStarterBuilding(state, 'loja_pocoes', 20, 42);
    if (potion) potion.fee = 68;
    placeStarterBuilding(state, 'lanterna', 17, 46);
    placeStarterBuilding(state, 'lanterna', 19, 46);

    for (let i = 0; i < 4; i++) {
      const v = createVisitor(state, 'Aventureiro', null, i % 2 === 0 ? 'Guerreiro' : 'Mago', {
        x: 18,
        y: 44 - (i % 2),
      });
      v.gold = 260;
      v.hunger = 55;
      v.energy = 60;
      v.hp = Math.round(v.maxHp * 0.78);
      state.visitors.push(v);
    }
    state.nextVisitorTimer = 2.5;
  } else if (id === 'recursos_trabalho') {
    state = makeFlatTutorialBase(
      id,
      'Tutorial: Recursos & Trabalho',
      { gold: 3200, materials: 120, essence: 40 },
      240
    );
    carveLinePath(state, 18, 47, 18, 38);
    carveLinePath(state, 14, 43, 22, 43);
    carveLinePath(state, 14, 40, 22, 40);
    const gate = placeStarterBuilding(state, 'portao_real', 18, 47);
    if (gate) gate.fee = 15;
    placeStarterBuilding(state, 'lanterna', 17, 46);
    placeStarterBuilding(state, 'lanterna', 19, 46);

    // Pre-placed mine near exhaustion (9.930/10.000o) so the player sees reduced capacity & dungeon collapse live!
    const demoMine = placeStarterBuilding(state, 'mina_ouro', 15, 42);
    if (demoMine) {
      demoMine.customName = 'Mina Quase Esgotada';
      demoMine.resourceExtracted = 9930;
      demoMine.resourceHalfWarned = true;
      demoMine.totalProducedGold = 9930;
    }

    // Low-gold apprentices eager to enter mines, groves, and arcane canalizer!
    const spots = [
      { x: 18, y: 44 },
      { x: 16, y: 43 },
      { x: 20, y: 43 },
      { x: 17, y: 40 },
      { x: 19, y: 40 },
      { x: 18, y: 42 },
    ];
    for (const sp of spots) {
      const v = createVisitor(state, 'Aprendiz', null, 'Sem Classe', sp);
      v.gold = 12;
      v.hunger = 88;
      v.energy = 95;
      v.mood = 80;
      state.visitors.push(v);
    }
    state.nextVisitorTimer = 4;
  } else if (id === 'caminhos_expansao') {
    state = makeFlatTutorialBase(
      id,
      'Tutorial: Caminhos & Expansão',
      { gold: 2800, materials: 110, essence: 25 },
      120
    );
    // Stub path from the gate stops right before a small pond so player can build path + bridge!
    carveLinePath(state, 18, 47, 18, 44);
    for (const [wx, wy] of [
      [17, 42],
      [18, 42],
      [19, 42],
    ]) {
      state.tiles[wy][wx].terrain = 'water';
      state.tiles[wy][wx].hasPath = false;
      state.tiles[wy][wx].isBridge = false;
    }
    const gate = placeStarterBuilding(state, 'portao_real', 18, 47);
    if (gate) gate.fee = 15;
    const isolated = placeStarterBuilding(state, 'estalagem', 18, 39);
    targetBuildingId = isolated?.id;
    placeStarterBuilding(state, 'lanterna', 17, 46);
    placeStarterBuilding(state, 'lanterna', 19, 46);

    for (let i = 0; i < 3; i++) {
      const v = createVisitor(state, 'Aventureiro', null, 'Atirador', { x: 18, y: 45 });
      v.gold = 180;
      state.visitors.push(v);
    }
    state.nextVisitorTimer = 8;
  } else if (id === 'satisfacao') {
    state = makeFlatTutorialBase(
      id,
      'Tutorial: Satisfação',
      { gold: 1800, materials: 60, essence: 15 },
      130
    );
    carveLinePath(state, 18, 47, 18, 39);
    carveLinePath(state, 15, 43, 21, 43);
    const gate = placeStarterBuilding(state, 'portao_real', 18, 47);
    if (gate) gate.fee = 15;
    const shop = placeStarterBuilding(state, 'loja_pocoes', 16, 42);
    if (shop) shop.fee = 95;
    const tent = placeStarterBuilding(state, 'tenda', 20, 42);
    if (tent) tent.fee = 80;
    placeStarterBuilding(state, 'lanterna', 17, 46);
    placeStarterBuilding(state, 'lanterna', 19, 46);

    for (let i = 0; i < 6; i++) {
      const v = createVisitor(state, 'Aventureiro', null, i % 2 === 0 ? 'Guerreiro' : 'Caçador', {
        x: 16 + (i % 5),
        y: 43,
      });
      v.hunger = 32;
      v.energy = 38;
      v.mood = 38;
      v.gold = 140;
      state.visitors.push(v);
    }
    state.parkRating = 42;
    state.nextVisitorTimer = 9;
  } else if (id === 'ressurreicao') {
    state = makeFlatTutorialBase(
      id,
      'Tutorial: Ressurreição',
      { gold: 1800, materials: 60, essence: 35 },
      150
    );
    carveLinePath(state, 18, 47, 18, 39);
    carveLinePath(state, 14, 43, 22, 43);
    const gate = placeStarterBuilding(state, 'portao_real', 18, 47);
    if (gate) gate.fee = 15;
    placeStarterBuilding(state, 'cemiterio', 14, 42);
    placeStarterBuilding(state, 'templo_solaris', 21, 42);
    placeStarterBuilding(state, 'lanterna', 17, 46);
    placeStarterBuilding(state, 'lanterna', 19, 46);

    const fallen1 = createVisitor(state, 'Aventureiro', null, 'Guerreiro', { x: 14, y: 42 });
    fallen1.alive = false;
    fallen1.hp = 0;
    fallen1.state = 'DEAD';
    fallen1.deathCause = 'Derrotado por um Goblin na cripta.';
    fallen1.thoughts.unshift({ text: 'Aguardando ressurreição no Santuário dos Caídos.', day: 1 });

    const fallen2 = createVisitor(state, 'Aventureiro', null, 'Mago', { x: 14, y: 42 });
    fallen2.alive = false;
    fallen2.hp = 0;
    fallen2.state = 'DEAD';
    fallen2.deathCause = 'Caiu diante do Chefe Snag.';
    fallen2.thoughts.unshift({ text: 'Espero que um templo me traga de volta!', day: 1 });

    const alive1 = createVisitor(state, 'Aventureiro', null, 'Sacerdote', { x: 18, y: 44 });
    const alive2 = createVisitor(state, 'Aprendiz', null, 'Sem Classe', { x: 19, y: 43 });
    state.visitors.push(fallen1, fallen2, alive1, alive2);
    state.totalDeaths = 2;
    state.nextVisitorTimer = 10;
  } else if (id === 'masmorras_monstros') {
    // masmorras_monstros
    state = makeFlatTutorialBase(
      id,
      'Tutorial: Masmorras & Monstros',
      { gold: 2400, materials: 80, essence: 40 },
      160
    );
    carveLinePath(state, 18, 47, 18, 38);
    carveLinePath(state, 14, 42, 22, 42);
    const gate = placeStarterBuilding(state, 'portao_real', 18, 47);
    if (gate) gate.fee = 15;
    placeStarterBuilding(state, 'templo_solaris', 14, 41);
    placeStarterBuilding(state, 'loja_pocoes', 22, 41);
    const dg = placeStarterBuilding(state, 'masmorra_goblins', 18, 38);
    targetBuildingId = dg?.id;
    placeStarterBuilding(state, 'lanterna', 17, 46);
    placeStarterBuilding(state, 'lanterna', 19, 46);

    const party = createParty(state, false);
    const assignTutorialClass = (v: ReturnType<typeof createVisitor>, cls: AdventurerClass, lvl: number) => {
      const info = CLASS_INFO[cls];
      v.tier = 'Aventureiro';
      v.advClass = cls;
      v.level = lvl;
      v.cloakColor = info.color;
      v.weaponLevel = 2;
      v.armorLevel = 2;
      v.weaponName = info.weapons[1];
      v.armorName = info.armors[1];
      v.maxHp += 40;
      v.hp = v.maxHp;
      v.gold = 220;
    };
    const h1 = createVisitor(state, 'Aventureiro', party.id, 'Guerreiro', { x: 17, y: 43 });
    const h2 = createVisitor(state, 'Aventureiro', party.id, 'Mago', { x: 19, y: 43 });
    const h3 = createVisitor(state, 'Aventureiro', party.id, 'Sacerdote', { x: 18, y: 44 });
    assignTutorialClass(h1, 'Guerreiro', 3);
    assignTutorialClass(h2, 'Mago', 3);
    assignTutorialClass(h3, 'Sacerdote', 3);
    party.memberIds = [h1.id, h2.id, h3.id];
    const h4 = createVisitor(state, 'Aventureiro', null, 'Atirador', { x: 18, y: 41 });
    assignTutorialClass(h4, 'Atirador', 3);
    state.visitors.push(h1, h2, h3, h4);

    // Starter wandering Slime so player can click it and test Raio Arcano immediately
    const slime = createMonsterUnit('slime', 20, 44, false);
    slime.name = 'Slime de Treino';
    state.monsters.push(slime);
    state.nextVisitorTimer = 9;
  } else {
    // clas_dominios
    state = makeFlatTutorialBase(
      id,
      'Tutorial: Clãs & Territórios',
      { gold: 3200, materials: 140, essence: 60 },
      120
    );
    carveLinePath(state, 18, 47, 18, 38);
    carveLinePath(state, 14, 42, 22, 42);
    const gate = placeStarterBuilding(state, 'portao_real', 18, 47);
    if (gate) gate.fee = 10;
    placeStarterBuilding(state, 'estalagem', 14, 41);
    placeStarterBuilding(state, 'loja_pocoes', 22, 41);
    placeStarterBuilding(state, 'masmorra_goblins', 18, 38);
    placeStarterBuilding(state, 'lanterna', 17, 46);
    placeStarterBuilding(state, 'lanterna', 19, 46);

    const spots = [
      { x: 17, y: 42 },
      { x: 19, y: 42 },
      { x: 18, y: 44 },
      { x: 16, y: 42 },
      { x: 20, y: 42 },
    ];
    for (const spot of spots) {
      const hero = createVisitor(state, 'Aprendiz', null, 'Sem Classe', spot);
      hero.gold = 260;
      hero.parkTime = 20;
      state.visitors.push(hero);
    }
    state.nextVisitorTimer = 10;
  }

  recalculateParkPrestige(state);

  const flags = createInitialTutorialFlags(state, targetBuildingId);
  return { state, flags };
}

export function createInitialTutorialFlags(
  state: GameState,
  targetBuildingId?: string
): TutorialProgressFlags {
  const workVisits = state.buildings
    .filter((b) => ['bosque', 'floresta', 'mina_ouro', 'mina_gemas', 'canalizador_arcano'].includes(b.defId))
    .reduce((sum, b) => sum + b.totalVisits, 0);
  return {
    adjustedGateFee: false,
    adjustedServiceFee: false,
    placedPathsCount: 0,
    inspectedVisitor: false,
    openedRatingModal: false,
    openedFallenTab: false,
    inspectedDungeon: false,
    placedMonster: false,
    castedLightning: false,
    expandedSector: false,
    toggledClanOverlay: false,
    resurrectedCount: state.totalResurrections || 0,
    baselineGoldIncome: state.totalRevenue || 0,
    baselineMonstersKilled: state.totalMonstersKilled || 0,
    baselineWorkVisits: workVisits,
    baselineBuildingIds: state.buildings.map((b) => b.id),
    targetBuildingId,
  };
}

export function evaluateTutorialSteps(
  id: TutorialScenarioId,
  state: GameState,
  flags: TutorialProgressFlags
): EvaluatedTutorialStep[] {
  const hasNewDef = (defIds: string[]) =>
    state.buildings.some(
      (b) => defIds.includes(b.defId) && !flags.baselineBuildingIds.includes(b.id)
    );

  if (id === 'entrada_economia') {
    const gate = state.buildings.find((b) => b.defId === 'portao_real');
    const gateDone = !!gate && gate.fee > 0 && (flags.adjustedGateFee || gate.fee !== 0);
    const feeDone = flags.adjustedServiceFee;
    const revDone = (state.totalRevenue || 0) > flags.baselineGoldIncome;
    return [
      {
        id: 'gate_fee',
        label: 'Defina a taxa de entrada no Portão Real',
        hint: 'Clique no Portão Real (borda sul) e aumente o valor acima de 0.',
        done: gateDone,
      },
      {
        id: 'service_fee',
        label: 'Ajuste o preço da Fogueira ou Loja de Poções',
        hint: 'Clique na Fogueira ou Loja de Poções e teste reduzir ou calibrar a tarifa.',
        done: feeDone,
      },
      {
        id: 'earn_gold',
        label: 'Veja um aventureiro pagar no parque',
        hint: 'Aguarde alguns segundos (ou aumente a velocidade) para receber o primeiro pagamento.',
        done: revDone,
      },
    ];
  }

  if (id === 'recursos_trabalho') {
    const hasMine = hasNewDef(['mina_ouro', 'mina_gemas']);
    const hasGrove = hasNewDef(['bosque', 'floresta']) || state.buildings.some((b) => b.defId === 'bosque');
    const hasCat = hasNewDef(['canalizador_arcano']) || state.buildings.some((b) => b.defId === 'canalizador_arcano');

    const workBuildings = state.buildings.filter((b) =>
      ['bosque', 'floresta', 'mina_ouro', 'mina_gemas', 'canalizador_arcano'].includes(b.defId)
    );
    const currentWorkVisits = workBuildings.reduce((sum, b) => sum + b.totalVisits, 0);
    const someoneWorking =
      currentWorkVisits > flags.baselineWorkVisits ||
      workBuildings.some((b) => b.occupantIds.length > 0);
    const sawRuinCollapse = state.buildings.some(
      (b) =>
        b.isConvertedRuins ||
        b.defId === 'ruina_mina_ouro' ||
        b.defId === 'bosque_caido' ||
        b.defId === 'canalizador_corrompido'
    );

    return [
      {
        id: 'build_mine',
        label: 'Construa uma nova Mina de Ouro',
        hint: 'Abra a aba Recursos e posicione uma Mina de Ouro (10.000o de reserva) encostada no caminho.',
        done: hasMine,
      },
      {
        id: 'build_grove',
        label: 'Construa um Bosque de Corte',
        hint: 'Na aba Recursos, construa um Bosque (5.000m de reserva; gera sempre 2× o salário em madeira).',
        done: hasGrove,
      },
      {
        id: 'build_cat',
        label: 'Construa um Canalizador Arcano',
        hint: 'Na aba Recursos, construa o Canalizador (2.000e de reserva; gera sempre 2× o salário em essência).',
        done: hasCat,
      },
      {
        id: 'see_work',
        label: 'Veja um aventureiro entrar e trabalhar',
        hint: 'Deixe o tempo rodar — os aprendizes sem ouro irão trabalhar por salário!',
        done: someoneWorking,
      },
      {
        id: 'see_depletion',
        label: 'Veja a reserva esgotar e virar masmorra',
        hint: 'Clique na Mina Quase Esgotada (1 vaga restante) e observe-a virar Ruínas da Mina ao chegar a 0!',
        done: sawRuinCollapse,
      },
    ];
  }

  if (id === 'caminhos_expansao') {
    const connected = flags.targetBuildingId
      ? isBuildingConnectedToGate(state, flags.targetBuildingId)
      : false;
    const expanded =
      flags.expandedSector || state.sectors.filter((s) => s.unlocked).length > 1;
    return [
      {
        id: 'build_paths',
        label: `Construa caminhos (${Math.min(3, flags.placedPathsCount)}/3)`,
        hint: 'Abra a aba Caminhos, escolha um estilo e clique no chão para estender a estrada.',
        done: flags.placedPathsCount >= 3,
      },
      {
        id: 'connect_building',
        label: 'Ligue o Portão até a Estalagem isolada',
        hint: 'Continue o caminho através do laguinho (cria ponte automática!) até encostar na Estalagem.',
        done: connected,
      },
      {
        id: 'expand_sector',
        label: 'Expanda um terreno vizinho',
        hint: 'Use a ferramenta Expandir (ou clique em uma área escura fora do vale) e desbloqueie um setor.',
        done: expanded,
      },
    ];
  }

  if (id === 'satisfacao') {
    const understood = flags.inspectedVisitor || flags.openedRatingModal;
    const builtSupport = hasNewDef(['cozinha', 'estalagem', 'taberna', 'fogueira', 'tenda']);
    const loweredPrice = flags.adjustedServiceFee || state.parkRating >= 65;
    return [
      {
        id: 'inspect_mood',
        label: 'Inspecione um herói ou a Avaliação do Parque',
        hint: 'Clique em um aventureiro ou no indicador de satisfação (%) no topo da tela.',
        done: understood,
      },
      {
        id: 'build_food',
        label: 'Construa Cozinha, Taberna ou Estalagem',
        hint: 'Abra Acampamento e coloque uma instalação que sacie a fome dos heróis.',
        done: builtSupport,
      },
      {
        id: 'calibrate_price',
        label: 'Baixe o preço caro ou alcance 65% de satisfação',
        hint: 'Clique na Loja de Poções ou Tendas e reduza o preço abusivo.',
        done: loweredPrice,
      },
    ];
  }

  if (id === 'ressurreicao') {
    const openedFallen = flags.openedFallenTab || state.totalResurrections > flags.resurrectedCount;
    const revived = state.totalResurrections > flags.resurrectedCount;
    return [
      {
        id: 'open_fallen',
        label: 'Abra o painel de Caídos',
        hint: 'Clique no alerta vermelho "2 caídos — Ressuscitar" ou em Gerenciar → Caídos.',
        done: openedFallen,
      },
      {
        id: 'revive_hero',
        label: 'Reviva um aventureiro no Templo de Solaris',
        hint: 'Na lista de caídos, clique em Ressuscitar escolhendo o Templo de Solaris.',
        done: revived,
      },
    ];
  }

  if (id === 'clas_dominios') {
    const hasClan = (state.clans || []).length > 0;
    const hasHall = state.buildings.some((b) => b.defId === 'sede_cla' && !!b.clanId);
    const hasEnlisted = state.visitors.some((v) => v.alive && !!v.clanId);
    const sawOverlay = !!flags.toggledClanOverlay || !!state.showClanOverlay;
    return [
      {
        id: 'create_clan',
        label: 'Funde seu primeiro Clã',
        hint: 'Abra Gerenciar → Clãs, escolha nome, cor e emblema animal e clique em Fundar Clã.',
        done: hasClan,
      },
      {
        id: 'build_hall',
        label: 'Construa a Sede do Clã',
        hint: 'Na aba Clãs, clique em Construir Sede e posicione-a encostada no caminho.',
        done: hasHall,
      },
      {
        id: 'enlist_member',
        label: 'Veja um aventureiro se alistar no clã',
        hint: 'Deixe o tempo rodar (ou acelere) — os heróis irão até a Sede e pagarão a taxa!',
        done: hasEnlisted,
      },
      {
        id: 'toggle_overlay',
        label: 'Ative a Visão dos Clãs no mapa',
        hint: 'Na aba Clãs, clique em "Visão dos Clãs" para destacar as cores e domínios no terreno.',
        done: sawOverlay,
      },
    ];
  }

  // masmorras_monstros
  const inspectedOrBuiltDungeon =
    flags.inspectedDungeon ||
    state.buildings.some(
      (b) =>
        BUILDINGS[b.defId]?.category === 'dungeon' &&
        !flags.baselineBuildingIds.includes(b.id)
    );
  const battled =
    flags.castedLightning || (state.totalMonstersKilled || 0) > flags.baselineMonstersKilled;
  return [
    {
      id: 'dungeon_check',
      label: 'Inspecione a Cripta dos Goblins (ou crie outra)',
      hint: 'Clique na masmorra ao norte do caminho para ver andares, chefe, risco e recompensa.',
      done: inspectedOrBuiltDungeon,
    },
    {
      id: 'spawn_monster',
      label: 'Coloque um monstro no parque',
      hint: 'Abra a aba Monstros, escolha um (ex.: Slime) e clique em um local livre.',
      done: flags.placedMonster,
    },
    {
      id: 'use_lightning',
      label: 'Use o Raio Arcano ou vença um combate',
      hint: 'Clique no Slime de Treino e gaste Essência no botão Raio Arcano (d20)!',
      done: battled,
    },
  ];
}
