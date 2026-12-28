export type TrackId =
  | 'cidadela'
  | 'taberna'
  | 'floresta'
  | 'deserto'
  | 'masmorra'
  | 'batalha';

export type PlaybackMode = 'loop' | 'playlist' | 'shuffle' | 'auto';

export interface MusicTrack {
  id: TrackId;
  title: string;
  subtitle: string;
  mood: string;
  bpm: number;
  bars: number;
  color: string;
}

export interface AudioState {
  unlocked: boolean;
  muted: boolean; // global mute
  musicMuted: boolean;
  sfxMuted: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicPlaying: boolean;
  currentTrackId: TrackId;
  playbackMode: PlaybackMode;
  battleContext: boolean;
  progress: number; // 0..1 within current track loop
}

export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: 'cidadela',
    title: 'Alvorada na Cidadela',
    subtitle: 'Alaúde e flauta ao amanhecer',
    mood: 'Pacífico',
    bpm: 94,
    bars: 8,
    color: '#e6c265',
  },
  {
    id: 'taberna',
    title: 'Brinde na Taberna',
    subtitle: 'Dança alegre junto à lareira',
    mood: 'Festejo',
    bpm: 118,
    bars: 8,
    color: '#e3964f',
  },
  {
    id: 'floresta',
    title: 'Sussurros do Bosque',
    subtitle: 'Harpa e ocarina entre as árvores',
    mood: 'Místico',
    bpm: 78,
    bars: 8,
    color: '#7cc47f',
  },
  {
    id: 'deserto',
    title: 'Dunas de Âmbar',
    subtitle: 'Oud e percussão sob o sol árido',
    mood: 'Exótico',
    bpm: 98,
    bars: 8,
    color: '#e8b366',
  },
  {
    id: 'masmorra',
    title: 'Ecos das Catacumbas',
    subtitle: 'Cravo sombrio e graves profundos',
    mood: 'Tenso',
    bpm: 84,
    bars: 8,
    color: '#9c8fd6',
  },
  {
    id: 'batalha',
    title: 'Fúria da Calamidade',
    subtitle: 'Tambores de guerra e metais',
    mood: 'Combate',
    bpm: 134,
    bars: 8,
    color: '#e06b5c',
  },
];

const AUDIO_STORAGE_KEY = 'cidadela_dos_herois_audio_v1';

const NOTE_FREQ: Record<string, number> = {
  C2: 65.41, Cs2: 69.3, D2: 73.42, Eb2: 77.78, E2: 82.41, F2: 87.31, Fs2: 92.5, G2: 98.0, Gs2: 103.83, A2: 110.0, Bb2: 116.54, B2: 123.47,
  C3: 130.81, Cs3: 138.59, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, Fs3: 185.0, G3: 196.0, Gs3: 207.65, A3: 220.0, Bb3: 233.08, B3: 246.94,
  C4: 261.63, Cs4: 277.18, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, Gs4: 415.3, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, Cs5: 554.37, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, Gs5: 830.61, A5: 880.0, Bb5: 932.33, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51,
};

interface ScheduledTrackPattern {
  stepsPerBar: number;
  chords: string[][]; // 1 chord per bar (root + harmony tones)
  melody: Array<string | null>; // length = bars * stepsPerBar
  bass: Array<string | null>; // length = bars * stepsPerBar
  arpStyle: 'up' | 'bounce' | 'sparse' | 'exotic' | 'march';
  leadType: OscillatorType;
  leadGain: number;
  bassType: OscillatorType;
  percussion: 'none' | 'light' | 'tavern' | 'desert' | 'dungeon' | 'war';
}

const TRACK_PATTERNS: Record<TrackId, ScheduledTrackPattern> = {
  // D Major — peaceful medieval park
  cidadela: {
    stepsPerBar: 8,
    chords: [
      ['D3', 'Fs3', 'A3', 'D4'],
      ['A2', 'E3', 'A3', 'Cs4'],
      ['B2', 'Fs3', 'B3', 'D4'],
      ['G2', 'D3', 'G3', 'B3'],
      ['D3', 'Fs3', 'A3', 'D4'],
      ['G2', 'D3', 'B3', 'D4'],
      ['E2', 'B2', 'G3', 'B3'],
      ['A2', 'E3', 'A3', 'Cs4'],
    ],
    melody: [
      'A4', null, 'D5', 'E5', 'Fs5', null, 'E5', 'D5',
      'Cs5', null, 'A4', null, 'B4', 'Cs5', 'D5', null,
      'D5', null, 'Fs5', null, 'E5', 'D5', 'B4', null,
      'B4', 'A4', 'G4', null, 'A4', null, 'B4', null,
      'A4', null, 'D5', 'Fs5', 'A5', null, 'G5', 'Fs5',
      'E5', 'D5', 'B4', null, 'D5', null, 'E5', null,
      'G5', null, 'Fs5', 'E5', 'D5', null, 'B4', null,
      'Cs5', null, 'D5', 'E5', 'A4', null, null, null,
    ],
    bass: [
      'D2', null, null, null, 'A2', null, null, null,
      'A2', null, null, null, 'E2', null, null, null,
      'B2', null, null, null, 'Fs2', null, null, null,
      'G2', null, null, null, 'D2', null, null, null,
      'D2', null, null, null, 'A2', null, null, null,
      'G2', null, null, null, 'D2', null, null, null,
      'E2', null, null, null, 'B2', null, null, null,
      'A2', null, null, null, 'E2', null, 'A2', null,
    ],
    arpStyle: 'up',
    leadType: 'triangle',
    leadGain: 0.085,
    bassType: 'triangle',
    percussion: 'light',
  },

  // G Major — cheerful tavern jig
  taberna: {
    stepsPerBar: 8,
    chords: [
      ['G3', 'B3', 'D4', 'G4'],
      ['C3', 'E3', 'G3', 'C4'],
      ['D3', 'Fs3', 'A3', 'D4'],
      ['G3', 'B3', 'D4', 'B3'],
      ['E3', 'G3', 'B3', 'E4'],
      ['C3', 'E3', 'G3', 'C4'],
      ['D3', 'Fs3', 'A3', 'Fs3'],
      ['G3', 'B3', 'D4', 'G4'],
    ],
    melody: [
      'G4', 'A4', 'B4', 'D5', 'G5', 'Fs5', 'E5', 'D5',
      'E5', 'C5', 'G4', 'C5', 'E5', 'D5', 'C5', 'B4',
      'A4', 'B4', 'C5', 'D5', 'Fs5', 'E5', 'D5', 'C5',
      'B4', 'D5', 'G4', null, 'G4', 'A4', 'B4', null,
      'E5', 'D5', 'B4', 'G4', 'B4', 'E5', 'D5', 'B4',
      'C5', 'D5', 'E5', 'G5', 'E5', 'C5', 'A4', null,
      'D5', 'Cs5', 'D5', 'Fs5', 'A5', 'Fs5', 'D5', 'C5',
      'B4', 'G4', 'A4', 'Fs4', 'G4', null, null, null,
    ],
    bass: [
      'G2', null, 'D3', null, 'G2', null, 'B2', null,
      'C3', null, 'G2', null, 'C3', null, 'E3', null,
      'D3', null, 'A2', null, 'D3', null, 'Fs2', null,
      'G2', null, 'D3', null, 'G2', 'A2', 'B2', null,
      'E2', null, 'B2', null, 'E2', null, 'G2', null,
      'C3', null, 'G2', null, 'C3', null, 'E2', null,
      'D3', null, 'A2', null, 'D3', null, 'A2', null,
      'G2', null, 'D3', null, 'G2', null, null, null,
    ],
    arpStyle: 'bounce',
    leadType: 'triangle',
    leadGain: 0.08,
    bassType: 'triangle',
    percussion: 'tavern',
  },

  // A Minor — misty woodland
  floresta: {
    stepsPerBar: 8,
    chords: [
      ['A2', 'E3', 'A3', 'C4'],
      ['F2', 'C3', 'F3', 'A3'],
      ['C3', 'G3', 'C4', 'E4'],
      ['G2', 'D3', 'G3', 'B3'],
      ['A2', 'E3', 'B3', 'C4'],
      ['D3', 'A3', 'D4', 'F4'],
      ['F2', 'C3', 'A3', 'C4'],
      ['E2', 'B2', 'Gs3', 'B3'],
    ],
    melody: [
      'E5', null, null, 'D5', 'C5', null, 'B4', null,
      'A4', null, 'C5', null, 'F5', null, 'E5', null,
      'G5', null, null, 'E5', 'C5', null, 'D5', null,
      'B4', null, null, null, 'G4', null, 'B4', null,
      'C5', null, 'E5', null, 'A5', null, 'G5', 'E5',
      'F5', null, 'D5', null, 'A4', null, 'D5', null,
      'C5', null, 'A4', 'C5', 'F5', null, 'E5', null,
      'E5', null, null, 'B4', 'Gs4', null, null, null,
    ],
    bass: [
      'A2', null, null, null, null, null, 'E2', null,
      'F2', null, null, null, null, null, 'C2', null,
      'C3', null, null, null, null, null, 'G2', null,
      'G2', null, null, null, null, null, 'D2', null,
      'A2', null, null, null, null, null, 'E2', null,
      'D2', null, null, null, null, null, 'A2', null,
      'F2', null, null, null, null, null, 'C2', null,
      'E2', null, null, null, 'B2', null, null, null,
    ],
    arpStyle: 'sparse',
    leadType: 'sine',
    leadGain: 0.1,
    bassType: 'sine',
    percussion: 'none',
  },

  // D Hijaz (Phrygian Dominant) — desert & pyramids
  deserto: {
    stepsPerBar: 8,
    chords: [
      ['D3', 'A3', 'D4', 'Fs4'],
      ['Eb3', 'Bb3', 'Eb4', 'G4'],
      ['D3', 'A3', 'D4', 'Fs4'],
      ['C3', 'G3', 'C4', 'Eb4'],
      ['D3', 'A3', 'D4', 'Fs4'],
      ['G3', 'Bb3', 'D4', 'G4'],
      ['Eb3', 'Bb3', 'Eb4', 'G4'],
      ['D3', 'A3', 'D4', 'Fs4'],
    ],
    melody: [
      'D5', null, 'Eb5', 'Fs5', 'G5', 'Fs5', 'Eb5', 'D5',
      'Eb5', null, 'G5', 'F5', 'Eb5', null, 'D5', null,
      'A4', 'D5', 'Eb5', 'Fs5', 'A5', null, 'G5', 'Fs5',
      'G5', 'F5', 'Eb5', 'D5', 'C5', null, 'Eb5', null,
      'D5', null, 'Fs5', 'G5', 'A5', 'Bb5', 'A5', 'G5',
      'Bb4', null, 'D5', 'G5', 'Fs5', 'Eb5', 'D5', null,
      'Eb5', 'D5', 'C5', 'Bb4', 'C5', 'Eb5', 'Fs5', 'Eb5',
      'D5', null, 'A4', null, 'D5', null, null, null,
    ],
    bass: [
      'D2', null, 'A2', 'D2', 'D2', null, 'A2', null,
      'Eb2', null, 'Bb2', 'Eb2', 'Eb2', null, 'Bb2', null,
      'D2', null, 'A2', 'D2', 'D2', null, 'A2', null,
      'C2', null, 'G2', 'C2', 'C2', null, 'G2', null,
      'D2', null, 'A2', 'D2', 'D2', null, 'A2', null,
      'G2', null, 'D3', 'G2', 'G2', null, 'D2', null,
      'Eb2', null, 'Bb2', 'Eb2', 'Eb2', null, 'Bb2', null,
      'D2', null, 'A2', null, 'D2', null, null, null,
    ],
    arpStyle: 'exotic',
    leadType: 'sawtooth',
    leadGain: 0.042,
    bassType: 'triangle',
    percussion: 'desert',
  },

  // C Minor — eerie dungeon depths
  masmorra: {
    stepsPerBar: 8,
    chords: [
      ['C3', 'Eb3', 'G3', 'C4'],
      ['Gs2', 'C3', 'Eb3', 'Gs3'],
      ['F2', 'C3', 'F3', 'Gs3'],
      ['G2', 'B2', 'D3', 'G3'],
      ['C3', 'Eb3', 'G3', 'C4'],
      ['Bb2', 'D3', 'F3', 'Bb3'],
      ['Gs2', 'C3', 'Eb3', 'Gs3'],
      ['G2', 'B2', 'D3', 'F3'],
    ],
    melody: [
      'C4', null, 'Eb4', null, 'G4', null, 'Fs4', null,
      'Gs4', null, null, 'G4', 'Eb4', null, 'C4', null,
      'F4', null, 'Gs4', null, 'C5', null, 'B4', null,
      'G4', null, null, 'F4', 'D4', null, null, null,
      'G4', null, 'Eb4', 'G4', 'C5', null, 'Bb4', null,
      'Bb4', null, 'F4', null, 'D4', null, 'F4', null,
      'Gs4', null, 'Eb4', null, 'C4', null, 'Eb4', null,
      'G4', null, 'Fs4', 'G4', 'B3', null, null, null,
    ],
    bass: [
      'C2', null, null, null, 'G2', null, null, null,
      'Gs2', null, null, null, 'Eb2', null, null, null,
      'F2', null, null, null, 'C2', null, null, null,
      'G2', null, null, null, 'D2', null, null, null,
      'C2', null, null, null, 'G2', null, null, null,
      'Bb2', null, null, null, 'F2', null, null, null,
      'Gs2', null, null, null, 'Eb2', null, null, null,
      'G2', null, null, null, 'G2', null, null, null,
    ],
    arpStyle: 'sparse',
    leadType: 'square',
    leadGain: 0.032,
    bassType: 'sawtooth',
    percussion: 'dungeon',
  },

  // E Minor — urgent calamity / battle theme
  batalha: {
    stepsPerBar: 8,
    chords: [
      ['E3', 'G3', 'B3', 'E4'],
      ['C3', 'E3', 'G3', 'C4'],
      ['D3', 'Fs3', 'A3', 'D4'],
      ['B2', 'Eb3', 'Fs3', 'B3'],
      ['E3', 'G3', 'B3', 'E4'],
      ['A2', 'E3', 'A3', 'C4'],
      ['C3', 'G3', 'C4', 'E4'],
      ['B2', 'Eb3', 'Fs3', 'B3'],
    ],
    melody: [
      'E5', 'E5', null, 'G5', 'Fs5', 'E5', 'B4', 'D5',
      'E5', null, 'C5', 'E5', 'G5', null, 'Fs5', 'E5',
      'Fs5', 'Fs5', null, 'A5', 'G5', 'Fs5', 'D5', 'E5',
      'Fs5', null, 'B4', 'Eb5', 'Fs5', 'G5', 'Fs5', 'Eb5',
      'E5', 'B4', 'E5', 'G5', 'B5', 'A5', 'G5', 'Fs5',
      'A5', 'E5', 'C5', 'E5', 'A5', null, 'G5', 'E5',
      'G5', 'E5', 'C5', 'G5', 'A5', 'G5', 'Fs5', 'E5',
      'Fs5', 'Fs5', 'Eb5', 'B4', 'Eb5', 'Fs5', 'B4', null,
    ],
    bass: [
      'E2', 'E2', 'B2', 'E2', 'E2', 'E2', 'B2', 'E2',
      'C2', 'C2', 'G2', 'C2', 'C2', 'C2', 'G2', 'C2',
      'D2', 'D2', 'A2', 'D2', 'D2', 'D2', 'A2', 'D2',
      'B2', 'B2', 'Fs2', 'B2', 'B2', 'B2', 'Fs2', 'B2',
      'E2', 'E2', 'B2', 'E2', 'E2', 'E2', 'B2', 'E2',
      'A2', 'A2', 'E2', 'A2', 'A2', 'A2', 'E2', 'A2',
      'C2', 'C2', 'G2', 'C2', 'C2', 'C2', 'G2', 'C2',
      'B2', 'B2', 'Fs2', 'B2', 'B2', null, 'B2', null,
    ],
    arpStyle: 'march',
    leadType: 'sawtooth',
    leadGain: 0.045,
    bassType: 'sawtooth',
    percussion: 'war',
  },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

type Listener = (state: AudioState) => void;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private currentTrackGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private trackLoopsDone = 0;
  private preBattleTrackId: TrackId | null = null;

  private listeners = new Set<Listener>();

  private state: AudioState = {
    unlocked: false,
    muted: false,
    musicMuted: false,
    sfxMuted: false,
    musicVolume: 0.55,
    sfxVolume: 0.75,
    musicPlaying: true,
    currentTrackId: 'cidadela',
    playbackMode: 'playlist',
    battleContext: false,
    progress: 0,
  };

  constructor() {
    this.loadPreferences();
  }

  public get enabled(): boolean {
    return !this.state.muted && !this.state.sfxMuted;
  }

  public set enabled(val: boolean) {
    this.state.muted = !val;
    this.applyGainSettings();
    this.savePreferences();
    this.emit();
  }

  private loadPreferences() {
    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioState>;
      if (typeof parsed.muted === 'boolean') this.state.muted = parsed.muted;
      if (typeof parsed.musicMuted === 'boolean') this.state.musicMuted = parsed.musicMuted;
      if (typeof parsed.sfxMuted === 'boolean') this.state.sfxMuted = parsed.sfxMuted;
      if (typeof parsed.musicVolume === 'number') this.state.musicVolume = clamp01(parsed.musicVolume);
      if (typeof parsed.sfxVolume === 'number') this.state.sfxVolume = clamp01(parsed.sfxVolume);
      if (typeof parsed.musicPlaying === 'boolean') this.state.musicPlaying = parsed.musicPlaying;
      if (
        parsed.currentTrackId &&
        MUSIC_TRACKS.some((t) => t.id === parsed.currentTrackId)
      ) {
        this.state.currentTrackId = parsed.currentTrackId;
      }
      if (
        parsed.playbackMode === 'loop' ||
        parsed.playbackMode === 'playlist' ||
        parsed.playbackMode === 'shuffle' ||
        parsed.playbackMode === 'auto'
      ) {
        this.state.playbackMode = parsed.playbackMode;
      }
    } catch {
      // Ignore storage errors
    }
  }

  private savePreferences() {
    try {
      const toSave = {
        muted: this.state.muted,
        musicMuted: this.state.musicMuted,
        sfxMuted: this.state.sfxMuted,
        musicVolume: this.state.musicVolume,
        sfxVolume: this.state.sfxVolume,
        musicPlaying: this.state.musicPlaying,
        currentTrackId: this.state.currentTrackId,
        playbackMode: this.state.playbackMode,
      };
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // Ignore storage errors
    }
  }

  public getState(): AudioState {
    return { ...this.state };
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snap = this.getState();
    this.listeners.forEach((fn) => fn(snap));
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 3200;
      this.musicFilter.Q.value = 0.6;

      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();

      this.musicBus.connect(this.musicFilter);
      this.musicFilter.connect(this.masterGain);
      this.sfxBus.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Build reusable soft noise buffer for drums/percussion
      const len = this.ctx.sampleRate * 0.4;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      this.applyGainSettings(true);
    }
    return this.ctx;
  }

  private applyGainSettings(immediate = false) {
    if (!this.ctx || !this.masterGain || !this.musicBus || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const targetMaster = this.state.muted ? 0 : 1;
    const targetMusic = this.state.musicMuted || !this.state.musicPlaying ? 0 : this.state.musicVolume * 0.85;
    const targetSfx = this.state.sfxMuted ? 0 : this.state.sfxVolume;

    if (immediate) {
      this.masterGain.gain.setValueAtTime(targetMaster, now);
      this.musicBus.gain.setValueAtTime(targetMusic, now);
      this.sfxBus.gain.setValueAtTime(targetSfx, now);
    } else {
      this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.04);
      this.musicBus.gain.setTargetAtTime(targetMusic, now, 0.05);
      this.sfxBus.gain.setTargetAtTime(targetSfx, now, 0.03);
    }
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!this.state.unlocked) {
      this.state.unlocked = true;
      this.emit();
    }
    if (this.state.musicPlaying && this.schedulerTimer === null) {
      this.startScheduler();
    }
  }

  private swapTrackGain(): GainNode | null {
    if (!this.ctx || !this.musicBus) return null;
    const now = this.ctx.currentTime;
    if (this.currentTrackGain) {
      const old = this.currentTrackGain;
      try {
        old.gain.cancelScheduledValues(now);
        old.gain.setValueAtTime(old.gain.value, now);
        old.gain.linearRampToValueAtTime(0.0001, now + 0.16);
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        try {
          old.disconnect();
        } catch {
          // ignore
        }
      }, 280);
    }
    const fresh = this.ctx.createGain();
    fresh.gain.setValueAtTime(0.0001, now);
    fresh.gain.linearRampToValueAtTime(1, now + 0.14);
    fresh.connect(this.musicBus);
    this.currentTrackGain = fresh;
    return fresh;
  }

  private startScheduler() {
    if (this.schedulerTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.swapTrackGain();
    this.nextNoteTime = ctx.currentTime + 0.08;
    this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 90);
  }

  private stopScheduler() {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx && this.currentTrackGain) {
      const now = this.ctx.currentTime;
      try {
        this.currentTrackGain.gain.cancelScheduledValues(now);
        this.currentTrackGain.gain.setTargetAtTime(0.0001, now, 0.05);
      } catch {
        // ignore
      }
    }
  }

  private schedulerTick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.state.musicPlaying || this.state.muted || this.state.musicMuted) {
      this.nextNoteTime = this.ctx.currentTime + 0.12;
      return;
    }

    const track = MUSIC_TRACKS.find((t) => t.id === this.state.currentTrackId) || MUSIC_TRACKS[0];
    const pattern = TRACK_PATTERNS[track.id];
    const totalSteps = track.bars * pattern.stepsPerBar;
    const stepDuration = 60 / track.bpm / 2; // eighth-note steps

    if (this.nextNoteTime < this.ctx.currentTime - 0.3) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
    }

    let progressed = false;
    while (this.nextNoteTime < this.ctx.currentTime + 0.28) {
      this.scheduleStep(track, pattern, this.stepIndex, this.nextNoteTime, stepDuration);
      this.nextNoteTime += stepDuration;
      this.stepIndex += 1;
      progressed = true;

      if (this.stepIndex >= totalSteps) {
        this.stepIndex = 0;
        this.trackLoopsDone += 1;
        this.handleTrackLoopComplete();
        break;
      }
    }

    if (progressed) {
      const nextProgress = totalSteps > 0 ? this.stepIndex / totalSteps : 0;
      if (Math.abs(nextProgress - this.state.progress) > 0.015) {
        this.state.progress = nextProgress;
        this.emit();
      }
    }
  }

  private handleTrackLoopComplete() {
    const mode = this.state.playbackMode;
    if (mode === 'loop') return;
    if (mode === 'playlist') {
      if (this.trackLoopsDone >= 2) {
        this.advanceTrack(1, false);
      }
      return;
    }
    if (mode === 'shuffle') {
      if (this.trackLoopsDone >= 2) {
        const others = MUSIC_TRACKS.filter((t) => t.id !== this.state.currentTrackId);
        const pick = others[Math.floor(Math.random() * others.length)];
        this.selectTrack(pick.id, false);
      }
      return;
    }
    if (mode === 'auto') {
      if (this.state.battleContext) {
        if (this.state.currentTrackId !== 'batalha') {
          this.selectTrack('batalha', false);
        }
        return;
      }
      // Rotate calm ambient themes every 2 loops
      if (this.trackLoopsDone >= 2) {
        const peaceful: TrackId[] = ['cidadela', 'taberna', 'floresta', 'deserto', 'masmorra'];
        const idx = peaceful.indexOf(this.state.currentTrackId);
        const nextId = peaceful[(idx + 1) % peaceful.length];
        this.selectTrack(nextId, false);
      }
    }
  }

  private playMusicNote(
    freq: number,
    time: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    attack = 0.018,
    releaseRatio = 0.7
  ) {
    if (!this.ctx || !this.currentTrackGain || !Number.isFinite(freq)) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    const releaseStart = Math.max(time + attack + 0.01, time + duration * (1 - releaseRatio));
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + attack);
    gain.gain.setValueAtTime(volume * 0.78, releaseStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.03);
    osc.connect(gain);
    gain.connect(this.currentTrackGain);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  private playDrum(kind: 'kick' | 'snare' | 'hat' | 'frame', time: number, volume: number) {
    if (!this.ctx || !this.currentTrackGain) return;
    if (kind === 'kick' || kind === 'frame') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const startF = kind === 'kick' ? 135 : 170;
      const endF = kind === 'kick' ? 42 : 76;
      const dur = kind === 'kick' ? 0.16 : 0.12;
      osc.frequency.setValueAtTime(startF, time);
      osc.frequency.exponentialRampToValueAtTime(endF, time + dur);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(volume, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain);
      gain.connect(this.currentTrackGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = kind === 'snare' ? 'bandpass' : 'highpass';
    filter.frequency.value = kind === 'snare' ? 1600 : 5200;
    const gain = this.ctx.createGain();
    const dur = kind === 'snare' ? 0.09 : 0.04;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.currentTrackGain);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private scheduleStep(
    _track: MusicTrack,
    pattern: ScheduledTrackPattern,
    step: number,
    time: number,
    stepDur: number
  ) {
    const barIdx = Math.floor(step / pattern.stepsPerBar);
    const beatInBar = step % pattern.stepsPerBar;
    const chord = pattern.chords[barIdx % pattern.chords.length];

    // 1. Melody voice
    const melNote = pattern.melody[step % pattern.melody.length];
    if (melNote && NOTE_FREQ[melNote]) {
      // Hold melody note slightly longer if next step is rest
      const nextStep = pattern.melody[(step + 1) % pattern.melody.length];
      const dur = nextStep === null ? stepDur * 1.9 : stepDur * 0.92;
      this.playMusicNote(NOTE_FREQ[melNote], time, dur, pattern.leadType, pattern.leadGain, 0.02, 0.55);
    }

    // 2. Bass voice
    const bassNote = pattern.bass[step % pattern.bass.length];
    if (bassNote && NOTE_FREQ[bassNote]) {
      const dur = pattern.percussion === 'war' ? stepDur * 0.85 : stepDur * 2.2;
      const vol = pattern.bassType === 'sawtooth' ? 0.042 : 0.09;
      this.playMusicNote(NOTE_FREQ[bassNote], time, dur, pattern.bassType, vol, 0.015, 0.65);
    }

    // 3. Arpeggiated harmony / lute / harp
    if (chord && chord.length > 0) {
      let arpNote: string | null = null;
      if (pattern.arpStyle === 'up' && beatInBar % 2 === 0) {
        arpNote = chord[(beatInBar / 2) % chord.length];
      } else if (pattern.arpStyle === 'bounce') {
        arpNote = beatInBar % 2 === 1 ? chord[(beatInBar + 1) % chord.length] : chord[0];
      } else if (pattern.arpStyle === 'sparse' && (beatInBar === 0 || beatInBar === 4)) {
        arpNote = chord[(beatInBar === 0 ? 1 : 3) % chord.length];
      } else if (pattern.arpStyle === 'exotic' && (beatInBar === 0 || beatInBar === 3 || beatInBar === 6)) {
        arpNote = chord[beatInBar % chord.length];
      } else if (pattern.arpStyle === 'march' && beatInBar % 2 === 0) {
        arpNote = chord[(beatInBar / 2) % chord.length];
      }
      if (arpNote && NOTE_FREQ[arpNote]) {
        const arpVol = pattern.arpStyle === 'sparse' ? 0.042 : 0.036;
        const arpDur = pattern.arpStyle === 'sparse' ? stepDur * 3.1 : stepDur * 1.4;
        this.playMusicNote(NOTE_FREQ[arpNote], time, arpDur, 'triangle', arpVol, 0.012, 0.72);
      }
      // Subtle sustained warm pad on bar downbeat
      if (beatInBar === 0 && NOTE_FREQ[chord[1]]) {
        this.playMusicNote(NOTE_FREQ[chord[1]], time, stepDur * pattern.stepsPerBar * 0.95, 'sine', 0.028, 0.14, 0.4);
      }
    }

    // 4. Percussion groove
    if (pattern.percussion === 'light') {
      if (beatInBar === 0) this.playDrum('frame', time, 0.045);
      if (beatInBar === 4) this.playDrum('hat', time, 0.022);
    } else if (pattern.percussion === 'tavern') {
      if (beatInBar === 0 || beatInBar === 4) this.playDrum('frame', time, 0.085);
      if (beatInBar === 2 || beatInBar === 6) this.playDrum('snare', time, 0.038);
      if (beatInBar === 7) this.playDrum('frame', time, 0.045);
    } else if (pattern.percussion === 'desert') {
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6) this.playDrum('frame', time, 0.08);
      if (beatInBar === 2 || beatInBar === 5) this.playDrum('snare', time, 0.032);
    } else if (pattern.percussion === 'dungeon') {
      if (beatInBar === 0) this.playDrum('kick', time, 0.08);
      if (beatInBar === 5) this.playDrum('frame', time, 0.045);
    } else if (pattern.percussion === 'war') {
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 4 || beatInBar === 6) {
        this.playDrum('kick', time, 0.11);
      }
      if (beatInBar === 2 || beatInBar === 6) this.playDrum('snare', time, 0.055);
      if (beatInBar % 2 === 1) this.playDrum('hat', time, 0.024);
    }
  }

  // === Public Music Controls ===

  public selectTrack(id: TrackId, userInitiated = true) {
    if (!MUSIC_TRACKS.some((t) => t.id === id)) return;
    if (userInitiated) {
      this.unlock();
      this.state.musicPlaying = true;
      this.state.musicMuted = false;
      this.state.muted = false;
      this.preBattleTrackId = null;
    }
    this.state.currentTrackId = id;
    this.state.progress = 0;
    this.stepIndex = 0;
    this.trackLoopsDone = 0;

    if (this.ctx) {
      this.swapTrackGain();
      this.nextNoteTime = this.ctx.currentTime + 0.08;
    }
    this.applyGainSettings();
    if (this.state.musicPlaying && this.state.unlocked && this.schedulerTimer === null) {
      this.startScheduler();
    }
    this.savePreferences();
    this.emit();
  }

  public advanceTrack(delta: 1 | -1, userInitiated = true) {
    const idx = MUSIC_TRACKS.findIndex((t) => t.id === this.state.currentTrackId);
    const nextIdx = (idx + delta + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    this.selectTrack(MUSIC_TRACKS[nextIdx].id, userInitiated);
  }

  public toggleMusicPlaying() {
    this.unlock();
    this.state.musicPlaying = !this.state.musicPlaying;
    if (this.state.musicPlaying) {
      if (this.state.musicMuted) this.state.musicMuted = false;
      if (this.state.muted) this.state.muted = false;
      if (this.ctx) {
        this.nextNoteTime = this.ctx.currentTime + 0.06;
      }
      if (this.schedulerTimer === null) this.startScheduler();
    }
    this.applyGainSettings();
    this.savePreferences();
    this.emit();
  }

  public setMusicVolume(val: number) {
    this.unlock();
    this.state.musicVolume = clamp01(val);
    if (this.state.musicVolume > 0 && this.state.musicMuted) {
      this.state.musicMuted = false;
    }
    this.applyGainSettings();
    this.savePreferences();
    this.emit();
  }

  public setSfxVolume(val: number) {
    this.unlock();
    this.state.sfxVolume = clamp01(val);
    if (this.state.sfxVolume > 0 && this.state.sfxMuted) {
      this.state.sfxMuted = false;
    }
    this.applyGainSettings();
    this.savePreferences();
    this.emit();
  }

  public toggleGlobalMute() {
    this.unlock();
    this.state.muted = !this.state.muted;
    this.applyGainSettings();
    this.savePreferences();
    this.emit();
  }

  public toggleMusicMute() {
    this.unlock();
    this.state.musicMuted = !this.state.musicMuted;
    this.applyGainSettings();
    this.savePreferences();
    this.emit();
  }

  public toggleSfxMute() {
    this.unlock();
    this.state.sfxMuted = !this.state.sfxMuted;
    this.applyGainSettings();
    this.savePreferences();
    this.emit();
  }

  public setPlaybackMode(mode: PlaybackMode) {
    this.unlock();
    this.state.playbackMode = mode;
    if (mode === 'auto') {
      if (this.state.battleContext && this.state.currentTrackId !== 'batalha') {
        this.preBattleTrackId = this.state.currentTrackId;
        this.selectTrack('batalha', false);
        return;
      }
    }
    this.savePreferences();
    this.emit();
  }

  public setBattleContext(inBattle: boolean) {
    if (this.state.battleContext === inBattle) return;
    this.state.battleContext = inBattle;
    if (this.state.playbackMode === 'auto' && this.state.musicPlaying) {
      if (inBattle && this.state.currentTrackId !== 'batalha') {
        this.preBattleTrackId = this.state.currentTrackId;
        this.selectTrack('batalha', false);
        return;
      } else if (!inBattle && this.state.currentTrackId === 'batalha') {
        const returnTo = this.preBattleTrackId || 'cidadela';
        this.preBattleTrackId = null;
        this.selectTrack(returnTo, false);
        return;
      }
    }
    this.emit();
  }

  public stop() {
    this.stopScheduler();
  }

  // === SFX ===

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.06,
    delay = 0,
    endFreq?: number
  ) {
    if (this.state.muted || this.state.sfxMuted || this.state.sfxVolume <= 0) return;
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public coin() {
    this.playTone(987, 0.11, 'sine', 0.035, 0);
    this.playTone(1318, 0.18, 'sine', 0.035, 0.055);
  }

  public build() {
    this.playTone(190, 0.12, 'triangle', 0.08, 0, 95);
    this.playTone(280, 0.08, 'sine', 0.04, 0.05);
  }

  public expand() {
    this.playTone(392, 0.22, 'triangle', 0.06, 0);
    this.playTone(494, 0.22, 'triangle', 0.06, 0.08);
    this.playTone(587, 0.35, 'triangle', 0.065, 0.16);
  }

  public victory() {
    this.playTone(523.25, 0.18, 'triangle', 0.05, 0);
    this.playTone(659.25, 0.18, 'triangle', 0.05, 0.09);
    this.playTone(783.99, 0.36, 'triangle', 0.055, 0.18);
  }

  public unlockDungeon() {
    this.playTone(440, 0.25, 'triangle', 0.06, 0);
    this.playTone(554.37, 0.25, 'triangle', 0.06, 0.1);
    this.playTone(659.25, 0.25, 'triangle', 0.06, 0.2);
    this.playTone(880, 0.45, 'sine', 0.065, 0.32);
  }

  public death() {
    this.playTone(220, 0.65, 'sine', 0.07, 0, 146);
    this.playTone(164.8, 0.75, 'triangle', 0.045, 0.1, 110);
  }

  public resurrect() {
    this.playTone(523.25, 0.35, 'sine', 0.05, 0);
    this.playTone(659.25, 0.35, 'sine', 0.05, 0.07);
    this.playTone(783.99, 0.4, 'sine', 0.05, 0.14);
    this.playTone(1046.5, 0.6, 'sine', 0.055, 0.22);
  }

  public error() {
    this.playTone(185, 0.14, 'sawtooth', 0.03, 0, 130);
  }
}

export const sound = new SoundEngine();
