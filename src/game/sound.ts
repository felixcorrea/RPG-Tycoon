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
    subtitle: 'Flauta, harpa e cordas em 4 movimentos',
    mood: 'Pacífico',
    bpm: 92,
    bars: 32,
    color: '#e6c265',
  },
  {
    id: 'taberna',
    title: 'Brinde na Taberna',
    subtitle: 'Dança celta com alaúde e pandeiro',
    mood: 'Festejo',
    bpm: 114,
    bars: 32,
    color: '#e3964f',
  },
  {
    id: 'floresta',
    title: 'Sussurros do Bosque',
    subtitle: 'Ocarina e arpejos mágicos com eco',
    mood: 'Místico',
    bpm: 76,
    bars: 32,
    color: '#7cc47f',
  },
  {
    id: 'deserto',
    title: 'Dunas de Âmbar',
    subtitle: 'Oud místico, cordas e percussão oriental',
    mood: 'Exótico',
    bpm: 94,
    bars: 32,
    color: '#e8b366',
  },
  {
    id: 'masmorra',
    title: 'Ecos das Catacumbas',
    subtitle: 'Cravo sombrio, tímpanos e tensão crescente',
    mood: 'Tenso',
    bpm: 80,
    bars: 32,
    color: '#9c8fd6',
  },
  {
    id: 'batalha',
    title: 'Fúria da Calamidade',
    subtitle: 'Metais heroicos e marcha épica de chefe',
    mood: 'Combate',
    bpm: 132,
    bars: 32,
    color: '#e06b5c',
  },
];

const AUDIO_STORAGE_KEY = 'cidadela_dos_herois_audio_v1';

const NOTE_FREQ: Record<string, number> = {
  E1: 41.2, F1: 43.65, Fs1: 46.25, G1: 49.0, Gs1: 51.91, A1: 55.0, Bb1: 58.27, B1: 61.74,
  C2: 65.41, Cs2: 69.3, D2: 73.42, Eb2: 77.78, E2: 82.41, F2: 87.31, Fs2: 92.5, G2: 98.0, Gs2: 103.83, A2: 110.0, Bb2: 116.54, B2: 123.47,
  C3: 130.81, Cs3: 138.59, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, Fs3: 185.0, G3: 196.0, Gs3: 207.65, A3: 220.0, Bb3: 233.08, B3: 246.94,
  C4: 261.63, Cs4: 277.18, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, Gs4: 415.3, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, Cs5: 554.37, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, Gs5: 830.61, A5: 880.0, Bb5: 932.33, B5: 987.77,
  C6: 1046.5, Cs6: 1108.73, D6: 1174.66, Eb6: 1244.51, E6: 1318.51, F6: 1396.91, Fs6: 1479.98, G6: 1567.98,
};

type SectionEnergy = 'intro' | 'main' | 'bridge' | 'climax';

interface ScheduledTrackPattern {
  stepsPerBar: number;
  chords: string[][]; // 32 chords (1 per bar)
  melody: Array<string | null>; // 32 * 8 = 256 eighth-note steps
  harmony: Array<string | null>; // counter-melody / soaring thirds & fifths
  bass: Array<string | null>; // 32 * 8 = 256 steps
  sections: SectionEnergy[]; // 32 entries
  arpStyle: 'harp' | 'bounce' | 'dreamy' | 'exotic' | 'creep' | 'march';
  leadType: OscillatorType;
  leadGain: number;
  leadVibrato: number; // cents of gentle pitch expression
  harmonyType: OscillatorType;
  harmonyGain: number;
  bassType: OscillatorType;
  percussion: 'cidadela' | 'taberna' | 'floresta' | 'deserto' | 'masmorra' | 'batalha';
  padGain: number;
  echoMix: number;
}

type Bar = [
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null
];

function flatBars(bars: Bar[]): Array<string | null> {
  const out: Array<string | null> = [];
  for (const b of bars) {
    for (const n of b) out.push(n);
  }
  return out;
}

function makeBassBars(
  chords: string[][],
  style: 'calm' | 'walk' | 'bounce' | 'drone' | 'exotic' | 'march' | 'creep'
): Array<string | null> {
  const out: Array<string | null> = [];
  const dropOctave = (note: string) => {
    const m = /^([A-G][bs]?)(\d)$/.exec(note);
    if (!m) return note;
    const oct = Math.max(1, parseInt(m[2], 10) - 1);
    const cand = `${m[1]}${oct}`;
    return NOTE_FREQ[cand] ? cand : note;
  };
  const fifthOf = (ch: string[]) => ch[2] ? dropOctave(ch[2]) : ch[0];

  for (let i = 0; i < chords.length; i++) {
    const ch = chords[i];
    const r = dropOctave(ch[0]);
    const third = ch[1] ? dropOctave(ch[1]) : r;
    const fifth = fifthOf(ch);
    const nextRoot = dropOctave(chords[(i + 1) % chords.length][0]);
    const hi = ch[0];

    if (style === 'calm') {
      out.push(r, null, null, null, fifth, null, i % 4 === 3 ? nextRoot : null, null);
    } else if (style === 'walk') {
      out.push(r, null, third, null, fifth, null, i % 2 === 1 ? hi : third, null);
    } else if (style === 'bounce') {
      out.push(r, null, fifth, null, r, null, third, i % 4 === 3 ? nextRoot : null);
    } else if (style === 'drone') {
      out.push(r, null, null, null, null, null, fifth, null);
    } else if (style === 'exotic') {
      out.push(r, null, fifth, r, r, null, fifth, null);
    } else if (style === 'creep') {
      out.push(r, null, null, third, fifth, null, null, i % 4 === 3 ? nextRoot : null);
    } else {
      // Driving SNES boss bass (FFVI / Chrono Trigger style)
      out.push(r, r, fifth, r, r, r, hi, fifth);
    }
  }
  return out;
}

function makeSections(layout: [SectionEnergy, number][]): SectionEnergy[] {
  const out: SectionEnergy[] = [];
  for (const [kind, count] of layout) {
    for (let i = 0; i < count; i++) out.push(kind);
  }
  return out;
}

// =========================================================================
// 1. CIDADELA — D Major (Chrono Trigger "Wind Scene" / ALttP "Kakariko")
// 32 bars: A (8) -> A' (8) -> B Bridge (8) -> C Heroic Return (8)
// =========================================================================
const CIDADELA_CHORDS: string[][] = [
  // A: Warm sunlit morning
  ['D3', 'Fs3', 'A3', 'D4'],
  ['A2', 'E3', 'A3', 'Cs4'],
  ['B2', 'Fs3', 'B3', 'D4'],
  ['G2', 'D3', 'G3', 'B3'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['G2', 'D3', 'B3', 'D4'],
  ['E2', 'B2', 'G3', 'B3'],
  ['A2', 'E3', 'A3', 'Cs4'],
  // A': Soaring answer
  ['D3', 'Fs3', 'A3', 'D4'],
  ['Fs2', 'Cs3', 'A3', 'Cs4'],
  ['G2', 'D3', 'B3', 'D4'],
  ['A2', 'E3', 'A3', 'Cs4'],
  ['B2', 'Fs3', 'D4', 'Fs4'],
  ['G2', 'D3', 'B3', 'D4'],
  ['E2', 'B2', 'G3', 'B3'],
  ['A2', 'E3', 'A3', 'G3'],
  // B: Nostalgic bridge (relative minor & lift)
  ['B2', 'Fs3', 'B3', 'D4'],
  ['Fs2', 'Cs3', 'Fs3', 'A3'],
  ['G2', 'D3', 'G3', 'B3'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['E2', 'B2', 'G3', 'B3'],
  ['B2', 'Fs3', 'D4', 'Fs4'],
  ['G2', 'D3', 'B3', 'D4'],
  ['A2', 'E3', 'A3', 'Cs4'],
  // C: Emotional climax & resolution
  ['G2', 'D3', 'G3', 'B3'],
  ['A2', 'E3', 'A3', 'Cs4'],
  ['Fs2', 'Cs3', 'Fs3', 'A3'],
  ['B2', 'Fs3', 'B3', 'D4'],
  ['E2', 'B2', 'G3', 'B3'],
  ['G2', 'D3', 'B3', 'D4'],
  ['A2', 'E3', 'A3', 'Cs4'],
  ['D3', 'Fs3', 'A3', 'D4'],
];

const CIDADELA_MELODY = flatBars([
  // A (bars 1-8)
  ['A4', null, 'D5', 'E5', 'Fs5', null, 'E5', 'D5'],
  ['Cs5', null, 'A4', null, 'B4', 'Cs5', 'D5', null],
  ['D5', null, 'Fs5', null, 'E5', 'D5', 'B4', null],
  ['B4', 'A4', 'G4', null, 'A4', null, 'B4', null],
  ['A4', null, 'D5', 'Fs5', 'A5', null, 'G5', 'Fs5'],
  ['E5', 'D5', 'B4', null, 'D5', null, 'E5', null],
  ['G5', null, 'Fs5', 'E5', 'D5', null, 'B4', null],
  ['Cs5', null, 'D5', 'E5', 'A4', null, null, null],
  // A' (bars 9-16)
  ['Fs5', null, 'D5', 'E5', 'Fs5', 'G5', 'A5', null],
  ['A5', null, 'Fs5', 'Cs5', 'E5', null, 'Cs5', null],
  ['D5', 'E5', 'Fs5', null, 'G5', 'Fs5', 'E5', 'D5'],
  ['E5', null, 'Cs5', null, 'A4', null, 'B4', 'Cs5'],
  ['D5', null, 'Fs5', 'B5', 'A5', null, 'Fs5', 'D5'],
  ['B4', null, 'D5', 'G5', 'Fs5', 'E5', 'D5', null],
  ['E5', null, 'G5', null, 'Fs5', 'E5', 'B4', null],
  ['Cs5', 'D5', 'E5', 'Fs5', 'E5', null, null, null],
  // B Bridge (bars 17-24)
  ['Fs5', null, null, 'E5', 'D5', null, 'B4', null],
  ['Cs5', null, 'Fs5', null, 'E5', 'Cs5', 'A4', null],
  ['B4', null, 'D5', 'G5', 'Fs5', null, 'D5', null],
  ['A5', null, null, 'Fs5', 'D5', null, 'E5', 'Fs5'],
  ['G5', null, 'E5', 'B4', 'E5', 'Fs5', 'G5', null],
  ['Fs5', null, 'D5', 'B4', 'D5', null, 'Fs5', null],
  ['G5', 'Fs5', 'E5', 'D5', 'B4', null, 'D5', 'G5'],
  ['E5', null, 'Cs5', 'E5', 'A5', null, null, null],
  // C Climax (bars 25-32)
  ['B5', null, 'G5', 'D5', 'G5', 'A5', 'B5', null],
  ['A5', null, 'Fs5', 'E5', 'Cs5', null, 'E5', 'A5'],
  ['A5', null, 'G5', 'Fs5', 'Cs5', null, 'Fs5', 'A5'],
  ['B5', 'A5', 'Fs5', 'D5', 'Fs5', null, 'D5', null],
  ['G5', null, 'E5', 'B4', 'D5', 'E5', 'G5', null],
  ['Fs5', null, 'D5', 'B4', 'G5', null, 'Fs5', 'E5'],
  ['E5', 'D5', 'Cs5', 'D5', 'E5', 'Fs5', 'G5', 'E5'],
  ['Fs5', null, 'E5', 'D5', 'D5', null, null, null],
]);

const CIDADELA_HARMONY = flatBars([
  // A: quiet to let flute breathe
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ['Fs4', null, null, null, 'D5', null, null, null],
  ['B4', null, null, null, 'G4', null, null, null],
  ['B4', null, null, null, 'G4', null, null, null],
  ['A4', null, null, null, 'E4', null, null, null],
  // A': warm lower thirds
  ['D5', null, 'A4', null, 'D5', null, 'Fs5', null],
  ['Cs5', null, 'A4', null, 'Cs5', null, null, null],
  ['B4', null, 'D5', null, 'B4', null, 'G4', null],
  ['Cs5', null, 'A4', null, 'E4', null, null, null],
  ['Fs4', null, 'B4', 'D5', 'Fs5', null, 'D5', 'B4'],
  ['G4', null, 'B4', null, 'D5', null, 'B4', null],
  ['B4', null, 'E5', null, 'B4', null, 'G4', null],
  ['A4', null, 'Cs5', null, 'Cs5', null, null, null],
  // B Bridge: cello-like counter melody
  ['D4', null, 'Fs4', null, 'B4', null, 'Fs4', null],
  ['Cs4', null, 'Fs4', null, 'A4', null, 'E4', null],
  ['D4', null, 'G4', null, 'B4', null, 'G4', null],
  ['Fs4', null, 'A4', null, 'D5', null, 'A4', null],
  ['E4', null, 'G4', null, 'B4', null, 'E5', null],
  ['Fs4', null, 'B4', null, 'Fs4', null, 'D4', null],
  ['D4', null, 'G4', 'B4', 'G4', null, 'B4', null],
  ['Cs4', null, 'A4', null, 'E5', null, 'Cs5', null],
  // C Climax: full strings thirds
  ['G5', null, 'D5', null, 'B4', 'D5', 'G5', null],
  ['Fs5', null, 'Cs5', null, 'A4', null, 'Cs5', 'E5'],
  ['Fs5', null, 'E5', 'Cs5', 'A4', null, 'Cs5', 'Fs5'],
  ['Fs5', null, 'D5', 'B4', 'D5', null, 'B4', null],
  ['E5', null, 'B4', 'G4', 'B4', null, 'E5', null],
  ['D5', null, 'B4', 'G4', 'D5', null, 'B4', null],
  ['Cs5', 'B4', 'A4', 'B4', 'Cs5', 'D5', 'E5', 'Cs5'],
  ['D5', null, 'A4', null, 'A4', null, null, null],
]);

// =========================================================================
// 2. TABERNA — G Major (Secret of Mana / Dragon Quest Inn Jig)
// =========================================================================
const TABERNA_CHORDS: string[][] = [
  // A
  ['G3', 'B3', 'D4', 'G4'],
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['G3', 'B3', 'D4', 'G4'],
  ['E3', 'G3', 'B3', 'E4'],
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['G3', 'B3', 'D4', 'G4'],
  // A'
  ['G3', 'B3', 'D4', 'G4'],
  ['B2', 'D3', 'G3', 'B3'],
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'C4'],
  ['E3', 'G3', 'B3', 'E4'],
  ['A2', 'C3', 'E3', 'A3'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['G3', 'B3', 'D4', 'G4'],
  // B: Folk dance in E minor / C / D
  ['E3', 'G3', 'B3', 'E4'],
  ['B2', 'E3', 'G3', 'B3'],
  ['C3', 'E3', 'G3', 'C4'],
  ['G3', 'B3', 'D4', 'G4'],
  ['A2', 'C3', 'E3', 'A3'],
  ['E3', 'G3', 'B3', 'E4'],
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  // C: Finale toast!
  ['G3', 'B3', 'D4', 'G4'],
  ['C3', 'E3', 'G3', 'C4'],
  ['E3', 'G3', 'B3', 'E4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['C3', 'E3', 'G3', 'C4'],
  ['G3', 'B3', 'D4', 'G4'],
  ['D3', 'Fs3', 'A3', 'C4'],
  ['G3', 'B3', 'D4', 'G4'],
];

const TABERNA_MELODY = flatBars([
  // A
  ['G4', 'A4', 'B4', 'D5', 'G5', 'Fs5', 'E5', 'D5'],
  ['E5', 'C5', 'G4', 'C5', 'E5', 'D5', 'C5', 'B4'],
  ['A4', 'B4', 'C5', 'D5', 'Fs5', 'E5', 'D5', 'C5'],
  ['B4', 'D5', 'G4', null, 'G4', 'A4', 'B4', null],
  ['E5', 'D5', 'B4', 'G4', 'B4', 'E5', 'D5', 'B4'],
  ['C5', 'D5', 'E5', 'G5', 'E5', 'C5', 'A4', null],
  ['D5', 'Cs5', 'D5', 'Fs5', 'A5', 'Fs5', 'D5', 'C5'],
  ['B4', 'G4', 'A4', 'Fs4', 'G4', null, null, null],
  // A'
  ['B4', 'C5', 'D5', 'G5', 'A5', 'G5', 'Fs5', 'E5'],
  ['D5', 'B4', 'G4', 'B4', 'D5', 'G5', 'Fs5', 'D5'],
  ['E5', 'G5', 'C6', 'B5', 'A5', 'G5', 'E5', 'C5'],
  ['D5', 'Fs5', 'A5', 'G5', 'Fs5', 'E5', 'D5', 'C5'],
  ['B4', 'E5', 'G5', 'Fs5', 'E5', 'D5', 'B4', 'G4'],
  ['A4', 'C5', 'E5', 'G5', 'Fs5', 'E5', 'D5', 'C5'],
  ['D5', 'Fs5', 'A5', null, 'G5', 'Fs5', 'E5', 'D5'],
  ['G5', 'D5', 'B4', 'D5', 'G5', null, null, null],
  // B: Lively minor dance
  ['E5', null, 'B4', 'E5', 'G5', 'Fs5', 'E5', 'D5'],
  ['E5', 'B4', 'G4', 'B4', 'E5', null, 'G5', null],
  ['C5', 'E5', 'G5', 'E5', 'C5', 'D5', 'E5', 'Fs5'],
  ['G5', 'D5', 'B4', 'D5', 'G5', null, 'D5', null],
  ['E5', 'C5', 'A4', 'C5', 'E5', 'G5', 'Fs5', 'E5'],
  ['B4', 'E5', 'G5', 'B5', 'G5', 'E5', 'B4', null],
  ['C5', 'D5', 'E5', 'G5', 'A5', 'G5', 'E5', 'C5'],
  ['D5', 'Fs5', 'A5', 'Fs5', 'D5', null, 'A4', 'C5'],
  // C: Joyful tutti finale
  ['D5', 'G5', 'B5', 'A5', 'G5', 'Fs5', 'E5', 'D5'],
  ['E5', 'G5', 'C6', 'B5', 'G5', 'E5', 'C5', 'E5'],
  ['G5', 'Fs5', 'E5', 'B4', 'E5', 'G5', 'B5', 'A5'],
  ['Fs5', 'A5', 'D5', 'E5', 'Fs5', 'G5', 'A5', 'Fs5'],
  ['G5', 'E5', 'C5', 'E5', 'G5', 'A5', 'G5', 'E5'],
  ['B5', 'A5', 'G5', 'D5', 'B4', 'D5', 'G5', null],
  ['A5', 'G5', 'Fs5', 'E5', 'D5', 'C5', 'B4', 'A4'],
  ['G4', 'B4', 'D5', 'G5', 'G5', null, null, null],
]);

const TABERNA_HARMONY = flatBars([
  // A
  [null, null, null, null, 'B4', null, 'G4', null],
  [null, null, null, null, 'G4', null, 'E4', null],
  [null, null, null, null, 'A4', null, 'Fs4', null],
  [null, null, null, null, 'B3', null, 'D4', null],
  ['G4', null, 'E4', null, 'G4', null, 'E4', null],
  ['E4', null, 'G4', null, 'G4', null, 'C4', null],
  ['Fs4', null, 'A4', null, 'D5', null, 'A4', null],
  ['D4', null, 'C4', null, 'B3', null, null, null],
  // A'
  ['G4', 'A4', 'B4', 'D5', 'Fs5', 'E5', 'D5', 'B4'],
  ['B4', 'G4', 'D4', 'G4', 'B4', 'D5', 'D5', 'B4'],
  ['C5', 'E5', 'G5', 'G5', 'E5', 'C5', 'C5', 'G4'],
  ['A4', 'D5', 'Fs5', 'E5', 'D5', 'C5', 'B4', 'A4'],
  ['G4', 'B4', 'E5', 'D5', 'B4', 'G4', 'G4', 'E4'],
  ['E4', 'A4', 'C5', 'E5', 'D5', 'C5', 'A4', 'G4'],
  ['Fs4', 'A4', 'D5', null, 'B4', 'A4', 'G4', 'Fs4'],
  ['B4', 'G4', 'D4', 'G4', 'B4', null, null, null],
  // B
  ['B4', null, 'G4', 'B4', 'E5', 'D5', 'B4', 'A4'],
  ['B4', 'G4', 'E4', 'G4', 'B4', null, 'E5', null],
  ['G4', 'C5', 'E5', 'C5', 'G4', 'A4', 'C5', 'D5'],
  ['D5', 'B4', 'G4', 'B4', 'D5', null, 'B4', null],
  ['C5', 'A4', 'E4', 'A4', 'C5', 'E5', 'D5', 'C5'],
  ['G4', 'B4', 'E5', 'G5', 'E5', 'B4', 'G4', null],
  ['G4', 'A4', 'C5', 'E5', 'E5', 'C5', 'C5', 'G4'],
  ['A4', 'D5', 'Fs5', 'D5', 'A4', null, 'Fs4', 'A4'],
  // C
  ['B4', 'D5', 'G5', 'Fs5', 'D5', 'D5', 'B4', 'G4'],
  ['C5', 'E5', 'G5', 'G5', 'E5', 'C5', 'G4', 'C5'],
  ['E5', 'D5', 'B4', 'G4', 'B4', 'E5', 'G5', 'Fs5'],
  ['D5', 'Fs5', 'A4', 'C5', 'D5', 'E5', 'Fs5', 'D5'],
  ['E5', 'C5', 'G4', 'C5', 'E5', 'E5', 'C5', 'G4'],
  ['G5', 'Fs5', 'D5', 'B4', 'G4', 'B4', 'D5', null],
  ['Fs5', 'E5', 'D5', 'C5', 'A4', 'A4', 'G4', 'Fs4'],
  ['B3', 'D4', 'G4', 'B4', 'B4', null, null, null],
]);

// =========================================================================
// 3. FLORESTA — A Minor (Chrono Trigger "Secret of the Forest")
// =========================================================================
const FLORESTA_CHORDS: string[][] = [
  // A: Misty opening
  ['A2', 'E3', 'A3', 'C4'],
  ['F2', 'C3', 'F3', 'A3'],
  ['C3', 'G3', 'C4', 'E4'],
  ['G2', 'D3', 'G3', 'B3'],
  ['A2', 'E3', 'A3', 'C4'],
  ['D3', 'A3', 'D4', 'F4'],
  ['F2', 'C3', 'A3', 'C4'],
  ['E2', 'B2', 'Gs3', 'B3'],
  // A': Deepening forest
  ['A2', 'E3', 'B3', 'C4'],
  ['G2', 'D3', 'G3', 'B3'],
  ['F2', 'C3', 'F3', 'A3'],
  ['C3', 'G3', 'C4', 'E4'],
  ['D3', 'A3', 'D4', 'F4'],
  ['A2', 'E3', 'A3', 'C4'],
  ['F2', 'C3', 'F3', 'A3'],
  ['E2', 'B2', 'E3', 'Gs3'],
  // B: Elven glade lift (F Lydian / C / G / Am)
  ['F2', 'C3', 'F3', 'A3'],
  ['G2', 'D3', 'G3', 'B3'],
  ['C3', 'G3', 'C4', 'E4'],
  ['A2', 'E3', 'A3', 'C4'],
  ['D3', 'A3', 'D4', 'F4'],
  ['G2', 'D3', 'G3', 'B3'],
  ['F2', 'C3', 'A3', 'C4'],
  ['E2', 'B2', 'Gs3', 'B3'],
  // C: Luminous canopy
  ['A2', 'E3', 'A3', 'C4'],
  ['F2', 'C3', 'F3', 'A3'],
  ['D3', 'A3', 'D4', 'F4'],
  ['G2', 'D3', 'G3', 'B3'],
  ['C3', 'G3', 'C4', 'E4'],
  ['D3', 'A3', 'D4', 'F4'],
  ['E2', 'B2', 'E3', 'Gs3'],
  ['A2', 'E3', 'A3', 'C4'],
];

const FLORESTA_MELODY = flatBars([
  // A
  ['E5', null, null, 'D5', 'C5', null, 'B4', null],
  ['A4', null, 'C5', null, 'F5', null, 'E5', null],
  ['G5', null, null, 'E5', 'C5', null, 'D5', null],
  ['B4', null, null, null, 'G4', null, 'B4', null],
  ['C5', null, 'E5', null, 'A5', null, 'G5', 'E5'],
  ['F5', null, 'D5', null, 'A4', null, 'D5', null],
  ['C5', null, 'A4', 'C5', 'F5', null, 'E5', null],
  ['E5', null, null, 'B4', 'Gs4', null, null, null],
  // A'
  ['E5', null, 'A5', null, 'G5', 'E5', 'C5', null],
  ['D5', null, 'G5', null, 'Fs5', 'D5', 'B4', null],
  ['C5', null, 'F5', null, 'A5', null, 'G5', 'F5'],
  ['E5', null, 'C5', null, 'G4', null, 'C5', 'E5'],
  ['F5', null, 'A5', 'G5', 'F5', null, 'D5', null],
  ['E5', null, 'C5', 'A4', 'C5', null, 'E5', null],
  ['F5', null, 'C5', null, 'A4', null, 'C5', 'D5'],
  ['E5', null, 'B4', null, 'Gs4', null, 'B4', null],
  // B: Elven glade
  ['A5', null, null, 'G5', 'F5', null, 'C5', null],
  ['G5', null, null, 'F5', 'D5', null, 'G5', null],
  ['E5', null, 'G5', 'C6', 'B5', null, 'G5', null],
  ['A5', null, 'E5', 'C5', 'E5', null, null, null],
  ['F5', null, 'A5', null, 'D5', null, 'F5', 'A5'],
  ['G5', null, 'B5', null, 'D5', null, 'G5', null],
  ['A5', null, 'F5', 'C5', 'F5', null, 'E5', 'D5'],
  ['E5', null, null, 'D5', 'B4', null, null, null],
  // C: Luminous canopy
  ['C6', null, 'B5', 'A5', 'E5', null, 'A5', null],
  ['A5', null, 'G5', 'F5', 'C5', null, 'F5', null],
  ['A5', null, 'F5', 'D5', 'F5', 'G5', 'A5', null],
  ['B5', null, 'G5', 'D5', 'G5', null, 'F5', null],
  ['E5', null, 'G5', 'C6', 'B5', 'A5', 'G5', null],
  ['F5', null, 'A5', 'G5', 'F5', 'E5', 'D5', null],
  ['E5', null, 'Gs5', 'B5', 'E5', null, 'B4', null],
  ['A4', null, 'C5', 'E5', 'A4', null, null, null],
]);

const FLORESTA_HARMONY = flatBars([
  // A: silence for mystery
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ['A4', null, null, null, 'C5', null, null, null],
  ['A4', null, null, null, 'F4', null, null, null],
  ['A4', null, null, null, 'C5', null, null, null],
  ['B4', null, null, null, 'E4', null, null, null],
  // A'
  ['C5', null, 'E5', null, 'C5', null, 'A4', null],
  ['B4', null, 'D5', null, 'B4', null, 'G4', null],
  ['A4', null, 'C5', null, 'F5', null, 'C5', null],
  ['C5', null, 'G4', null, 'E4', null, 'G4', null],
  ['D5', null, 'F5', null, 'D5', null, 'A4', null],
  ['C5', null, 'A4', null, 'E4', null, 'A4', null],
  ['C5', null, 'A4', null, 'F4', null, 'A4', null],
  ['B4', null, 'Gs4', null, 'E4', null, null, null],
  // B
  ['F5', null, null, 'E5', 'C5', null, 'A4', null],
  ['D5', null, null, 'D5', 'B4', null, 'D5', null],
  ['C5', null, 'E5', 'G5', 'G5', null, 'E5', null],
  ['E5', null, 'C5', 'A4', 'C5', null, null, null],
  ['D5', null, 'F5', null, 'A4', null, 'D5', null],
  ['D5', null, 'G5', null, 'B4', null, 'D5', null],
  ['F5', null, 'C5', 'A4', 'C5', null, 'B4', null],
  ['B4', null, null, 'B4', 'Gs4', null, null, null],
  // C
  ['A5', null, 'G5', 'E5', 'C5', null, 'E5', null],
  ['F5', null, 'E5', 'C5', 'A4', null, 'C5', null],
  ['F5', null, 'D5', 'A4', 'D5', null, 'F5', null],
  ['G5', null, 'D5', 'B4', 'D5', null, 'D5', null],
  ['C5', null, 'E5', 'G5', 'G5', 'F5', 'E5', null],
  ['D5', null, 'F5', 'E5', 'D5', 'C5', 'A4', null],
  ['B4', null, 'E5', 'Gs5', 'B4', null, 'Gs4', null],
  ['E4', null, 'A4', 'C5', 'E4', null, null, null],
]);

// =========================================================================
// 4. DESERTO — D Hijaz (FFVI / Chrono Trigger "Corridors of Time" vibe)
// =========================================================================
const DESERTO_CHORDS: string[][] = [
  // A
  ['D3', 'A3', 'D4', 'Fs4'],
  ['Eb3', 'Bb3', 'Eb4', 'G4'],
  ['D3', 'A3', 'D4', 'Fs4'],
  ['C3', 'G3', 'C4', 'Eb4'],
  ['D3', 'A3', 'D4', 'Fs4'],
  ['G3', 'Bb3', 'D4', 'G4'],
  ['Eb3', 'Bb3', 'Eb4', 'G4'],
  ['D3', 'A3', 'D4', 'Fs4'],
  // A'
  ['D3', 'A3', 'D4', 'Fs4'],
  ['C3', 'G3', 'C4', 'Eb4'],
  ['Bb2', 'F3', 'Bb3', 'D4'],
  ['A2', 'E3', 'A3', 'Cs4'],
  ['D3', 'A3', 'D4', 'Fs4'],
  ['Eb3', 'Bb3', 'Eb4', 'G4'],
  ['C3', 'G3', 'C4', 'Eb4'],
  ['D3', 'A3', 'D4', 'Fs4'],
  // B: Caravan mirage (Gm -> Cm -> F -> Eb -> D)
  ['G3', 'Bb3', 'D4', 'G4'],
  ['C3', 'Eb3', 'G3', 'C4'],
  ['F3', 'A3', 'C4', 'F4'],
  ['Bb2', 'D3', 'F3', 'Bb3'],
  ['Eb3', 'G3', 'Bb3', 'Eb4'],
  ['C3', 'Eb3', 'G3', 'C4'],
  ['A2', 'Cs3', 'E3', 'A3'],
  ['D3', 'Fs3', 'A3', 'D4'],
  // C: Pyramids under amber dusk
  ['D3', 'A3', 'D4', 'Fs4'],
  ['G3', 'Bb3', 'D4', 'G4'],
  ['Eb3', 'Bb3', 'Eb4', 'G4'],
  ['C3', 'G3', 'C4', 'Eb4'],
  ['D3', 'A3', 'D4', 'Fs4'],
  ['Bb2', 'F3', 'Bb3', 'D4'],
  ['Eb3', 'Bb3', 'Eb4', 'G4'],
  ['D3', 'A3', 'D4', 'Fs4'],
];

const DESERTO_MELODY = flatBars([
  // A
  ['D5', null, 'Eb5', 'Fs5', 'G5', 'Fs5', 'Eb5', 'D5'],
  ['Eb5', null, 'G5', 'F5', 'Eb5', null, 'D5', null],
  ['A4', 'D5', 'Eb5', 'Fs5', 'A5', null, 'G5', 'Fs5'],
  ['G5', 'F5', 'Eb5', 'D5', 'C5', null, 'Eb5', null],
  ['D5', null, 'Fs5', 'G5', 'A5', 'Bb5', 'A5', 'G5'],
  ['Bb4', null, 'D5', 'G5', 'Fs5', 'Eb5', 'D5', null],
  ['Eb5', 'D5', 'C5', 'Bb4', 'C5', 'Eb5', 'Fs5', 'Eb5'],
  ['D5', null, 'A4', null, 'D5', null, null, null],
  // A'
  ['Fs5', null, 'G5', 'A5', 'Bb5', 'A5', 'G5', 'Fs5'],
  ['G5', 'Eb5', 'C5', 'Eb5', 'G5', null, 'F5', 'Eb5'],
  ['D5', 'F5', 'Bb5', 'A5', 'G5', 'F5', 'D5', null],
  ['Cs5', 'E5', 'A5', 'G5', 'F5', 'E5', 'D5', 'Cs5'],
  ['D5', 'Eb5', 'Fs5', 'A5', 'Bb5', 'A5', 'G5', 'Fs5'],
  ['G5', 'F5', 'Eb5', 'Bb4', 'Eb5', 'G5', 'F5', 'Eb5'],
  ['C5', 'Eb5', 'G5', 'Eb5', 'D5', 'C5', 'Bb4', 'C5'],
  ['D5', null, 'Fs5', 'Eb5', 'D5', null, null, null],
  // B: Caravan mirage
  ['G5', null, 'Bb5', 'A5', 'G5', 'D5', 'G5', null],
  ['Eb5', null, 'G5', 'F5', 'Eb5', 'C5', 'Eb5', null],
  ['F5', 'G5', 'A5', 'C6', 'Bb5', 'A5', 'F5', null],
  ['Bb5', null, 'F5', 'D5', 'F5', 'G5', 'Bb5', null],
  ['G5', 'F5', 'Eb5', 'Bb4', 'Eb5', 'F5', 'G5', null],
  ['Eb5', 'D5', 'C5', 'Eb5', 'G5', 'F5', 'Eb5', 'C5'],
  ['E5', 'Cs5', 'A4', 'Cs5', 'E5', 'G5', 'F5', 'E5'],
  ['Fs5', null, 'A5', 'G5', 'Fs5', 'Eb5', 'D5', null],
  // C: Pyramids dusk
  ['A5', null, 'Bb5', 'A5', 'Fs5', 'Eb5', 'D5', null],
  ['Bb5', 'A5', 'G5', 'D5', 'G5', 'Bb5', 'A5', 'G5'],
  ['Eb5', 'G5', 'Bb5', 'G5', 'Fs5', 'Eb5', 'D5', 'Eb5'],
  ['C5', 'Eb5', 'G5', 'F5', 'Eb5', 'D5', 'C5', null],
  ['D5', 'Fs5', 'A5', 'Bb5', 'C6', 'Bb5', 'A5', 'G5'],
  ['F5', 'Bb5', 'A5', 'G5', 'F5', 'Eb5', 'D5', null],
  ['Eb5', 'Fs5', 'G5', 'Fs5', 'Eb5', 'D5', 'C5', 'Eb5'],
  ['D5', null, 'A4', null, 'D5', null, null, null],
]);

const DESERTO_HARMONY = flatBars([
  // A
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ['A4', null, 'D5', null, 'Fs5', null, 'D5', null],
  ['G4', null, 'Bb4', null, 'D5', null, 'Bb4', null],
  ['Bb4', null, 'G4', null, 'G4', null, 'Eb4', null],
  ['A4', null, 'Fs4', null, 'Fs4', null, null, null],
  // A'
  ['D5', null, 'Eb5', 'Fs5', 'G5', 'Fs5', 'Eb5', 'D5'],
  ['Eb5', 'C5', 'G4', 'C5', 'Eb5', null, 'D5', 'C5'],
  ['Bb4', 'D5', 'F5', 'F5', 'D5', 'D5', 'Bb4', null],
  ['A4', 'Cs5', 'E5', 'E5', 'D5', 'Cs5', 'Bb4', 'A4'],
  ['A4', 'Bb4', 'D5', 'Fs5', 'G5', 'Fs5', 'Eb5', 'D5'],
  ['Eb5', 'D5', 'Bb4', 'G4', 'Bb4', 'Eb5', 'D5', 'Bb4'],
  ['G4', 'C5', 'Eb5', 'C5', 'Bb4', 'G4', 'G4', 'G4'],
  ['A4', null, 'D5', 'Bb4', 'A4', null, null, null],
  // B
  ['D5', null, 'G5', 'Fs5', 'D5', 'Bb4', 'D5', null],
  ['C5', null, 'Eb5', 'D5', 'C5', 'G4', 'C5', null],
  ['C5', 'Eb5', 'F5', 'A5', 'G5', 'F5', 'C5', null],
  ['F5', null, 'D5', 'Bb4', 'D5', 'Eb5', 'F5', null],
  ['Eb5', 'D5', 'Bb4', 'G4', 'Bb4', 'D5', 'Eb5', null],
  ['C5', 'Bb4', 'G4', 'C5', 'Eb5', 'D5', 'C5', 'G4'],
  ['Cs5', 'A4', 'E4', 'A4', 'Cs5', 'E5', 'D5', 'Cs5'],
  ['D5', null, 'Fs5', 'Eb5', 'D5', 'Bb4', 'A4', null],
  // C
  ['Fs5', null, 'G5', 'Fs5', 'D5', 'Bb4', 'A4', null],
  ['G5', 'Fs5', 'D5', 'Bb4', 'D5', 'G5', 'Fs5', 'D5'],
  ['Bb4', 'Eb5', 'G5', 'Eb5', 'D5', 'Bb4', 'Bb4', 'Bb4'],
  ['G4', 'C5', 'Eb5', 'D5', 'C5', 'Bb4', 'G4', null],
  ['A4', 'D5', 'Fs5', 'G5', 'A5', 'G5', 'Fs5', 'Eb5'],
  ['D5', 'F5', 'F5', 'Eb5', 'D5', 'C5', 'Bb4', null],
  ['Bb4', 'D5', 'Eb5', 'D5', 'Bb4', 'Bb4', 'G4', 'Bb4'],
  ['A4', null, 'Fs4', null, 'A4', null, null, null],
]);

// =========================================================================
// 5. MASMORRA — C Minor (FFVI "Phantom Train" / Zelda Catacomb theme)
// =========================================================================
const MASMORRA_CHORDS: string[][] = [
  // A
  ['C3', 'Eb3', 'G3', 'C4'],
  ['Gs2', 'C3', 'Eb3', 'Gs3'],
  ['F2', 'C3', 'F3', 'Gs3'],
  ['G2', 'B2', 'D3', 'G3'],
  ['C3', 'Eb3', 'G3', 'C4'],
  ['Bb2', 'D3', 'F3', 'Bb3'],
  ['Gs2', 'C3', 'Eb3', 'Gs3'],
  ['G2', 'B2', 'D3', 'F3'],
  // A'
  ['C3', 'Eb3', 'G3', 'C4'],
  ['G2', 'B2', 'D3', 'F3'],
  ['Gs2', 'C3', 'Eb3', 'Gs3'],
  ['D3', 'F3', 'Gs3', 'C4'],
  ['Eb3', 'G3', 'Bb3', 'Eb4'],
  ['F2', 'C3', 'F3', 'Gs3'],
  ['G2', 'B2', 'D3', 'G3'],
  ['G2', 'B2', 'D3', 'F3'],
  // B: Descending chromatic dread
  ['C3', 'Eb3', 'G3', 'C4'],
  ['B2', 'D3', 'G3', 'B3'],
  ['Bb2', 'D3', 'G3', 'Bb3'],
  ['A2', 'C3', 'F3', 'A3'],
  ['Gs2', 'C3', 'Eb3', 'Gs3'],
  ['F2', 'C3', 'F3', 'Gs3'],
  ['D3', 'F3', 'Gs3', 'B3'],
  ['G2', 'B2', 'D3', 'G3'],
  // C: Echoing vault climax
  ['C3', 'Eb3', 'G3', 'C4'],
  ['Gs2', 'C3', 'Eb3', 'Gs3'],
  ['Bb2', 'D3', 'F3', 'Bb3'],
  ['C3', 'Eb3', 'G3', 'C4'],
  ['F2', 'C3', 'F3', 'Gs3'],
  ['D3', 'F3', 'Gs3', 'C4'],
  ['G2', 'B2', 'D3', 'G3'],
  ['C3', 'Eb3', 'G3', 'C4'],
];

const MASMORRA_MELODY = flatBars([
  // A
  ['C4', null, 'Eb4', null, 'G4', null, 'Fs4', null],
  ['Gs4', null, null, 'G4', 'Eb4', null, 'C4', null],
  ['F4', null, 'Gs4', null, 'C5', null, 'B4', null],
  ['G4', null, null, 'F4', 'D4', null, null, null],
  ['G4', null, 'Eb4', 'G4', 'C5', null, 'Bb4', null],
  ['Bb4', null, 'F4', null, 'D4', null, 'F4', null],
  ['Gs4', null, 'Eb4', null, 'C4', null, 'Eb4', null],
  ['G4', null, 'Fs4', 'G4', 'B3', null, null, null],
  // A'
  ['C5', null, 'G4', 'Eb4', 'G4', null, 'Fs4', 'G4'],
  ['B4', null, 'G4', 'D4', 'F4', null, 'G4', null],
  ['Gs4', null, 'C5', 'Eb5', 'C5', null, 'Gs4', null],
  ['F4', null, 'Gs4', 'B4', 'C5', null, 'Gs4', 'F4'],
  ['G4', null, 'Bb4', 'Eb5', 'D5', null, 'Bb4', null],
  ['C5', null, 'Gs4', 'F4', 'Gs4', null, 'F4', null],
  ['G4', null, 'B4', 'D5', 'C5', null, 'B4', null],
  ['G4', null, null, 'F4', 'D4', null, 'B3', null],
  // B: Chromatic dread
  ['G4', null, 'Eb5', null, 'D5', null, 'C5', null],
  ['G4', null, 'D5', null, 'C5', null, 'B4', null],
  ['G4', null, 'Bb4', 'D5', 'C5', null, 'Bb4', null],
  ['F4', null, 'A4', 'C5', 'Bb4', null, 'A4', null],
  ['Gs4', null, 'C5', null, 'Eb5', null, 'D5', 'C5'],
  ['F4', null, 'Gs4', 'C5', 'B4', null, 'Gs4', 'F4'],
  ['F4', null, 'B4', 'D5', 'C5', null, 'B4', 'Gs4'],
  ['G4', null, 'D4', 'G4', 'B4', null, null, null],
  // C: Deep vault
  ['C5', 'Eb5', 'G5', null, 'Fs5', 'G5', 'Eb5', 'C5'],
  ['Gs4', 'C5', 'Eb5', null, 'D5', 'C5', 'Gs4', null],
  ['Bb4', 'D5', 'F5', null, 'Eb5', 'D5', 'Bb4', null],
  ['C5', 'G4', 'Eb4', 'G4', 'C5', null, 'Bb4', 'G4'],
  ['F4', 'Gs4', 'C5', 'F5', 'Eb5', 'C5', 'Gs4', null],
  ['D5', 'C5', 'B4', 'Gs4', 'F4', 'Gs4', 'B4', null],
  ['G4', 'B4', 'D5', 'F5', 'Eb5', 'D5', 'B4', null],
  ['C5', null, 'G4', null, 'C4', null, null, null],
]);

const MASMORRA_HARMONY = flatBars([
  // A
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ['Eb4', null, null, null, 'G4', null, null, null],
  ['D4', null, null, null, 'Bb3', null, null, null],
  ['C4', null, null, null, 'Gs3', null, null, null],
  ['D4', null, null, null, 'G3', null, null, null],
  // A'
  ['G4', null, 'Eb4', null, 'Eb4', null, 'D4', null],
  ['F4', null, 'D4', null, 'B3', null, 'D4', null],
  ['Eb4', null, 'Gs4', null, 'Gs4', null, 'Eb4', null],
  ['D4', null, 'F4', null, 'Gs4', null, 'D4', null],
  ['Eb4', null, 'G4', null, 'Bb4', null, 'G4', null],
  ['Gs4', null, 'F4', null, 'C4', null, 'F4', null],
  ['D4', null, 'G4', null, 'G4', null, 'F4', null],
  ['D4', null, null, 'B3', 'G3', null, null, null],
  // B
  ['C4', null, 'G4', null, 'G4', null, 'Eb4', null],
  ['B3', null, 'G4', null, 'F4', null, 'D4', null],
  ['Bb3', null, 'D4', null, 'G4', null, 'D4', null],
  ['C4', null, 'F4', null, 'F4', null, 'C4', null],
  ['C4', null, 'Eb4', null, 'Gs4', null, 'Eb4', null],
  ['C4', null, 'F4', null, 'Gs4', null, 'C4', null],
  ['B3', null, 'D4', null, 'F4', null, 'D4', null],
  ['B3', null, 'G3', null, 'D4', null, null, null],
  // C
  ['G4', null, 'C5', null, 'C5', null, 'G4', null],
  ['Eb4', null, 'Gs4', null, 'Gs4', null, 'Eb4', null],
  ['F4', null, 'Bb4', null, 'Bb4', null, 'F4', null],
  ['G4', null, 'C4', null, 'G4', null, 'Eb4', null],
  ['C4', null, 'F4', null, 'Gs4', null, 'F4', null],
  ['F4', null, 'D4', null, 'B3', null, 'F4', null],
  ['B3', null, 'G4', null, 'G4', null, 'F4', null],
  ['G4', null, 'Eb4', null, 'G3', null, null, null],
]);

// =========================================================================
// 6. BATALHA — E Minor (FFVI "Decisive Battle" / Chrono Trigger Boss)
// =========================================================================
const BATALHA_CHORDS: string[][] = [
  // A: Urgent boss assault
  ['E3', 'G3', 'B3', 'E4'],
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['B2', 'Eb3', 'Fs3', 'B3'],
  ['E3', 'G3', 'B3', 'E4'],
  ['A2', 'E3', 'A3', 'C4'],
  ['C3', 'G3', 'C4', 'E4'],
  ['B2', 'Eb3', 'Fs3', 'B3'],
  // A': Double intensity
  ['E3', 'G3', 'B3', 'E4'],
  ['G3', 'B3', 'D4', 'G4'],
  ['A2', 'E3', 'A3', 'C4'],
  ['B2', 'Eb3', 'Fs3', 'B3'],
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['E3', 'G3', 'B3', 'E4'],
  ['B2', 'Eb3', 'Fs3', 'B3'],
  // B: Heroic counter-attack! (C -> D -> Em -> G -> Am -> B7)
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['E3', 'G3', 'B3', 'E4'],
  ['G3', 'B3', 'D4', 'G4'],
  ['A2', 'C3', 'E3', 'A3'],
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['B2', 'Eb3', 'Fs3', 'B3'],
  // C: Final showdown riff
  ['E3', 'G3', 'B3', 'E4'],
  ['C3', 'E3', 'G3', 'C4'],
  ['D3', 'Fs3', 'A3', 'D4'],
  ['E3', 'G3', 'B3', 'E4'],
  ['A2', 'C3', 'E3', 'A3'],
  ['C3', 'E3', 'G3', 'C4'],
  ['B2', 'Eb3', 'Fs3', 'B3'],
  ['E3', 'G3', 'B3', 'E4'],
];

const BATALHA_MELODY = flatBars([
  // A
  ['E5', 'E5', null, 'G5', 'Fs5', 'E5', 'B4', 'D5'],
  ['E5', null, 'C5', 'E5', 'G5', null, 'Fs5', 'E5'],
  ['Fs5', 'Fs5', null, 'A5', 'G5', 'Fs5', 'D5', 'E5'],
  ['Fs5', null, 'B4', 'Eb5', 'Fs5', 'G5', 'Fs5', 'Eb5'],
  ['E5', 'B4', 'E5', 'G5', 'B5', 'A5', 'G5', 'Fs5'],
  ['A5', 'E5', 'C5', 'E5', 'A5', null, 'G5', 'E5'],
  ['G5', 'E5', 'C5', 'G5', 'A5', 'G5', 'Fs5', 'E5'],
  ['Fs5', 'Fs5', 'Eb5', 'B4', 'Eb5', 'Fs5', 'B4', null],
  // A'
  ['B5', 'B5', 'A5', 'G5', 'E5', 'G5', 'B5', null],
  ['B5', 'A5', 'G5', 'D5', 'G5', 'A5', 'B5', 'A5'],
  ['A5', 'G5', 'E5', 'C5', 'E5', 'A5', 'C6', 'B5'],
  ['B5', 'Fs5', 'Eb5', 'Fs5', 'B5', null, 'A5', 'Fs5'],
  ['G5', 'C6', 'B5', 'G5', 'E5', 'G5', 'C6', null],
  ['A5', 'D6', 'C6', 'A5', 'Fs5', 'A5', 'D6', null],
  ['B5', 'E5', 'G5', 'B5', 'E6', 'D6', 'C6', 'B5'],
  ['B5', 'A5', 'Fs5', 'Eb5', 'B4', 'Eb5', 'Fs5', null],
  // B: Heroic turnaround
  ['C6', null, 'G5', 'E5', 'G5', 'A5', 'C6', null],
  ['D6', null, 'A5', 'Fs5', 'A5', 'B5', 'D6', null],
  ['E6', null, 'B5', 'G5', 'B5', 'A5', 'G5', 'Fs5'],
  ['D6', 'B5', 'G5', 'D5', 'G5', 'B5', 'D6', null],
  ['C6', 'A5', 'E5', 'A5', 'C6', 'B5', 'A5', 'G5'],
  ['G5', 'E5', 'C5', 'E5', 'G5', 'A5', 'C6', null],
  ['A5', 'Fs5', 'D5', 'Fs5', 'A5', 'B5', 'D6', 'C6'],
  ['B5', null, 'Fs5', 'Eb5', 'B4', 'Eb5', 'Fs5', 'A5'],
  // C: Final showdown
  ['E5', 'G5', 'B5', 'E6', 'D6', 'B5', 'G5', 'E5'],
  ['C6', 'G5', 'E5', 'C5', 'E5', 'G5', 'C6', 'B5'],
  ['A5', 'Fs5', 'D5', 'Fs5', 'A5', 'C6', 'B5', 'A5'],
  ['B5', 'G5', 'E5', 'B4', 'E5', 'G5', 'B5', null],
  ['C6', 'A5', 'E5', 'C5', 'E5', 'A5', 'C6', 'B5'],
  ['G5', 'E5', 'C5', 'G5', 'E6', 'D6', 'C6', 'B5'],
  ['B5', 'A5', 'Fs5', 'Eb5', 'Fs5', 'A5', 'B5', null],
  ['E6', null, 'B5', 'G5', 'E5', null, null, null],
]);

const BATALHA_HARMONY = flatBars([
  // A: power fifths & stabs
  ['B4', 'B4', null, 'E5', 'D5', 'B4', 'G4', 'B4'],
  ['C5', null, 'G4', 'C5', 'E5', null, 'D5', 'C5'],
  ['D5', 'D5', null, 'Fs5', 'E5', 'D5', 'A4', 'B4'],
  ['Eb5', null, 'Fs4', 'B4', 'Eb5', 'E5', 'Eb5', 'B4'],
  ['B4', 'G4', 'B4', 'E5', 'G5', 'Fs5', 'E5', 'D5'],
  ['E5', 'C5', 'A4', 'C5', 'E5', null, 'E5', 'C5'],
  ['E5', 'C5', 'G4', 'E5', 'F5', 'E5', 'D5', 'C5'],
  ['Eb5', 'Eb5', 'B4', 'Fs4', 'B4', 'Eb5', 'Fs4', null],
  // A'
  ['G5', 'G5', 'Fs5', 'E5', 'B4', 'E5', 'G5', null],
  ['G5', 'Fs5', 'D5', 'B4', 'D5', 'Fs5', 'G5', 'Fs5'],
  ['E5', 'E5', 'C5', 'A4', 'C5', 'E5', 'A5', 'G5'],
  ['Fs5', 'Eb5', 'B4', 'Eb5', 'Fs5', null, 'Fs5', 'Eb5'],
  ['E5', 'G5', 'G5', 'E5', 'C5', 'E5', 'G5', null],
  ['Fs5', 'A5', 'A5', 'Fs5', 'D5', 'Fs5', 'A5', null],
  ['G5', 'B4', 'E5', 'G5', 'B5', 'B5', 'A5', 'G5'],
  ['Fs5', 'Fs5', 'Eb5', 'B4', 'Fs4', 'B4', 'Eb5', null],
  // B: heroic brass
  ['G5', null, 'E5', 'C5', 'E5', 'F5', 'G5', null],
  ['A5', null, 'Fs5', 'D5', 'Fs5', 'G5', 'A5', null],
  ['B5', null, 'G5', 'E5', 'G5', 'Fs5', 'E5', 'D5'],
  ['B5', 'G5', 'D5', 'B4', 'D5', 'G5', 'B5', null],
  ['A5', 'E5', 'C5', 'E5', 'A5', 'G5', 'E5', 'E5'],
  ['E5', 'C5', 'G4', 'C5', 'E5', 'F5', 'G5', null],
  ['Fs5', 'D5', 'A4', 'D5', 'Fs5', 'G5', 'A5', 'A5'],
  ['Fs5', null, 'Eb5', 'B4', 'Fs4', 'B4', 'Eb5', 'Fs5'],
  // C: climax harmonies
  ['B4', 'E5', 'G5', 'B5', 'B5', 'G5', 'E5', 'B4'],
  ['G5', 'E5', 'C5', 'G4', 'C5', 'E5', 'G5', 'G5'],
  ['Fs5', 'D5', 'A4', 'D5', 'Fs5', 'A5', 'G5', 'Fs5'],
  ['G5', 'E5', 'B4', 'G4', 'B4', 'E5', 'G5', null],
  ['A5', 'E5', 'C5', 'A4', 'C5', 'E5', 'A5', 'G5'],
  ['E5', 'C5', 'G4', 'E5', 'C6', 'B5', 'A5', 'G5'],
  ['Fs5', 'Fs5', 'Eb5', 'B4', 'Eb5', 'Fs5', 'Fs5', null],
  ['B5', null, 'G5', 'E5', 'B4', null, null, null],
]);

const TRACK_PATTERNS: Record<TrackId, ScheduledTrackPattern> = {
  cidadela: {
    stepsPerBar: 8,
    chords: CIDADELA_CHORDS,
    melody: CIDADELA_MELODY,
    harmony: CIDADELA_HARMONY,
    bass: makeBassBars(CIDADELA_CHORDS, 'calm'),
    sections: makeSections([['intro', 8], ['main', 8], ['bridge', 8], ['climax', 8]]),
    arpStyle: 'harp',
    leadType: 'triangle',
    leadGain: 0.088,
    leadVibrato: 7,
    harmonyType: 'triangle',
    harmonyGain: 0.036,
    bassType: 'triangle',
    percussion: 'cidadela',
    padGain: 0.026,
    echoMix: 0.25,
  },
  taberna: {
    stepsPerBar: 8,
    chords: TABERNA_CHORDS,
    melody: TABERNA_MELODY,
    harmony: TABERNA_HARMONY,
    bass: makeBassBars(TABERNA_CHORDS, 'bounce'),
    sections: makeSections([['intro', 8], ['main', 8], ['bridge', 8], ['climax', 8]]),
    arpStyle: 'bounce',
    leadType: 'triangle',
    leadGain: 0.082,
    leadVibrato: 5,
    harmonyType: 'triangle',
    harmonyGain: 0.034,
    bassType: 'triangle',
    percussion: 'taberna',
    padGain: 0.018,
    echoMix: 0.16,
  },
  floresta: {
    stepsPerBar: 8,
    chords: FLORESTA_CHORDS,
    melody: FLORESTA_MELODY,
    harmony: FLORESTA_HARMONY,
    bass: makeBassBars(FLORESTA_CHORDS, 'drone'),
    sections: makeSections([['intro', 8], ['main', 8], ['bridge', 8], ['climax', 8]]),
    arpStyle: 'dreamy',
    leadType: 'sine',
    leadGain: 0.1,
    leadVibrato: 9,
    harmonyType: 'sine',
    harmonyGain: 0.042,
    bassType: 'sine',
    percussion: 'floresta',
    padGain: 0.03,
    echoMix: 0.34,
  },
  deserto: {
    stepsPerBar: 8,
    chords: DESERTO_CHORDS,
    melody: DESERTO_MELODY,
    harmony: DESERTO_HARMONY,
    bass: makeBassBars(DESERTO_CHORDS, 'exotic'),
    sections: makeSections([['intro', 8], ['main', 8], ['bridge', 8], ['climax', 8]]),
    arpStyle: 'exotic',
    leadType: 'sawtooth',
    leadGain: 0.038,
    leadVibrato: 11,
    harmonyType: 'triangle',
    harmonyGain: 0.032,
    bassType: 'triangle',
    percussion: 'deserto',
    padGain: 0.022,
    echoMix: 0.28,
  },
  masmorra: {
    stepsPerBar: 8,
    chords: MASMORRA_CHORDS,
    melody: MASMORRA_MELODY,
    harmony: MASMORRA_HARMONY,
    bass: makeBassBars(MASMORRA_CHORDS, 'creep'),
    sections: makeSections([['intro', 8], ['main', 8], ['bridge', 8], ['climax', 8]]),
    arpStyle: 'creep',
    leadType: 'square',
    leadGain: 0.028,
    leadVibrato: 6,
    harmonyType: 'triangle',
    harmonyGain: 0.028,
    bassType: 'sawtooth',
    percussion: 'masmorra',
    padGain: 0.024,
    echoMix: 0.35,
  },
  batalha: {
    stepsPerBar: 8,
    chords: BATALHA_CHORDS,
    melody: BATALHA_MELODY,
    harmony: BATALHA_HARMONY,
    bass: makeBassBars(BATALHA_CHORDS, 'march'),
    sections: makeSections([['main', 16], ['bridge', 8], ['climax', 8]]),
    arpStyle: 'march',
    leadType: 'sawtooth',
    leadGain: 0.042,
    leadVibrato: 6,
    harmonyType: 'sawtooth',
    harmonyGain: 0.02,
    bassType: 'sawtooth',
    percussion: 'batalha',
    padGain: 0.02,
    echoMix: 0.18,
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
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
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
      // Warm SPC700-inspired master lowpass smoothing harsh high harmonics
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 3000;
      this.musicFilter.Q.value = 0.55;

      // Lush SNES-style warm hall echo bus (Delay + Feedback + lowpass damping)
      this.echoDelay = this.ctx.createDelay(1.0);
      this.echoDelay.delayTime.value = 0.28;
      this.echoFilter = this.ctx.createBiquadFilter();
      this.echoFilter.type = 'lowpass';
      this.echoFilter.frequency.value = 1750;
      this.echoFeedback = this.ctx.createGain();
      this.echoFeedback.gain.value = 0.28;
      this.echoWet = this.ctx.createGain();
      this.echoWet.gain.value = 0.24;

      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();

      // Dry path
      this.musicBus.connect(this.musicFilter);
      this.musicFilter.connect(this.masterGain);

      // Wet echo path
      this.musicBus.connect(this.echoDelay);
      this.echoDelay.connect(this.echoFilter);
      this.echoFilter.connect(this.echoFeedback);
      this.echoFeedback.connect(this.echoDelay);
      this.echoFilter.connect(this.echoWet);
      this.echoWet.connect(this.masterGain);

      this.sfxBus.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Build reusable soft noise buffer for drums/percussion
      const len = this.ctx.sampleRate * 0.45;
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

  private applyEchoForTrack(trackId: TrackId) {
    if (!this.ctx || !this.echoWet || !this.echoDelay) return;
    const pat = TRACK_PATTERNS[trackId];
    const track = MUSIC_TRACKS.find((t) => t.id === trackId) || MUSIC_TRACKS[0];
    // Sync dotted-eighth echo feel to the track tempo for true SNES shimmer
    const beatSec = 60 / track.bpm;
    const targetDelay = Math.max(0.18, Math.min(0.42, beatSec * 0.5));
    const now = this.ctx.currentTime;
    try {
      this.echoDelay.delayTime.setTargetAtTime(targetDelay, now, 0.15);
      this.echoWet.gain.setTargetAtTime(pat.echoMix, now, 0.25);
    } catch {
      // ignore
    }
  }

  private applyGainSettings(immediate = false) {
    if (!this.ctx || !this.masterGain || !this.musicBus || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const targetMaster = this.state.muted ? 0 : 1;
    const targetMusic = this.state.musicMuted || !this.state.musicPlaying ? 0 : this.state.musicVolume * 0.82;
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
    this.applyEchoForTrack(this.state.currentTrackId);
    if (this.state.musicPlaying && this.schedulerTimer === null) {
      this.startScheduler();
    }
  }

  private swapTrackGain(gentle = false): GainNode | null {
    if (!this.ctx || !this.musicBus) return null;
    const now = this.ctx.currentTime;
    const fadeOutSec = gentle ? 0.72 : 0.18;
    const fadeInSec = gentle ? 0.55 : 0.14;
    if (this.currentTrackGain) {
      const old = this.currentTrackGain;
      try {
        old.gain.cancelScheduledValues(now);
        old.gain.setValueAtTime(old.gain.value, now);
        old.gain.linearRampToValueAtTime(0.0001, now + fadeOutSec);
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        try {
          old.disconnect();
        } catch {
          // ignore
        }
      }, Math.round(fadeOutSec * 1000) + 180);
    }
    const fresh = this.ctx.createGain();
    fresh.gain.setValueAtTime(0.0001, now);
    fresh.gain.linearRampToValueAtTime(1, now + fadeInSec);
    fresh.connect(this.musicBus);
    this.currentTrackGain = fresh;
    return fresh;
  }

  private startScheduler() {
    if (this.schedulerTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.swapTrackGain(true);
    this.applyEchoForTrack(this.state.currentTrackId);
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
        this.currentTrackGain.gain.setTargetAtTime(0.0001, now, 0.06);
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
    while (this.nextNoteTime < this.ctx.currentTime + 0.3) {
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
      if (Math.abs(nextProgress - this.state.progress) > 0.01) {
        this.state.progress = nextProgress;
        this.emit();
      }
    }
  }

  private handleTrackLoopComplete() {
    const mode = this.state.playbackMode;
    if (mode === 'loop') return;
    // Each track is now a full 32-bar composition (~60–100s per loop).
    // Play 2 full cycles (~2 to 3.5 minutes) before smoothly fading to the next theme!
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
    attack = 0.02,
    releaseRatio = 0.65,
    vibratoCents = 0
  ) {
    if (!this.ctx || !this.currentTrackGain || !Number.isFinite(freq)) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    let lfo: OscillatorNode | null = null;
    let lfoGain: GainNode | null = null;
    // Gentle vibrato on expressive held lead notes (classic SNES flute/string warmth)
    if (vibratoCents > 0 && duration >= 0.34) {
      lfo = this.ctx.createOscillator();
      lfoGain = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 5.2;
      lfoGain.gain.setValueAtTime(0, time);
      lfoGain.gain.linearRampToValueAtTime(vibratoCents, time + Math.min(0.22, duration * 0.4));
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
    }

    const releaseStart = Math.max(time + attack + 0.01, time + duration * (1 - releaseRatio));
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + attack);
    gain.gain.setValueAtTime(volume * 0.8, releaseStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.04);

    osc.connect(gain);
    gain.connect(this.currentTrackGain);
    osc.start(time);
    if (lfo) lfo.start(time);
    const stopAt = time + duration + 0.06;
    osc.stop(stopAt);
    if (lfo) lfo.stop(stopAt);
  }

  private playDrum(kind: 'kick' | 'snare' | 'hat' | 'frame' | 'timpani', time: number, volume: number) {
    if (!this.ctx || !this.currentTrackGain) return;
    if (kind === 'kick' || kind === 'frame' || kind === 'timpani') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const startF = kind === 'kick' ? 132 : kind === 'timpani' ? 112 : 172;
      const endF = kind === 'kick' ? 40 : kind === 'timpani' ? 54 : 78;
      const dur = kind === 'timpani' ? 0.34 : kind === 'kick' ? 0.16 : 0.12;
      osc.frequency.setValueAtTime(startF, time);
      osc.frequency.exponentialRampToValueAtTime(endF, time + dur);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(volume, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain);
      gain.connect(this.currentTrackGain);
      osc.start(time);
      osc.stop(time + dur + 0.03);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = kind === 'snare' ? 'bandpass' : 'highpass';
    filter.frequency.value = kind === 'snare' ? 1550 : 5400;
    const gain = this.ctx.createGain();
    const dur = kind === 'snare' ? 0.1 : 0.042;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.currentTrackGain);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private getNoteSustain(arr: Array<string | null>, step: number, maxSpan = 6): number {
    let span = 1;
    const len = arr.length;
    while (span < maxSpan && arr[(step + span) % len] === null) {
      span++;
    }
    return span;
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
    const section = pattern.sections[barIdx % pattern.sections.length] || 'main';
    const chord = pattern.chords[barIdx % pattern.chords.length];
    const sectionBoost =
      section === 'climax' ? 1.12 : section === 'bridge' ? 1.04 : section === 'intro' ? 0.92 : 1.0;

    // 1. Lead melody with natural legato sustain + gentle SNES vibrato
    const melNote = pattern.melody[step % pattern.melody.length];
    if (melNote && NOTE_FREQ[melNote]) {
      const span = this.getNoteSustain(pattern.melody, step, 5);
      const dur = span === 1 ? stepDur * 0.92 : stepDur * (span - 0.12);
      const attack = pattern.leadType === 'sine' ? 0.032 : 0.02;
      this.playMusicNote(
        NOTE_FREQ[melNote],
        time,
        dur,
        pattern.leadType,
        pattern.leadGain * sectionBoost,
        attack,
        0.58,
        pattern.leadVibrato
      );
    }

    // 2. Counter-melody / soaring harmony voice (builds arrangement across A' / B / C!)
    const harmNote = pattern.harmony[step % pattern.harmony.length];
    if (harmNote && NOTE_FREQ[harmNote]) {
      const span = this.getNoteSustain(pattern.harmony, step, 4);
      const dur = span === 1 ? stepDur * 0.9 : stepDur * (span - 0.14);
      this.playMusicNote(
        NOTE_FREQ[harmNote],
        time,
        dur,
        pattern.harmonyType,
        pattern.harmonyGain * sectionBoost,
        0.026,
        0.65,
        pattern.harmonyType === 'sine' ? 6 : 0
      );
    }

    // 3. Bass voice
    const bassNote = pattern.bass[step % pattern.bass.length];
    if (bassNote && NOTE_FREQ[bassNote]) {
      const dur = pattern.percussion === 'batalha' ? stepDur * 0.85 : stepDur * 2.4;
      const vol = pattern.bassType === 'sawtooth' ? 0.038 : 0.085;
      this.playMusicNote(NOTE_FREQ[bassNote], time, dur, pattern.bassType, vol * sectionBoost, 0.015, 0.65);
    }

    // 4. Lush harp/lute arpeggios + warm sustained SNES string pad
    if (chord && chord.length > 0) {
      let arpNote: string | null = null;
      if (pattern.arpStyle === 'harp') {
        if (section === 'intro' ? beatInBar % 2 === 0 : true) {
          arpNote = chord[beatInBar % chord.length];
        }
      } else if (pattern.arpStyle === 'bounce') {
        arpNote = beatInBar % 2 === 1 ? chord[(beatInBar + 1) % chord.length] : chord[0];
      } else if (pattern.arpStyle === 'dreamy') {
        if (beatInBar === 0 || beatInBar === 2 || beatInBar === 4 || beatInBar === 6) {
          arpNote = chord[(beatInBar / 2) % chord.length];
        } else if (section === 'bridge' || section === 'climax') {
          arpNote = chord[(beatInBar + 1) % chord.length];
        }
      } else if (pattern.arpStyle === 'exotic') {
        if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6 || (section === 'climax' && beatInBar === 4)) {
          arpNote = chord[beatInBar % chord.length];
        }
      } else if (pattern.arpStyle === 'creep') {
        if (beatInBar === 0 || beatInBar === 4 || (section !== 'intro' && beatInBar === 6)) {
          arpNote = chord[(beatInBar / 2) % chord.length];
        }
      } else if (pattern.arpStyle === 'march' && beatInBar % 2 === 0) {
        arpNote = chord[(beatInBar / 2) % chord.length];
      }

      if (arpNote && NOTE_FREQ[arpNote]) {
        const arpVol = section === 'climax' ? 0.036 : section === 'intro' ? 0.028 : 0.032;
        const arpDur = pattern.arpStyle === 'dreamy' || pattern.arpStyle === 'creep' ? stepDur * 2.8 : stepDur * 1.45;
        this.playMusicNote(NOTE_FREQ[arpNote], time, arpDur, 'triangle', arpVol, 0.012, 0.72);
      }

      // Warm multi-note string/choir pad on bar downbeat (iconic SNES hall bed)
      if (beatInBar === 0) {
        const padDur = stepDur * pattern.stepsPerBar * 0.98;
        const padVol = pattern.padGain * (section === 'climax' ? 1.18 : section === 'bridge' ? 1.1 : 0.92);
        const padNotes = section === 'intro' ? [chord[1]] : [chord[1], chord[2]].filter(Boolean);
        for (const pn of padNotes) {
          if (NOTE_FREQ[pn]) {
            this.playMusicNote(NOTE_FREQ[pn], time, padDur, 'sine', padVol, 0.18, 0.35);
          }
        }
      }
    }

    // 5. Evolving percussion groove per section
    if (pattern.percussion === 'cidadela') {
      if (section !== 'intro') {
        if (beatInBar === 0) this.playDrum('frame', time, 0.048);
        if (beatInBar === 4) this.playDrum('hat', time, 0.02);
        if ((section === 'bridge' || section === 'climax') && beatInBar === 6) {
          this.playDrum('frame', time, 0.032);
        }
      } else if (beatInBar === 0 && barIdx % 2 === 0) {
        this.playDrum('frame', time, 0.03);
      }
    } else if (pattern.percussion === 'taberna') {
      if (beatInBar === 0 || beatInBar === 4) this.playDrum('frame', time, 0.082);
      if (beatInBar === 2 || beatInBar === 6) this.playDrum('snare', time, section === 'climax' ? 0.044 : 0.034);
      if (beatInBar === 7 && section !== 'intro') this.playDrum('frame', time, 0.045);
      if ((section === 'bridge' || section === 'climax') && beatInBar % 2 === 1) {
        this.playDrum('hat', time, 0.018);
      }
    } else if (pattern.percussion === 'floresta') {
      if (section === 'climax' && beatInBar === 0) this.playDrum('frame', time, 0.034);
      if (section === 'climax' && beatInBar === 4) this.playDrum('hat', time, 0.014);
    } else if (pattern.percussion === 'deserto') {
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6) this.playDrum('frame', time, 0.075);
      if (beatInBar === 2 || beatInBar === 5) this.playDrum('snare', time, section === 'climax' ? 0.036 : 0.026);
      if (section === 'bridge' && beatInBar === 4) this.playDrum('timpani', time, 0.06);
    } else if (pattern.percussion === 'masmorra') {
      if (beatInBar === 0) this.playDrum('timpani', time, section === 'climax' ? 0.095 : 0.072);
      if (section !== 'intro' && beatInBar === 5) this.playDrum('frame', time, 0.044);
      if (section === 'climax' && beatInBar === 6) this.playDrum('timpani', time, 0.055);
    } else if (pattern.percussion === 'batalha') {
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 4 || beatInBar === 6) {
        this.playDrum('kick', time, 0.11);
      }
      if (beatInBar === 2 || beatInBar === 6) this.playDrum('snare', time, 0.052);
      if (beatInBar % 2 === 1) this.playDrum('hat', time, 0.022);
      if (section === 'climax' && beatInBar === 0 && barIdx % 2 === 0) {
        this.playDrum('timpani', time, 0.09);
      }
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
      this.swapTrackGain(!userInitiated);
      this.applyEchoForTrack(id);
      this.nextNoteTime = this.ctx.currentTime + (userInitiated ? 0.08 : 0.22);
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
