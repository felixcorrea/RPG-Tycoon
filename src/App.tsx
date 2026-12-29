import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import { AudioPopover } from './components/AudioPopover';
import { BottomDock, DockCategory } from './components/BottomDock';
import { InspectorPanel } from './components/InspectorPanel';
import { LedgerDrawer, LedgerTab } from './components/LedgerDrawer';
import { TitleScreen } from './components/TitleScreen';
import { TopBar } from './components/TopBar';
import { GRID_SIZE } from './game/catalog';
import {
  addEventQueueItem,
  createInitialGameState,
  DEFAULT_MONSTER_SPAWN_CONFIG,
  demolishAt,
  expandSector,
  getBuildingDisplayName,
  hasSavedGame,
  loadSavedGame,
  makeSnapshot,
  mergeBuildings,
  moveBuilding,
  moveEventQueueItem,
  moveVisitor,
  placeBuilding,
  placeMonster,
  placePath,
  placeSand,
  placeWater,
  removeEventQueueItem,
  removeMonster,
  renameBuilding,
  renameMonster,
  renamePark,
  renameVisitor,
  resurrectVisitor,
  saveGame,
  setBuildingBannerColor,
  setMonsterTint,
  setVisitorCloakColor,
  setVisitorTitle,
  setWoodWage,
  stepSimulation,
  toggleEventQueuePause,
  toggleVisitorFavorite,
  triggerMonsterEvent,
  updateParkRules,
  upgradeDungeon,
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
  Difficulty,
  GameState,
  HeldEntity,
  MonsterKind,
  MonsterSpawnConfig,
  ParkRules,
  SelectedEntity,
  ToolMode,
  UISnapshot,
} from './game/types';

function createCenteredCamera(): Camera {
  const center = gridToIso(23.5, 23.8, 0);
  return { x: center.sx, y: center.sy, zoom: 1.0, rotation: 0 };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState>(createInitialGameState('normal'));
  const cameraRef = useRef<Camera>(createCenteredCamera());
  const keysRef = useRef<Set<string>>(new Set());

  const [snapshot, setSnapshot] = useState<UISnapshot>(() => makeSnapshot(stateRef.current));
  const [difficultyChoice, setDifficultyChoice] = useState<Difficulty>('normal');
  const [hasSave, setHasSave] = useState<boolean>(() => hasSavedGame());
  const [audioState, setAudioState] = useState<AudioState>(() => sound.getState());
  const [audioOpen, setAudioOpen] = useState(false);

  const [tool, setTool] = useState<ToolMode>('inspect');
  const [activeCategory, setActiveCategory] = useState<DockCategory | null>(null);
  const [selectedBuildId, setSelectedBuildId] = useState<string | null>(null);
  const [selectedMonsterKind, setSelectedMonsterKind] = useState<MonsterKind | null>(null);
  const [monsterSpawnConfig, setMonsterSpawnConfig] = useState<MonsterSpawnConfig>(
    DEFAULT_MONSTER_SPAWN_CONFIG
  );
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity>(null);
  const [heldEntity, setHeldEntity] = useState<HeldEntity>(null);

  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('manage');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return sound.subscribe(setAudioState);
  }, []);

  // Refs synced for the canvas loop
  const toolRef = useRef<ToolMode>(tool);
  const selectedBuildIdRef = useRef<string | null>(selectedBuildId);
  const selectedMonsterKindRef = useRef<MonsterKind | null>(selectedMonsterKind);
  const monsterSpawnConfigRef = useRef<MonsterSpawnConfig>(monsterSpawnConfig);
  const selectedEntityRef = useRef<SelectedEntity>(selectedEntity);
  const hoverTileRef = useRef<{ x: number; y: number } | null>(null);
  const hoverVisitorIdRef = useRef<string | null>(null);
  const hoverMonsterIdRef = useRef<string | null>(null);
  const hoverBuildingIdRef = useRef<string | null>(null);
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

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);
  useEffect(() => {
    selectedBuildIdRef.current = selectedBuildId;
  }, [selectedBuildId]);
  useEffect(() => {
    selectedMonsterKindRef.current = selectedMonsterKind;
  }, [selectedMonsterKind]);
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
    setSnapshot(makeSnapshot(stateRef.current));
    const hasBattleThreat = stateRef.current.monsters.some((m) => m.isEvent || m.isCalamity);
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
            selectedMonsterKind: selectedMonsterKindRef.current,
            monsterSpawnConfig: monsterSpawnConfigRef.current,
            selectedEntity: selectedEntityRef.current,
            hoverTile: hoverTileRef.current,
            hoverVisitorId: hoverVisitorIdRef.current,
            hoverMonsterId: hoverMonsterIdRef.current,
            hoverBuildingId: hoverBuildingIdRef.current,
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

  // Pointer interactions on canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    sound.unlock();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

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
      paintingSand: e.button === 0 && toolRef.current === 'sand',
    };

    if (e.button === 0 && toolRef.current === 'path' && stateRef.current.mode === 'PLAYING') {
      const rect = canvas.getBoundingClientRect();
      const tile = screenToGrid(e.clientX, e.clientY, rect, cameraRef.current);
      if (placePath(stateRef.current, tile.x, tile.y)) {
        syncSnapshot();
      }
    } else if (e.button === 0 && toolRef.current === 'water' && stateRef.current.mode === 'PLAYING') {
      const rect = canvas.getBoundingClientRect();
      const tile = screenToGrid(e.clientX, e.clientY, rect, cameraRef.current);
      if (placeWater(stateRef.current, tile.x, tile.y)) {
        syncSnapshot();
      }
    } else if (e.button === 0 && toolRef.current === 'sand' && stateRef.current.mode === 'PLAYING') {
      const rect = canvas.getBoundingClientRect();
      const tile = screenToGrid(e.clientX, e.clientY, rect, cameraRef.current);
      if (placeSand(stateRef.current, tile.x, tile.y)) {
        syncSnapshot();
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const pick = pickEntityAtScreen(e.clientX, e.clientY, rect, cameraRef.current, stateRef.current);
    hoverTileRef.current = pick.tile;
    hoverVisitorIdRef.current = pick.visitor?.id || null;
    hoverMonsterIdRef.current = pick.monster?.id || null;
    hoverBuildingIdRef.current = pick.building?.id || null;

    const drag = dragRef.current;
    if (!drag.active) return;

    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) {
      drag.moved = true;
    }

    if (drag.paintingPath && stateRef.current.mode === 'PLAYING') {
      if (placePath(stateRef.current, pick.tile.x, pick.tile.y)) {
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
      if (placeSand(stateRef.current, pick.tile.x, pick.tile.y)) {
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

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const drag = dragRef.current;
    drag.active = false;
    drag.paintingPath = false;
    drag.paintingWater = false;

    if (drag.moved || e.button !== 0 || stateRef.current.mode !== 'PLAYING') return;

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
        setSelectedEntity({ type: 'monster', id: res.monster.id });
        syncSnapshot();
        saveGame(s);
      } else if (res.reason) {
        showToast(res.reason);
      }
      return;
    }

    if (toolRef.current === 'build' && selectedBuildIdRef.current) {
      const res = placeBuilding(s, selectedBuildIdRef.current, x, y);
      if (res.ok) {
        if (res.merged && res.building) {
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
      if (placePath(s, x, y)) {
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

    if (toolRef.current === 'sand') {
      if (placeSand(s, x, y)) {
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

    // Always let players click and manage ANY element (visitor, monster, building, decoration, special structure, or expansion sector)
    if (pick.visitor) {
      setSelectedEntity({ type: 'visitor', id: pick.visitor.id });
      return;
    }

    if (pick.monster) {
      setSelectedEntity({ type: 'monster', id: pick.monster.id });
      return;
    }

    if (pick.building) {
      setSelectedEntity({ type: 'building', id: pick.building.id });
      return;
    }

    if (x >= 0 && y >= 0 && x < GRID_SIZE && y < GRID_SIZE) {
      const tObj = s.tiles[y][x];
      if (!tObj.unlocked) {
        const sector = s.sectors.find((sec) => sec.id === tObj.sectorId);
        if (sector) {
          setSelectedEntity({ type: 'sector', id: sector.id });
          return;
        }
      }
    }

    setSelectedEntity(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const delta = e.deltaY > 0 ? 0.9 : 1.11;
    cameraRef.current.zoom = Math.max(0.28, Math.min(2.1, cameraRef.current.zoom * delta));
  };

  // Actions
  const startNewGame = () => {
    sound.unlock();
    const fresh = createInitialGameState(difficultyChoice);
    fresh.mode = 'PLAYING';
    stateRef.current = fresh;
    cameraRef.current = createCenteredCamera();
    setSelectedEntity(null);
    setSelectedBuildId(null);
    setSelectedMonsterKind(null);
    setTool('inspect');
    setActiveCategory(null);
    saveGame(fresh);
    setHasSave(true);
    syncSnapshot();
  };

  const continueGame = () => {
    sound.unlock();
    const loaded = loadSavedGame();
    if (loaded) {
      loaded.mode = 'PLAYING';
      stateRef.current = loaded;
      setDifficultyChoice(loaded.difficulty);
      setSelectedEntity(null);
      syncSnapshot();
    } else {
      startNewGame();
    }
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
      }
    } else {
      setLedgerOpen((o) => !o);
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
      syncSnapshot();
    }
  };

  const handleToggleBuildingOpen = (buildingId: string) => {
    const b = stateRef.current.buildings.find((x) => x.id === buildingId);
    if (b) {
      b.isOpen = !b.isOpen;
      if (b.isOpen) b.closedByEvent = false;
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

  const handleRemoveMonster = (monsterId: string) => {
    if (removeMonster(stateRef.current, monsterId)) {
      setSelectedEntity(null);
      showToast('Monstro removido.');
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
      : tool === 'path' || tool === 'water' || tool === 'sand'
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
        onPointerLeave={() => {
          hoverTileRef.current = null;
          hoverBuildingIdRef.current = null;
          dragRef.current.active = false;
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
          <div className="pointer-events-none fixed top-0 left-0 right-0 z-30">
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
              onRenamePark={handleRenamePark}
              onOpenMenu={() => {
                setAudioOpen(false);
                saveGame(stateRef.current);
                setHasSave(true);
                stateRef.current.mode = 'TITLE';
                syncSnapshot();
              }}
            />
          </div>

          <AudioPopover
            open={audioOpen}
            audio={audioState}
            onClose={() => setAudioOpen(false)}
          />

          {/* Camera zoom, rotation & recenter buttons */}
          <div
            className={`pointer-events-auto fixed top-16 flex flex-col gap-1 z-20 transition-all ${
              ledgerOpen ? 'right-[372px] md:right-[456px]' : 'right-3'
            }`}
          >
            <button
              onClick={() => {
                cameraRef.current.zoom = Math.min(2.1, cameraRef.current.zoom * 1.2);
              }}
              title="Aproximar"
              className="wood-panel p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                cameraRef.current.zoom = Math.max(0.28, cameraRef.current.zoom * 0.82);
              }}
              title="Afastar"
              className="wood-panel p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={() => rotateMap(-1)}
              title="Rotacionar mapa à esquerda (Q)"
              className="wood-panel p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={() => rotateMap(1)}
              title="Rotacionar mapa à direita (E)"
              className="wood-panel p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                cameraRef.current = createCenteredCamera();
              }}
              title="Centralizar parque"
              className="wood-panel p-1.5 text-[#e8d8b7] hover:text-amber-200 cursor-pointer"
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
            onRemoveMonster={handleRemoveMonster}
            onUpgradeMonsterLevel={handleUpgradeMonsterLevel}
            onUpgradeMonsterPack={handleUpgradeMonsterPack}
            onUpgradeMonsterGear={handleUpgradeMonsterGear}
            onSetVisitorCloakColor={handleSetVisitorCloakColor}
            onSetVisitorTitle={handleSetVisitorTitle}
            onSetBuildingBannerColor={handleSetBuildingBannerColor}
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
              } else {
                const v = s.visitors.find((vv) => vv.id === ent.id);
                if (!v || !s.tiles[Math.round(v.y)]?.[Math.round(v.x)]?.unlocked) {
                  showToast('Expanda este setor primeiro para mover este aventureiro.');
                  return;
                }
              }
              setActiveCategory(null);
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
          />

          <BottomDock
            gameState={stateRef.current}
            tool={tool}
            activeCategory={activeCategory}
            selectedBuildId={selectedBuildId}
            selectedMonsterKind={selectedMonsterKind}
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
            onSelectCategory={setActiveCategory}
            onSelectBuild={(defId) => {
              setSelectedMonsterKind(null);
              setSelectedBuildId(defId);
              setTool('build');
            }}
            onSelectMonster={(kind) => {
              setSelectedBuildId(null);
              setSelectedMonsterKind(kind);
              setTool('build');
            }}
            onChangeMonsterSpawnConfig={setMonsterSpawnConfig}
          />

          {tool === 'move' && (
            <div className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-30 bg-sky-950/90 border border-sky-400/80 px-3.5 py-1 text-[11px] font-semibold text-sky-100">
              {heldEntity
                ? 'Segurando item — mova o mouse e clique em um local válido (Esc ou botão direito cancela)'
                : 'Modo Mover: clique em um aventureiro ou instalação para segurar'}
            </div>
          )}

          {snapshot.activeEventLabel && (
            <div
              className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 bg-rose-950/90 border-2 border-rose-400 px-3.5 py-1 text-[11px] font-semibold text-[#ffe4dc] ${
                tool === 'move' ? 'top-24' : 'top-14'
              }`}
            >
              ⚔ {snapshot.activeEventLabel}
            </div>
          )}

          {toast && (
            <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-40 wood-panel px-4 py-2 text-xs font-medium text-[#f8e6be]">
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
          onSelectDifficulty={setDifficultyChoice}
          onStartNew={startNewGame}
          onContinue={continueGame}
        />
      )}
    </div>
  );
}
