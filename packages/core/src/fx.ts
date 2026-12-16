/**
 * rekordbox Beat FX list, beat periods and presets (port of minilab_specific/fx_presets.py).
 */

/** Every Beat FX in the order rekordbox cycles through them. */
export const FX_NAMES = [
  "DELAY",
  "ECHO",
  "SPIRAL",
  "REVERB",
  "REV DELAY",
  "MT DELAY",
  "UP ECHO",
  "DOWN ECHO",
  "TRANS",
  "PAN",
  "FILTER",
  "FLANGER",
  "PHASER",
  "SLIP ROLL",
  "ROLL",
  "REV ROLL",
  "ROBOT",
  "PITCH",
  "ENIGMA JET",
  "MOBIUS SAW",
  "MOBIUS TRU",
  "LOW CUTE ECHO",
  "PING PONG",
  "HELIX",
  "VINYL BRAKE",
  "STRETCH",
  "BPF ECHO",
  "NOISE",
  "SPIRAL UP",
  "REVERB UP",
  "HPF ECHO",
  "LPF ECHO",
  "CRUSH ECHO",
  "SPIRAL DOWN",
  "REVERB DOWN",
] as const;
export type FxName = (typeof FX_NAMES)[number];

export const BEAT_PERIODS = [
  "1/16",
  "1/8",
  "1/4",
  "1/2",
  "3/4",
  "1",
  "2",
  "4",
  "8",
  "16",
  // reverb decay, not a beat period
  "1%",
  "10%",
  "25%",
  "50%",
  "75%",
  "90%",
  "100%",
] as const;
export type BeatPeriod = (typeof BEAT_PERIODS)[number];

export type PresetEntry = readonly [FxName, BeatPeriod];
export type Preset = readonly [PresetEntry, PresetEntry, PresetEntry];

export interface FxConfig {
  /** FX reachable with the stepped knob, in rekordbox order. */
  availableFx: FxName[];
  /** Beat periods rekordbox offers for each FX (FX without an entry: every period). */
  beatPeriods: Partial<Record<FxName, BeatPeriod[]>>;
  /** Start state of FX1 (preset 1) and FX2 (preset 2), slots 1-3. */
  presets: [Preset, Preset];
}

const BEATS_16_TO_8: BeatPeriod[] = ["1/16", "1/8", "1/4", "1/2", "3/4", "1", "2", "4", "8"];

export const DEFAULT_FX_CONFIG: FxConfig = {
  availableFx: ["DELAY", "ECHO", "REVERB", "TRANS", "ROLL"],
  beatPeriods: {
    DELAY: BEATS_16_TO_8,
    ECHO: BEATS_16_TO_8,
    REVERB: ["1%", "10%", "25%", "50%", "75%", "90%", "100%"],
    TRANS: ["1/16", "1/8", "1/4", "1/2", "1", "2", "4", "8", "16"],
    ROLL: ["1/16", "1/8", "1/4", "1/2", "1", "2", "4", "8"],
  },
  presets: [
    [
      ["TRANS", "1"],
      ["REVERB", "50%"],
      ["ROLL", "4"],
    ],
    [
      ["TRANS", "1/2"],
      ["ECHO", "2"],
      ["ROLL", "8"],
    ],
  ],
};

/** Beat periods of `fx`; every period when the config has none (fx_presets.py fallback). */
export function beatPeriodsOf(config: FxConfig, fx: FxName): readonly BeatPeriod[] {
  return config.beatPeriods[fx] ?? BEAT_PERIODS;
}

/**
 * How many rekordbox steps (one per FX in the full list) separate `current` from the next
 * available FX, forwards or backwards.
 */
export function stepsUntilNextAvailableFx(config: FxConfig, current: FxName, backward = false): number {
  const i = FX_NAMES.indexOf(current);
  if (i < 0) throw new Error(`Unknown FX value: ${current}`);
  const n = FX_NAMES.length;
  for (let step = 1; step <= n; step++) {
    const next = FX_NAMES[(((i + (backward ? -step : step)) % n) + n) % n];
    if (config.availableFx.includes(next)) return step;
  }
  throw new Error("No available FX configured.");
}

/** Sorts and de-duplicates a list of FX into rekordbox order. */
export function inRekordboxOrder(fx: readonly FxName[]): FxName[] {
  return FX_NAMES.filter((name) => fx.includes(name));
}
