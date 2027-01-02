import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Dices,
  DoorOpen,
  HelpCircle,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Shield,
  Skull,
  X,
  Zap,
} from 'lucide-react';
import { AudioPopover } from './components/AudioPopover';
import { BottomDock, DockCategory } from './components/BottomDock';
import { InspectorPanel } from './components/InspectorPanel';
import { LedgerDrawer, LedgerTab } from './components/LedgerDrawer';
import { ParkRatingModal } from './components/ParkRatingModal';
import { SaveSlotsModal } from './components/SaveSlotsModal';
import { TitleScreen } from './components/TitleScreen';
import { TopBar } from './components/TopBar';
import { TurtleDialogModal } from './components/TurtleDialogModal';
import { TutorialOverlay } from './components/TutorialOverlay';
import { BUILDINGS, formatGold, GRID_SIZE } from './game/catalog';
import {
  createInitialTutorialFlags,
  createTutorialGameState,
  evaluateTutorialSteps,
  getNextTutorialId,
  getTutorialDef,
  loadCompletedTutorials,
  markTutorialCompleted,
} from './game/tutorials';
import {
  addEventQueueItem,
  awakenGiantTurtle,
  BANKRUPTCY_DEBT_THRESHOLD,
  buildOnTurtleShell,
  castLightningOnMonster,
  closeAndEmptyPark,
  createInitialGameState,
  DEBT_WARN_CRITICAL_THRESHOLD,
  DEBT_WARN_HIGH_THRESHOLD,
  DEFAULT_MONSTER_SPAWN_CONFIG,
  demolishAt,
  createClan,
  deleteClan,
  evacuateParkImmediately,
  expandSector,
  getBuildingDisplayName,
  getDebtRecoveryTips,
  hasSavedGame,
  loadSavedGame,
  makeSnapshot,
  mergeBuildings,
  moveBuilding,
  moveEventQueueItem,
  moveVisitor,
  placeBuilding,
  placeFloor,
  placeMonster,
  placePath,
  placeSand,
  placeWater,
  recalculateClanPrestige,
  removeEventQueueItem,
  renameBuilding,
  renameMonster,
  renamePark,
  renameVisitor,
  reopenPark,
  resurrectVisitor,
  saveGame,
  setBuildingBannerColor,
  setGateStyle,
  setGateTheme,
  setMonsterTint,
  setVisitorCloakColor,
  setVisitorTitle,
  setWoodWage,
  stepSimulation,
  toggleClanOverlay,
  toggleEventQueuePause,
  toggleVisitorFavorite,
  transferClanTreasuryToPark,
  triggerMonsterEvent,
  unlockOuterSea,
  updateClan,
  updateParkRules,
  upgradeDungeon,
  upgradeLightning,
  upgradeMonsterGear,
  upgradeMonsterLevel,
  upgradeWildlifeBuilding,
  upgradeMonsterPack,
} from './game/engine';
import {
  Camera,
  gridToIso,
  isoToGrid,
  MapRotation,
  pickEntityAtScreen,
  renderWorld,
  screenToGrid,
} from './game/renderer';
import { AudioState, MUSIC_TRACKS, sound } from './game/sound';
import {
  Clan,
  ClanEmblemId,
  Difficulty,
  FloorThemeId,
  GameState,
  GateArchStyle,
  GateThemeId,
  HeldEntity,
  LightningRollResult,
  MonsterKind,
  MonsterSpawnConfig,
  ParkRules,
  PathThemeId,
  SelectedEntity,
  ToolMode,
  TutorialProgressFlags,
  TutorialScenarioId,
  UISnapshot,
} from './game/types';

function createCenteredCamera(state?: GameState): Camera {
  const defaultZoom =
    typeof window !== 'undefined' && window.innerWidth < 640 ? 0.72 : 1.0;
  if (state) {
    const startSector =
      state.sectors.find((s) => s.id === 'inicio') ||
      state.sectors.find((s) => s.unlocked);
    if (startSector) {
      const cx = (startSector.minX + startSector.maxX) / 2;
      const cy = (startSector.minY + startSector.maxY) / 2 + 0.5;
      const center = gridToIso(cx, cy, 0);
      return { x: center.sx, y: center.sy, zoom: defaultZoom, rotation: 0 };
    }
    const g = state.gatePos || { x: 18, y: 47 };
    const center = gridToIso(g.x, Math.max(0, g.y - 5), 0);
    return { x: center.sx, y: center.sy, zoom: 1.0, rotation: 0 };
  }
  const center = gridToIso(17.5, 42, 0);
  return { x: center.sx, y: center.sy, zoom: 1.0, rotation: 0 };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState>(createInitialGameState('normal'));
  const cameraRef = useRef<Camera>(createCenteredCamera(stateRef.current));
  const keysRef = useRef<Set<string>>(new Set());

  const [snapshot, setSnapshot] = useState<UISnapshot>(() => makeSnapshot(stateRef.current));
  const [difficultyChoice, setDifficultyChoice] = useState<Difficulty>('normal');
  const [hasSave, setHasSave] = useState<boolean>(() => hasSavedGame());
  const [audioState, setAudioState] = useState<AudioState>(() => sound.getState());
  const [audioOpen, setAudioOpen] = useState(false);

  const [tool, setTool] = useState<ToolMode>('inspect');
  const [activeCategory, setActiveCategory] = useState<DockCategory | null>(null);
  const [selectedBuildId, setSelectedBuildId] = useState<string | null>(null);
  const [pendingClanId, setPendingClanId] = useState<string | null>(null);
  const [selectedMonsterKind, setSelectedMonsterKind] = useState<MonsterKind | null>(null);
  const [selectedFloor, setSelectedFloor] = useState<FloorThemeId>('sand');
  const [selectedPath, setSelectedPath] = useState<PathThemeId>('stone');
  const [monsterSpawnConfig, setMonsterSpawnConfig] = useState<MonsterSpawnConfig>(
    DEFAULT_MONSTER_SPAWN_CONFIG
  );
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity>(null);
  const [selectedTurtleId, setSelectedTurtleId] = useState<string | null>(null);
  const [heldEntity, setHeldEntity] = useState<HeldEntity>(null);

  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('manage');
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [completedTutorials, setCompletedTutorials] = useState<TutorialScenarioId[]>(() =>
    loadCompletedTutorials()
  );
  const tutorialFlagsRef = useRef<TutorialProgressFlags>(
    createInitialTutorialFlags(stateRef.current)
  );
  const [debtDismissedStage, setDebtDismissedStage] = useState(0);
  const [debtDontShowAgain, setDebtDontShowAgain] = useState(false);
  const [lightningToast, setLightningToast] = useState<LightningRollResult | null>(null);
  const lightningTimerRef = useRef<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return sound.subscribe(setAudioState);
  }, []);

  // Refs synced for the canvas loop
  const toolRef = useRef<ToolMode>(tool);
  const selectedBuildIdRef = useRef<string | null>(selectedBuildId);
  const pendingClanIdRef = useRef<string | null>(pendingClanId);
  const selectedMonsterKindRef = useRef<MonsterKind | null>(selectedMonsterKind);
  const selectedFloorRef = useRef<FloorThemeId>(selectedFloor);
  const selectedPathRef = useRef<PathThemeId>(selectedPath);
  const monsterSpawnConfigRef = useRef<MonsterSpawnConfig>(monsterSpawnConfig);
  const selectedEntityRef = useRef<SelectedEntity>(selectedEntity);
  const hoverTileRef = useRef<{ x: number; y: number } | null>(null);
  const hoverVisitorIdRef = useRef<string | null>(null);
  const hoverMonsterIdRef = useRef<string | null>(null);
  const hoverBuildingIdRef = useRef<string | null>(null);
  const hoverTurtleIdRef = useRef<string | null>(null);
  const heldEntityRef = useRef<HeldEntity>(heldEntity);

  const dragRef = useRef<{
    active: boolean;
    button: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    paintingPath: boolean;
    paintingWater: boolean;
    paintingSand: boolean;
  }>({
    active: false,
    button: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    paintingPath: false,
    paintingWater: false,
    paintingSand: false,
  });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);
  useEffect(() => {
    selectedBuildIdRef.current = selectedBuildId;
  }, [selectedBuildId]);
  useEffect(() => {
    pendingClanIdRef.current = pendingClanId;
  }, [pendingClanId]);
  useEffect(() => {
    selectedMonsterKindRef.current = selectedMonsterKind;
  }, [selectedMonsterKind]);
  useEffect(() => {
    selectedFloorRef.current = selectedFloor;
  }, [selectedFloor]);
  useEffect(() => {
    selectedPathRef.current = selectedPath;
  }, [selectedPath]);
  useEffect(() => {
    monsterSpawnConfigRef.current = monsterSpawnConfig;
  }, [monsterSpawnConfig]);
  useEffect(() => {
    selectedEntityRef.current = selectedEntity;
  }, [selectedEntity]);
  useEffect(() => {
    heldEntityRef.current = heldEntity;
  }, [heldEntity]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const syncSnapshot = useCallback(() => {
    const s = stateRef.current;
    setSnapshot(makeSnapshot(s));
    const hasBattleThreat = s.monsters.some((m) => m.isEvent || m.isCalamity);
    sound.setBattleContext(hasBattleThreat);
  }, []);

  const focusPos = useCallback((gx: number, gy: number) => {
    const rot = cameraRef.current.rotation || 0;
    const p = gridToIso(gx, gy, rot);
    cameraRef.current.x = p.sx;
    cameraRef.current.y = p.sy;
  }, []);

  const rotateMap = useCallback((delta: 1 | -1) => {
    const cam = cameraRef.current;
    const oldRot: MapRotation = cam.rotation || 0;
    const { gx, gy } = isoToGrid(cam.x, cam.y, oldRot);
    const newRot = (((oldRot + delta) % 4) + 4) % 4 as MapRotation;
    cam.rotation = newRot;
    const next = gridToIso(gx, gy, newRot);
    cam.x = next.sx;
    cam.y = next.sy;
    showToast(`Mapa rotacionado (${newRot * 90}°)`);
  }, [showToast]);

  // Main simulation + render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let uiTimer = 0;
    let saveTimer = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      // Keyboard camera pan
      const panSpeed = (420 / cameraRef.current.zoom) * dt;
      const keys = keysRef.current;
      if (keys.has('KeyW') || keys.has('ArrowUp')) cameraRef.current.y -= panSpeed;
      if (keys.has('KeyS') || keys.has('ArrowDown')) cameraRef.current.y += panSpeed;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) cameraRef.current.x -= panSpeed;
      if (keys.has('KeyD') || keys.has('ArrowRight')) cameraRef.current.x += panSpeed;

      // Always keep the valley gently animated even on the Title screen!
      const s = stateRef.current;
      if (s.mode === 'TITLE') {
        const prevPaused = s.paused;
        s.paused = false;
        stepSimulation(s, dt * 0.75);
        s.paused = prevPaused;
      } else {
        stepSimulation(s, dt);
      }

      // Render canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderWorld(ctx, w, h, s, cameraRef.current, {
            tool: toolRef.current,
            selectedBuildId: selectedBuildIdRef.current,
            pendingClanId: pendingClanIdRef.current,
            selectedMonsterKind: selectedMonsterKindRef.current,
            selectedFloor: selectedFloorRef.current,
            selectedPath: selectedPathRef.current,
            monsterSpawnConfig: monsterSpawnConfigRef.current,
            selectedEntity: selectedEntityRef.current,
            hoverTile: hoverTileRef.current,
            hoverVisitorId: hoverVisitorIdRef.current,
            hoverMonsterId: hoverMonsterIdRef.current,
            hoverBuildingId: hoverBuildingIdRef.current,
            hoverTurtleId: hoverTurtleIdRef.current,
            heldEntity: heldEntityRef.current,
          });
        }
      }

      uiTimer += dt;
      if (uiTimer >= 0.3) {
        uiTimer = 0;
        setSnapshot(makeSnapshot(s));
      }

      if (s.mode === 'PLAYING') {
        saveTimer += dt;
        if (saveTimer >= 12) {
          saveTimer = 0;
          saveGame(s);
          setHasSave(true);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysRef.current.add(e.code);
      if (stateRef.current.mode !== 'PLAYING') return;

      if (e.code === 'Space') {
        e.preventDefault();
        stateRef.current.paused = !stateRef.current.paused;
        syncSnapshot();
      } else if (e.code === 'Escape') {
        if (heldEntityRef.current) {
          setHeldEntity(null);
          showToast('Movimento cancelado.');
          return;
        }
        setTool('inspect');
        setActiveCategory(null);
        setSelectedBuildId(null);
        setSelectedMonsterKind(null);
        setSelectedEntity(null);
      } else if (e.code === 'KeyM') {
        setActiveCategory(null);
        setSelectedBuildId(null);
        setSelectedMonsterKind(null);
        if (toolRef.current === 'move') {
          setHeldEntity(null);
          setTool('inspect');
        } else {
          setTool('move');
          showToast('Modo Mover: clique em um aventureiro ou instalação para segurar e reposicionar.');
        }
      } else if (e.code === 'Digit1') {
        stateRef.current.paused = false;
        stateRef.current.speed = 1;
        syncSnapshot();
      } else if (e.code === 'Digit2') {
        stateRef.current.paused = false;
        stateRef.current.speed = 2;
        syncSnapshot();
      } else if (e.code === 'Digit3') {
        stateRef.current.paused = false;
        stateRef.current.speed = 3;
        syncSnapshot();
      } else if (e.code === 'KeyQ') {
        rotateMap(-1);
      } else if (e.code === 'KeyE') {
        rotateMap(1);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [syncSnapshot, rotateMap]);

  // Pointer interactions on canvas (supports mouse + multi-touch pinch-to-zoom & pan)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    sound.unlock();
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture failures on synthetic events
    }

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Second finger initiates pinch-to-zoom & two-finger pan
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = {
        dist: Math.max(1, dist),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      dragRef.current.active = true;
      dragRef.current.moved = true;
      dragRef.current.paintingPath = false;
      dragRef.current.paintingWater = false;
      dragRef.current.paintingSand = false;
      return;
    }

    if (pointersRef.current.size > 2) {
      dragRef.current.moved = true;
      return;
    }

    dragRef.current = {
      active: true,
      button: e.button,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      paintingPath: e.button === 0 && toolRef.current === 'path',
      paintingWater: e.button === 0 && toolRef.current === 'water',
      paintingSand: e.button === 0 && (toolRef.current === 'sand' || toolRef.current === 'floor'),
    };

    if (e.button === 0 && toolRef.current === 'path' && stateRef.current.mode === 'PLAYING') {
      const rect = canvas.getBoundingClientRect();
      const tile = screenToGrid(e.clientX, e.clientY, rect, cameraRef.current);
      if (placePath(stateRef.current, tile.x, tile.y, selectedPathRef.current)) {
        if (stateRef.current.isTutorial) tutorialFlagsRef.current.placedPathsCount += 1;
        syncSnapshot();
      }
    } else if (e.button === 0 && toolRef.current === 'water' && stateRef.current.mode === 'PLAYING') {
      const rect = canvas.getBoundingClientRect();
      const tile = screenToGrid(e.clientX, e.clientY, rect, cameraRef.current);
      if (placeWater(stateRef.current, tile.x, tile.y)) {
        syncSnapshot();
      }
    } else if (
      e.button === 0 &&
      (toolRef.current === 'sand' || toolRef.current === 'floor') &&
      stateRef.current.mode === 'PLAYING'
    ) {
      const rect = canvas.getBoundingClientRect();
      const tile = screenToGrid(e.clientX, e.clientY, rect, cameraRef.current);
      const targetFloor: FloorThemeId = toolRef.current === 'sand' ? 'sand' : selectedFloorRef.current;
      if (placeFloor(stateRef.current, tile.x, tile.y, targetFloor)) {
        syncSnapshot();
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Active pinch gesture
    if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      if (pinchRef.current) {
        const scale = dist / pinchRef.current.dist;
        cameraRef.current.zoom = Math.max(0.17, Math.min(2.1, cameraRef.current.zoom * scale));
        cameraRef.current.x -= (midX - pinchRef.current.midX) / cameraRef.current.zoom;
        cameraRef.current.y -= (midY - pinchRef.current.midY) / cameraRef.current.zoom;
      }
      pinchRef.current = { dist, midX, midY };
      dragRef.current.moved = true;
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const pick = pickEntityAtScreen(e.clientX, e.clientY, rect, cameraRef.current, stateRef.current);
    hoverTileRef.current = pick.tile;
    hoverVisitorIdRef.current = pick.visitor?.id || null;
    hoverMonsterIdRef.current = pick.monster?.id || null;
    hoverBuildingIdRef.current = pick.building?.id || null;
    hoverTurtleIdRef.current = pick.turtle?.id || null;

    const drag = dragRef.current;
    if (!drag.active) return;

    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    const moveThreshold = e.pointerType === 'touch' ? 12 : 6;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > moveThreshold) {
      drag.moved = true;
    }

    if (drag.paintingPath && stateRef.current.mode === 'PLAYING') {
      if (placePath(stateRef.current, pick.tile.x, pick.tile.y, selectedPathRef.current)) {
        if (stateRef.current.isTutorial) tutorialFlagsRef.current.placedPathsCount += 1;
        syncSnapshot();
      }
      return;
    }
    if (drag.paintingWater && stateRef.current.mode === 'PLAYING') {
      if (placeWater(stateRef.current, pick.tile.x, pick.tile.y)) {
        syncSnapshot();
      }
      return;
    }
    if (drag.paintingSand && stateRef.current.mode === 'PLAYING') {
      const targetFloor: FloorThemeId = toolRef.current === 'sand' ? 'sand' : selectedFloorRef.current;
      if (placeFloor(stateRef.current, pick.tile.x, pick.tile.y, targetFloor)) {
        syncSnapshot();
      }
      return;
    }

    // Pan camera with drag
    if (drag.button === 1 || drag.button === 2 || drag.moved) {
      cameraRef.current.x -= dx / cameraRef.current.zoom;
      cameraRef.current.y -= dy / cameraRef.current.zoom;
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      const drag = dragRef.current;
      drag.active = false;
      drag.paintingPath = false;
      drag.paintingWater = false;
      drag.paintingSand = false;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (pointersRef.current.size > 0) {
      // Another finger is still down; keep moved=true to prevent accidental tap
      const remaining = Array.from(pointersRef.current.values())[0];
      dragRef.current.lastX = remaining.x;
      dragRef.current.lastY = remaining.y;
      dragRef.current.moved = true;
      return;
    }
    if (!canvas) return;
    const drag = dragRef.current;
    const wasMoved = drag.moved;
    drag.active = false;
    drag.paintingPath = false;
    drag.paintingWater = false;
    drag.paintingSand = false;

    if (wasMoved || e.button !== 0 || stateRef.current.mode !== 'PLAYING') return;

    const rect = canvas.getBoundingClientRect();
    const s = stateRef.current;
    const pick = pickEntityAtScreen(e.clientX, e.clientY, rect, cameraRef.current, s);
    const { x, y } = pick.tile;

    if (toolRef.current === 'build' && selectedMonsterKindRef.current) {
      const res = placeMonster(
        s,
        selectedMonsterKindRef.current,
        x,
        y,
        monsterSpawnConfigRef.current
      );
      if (res.ok && res.monster) {
        if (s.isTutorial) tutorialFlagsRef.current.placedMonster = true;
        setSelectedEntity({ type: 'monster', id: res.monster.id });
        syncSnapshot();
        saveGame(s);
      } else if (res.reason) {
        showToast(res.reason);
      }
      return;
    }

    if (toolRef.current === 'build' && selectedBuildIdRef.current) {
      const res = placeBuilding(
        s,
        selectedBuildIdRef.current,
        x,
        y,
        pendingClanIdRef.current
      );
      if (res.ok) {
        if (pendingClanIdRef.current) {
          setPendingClanId(null);
          setSelectedBuildId(null);
          setTool('inspect');
          if (res.building) setSelectedEntity({ type: 'building', id: res.building.id });
          showToast('Instalação do clã erguida!');
        } else if (res.merged && res.building) {
          showToast(`Fusão automática! Nv.${res.building.mergeTier || 2}.`);
          setSelectedEntity({ type: 'building', id: res.building.id });
        }
        syncSnapshot();
        saveGame(s);
      } else if (res.reason) {
        showToast(res.reason);
      }
      return;
    }

    if (toolRef.current === 'demolish') {
      if (demolishAt(s, x, y)) {
        syncSnapshot();
        saveGame(s);
      }
      return;
    }

    if (toolRef.current === 'path') {
      if (placePath(s, x, y, selectedPathRef.current)) {
        if (s.isTutorial) tutorialFlagsRef.current.placedPathsCount += 1;
        syncSnapshot();
      }
      return;
    }

    if (toolRef.current === 'water') {
      if (placeWater(s, x, y)) {
        syncSnapshot();
      }
      return;
    }

    if (toolRef.current === 'sand' || toolRef.current === 'floor') {
      const targetFloor: FloorThemeId = toolRef.current === 'sand' ? 'sand' : selectedFloorRef.current;
      if (placeFloor(s, x, y, targetFloor)) {
        syncSnapshot();
      }
      return;
    }

    if (toolRef.current === 'move') {
      const held = heldEntityRef.current;
      if (held) {
        if (held.type === 'building') {
          const res = moveBuilding(s, held.id, x, y);
          if (res.ok) {
            setHeldEntity(null);
            setSelectedEntity({ type: 'building', id: held.id });
            syncSnapshot();
            saveGame(s);
          } else if (res.reason) {
            showToast(res.reason);
          }
        } else {
          const res = moveVisitor(s, held.id, x, y);
          if (res.ok) {
            setHeldEntity(null);
            setSelectedEntity({ type: 'visitor', id: held.id });
            syncSnapshot();
            saveGame(s);
          } else if (res.reason) {
            showToast(res.reason);
          }
        }
        return;
      }
      // Not holding anything yet: pick up visitor or building (only in unlocked sectors)!
      if (pick.visitor) {
        const vt = s.tiles[Math.round(pick.visitor.y)]?.[Math.round(pick.visitor.x)];
        if (!vt?.unlocked) {
          showToast('Expanda este setor primeiro para mover este aventureiro.');
          return;
        }
        setHeldEntity({ type: 'visitor', id: pick.visitor.id });
        showToast(`Segurando ${pick.visitor.name} — mova o mouse e clique onde deseja soltar (Esc cancela).`);
        return;
      }
      if (pick.building) {
        const bt = s.tiles[pick.building.y]?.[pick.building.x];
        if (!bt?.unlocked) {
          showToast('Expanda este setor primeiro para mover este elemento.');
          return;
        }
        if (pick.building.defId === 'portao_real') {
          showToast('O Portão Real não pode ser movido.');
          return;
        }
        setHeldEntity({ type: 'building', id: pick.building.id });
        showToast(`Segurando ${getBuildingDisplayName(pick.building)} — clique no novo local (Esc cancela).`);
        return;
      }
      return;
    }

    // Always let players click and manage ANY element (mutually exclusive with ledger/category dock)
    if (pick.turtle) {
      setActiveCategory(null);
      setLedgerOpen(false);
      setSelectedEntity(null);
      setSelectedTurtleId(pick.turtle.id);
      return;
    }

    if (pick.visitor) {
      if (s.isTutorial) tutorialFlagsRef.current.inspectedVisitor = true;
      setActiveCategory(null);
      setLedgerOpen(false);
      setSelectedTurtleId(null);
      setSelectedEntity({ type: 'visitor', id: pick.visitor.id });
      if (s.isTutorial) syncSnapshot();
      return;
    }

    if (pick.monster) {
      setActiveCategory(null);
      setLedgerOpen(false);
      setSelectedEntity({ type: 'monster', id: pick.monster.id });
      return;
    }

    if (pick.building) {
      if (s.isTutorial && BUILDINGS[pick.building.defId]?.category === 'dungeon') {
        tutorialFlagsRef.current.inspectedDungeon = true;
      }
      setActiveCategory(null);
      setLedgerOpen(false);
      setSelectedEntity({ type: 'building', id: pick.building.id });
      if (s.isTutorial) syncSnapshot();
      return;
    }

    if (x >= 0 && y >= 0 && x < GRID_SIZE && y < GRID_SIZE) {
      const tObj = s.tiles[y][x];
      if (!tObj.unlocked) {
        const sector = s.sectors.find((sec) => sec.id === tObj.sectorId);
        if (sector) {
          setActiveCategory(null);
          setLedgerOpen(false);
          setSelectedEntity({ type: 'sector', id: sector.id });
          return;
        }
      }
    }

    setSelectedEntity(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const delta = e.deltaY > 0 ? 0.9 : 1.11;
    cameraRef.current.zoom = Math.max(0.17, Math.min(2.1, cameraRef.current.zoom * delta));
  };

  // Actions
  const startNewGame = () => {
    sound.unlock();
    const fresh = createInitialGameState(difficultyChoice);
    fresh.mode = 'PLAYING';
    stateRef.current = fresh;
    cameraRef.current = createCenteredCamera(fresh);
    setSelectedEntity(null);
    setSelectedBuildId(null);
    setSelectedMonsterKind(null);
    setTool('inspect');
    setActiveCategory(null);
    setLedgerOpen(false);
    setDebtDismissedStage(0);
    setDebtDontShowAgain(false);
    setTutorialOpen(true);
    saveGame(fresh);
    setHasSave(true);
    syncSnapshot();
  };

  const startTutorial = (id: TutorialScenarioId) => {
    sound.unlock();
    const { state: tutState, flags } = createTutorialGameState(id);
    stateRef.current = tutState;
    tutorialFlagsRef.current = flags;
    cameraRef.current = createCenteredCamera(tutState);
    setSelectedEntity(null);
    setSelectedBuildId(null);
    setSelectedMonsterKind(null);
    setTool('inspect');
    setActiveCategory(null);
    setLedgerOpen(false);
    setRatingModalOpen(false);
    setSaveModalOpen(false);
    setDebtDismissedStage(0);
    setDebtDontShowAgain(false);
    setTutorialOpen(false);
    syncSnapshot();
  };

  const continueGame = () => {
    sound.unlock();
    const loaded = loadSavedGame();
    if (loaded) {
      loaded.mode = 'PLAYING';
      stateRef.current = loaded;
      cameraRef.current = createCenteredCamera(loaded);
      setDifficultyChoice(loaded.difficulty);
      setSelectedEntity(null);
      setActiveCategory(null);
      setLedgerOpen(false);
      setDebtDismissedStage(0);
      setDebtDontShowAgain(false);
      setTutorialOpen(false);
      syncSnapshot();
    } else {
      startNewGame();
    }
  };

  const handleLoadStateFromModal = (loaded: GameState) => {
    sound.unlock();
    loaded.mode = 'PLAYING';
    stateRef.current = loaded;
    cameraRef.current = createCenteredCamera(loaded);
    setDifficultyChoice(loaded.difficulty);
    setSelectedEntity(null);
    setActiveCategory(null);
    setLedgerOpen(false);
    setSaveModalOpen(false);
    setDebtDismissedStage(0);
    setDebtDontShowAgain(false);
    setTutorialOpen(false);
    setHasSave(true);
    syncSnapshot();
    showToast('Parque carregado!');
  };

  const handleTogglePause = () => {
    sound.unlock();
    stateRef.current.paused = !stateRef.current.paused;
    syncSnapshot();
  };

  const handleSetSpeed = (spd: 1 | 2 | 3) => {
    sound.unlock();
    stateRef.current.paused = false;
    stateRef.current.speed = spd;
    syncSnapshot();
  };

  const handleToggleSound = () => {
    sound.toggleGlobalMute();
  };

  const handleToggleAudioPanel = () => {
    sound.unlock();
    setAudioOpen((o) => !o);
  };

  const handleToggleLedger = (tab?: LedgerTab) => {
    if (tab) {
      if (ledgerOpen && ledgerTab === tab) {
        setLedgerOpen(false);
      } else {
        setLedgerTab(tab);
        setLedgerOpen(true);
        if (stateRef.current.isTutorial && tab === 'fallen') {
          tutorialFlagsRef.current.openedFallenTab = true;
          syncSnapshot();
        }
        setActiveCategory(null);
        setSelectedEntity(null);
      }
    } else {
      setLedgerOpen((o) => {
        const next = !o;
        if (next) {
          setActiveCategory(null);
          setSelectedEntity(null);
        }
        return next;
      });
    }
  };

  const handleRenamePark = (name: string) => {
    if (renamePark(stateRef.current, name)) {
      showToast('Nome do parque atualizado.');
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleSetBuildingFee = (buildingId: string, fee: number) => {
    const b = stateRef.current.buildings.find((x) => x.id === buildingId);
    if (b) {
      b.fee = fee;
      if (stateRef.current.isTutorial) {
        if (b.defId === 'portao_real' && fee > 0) {
          tutorialFlagsRef.current.adjustedGateFee = true;
        } else if (b.defId !== 'portao_real') {
          tutorialFlagsRef.current.adjustedServiceFee = true;
        }
      }
      syncSnapshot();
    }
  };

  const handleToggleBuildingOpen = (buildingId: string) => {
    const b = stateRef.current.buildings.find((x) => x.id === buildingId);
    if (b) {
      b.isOpen = !b.isOpen;
      if (b.isOpen) {
        b.closedByEvent = false;
        b.closedReason = undefined;
      } else {
        b.closedReason = 'Fechada manualmente pelo jogador (sem custo de manutenção).';
      }
      recalculateClanPrestige(stateRef.current);
      syncSnapshot();
    }
  };

  const handleDemolish = (x: number, y: number) => {
    if (demolishAt(stateRef.current, x, y)) {
      setSelectedEntity(null);
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleResurrect = (visitorId: string, templeId: string) => {
    const res = resurrectVisitor(stateRef.current, visitorId, templeId);
    showToast(res.message);
    syncSnapshot();
    saveGame(stateRef.current);
  };

  const handleExpandSector = (sectorId: string) => {
    const res = expandSector(stateRef.current, sectorId);
    if (res.ok) {
      if (stateRef.current.isTutorial) {
        tutorialFlagsRef.current.expandedSector = true;
      }
      showToast('Fronteira expandida!');
      setSelectedEntity(null);
      syncSnapshot();
      saveGame(stateRef.current);
    } else if (res.reason) {
      showToast(res.reason);
    }
  };

  const handleToggleAutoResurrect = () => {
    stateRef.current.autoResurrect = !stateRef.current.autoResurrect;
    syncSnapshot();
    saveGame(stateRef.current);
  };

  const handleRenameVisitor = (visitorId: string, name: string) => {
    if (renameVisitor(stateRef.current, visitorId, name)) {
      showToast('Aventureiro renomeado.');
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleRenameBuilding = (buildingId: string, name: string) => {
    if (renameBuilding(stateRef.current, buildingId, name)) {
      showToast('Construção renomeada.');
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleToggleFavorite = (visitorId: string) => {
    const isFav = toggleVisitorFavorite(stateRef.current, visitorId);
    showToast(isFav ? 'Adicionado aos favoritos!' : 'Removido dos favoritos.');
    syncSnapshot();
    saveGame(stateRef.current);
  };

  const handleSetWoodWage = (buildingId: string, wage: number) => {
    if (setWoodWage(stateRef.current, buildingId, wage)) {
      syncSnapshot();
    }
  };

  const handleRenameMonster = (monsterId: string, name: string) => {
    if (renameMonster(stateRef.current, monsterId, name)) {
      showToast('Monstro renomeado.');
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleCastLightning = (monsterId: string) => {
    const res = castLightningOnMonster(stateRef.current, monsterId);
    if (!res.ok) {
      showToast(res.message || 'Não foi possível conjurar o Raio.');
      return;
    }
    if (stateRef.current.isTutorial) {
      tutorialFlagsRef.current.castedLightning = true;
    }
    setLightningToast(res);
    if (lightningTimerRef.current) window.clearTimeout(lightningTimerRef.current);
    lightningTimerRef.current = window.setTimeout(() => setLightningToast(null), 4400);
    if (res.killed) {
      setSelectedEntity(null);
    }
    syncSnapshot();
    saveGame(stateRef.current);
  };

  const handleUpgradeLightning = () => {
    const res = upgradeLightning(stateRef.current);
    showToast(res.message);
    if (res.ok) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleUpgradeMonsterLevel = (monsterId: string) => {
    const res = upgradeMonsterLevel(stateRef.current, monsterId);
    showToast(res.message);
    syncSnapshot();
    if (res.ok) saveGame(stateRef.current);
  };

  const handleUpgradeMonsterPack = (monsterId: string) => {
    const res = upgradeMonsterPack(stateRef.current, monsterId);
    showToast(res.message);
    syncSnapshot();
    if (res.ok) saveGame(stateRef.current);
  };

  const handleUpgradeMonsterGear = (monsterId: string, slot: 'weapon' | 'armor') => {
    const res = upgradeMonsterGear(stateRef.current, monsterId, slot);
    showToast(res.message);
    syncSnapshot();
    if (res.ok) saveGame(stateRef.current);
  };

  const handleTriggerEvent = () => {
    if (triggerMonsterEvent(stateRef.current)) {
      showToast('Evento de monstros iniciado! Heróis compatíveis estão reagindo.');
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleToggleEventQueuePause = () => {
    const paused = toggleEventQueuePause(stateRef.current);
    showToast(paused ? 'Fila de ameaças pausada.' : 'Fila de ameaças retomada.');
    syncSnapshot();
    saveGame(stateRef.current);
  };

  const handleMoveEventQueueItem = (index: number, delta: -1 | 1) => {
    if (moveEventQueueItem(stateRef.current, index, delta)) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleRemoveEventQueueItem = (index: number) => {
    if (removeEventQueueItem(stateRef.current, index)) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleAddEventQueueItem = (kind: MonsterKind) => {
    if (addEventQueueItem(stateRef.current, kind)) {
      showToast('Monstro adicionado à fila de ameaças.');
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleUpdateParkRules = (patch: Partial<ParkRules>) => {
    updateParkRules(stateRef.current, patch);
    syncSnapshot();
    saveGame(stateRef.current);
  };

  const handleSetVisitorCloakColor = (visitorId: string, color: string) => {
    if (setVisitorCloakColor(stateRef.current, visitorId, color)) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleSetVisitorTitle = (visitorId: string, title: string) => {
    if (setVisitorTitle(stateRef.current, visitorId, title)) {
      showToast('Título atualizado.');
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleSetBuildingBannerColor = (buildingId: string, color?: string) => {
    if (setBuildingBannerColor(stateRef.current, buildingId, color)) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleSetGateTheme = (buildingId: string, theme: GateThemeId) => {
    if (setGateTheme(stateRef.current, buildingId, theme)) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleSetGateStyle = (buildingId: string, style: GateArchStyle) => {
    if (setGateStyle(stateRef.current, buildingId, style)) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleMergeBuilding = (buildingId: string, neighborId?: string) => {
    const res = mergeBuildings(stateRef.current, buildingId, neighborId);
    showToast(res.message);
    if (res.ok) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleUpgradeWildlife = (buildingId: string) => {
    const res = upgradeWildlifeBuilding(stateRef.current, buildingId);
    showToast(res.message);
    if (res.ok) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleSetMonsterTint = (monsterId: string, color?: string) => {
    if (setMonsterTint(stateRef.current, monsterId, color)) {
      syncSnapshot();
      saveGame(stateRef.current);
    }
  };

  const handleUpgradeDungeon = (
    buildingId: string,
    kind: 'floor' | 'boss' | 'treasure' | 'trap'
  ) => {
    const res = upgradeDungeon(stateRef.current, buildingId, kind);
    showToast(res.message);
    syncSnapshot();
    if (res.ok) saveGame(stateRef.current);
  };

  const cursorClass =
    tool === 'build'
      ? 'cursor-crosshair'
      : tool === 'path' || tool === 'water' || tool === 'sand' || tool === 'floor'
      ? 'cursor-cell'
      : tool === 'demolish'
      ? 'cursor-not-allowed'
      : tool === 'move'
      ? heldEntity
        ? 'cursor-grabbing'
        : 'cursor-grab'
      : 'cursor-grab active:cursor-grabbing';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#18140f]">
      {/* Live Isometric Fantasy Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={(e) => {
          hoverTileRef.current = null;
          hoverBuildingIdRef.current = null;
          hoverTurtleIdRef.current = null;
          handlePointerCancel(e);
        }}
        onWheel={handleWheel}
        onContextMenu={(e) => {
          e.preventDefault();
          if (heldEntityRef.current) {
            setHeldEntity(null);
            showToast('Movimento cancelado.');
          }
        }}
        className={`block w-full h-full touch-none pixelated ${cursorClass}`}
      />

      {/* Playing HUD */}
      {snapshot.mode === 'PLAYING' && (
        <>
          <div className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex flex-col">
            <TopBar
              snapshot={snapshot}
              soundOn={!audioState.muted}
              audioOpen={audioOpen}
              musicPlaying={audioState.musicPlaying && !audioState.musicMuted && audioState.musicVolume > 0}
              currentTrackTitle={
                MUSIC_TRACKS.find((t) => t.id === audioState.currentTrackId)?.title || 'Trilha'
              }
              ledgerOpen={ledgerOpen}
              onToggleSound={handleToggleSound}
              onToggleAudioPanel={handleToggleAudioPanel}
              onTogglePause={handleTogglePause}
              onSetSpeed={handleSetSpeed}
              onToggleLedger={handleToggleLedger}
              onToggleClanOverlay={() => {
                const active = toggleClanOverlay(stateRef.current);
                showToast(active ? 'Visão dos Clãs ativada no mapa.' : 'Visão dos Clãs ocultada.');
                syncSnapshot();
              }}
              onRenamePark={handleRenamePark}
              onOpenSaveModal={() => setSaveModalOpen(true)}
              onOpenRatingModal={() => {
                if (stateRef.current.isTutorial) {
                  tutorialFlagsRef.current.openedRatingModal = true;
                  syncSnapshot();
                }
                setRatingModalOpen(true);
              }}
              onToggleParkClosed={() => {
                if (stateRef.current.parkClosed) {
                  reopenPark(stateRef.current);
                  showToast('Parque reaberto! Os dias voltaram a contar.');
                } else {
                  closeAndEmptyPark(stateRef.current);
                  showToast('Parque fechado para reforma — sem gastos, sem manutenção e dias pausados.');
                }
                syncSnapshot();
                saveGame(stateRef.current);
              }}
              onOpenMenu={() => {
                setAudioOpen(false);
                setSaveModalOpen(false);
                setRatingModalOpen(false);
                if (!stateRef.current.isTutorial) {
                  saveGame(stateRef.current);
                  setHasSave(true);
                } else {
                  setHasSave(hasSavedGame());
                }
                stateRef.current.mode = 'TITLE';
                syncSnapshot();
              }}
            />

            {/* Actionable Alerts Bar + Guided Tutorial trigger (always directly beneath TopBar) */}
            {(() => {
              const s = stateRef.current;
              const wildCount = s.animals.filter((a) => !a.isAquatic).length;
              const hasCriadouro = s.buildings.some((b) => b.defId === 'criadouro_caca' && b.isOpen);
              const closedBuildings = s.buildings.filter(
                (b) => !b.isOpen && b.defId !== 'portao_real'
              );
              const eventMonsters = s.monsters.filter((m) => m.isEvent || m.isCalamity);
              return (
                <div className="pointer-events-none px-2 sm:px-2.5 pt-1.5 sm:pt-2 flex flex-col items-start gap-1.5 sm:gap-2">
                  <div
                    className={`pointer-events-none flex flex-wrap items-center gap-1 sm:gap-1.5 ${
                      ledgerOpen ? 'max-w-[calc(100%-54px)] md:max-w-[calc(100%-464px)]' : 'max-w-[calc(100%-54px)] sm:max-w-[calc(100%-64px)]'
                    }`}
                  >
                    {snapshot.parkClosed && (
                      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-sky-950/95 border border-sky-400 text-sky-100 shadow-lg">
                        <DoorOpen className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        <span>
                          Reforma ativa: sem manutenção, gastos ou dias ·{' '}
                          {snapshot.evacuatingCount > 0
                            ? `${snapshot.evacuatingCount} saindo`
                            : `Parque vazio (${snapshot.closedRosterCount} fora)`}
                        </span>
                        {snapshot.evacuatingCount > 0 && (
                          <button
                            onClick={() => {
                              evacuateParkImmediately(stateRef.current);
                              syncSnapshot();
                              saveGame(stateRef.current);
                              showToast('Todos os aventureiros saíram com segurança!');
                            }}
                            className="px-2 py-0.5 text-[10.5px] font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400/70 text-amber-100 cursor-pointer"
                          >
                            Retirar agora
                          </button>
                        )}
                        <button
                          onClick={() => {
                            reopenPark(stateRef.current);
                            syncSnapshot();
                            saveGame(stateRef.current);
                            showToast('Parque reaberto! Os dias voltaram a contar.');
                          }}
                          className="px-2 py-0.5 text-[10.5px] font-bold bg-emerald-700 hover:bg-emerald-600 border border-emerald-300 text-white cursor-pointer"
                        >
                          Reabrir Parque
                        </button>
                      </div>
                    )}

                    {!stateRef.current.tutorialDismissed && !stateRef.current.isTutorial && (
                      <button
                        onClick={() => setTutorialOpen((o) => !o)}
                        className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold bg-[#2c2115]/95 border border-[#c8a056] text-[#f5dfaf] hover:bg-[#3f2f1e] shadow-md cursor-pointer"
                        title="Abrir guia rápido do parque"
                      >
                        <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
                        Guia do Parque
                      </button>
                    )}

                    {snapshot.deadCount > 0 && (
                      <button
                        onClick={() => handleToggleLedger('fallen')}
                        className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold bg-rose-950/95 border border-rose-400 text-rose-100 hover:bg-rose-900 shadow-md cursor-pointer"
                      >
                        <Skull className="w-3.5 h-3.5" />
                        {snapshot.deadCount} caído{snapshot.deadCount > 1 ? 's' : ''} — Ressuscitar
                      </button>
                    )}

                    {snapshot.resources.gold < 0 && (() => {
                      const stage = snapshot.debtAlertStage || 1;
                      const remaining = Math.max(0, snapshot.resources.gold - BANKRUPTCY_DEBT_THRESHOLD);
                      const label =
                        stage >= 3
                          ? `RISCO CRÍTICO ${formatGold(snapshot.resources.gold)} (falência em ${formatGold(remaining)})`
                          : stage === 2
                          ? `Dívida grave ${formatGold(snapshot.resources.gold)} (falência em ${formatGold(remaining)})`
                          : `Dívida ${formatGold(snapshot.resources.gold)} (falência em ${formatGold(BANKRUPTCY_DEBT_THRESHOLD)})`;
                      return (
                        <button
                          onClick={() => setDebtDismissedStage(-1)}
                          title="Clique para ver dicas de recuperação ou abra Gerenciar"
                          className={`pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold border shadow-md cursor-pointer ${
                            stage >= 3
                              ? 'bg-rose-950/95 border-rose-300 text-rose-100 hover:bg-rose-900 animate-pulse'
                              : stage === 2
                              ? 'bg-red-950/95 border-red-400 text-red-100 hover:bg-red-900'
                              : 'bg-amber-950/95 border-amber-400 text-amber-100 hover:bg-amber-900'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {label}
                        </button>
                      );
                    })()}

                    {wildCount < 3 && !hasCriadouro && (
                      <button
                        onClick={() => {
                          setSelectedEntity(null);
                          setLedgerOpen(false);
                          setActiveCategory('resource');
                        }}
                        className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold bg-amber-950/95 border border-amber-400 text-amber-100 hover:bg-amber-900 shadow-md cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Caça escassa — Construir Criadouro
                      </button>
                    )}

                    {closedBuildings.length > 0 && (
                      <button
                        onClick={() => {
                          const target = closedBuildings[0];
                          focusPos(target.x + 1, target.y + 1);
                          setActiveCategory(null);
                          setLedgerOpen(false);
                          setSelectedEntity({ type: 'building', id: target.id });
                        }}
                        className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold bg-[#382718]/95 border border-amber-500/80 text-amber-200 hover:bg-[#4c3420] shadow-md cursor-pointer"
                      >
                        {closedBuildings.length} fechada{closedBuildings.length > 1 ? 's' : ''} — Ver
                      </button>
                    )}

                    {eventMonsters.length > 0 && (
                      <button
                        onClick={() => {
                          const m = eventMonsters[0];
                          focusPos(m.x, m.y);
                          setActiveCategory(null);
                          setLedgerOpen(false);
                          setSelectedEntity({ type: 'monster', id: m.id });
                        }}
                        className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold bg-purple-950/95 border border-fuchsia-400 text-fuchsia-100 hover:bg-purple-900 shadow-md cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        Invasor ({eventMonsters.length}) — Usar Raio
                      </button>
                    )}
                  </div>

                  {/* Collapsible In-Park Guided Tutorial stacked below alerts */}
                  {tutorialOpen && !stateRef.current.tutorialDismissed && !selectedEntity && !ledgerOpen && (
                    <div className="pointer-events-auto w-[280px] max-w-[calc(100vw-24px)] max-h-[55dvh] overflow-y-auto wood-panel p-2.5 text-[11px] text-[#f3e3c3] shadow-xl">
                      <div className="flex items-center justify-between border-b border-[#6e5232] pb-1.5 mb-2">
                        <div className="flex items-center gap-1.5 font-bold text-amber-200 text-xs">
                          <HelpCircle className="w-3.5 h-3.5" /> Guia de Sobrevivência
                        </div>
                        <button
                          onClick={() => setTutorialOpen(false)}
                          className="text-[#c9b083] hover:text-amber-200 cursor-pointer"
                          title="Fechar guia"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <ul className="space-y-1.5 text-[10px] leading-snug text-[#e2cfa8]">
                        <li>
                          <span className="text-amber-300 font-bold">1. Taxa de Entrada:</span> Clique no{' '}
                          <b>Portão Real</b> (ponta do mapa) para ajustar o valor cobrado na entrada.
                        </li>
                        <li>
                          <span className="text-amber-300 font-bold">2. Fome e Caça:</span> Heróis precisam
                          comer em tavernas e caçar. Se a caça acabar, construa uma{' '}
                          <b>Casa de Criação</b>.
                        </li>
                        <li>
                          <span className="text-amber-300 font-bold">3. Salários e Manutenção:</span>{' '}
                          Bosques, Minas e Catalisadores pagam heróis para trabalhar. Instalações fechadas{' '}
                          <b>não cobram manutenção</b>.
                        </li>
                        <li>
                          <span className="text-red-300 font-bold">4. Dívida e Falência (-10.000):</span>{' '}
                          O saldo pode ficar negativo! Você recebe alertas e dicas em <b>-5.000</b> e{' '}
                          <b>-8.000</b>. Feche locais ociosos ou ajuste taxas e salários antes do limite!
                        </li>
                        <li>
                          <span className="text-fuchsia-300 font-bold">5. Invasores e Raio:</span> Clique
                          em um monstro e gaste <b>Essência</b> para lançar um <b>Raio Arcano (d20)</b>!
                        </li>
                        <li>
                          <span className="text-rose-300 font-bold">6. Ressurreição:</span> Clique nos
                          alertas de caídos para reviver heróis em um <b>Templo</b>.
                        </li>
                        <li>
                          <span className="text-rose-400 font-bold">7. Game Over:</span> O jogo acaba
                          se a dívida atingir <b>{formatGold(BANKRUPTCY_DEBT_THRESHOLD)}</b> de ouro ou se{' '}
                          <b>todos os aventureiros abandonarem o parque</b>.
                        </li>
                      </ul>
                      <div className="mt-2.5 pt-1.5 border-t border-[#5a4227] flex justify-between gap-2">
                        <button
                          onClick={() => {
                            stateRef.current.tutorialDismissed = true;
                            setTutorialOpen(false);
                            saveGame(stateRef.current);
                            syncSnapshot();
                          }}
                          className="text-[10px] text-[#bfa77e] hover:text-rose-200 underline cursor-pointer"
                        >
                          Não mostrar mais
                        </button>
                        <button
                          onClick={() => setTutorialOpen(false)}
                          className="px-2 py-0.5 text-[10px] font-bold bg-[#6e522d] hover:bg-[#8a6739] border border-[#c8a056] text-[#fff1d0] cursor-pointer"
                        >
                          Entendi
                        </button>
                      </div>
                    </div>
                  )}
                  {stateRef.current.isTutorial && stateRef.current.tutorialId && (() => {
                    const tid = stateRef.current.tutorialId!;
                    const tDef = getTutorialDef(tid);
                    const steps = evaluateTutorialSteps(tid, stateRef.current, tutorialFlagsRef.current);
                    const allDone = steps.every((st) => st.done);
                    const nextId = getNextTutorialId(tid);
                    if (allDone && !completedTutorials.includes(tid)) {
                      const updated = markTutorialCompleted(tid);
                      window.setTimeout(() => setCompletedTutorials(updated), 0);
                    }
                    return (
                      <TutorialOverlay
                        scenario={tDef}
                        steps={steps}
                        allDone={allDone}
                        hasNext={!!nextId}
                        onNextTutorial={() => nextId && startTutorial(nextId)}
                        onExitToMenu={() => {
                          setAudioOpen(false);
                          setSaveModalOpen(false);
                          setRatingModalOpen(false);
                          setHasSave(hasSavedGame());
                          stateRef.current.mode = 'TITLE';
                          syncSnapshot();
                        }}
                      />
                    );
                  })()}
                </div>
              );
            })()}
          </div>

          <AudioPopover
            open={audioOpen}
            audio={audioState}
            onClose={() => setAudioOpen(false)}
          />

          {/* Camera zoom, rotation & recenter buttons */}
          <div
            className={`pointer-events-auto fixed top-[96px] lg:top-[60px] flex-col gap-1 z-20 transition-all ${
              ledgerOpen || selectedEntity || activeCategory ? 'hidden md:flex' : 'flex'
            } ${ledgerOpen ? 'md:right-[456px] right-2 sm:right-3' : 'right-2 sm:right-3'}`}
          >
            <button
              onClick={() => {
                cameraRef.current.zoom = Math.min(2.1, cameraRef.current.zoom * 1.2);
              }}
              title="Aproximar"
              aria-label="Aproximar câmera"
              className="wood-panel p-2 sm:p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                cameraRef.current.zoom = Math.max(0.17, cameraRef.current.zoom * 0.82);
              }}
              title="Afastar"
              aria-label="Afastar câmera"
              className="wood-panel p-2 sm:p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={() => rotateMap(-1)}
              title="Rotacionar mapa à esquerda (Q)"
              aria-label="Rotacionar mapa à esquerda"
              className="wood-panel p-2 sm:p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={() => rotateMap(1)}
              title="Rotacionar mapa à direita (E)"
              aria-label="Rotacionar mapa à direita"
              className="wood-panel p-2 sm:p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                cameraRef.current = createCenteredCamera(stateRef.current);
              }}
              title="Centralizar parque"
              aria-label="Centralizar parque"
              className="wood-panel p-2 sm:p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <Compass className="w-4 h-4" />
            </button>
          </div>

          <InspectorPanel
            gameState={stateRef.current}
            selected={selectedEntity}
            onClose={() => setSelectedEntity(null)}
            onSelectEntity={setSelectedEntity}
            onSetBuildingFee={handleSetBuildingFee}
            onSetWoodWage={handleSetWoodWage}
            onToggleBuildingOpen={handleToggleBuildingOpen}
            onDemolishBuilding={handleDemolish}
            onResurrect={handleResurrect}
            onExpandSector={handleExpandSector}
            onFocusPos={focusPos}
            onRenameVisitor={handleRenameVisitor}
            onRenameBuilding={handleRenameBuilding}
            onToggleFavorite={handleToggleFavorite}
            onRenameMonster={handleRenameMonster}
            onCastLightning={handleCastLightning}
            onUpgradeLightning={handleUpgradeLightning}
            onUpgradeMonsterLevel={handleUpgradeMonsterLevel}
            onUpgradeMonsterPack={handleUpgradeMonsterPack}
            onUpgradeMonsterGear={handleUpgradeMonsterGear}
            onSetVisitorCloakColor={handleSetVisitorCloakColor}
            onSetVisitorTitle={handleSetVisitorTitle}
            onSetBuildingBannerColor={handleSetBuildingBannerColor}
            onSetGateTheme={handleSetGateTheme}
            onSetGateStyle={handleSetGateStyle}
            onSetMonsterTint={handleSetMonsterTint}
            onUpgradeDungeon={handleUpgradeDungeon}
            onMergeBuilding={handleMergeBuilding}
            onUpgradeWildlife={handleUpgradeWildlife}
            onPickUpEntity={(ent) => {
              const s = stateRef.current;
              if (ent.type === 'building') {
                const b = s.buildings.find((bb) => bb.id === ent.id);
                if (!b || !s.tiles[b.y]?.[b.x]?.unlocked) {
                  showToast('Expanda este setor primeiro para mover este elemento.');
                  return;
                }
                if (b.defId === 'portao_real') {
                  showToast('O Portão Real não pode ser movido.');
                  return;
                }
              } else {
                const v = s.visitors.find((vv) => vv.id === ent.id);
                if (!v || !s.tiles[Math.round(v.y)]?.[Math.round(v.x)]?.unlocked) {
                  showToast('Expanda este setor primeiro para mover este aventureiro.');
                  return;
                }
              }
              setActiveCategory(null);
              setLedgerOpen(false);
              setSelectedBuildId(null);
              setSelectedMonsterKind(null);
              setTool('move');
              setHeldEntity(ent);
              showToast('Mova o mouse e clique onde deseja posicionar (Esc / botão direito cancela).');
            }}
          />

          <LedgerDrawer
            open={ledgerOpen}
            tab={ledgerTab}
            gameState={stateRef.current}
            onChangeTab={setLedgerTab}
            onClose={() => setLedgerOpen(false)}
            onSelectEntity={setSelectedEntity}
            onFocusPos={focusPos}
            onResurrect={handleResurrect}
            onToggleAutoResurrect={handleToggleAutoResurrect}
            onToggleFavorite={handleToggleFavorite}
            onTriggerEvent={handleTriggerEvent}
            onToggleEventQueuePause={handleToggleEventQueuePause}
            onMoveEventQueueItem={handleMoveEventQueueItem}
            onRemoveEventQueueItem={handleRemoveEventQueueItem}
            onAddEventQueueItem={handleAddEventQueueItem}
            onUpdateParkRules={handleUpdateParkRules}
            onCreateClan={(opts: {
              name: string;
              color: string;
              emblem: ClanEmblemId;
              enlistFee: number;
              taxRate: number;
            }) => {
              const created = createClan(stateRef.current, opts);
              showToast(`Clã "${created.name}" fundado! Agora construa sua Sede.`);
              syncSnapshot();
              saveGame(stateRef.current);
            }}
            onUpdateClan={(
              clanId: string,
              patch: Partial<Pick<Clan, 'name' | 'color' | 'emblem' | 'enlistFee' | 'taxRate'>>
            ) => {
              updateClan(stateRef.current, clanId, patch);
              syncSnapshot();
              saveGame(stateRef.current);
            }}
            onDeleteClan={(clanId: string) => {
              deleteClan(stateRef.current, clanId);
              showToast('Clã dissolvido.');
              syncSnapshot();
              saveGame(stateRef.current);
            }}
            onTransferClanTreasury={(clanId: string, amount: number) => {
              const res = transferClanTreasuryToPark(stateRef.current, clanId, amount);
              if (res.ok) {
                showToast(`+${res.transferred}o transferidos ao cofre do parque!`);
                syncSnapshot();
                saveGame(stateRef.current);
              }
            }}
            onToggleClanOverlay={() => {
              const active = toggleClanOverlay(stateRef.current);
              if (stateRef.current.isTutorial && active) {
                tutorialFlagsRef.current.toggledClanOverlay = true;
              }
              showToast(active ? 'Visão dos Clãs ativada no mapa.' : 'Visão dos Clãs ocultada.');
              syncSnapshot();
            }}
            onStartBuildClanBuilding={(defId: string, clanId: string) => {
              setSelectedMonsterKind(null);
              setSelectedBuildId(defId);
              setPendingClanId(clanId);
              setTool('build');
              setLedgerOpen(false);
              showToast('Clique em um espaço livre do parque para erguer a instalação do clã.');
            }}
          />

          <BottomDock
            gameState={stateRef.current}
            tool={tool}
            activeCategory={activeCategory}
            selectedBuildId={selectedBuildId}
            selectedMonsterKind={selectedMonsterKind}
            selectedFloor={selectedFloor}
            selectedPath={selectedPath}
            monsterSpawnConfig={monsterSpawnConfig}
            onSelectTool={(t) => {
              setTool(t);
              if (t !== 'move') {
                setHeldEntity(null);
              }
              if (t !== 'build') {
                setSelectedBuildId(null);
                setSelectedMonsterKind(null);
              }
            }}
            onSelectCategory={(cat) => {
              setActiveCategory(cat);
              if (cat) {
                setSelectedEntity(null);
                setLedgerOpen(false);
              }
            }}
            onSelectBuild={(defId) => {
              setSelectedMonsterKind(null);
              setSelectedBuildId(defId);
              setSelectedEntity(null);
              setLedgerOpen(false);
              setTool('build');
            }}
            onSelectMonster={(kind) => {
              setSelectedBuildId(null);
              setSelectedMonsterKind(kind);
              setSelectedEntity(null);
              setLedgerOpen(false);
              setTool('build');
            }}
            onSelectFloor={(floor) => {
              setSelectedFloor(floor);
              setSelectedBuildId(null);
              setSelectedMonsterKind(null);
              setSelectedEntity(null);
              setLedgerOpen(false);
              setTool('floor');
            }}
            onSelectPath={(pathStyle) => {
              setSelectedPath(pathStyle);
              setSelectedBuildId(null);
              setSelectedMonsterKind(null);
              setSelectedEntity(null);
              setLedgerOpen(false);
              setTool('path');
            }}
            onChangeMonsterSpawnConfig={setMonsterSpawnConfig}
          />

          {tool === 'move' && (
            <div className="pointer-events-none fixed top-[96px] lg:top-24 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-24px)] text-center bg-sky-950/90 border border-sky-400/80 px-3 py-1 text-[11px] font-semibold text-sky-100">
              {heldEntity
                ? 'Segurando item — toque ou clique em um local válido (Esc cancela)'
                : 'Modo Mover: toque ou clique em um aventureiro ou instalação'}
            </div>
          )}

          {/* Dramatic Arcane Lightning d20 Roll Card */}
          {lightningToast && (
            <div className="pointer-events-auto fixed top-[96px] lg:top-24 left-1/2 -translate-x-1/2 z-50 w-[300px] max-w-[calc(100vw-24px)] bg-gradient-to-b from-[#23163b] to-[#130c21] border-2 border-cyan-300 px-4 py-3 text-center shadow-[0_0_28px_rgba(56,189,248,0.45)]">
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-200 mb-1">
                <Zap className="w-4 h-4 text-yellow-300" />
                Raio Arcano Nv.{stateRef.current.lightningLevel || 1}
              </div>
              <div className="text-[11px] text-purple-200 mb-2">
                Alvo: <b>{lightningToast.monsterName}</b> (CD {lightningToast.dc})
              </div>
              <div className="flex items-center justify-center gap-3 mb-2">
                <div
                  className={`w-12 h-12 flex flex-col items-center justify-center border-2 font-mono font-black text-xl ${
                    lightningToast.crit
                      ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                      : lightningToast.hit
                      ? 'bg-cyan-500/20 border-cyan-300 text-cyan-100'
                      : 'bg-rose-950/60 border-rose-400 text-rose-200'
                  }`}
                >
                  <Dices className="w-3 h-3 opacity-80 -mb-0.5" />
                  {lightningToast.roll}
                </div>
                <div className="text-left text-[11px] leading-snug">
                  <div
                    className={`font-bold ${
                      lightningToast.crit
                        ? 'text-amber-300'
                        : lightningToast.hit
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {lightningToast.crit
                      ? 'ACERTO CRÍTICO (×2)!'
                      : lightningToast.hit
                      ? 'ACERTOU!'
                      : 'ERROU!'}
                  </div>
                  {lightningToast.hit && (
                    <>
                      <div className="text-cyan-100">
                        Dados ({lightningToast.diceRolls.length}d6): [{lightningToast.diceRolls.join(', ')}]
                      </div>
                      <div className="text-yellow-200 font-bold">
                        Dano: {lightningToast.damage}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="text-[10px] font-semibold text-purple-100 border-t border-cyan-500/30 pt-1.5">
                {lightningToast.killed
                  ? `${lightningToast.monsterName} foi fulminado pelo raio!`
                  : lightningToast.hit
                  ? `Vida restante: ${lightningToast.remainingHp} (enfraquecido para os heróis!)`
                  : `O raio passou raspando (${lightningToast.roll} < CD ${lightningToast.dc}).`}
              </div>
              <button
                onClick={() => setLightningToast(null)}
                className="mt-2 text-[10px] text-cyan-300/80 hover:text-cyan-100 underline cursor-pointer"
              >
                Fechar
              </button>
            </div>
          )}

          {/* Escalating Debt Warning Modal (stages: <0, -5.000, -8.000 before -10.000 Game Over) */}
          {snapshot.resources.gold < 0 &&
            !snapshot.gameOver &&
            (debtDismissedStage === -1 ||
              (!stateRef.current.debtWarningShown &&
                (snapshot.debtAlertStage || 1) > debtDismissedStage)) && (() => {
              const stage = snapshot.debtAlertStage || 1;
              const debtPct = Math.min(100, Math.round((Math.abs(snapshot.resources.gold) / Math.abs(BANKRUPTCY_DEBT_THRESHOLD)) * 100));
              const remaining = Math.max(0, snapshot.resources.gold - BANKRUPTCY_DEBT_THRESHOLD);
              const tips = getDebtRecoveryTips(stateRef.current);
              const title =
                stage >= 3
                  ? 'RISCO CRÍTICO DE FALÊNCIA!'
                  : stage === 2
                  ? 'Alerta Grave de Dívida!'
                  : 'Alerta de Dívida!';
              const borderClass =
                stage >= 3 ? 'border-rose-400' : stage === 2 ? 'border-red-400' : 'border-amber-400';
              return (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
                  <div className={`w-full max-w-md max-h-[90dvh] overflow-y-auto wood-panel border-2 ${borderClass} p-3.5 sm:p-4 text-[#f5e6c8] shadow-2xl`}>
                    <div className="flex items-center gap-2 text-red-300 font-bold text-sm mb-2">
                      <AlertTriangle className="w-5 h-5" />
                      {title}
                    </div>
                    <p className="text-xs leading-relaxed text-[#ebd7b2] mb-2">
                      O parque está com saldo negativo de{' '}
                      <b className="text-red-300">{formatGold(snapshot.resources.gold)}</b>. Se a dívida
                      chegar a <b className="text-rose-300">{formatGold(BANKRUPTCY_DEBT_THRESHOLD)}</b>, o
                      parque vai à <b>falência (Game Over)</b>.
                    </p>
                    <div className="mb-3">
                      <div className="flex justify-between text-[10px] font-mono-num text-[#e0cca6] mb-1">
                        <span>Uso do limite de dívida: {debtPct}%</span>
                        <span>Margem restante: {formatGold(remaining)}</span>
                      </div>
                      <div className="w-full h-2.5 bg-black/50 border border-red-500/40 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            stage >= 3 ? 'bg-rose-500' : stage === 2 ? 'bg-red-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${debtPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[9px] text-[#baa684] mt-0.5 font-mono-num">
                        <span>0</span>
                        <span>{formatGold(DEBT_WARN_HIGH_THRESHOLD)}</span>
                        <span>{formatGold(DEBT_WARN_CRITICAL_THRESHOLD)}</span>
                        <span>{formatGold(BANKRUPTCY_DEBT_THRESHOLD)}</span>
                      </div>
                    </div>
                    <div className="text-[11px] leading-relaxed text-amber-100 bg-black/35 border border-amber-500/40 p-2.5 mb-3 space-y-1">
                      <div className="font-bold text-amber-300 text-[10px] uppercase tracking-wide">
                        Dicas para evitar a falência
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {tips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                    <label className="flex items-center gap-2 text-[11px] text-[#e3cfa8] mb-3 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={debtDontShowAgain}
                        onChange={(e) => setDebtDontShowAgain(e.target.checked)}
                        className="accent-red-500 cursor-pointer"
                      />
                      Não mostrar novamente
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => {
                          setDebtDismissedStage(stage);
                          if (debtDontShowAgain) {
                            stateRef.current.debtWarningShown = true;
                            saveGame(stateRef.current);
                          }
                          handleToggleLedger('manage');
                        }}
                        className="px-3 py-1.5 text-xs font-bold bg-[#6e522d] hover:bg-[#886638] border border-[#c8a056] text-[#fff1d0] cursor-pointer"
                      >
                        Ver Gestão
                      </button>
                      <button
                        onClick={() => {
                          setDebtDismissedStage(stage);
                          if (debtDontShowAgain) {
                            stateRef.current.debtWarningShown = true;
                            saveGame(stateRef.current);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-bold bg-red-950 hover:bg-red-900 border border-red-400 text-red-100 cursor-pointer"
                      >
                        Entendi
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

          {/* Day 7 Clan Notice Briefing Modal */}
          {snapshot.clanDay7NoticePending && !snapshot.gameOver && !snapshot.isTutorial && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
              <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto wood-panel border-2 border-amber-400 p-4 text-[#f5e6c8] shadow-2xl space-y-3">
                <div className="flex items-center gap-2 text-amber-300 font-display font-bold text-base">
                  <Shield className="w-5 h-5 shrink-0" />
                  Mensageiro do Vale: O Poder dos Clãs
                </div>
                <p className="text-xs leading-relaxed text-[#ebd7b2]">
                  Seu parque já ganhou fama no vale! Agora é um ótimo momento para fundar <b>Clãs</b> — eles ajudam a cidadela a crescer mais rápido e com mais movimento:
                </p>
                <div className="text-[11px] leading-relaxed text-amber-100 bg-black/35 border border-amber-500/40 p-2.5 space-y-1.5">
                  <div>
                    <b className="text-amber-300">• Mais visitantes e movimento:</b> cada Sede de Clã aberta aumenta a atratividade e a capacidade do parque.
                  </div>
                  <div>
                    <b className="text-amber-300">• Disputas por masmorras:</b> membros conquistam e tomam masmorras rivais, hasteando bandeiras e gerando prestígio.
                  </div>
                  <div>
                    <b className="text-amber-300">• Impostos e construções únicas:</b> taxas podem ser repassadas ao seu cofre ou usadas para erguer instalações exclusivas do clã.
                  </div>
                  <div>
                    <b className="text-amber-300">• Visão dos Clãs:</b> acompanhe fronteiras, membros e domínios coloridos direto no mapa.
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <button
                    onClick={() => {
                      stateRef.current.clanDay7NoticeShown = true;
                      saveGame(stateRef.current);
                      startTutorial('clas_dominios');
                    }}
                    className="px-3 py-1.5 text-xs font-bold bg-emerald-950 hover:bg-emerald-900 border border-emerald-400/70 text-emerald-100 cursor-pointer"
                  >
                    Fazer Tutorial
                  </button>
                  <button
                    onClick={() => {
                      stateRef.current.clanDay7NoticeShown = true;
                      saveGame(stateRef.current);
                      syncSnapshot();
                      handleToggleLedger('clans');
                    }}
                    className="px-3 py-1.5 text-xs font-bold bg-[#6e522d] hover:bg-[#886638] border border-[#c8a056] text-[#fff1d0] cursor-pointer"
                  >
                    Abrir Clãs
                  </button>
                  <button
                    onClick={() => {
                      stateRef.current.clanDay7NoticeShown = true;
                      saveGame(stateRef.current);
                      syncSnapshot();
                    }}
                    className="px-3 py-1.5 text-xs font-bold bg-black/40 hover:bg-black/60 border border-amber-500/40 text-[#f5e6c8] cursor-pointer"
                  >
                    Entendi
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Game Over Modal */}
          {snapshot.gameOver && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 sm:p-4">
              <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto wood-panel border-2 border-rose-500 p-4 sm:p-5 text-[#f7ead0] shadow-2xl space-y-3 text-center">
                <div className="flex items-center justify-center gap-2 text-rose-300 font-display text-2xl font-black">
                  <Skull className="w-7 h-7" />
                  {snapshot.gameOverReason === 'bankruptcy' ? 'FALÊNCIA' : 'FIM DE JOGO'}
                </div>
                <p className="text-xs leading-relaxed text-[#ebd7b2]">
                  {snapshot.gameOverReason === 'bankruptcy'
                    ? `A dívida do parque atingiu ${formatGold(BANKRUPTCY_DEBT_THRESHOLD)} de ouro e os credores encerraram as atividades da sua cidadela.`
                    : 'Todos os aventureiros abandonaram o parque. Não sobrou nenhum herói para sustentar sua cidadela.'}
                </p>
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num bg-black/40 border border-rose-500/35 p-2.5">
                  <div>
                    <div className="text-[#bca884] text-[10px]">Dias</div>
                    <div className="font-bold text-amber-200">{snapshot.day}</div>
                  </div>
                  <div>
                    <div className="text-[#bca884] text-[10px]">Pico de heróis</div>
                    <div className="font-bold text-sky-300">{snapshot.peakVisitors}</div>
                  </div>
                  <div>
                    <div className="text-[#bca884] text-[10px]">Ouro final</div>
                    <div className="font-bold text-rose-300">{formatGold(snapshot.resources.gold)}</div>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    onClick={() => {
                      stateRef.current.mode = 'TITLE';
                      syncSnapshot();
                    }}
                    className="px-4 py-2 text-xs font-bold bg-black/50 hover:bg-white/10 border border-amber-500/40 text-[#f5e6c4] cursor-pointer"
                  >
                    Menu Principal
                  </button>
                  <button
                    onClick={startNewGame}
                    className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-600 border border-emerald-400 text-white cursor-pointer"
                  >
                    Criar Novo Parque
                  </button>
                </div>
              </div>
            </div>
          )}

          <SaveSlotsModal
            open={saveModalOpen}
            gameState={stateRef.current}
            onClose={() => setSaveModalOpen(false)}
            onLoadState={handleLoadStateFromModal}
            onNotify={showToast}
          />

          <ParkRatingModal
            open={ratingModalOpen}
            gameState={stateRef.current}
            onClose={() => setRatingModalOpen(false)}
          />

          {selectedTurtleId && (() => {
            const turtle = (stateRef.current.turtles || []).find(
              (tt) => tt.id === selectedTurtleId && tt.status !== 'gone' && tt.status !== 'sinking'
            );
            if (!turtle) return null;
            return (
              <TurtleDialogModal
                turtle={turtle}
                gameState={stateRef.current}
                onClose={() => setSelectedTurtleId(null)}
                onUnlockSea={() => {
                  const res = unlockOuterSea(stateRef.current);
                  if (!res.ok) {
                    if (res.reason && res.reason !== '???') showToast(res.reason);
                  } else showToast('O Mar Exterior foi desbloqueado!');
                  syncSnapshot();
                }}
                onAwaken={(tid) => {
                  const res = awakenGiantTurtle(stateRef.current, tid);
                  if (!res.ok) {
                    if (res.reason && res.reason !== '???') showToast(res.reason);
                  } else showToast('O colosso despertou! Os demais afundam lentamente.');
                  syncSnapshot();
                }}
                onBuildSlot={(tid, slotIdx, defId) => {
                  const res = buildOnTurtleShell(stateRef.current, tid, slotIdx, defId);
                  if (!res.ok) {
                    if (res.reason && res.reason !== '???') showToast(res.reason);
                  } else showToast(`${BUILDINGS[defId]?.shortName || 'Instalação'} erguida no casco!`);
                  syncSnapshot();
                }}
              />
            );
          })()}

          {toast && (
            <div className="pointer-events-none fixed top-[96px] lg:top-24 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-24px)] text-center wood-panel px-4 py-2 text-xs font-medium text-[#f8e6be]">
              {toast}
            </div>
          )}
        </>
      )}

      {/* Title Screen over live sunlit animated valley */}
      {snapshot.mode === 'TITLE' && (
        <TitleScreen
          difficulty={difficultyChoice}
          hasSave={hasSave}
          completedTutorials={completedTutorials}
          onSelectDifficulty={setDifficultyChoice}
          onStartNew={startNewGame}
          onContinue={continueGame}
          onStartTutorial={startTutorial}
        />
      )}
    </div>
  );
}
