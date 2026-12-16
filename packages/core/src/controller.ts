/**
 * Arturia MiniLab 3 notes and controls, as configured for RekordJog
 * (port of minilab_specific/controller_notes.py).
 */
export const SHIFT_NOTE = 9;

/** The 8 pads: 1-4 assign FX1 to decks 1-4, 5-8 assign FX2 to decks 1-4. */
export const PAD_NOTES = [36, 37, 38, 39, 40, 41, 42, 43] as const;

/** Keys that switch the three slots of FX1 and FX2 on and off. */
export const FX_ACTIVATE_NOTES = [48, 50, 52, 69, 71, 72] as const;

export const SEMITONE_DOWN_NOTE = 49;
export const SEMITONE_UP_NOTE = 51;

/** Knobs driving the level of FX1 slots 1-3 then FX2 slots 1-3. */
export const KNOB_CONTROLS = [74, 71, 76, 93, 18, 19] as const;

/** Keys 53-68 trigger sampler slots 1-16. */
export const SAMPLE_NOTES = Array.from({ length: 16 }, (_, i) => 53 + i);

export const SAMPLER_VOLUME_SWITCH = 70;

/** Faders: vocal, instrumental, drums part isolators. */
export const FADERS_ISO_VOLUME = [82, 83, 85] as const;

export const STEPPED_KNOB_CONTROL = 114;
export const STEPPED_KNOB_CONTROL_SHIFT = 112;
export const STEPPED_KNOB_LEFT_VALUES = [61, 62] as const;
export const STEPPED_KNOB_RIGHT_VALUES = [65, 66] as const;

/** Notes sent to rekordbox (see midi_mappings/Minilab3.csv). */
export const FX_SELECT_BACK_NOTE_OFFSET = 0;
export const FX_SELECT_FORWARD_NOTE_OFFSET = 30;
export const FX_BEAT_DOWN_NOTE_OFFSET = 80;
export const FX_BEAT_UP_NOTE_OFFSET = 90;

export type Rgb = readonly [number, number, number];

/** Pad colours (MIDI 0x00-0x7F per channel). */
export const COLORS = {
  DARK: [0x00, 0x00, 0x00],
  WHITE: [0x7f, 0x7f, 0x7f],
  YELLOW: [0x7f, 0x6a, 0x00],
  ORANGE: [0x7f, 0x40, 0x00],
  RED: [0x7f, 0x00, 0x00],
  LIGHT_BLUE: [0x00, 0x7f, 0x7f],
  BLUE: [0x00, 0x20, 0x7f],
  DARK_BLUE: [0x00, 0x00, 0x7f],
  GREEN: [0x00, 0x7f, 0x00],
} as const satisfies Record<string, Rgb>;
