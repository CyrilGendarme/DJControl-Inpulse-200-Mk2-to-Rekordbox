/**
 * Controller state: pad assignments, FX slots, sampler volume, and what the MiniLab 3 shows
 * (pad colours, screen). Port of minilab_specific/state_machine.py.
 */
import {
  COLORS,
  FX_ACTIVATE_NOTES,
  KNOB_CONTROLS,
  PAD_NOTES,
  SAMPLE_NOTES,
  SAMPLER_VOLUME_SWITCH,
  type Rgb,
} from "./controller";
import { beatPeriodsOf, type BeatPeriod, type FxConfig, type FxName, type Preset } from "./fx";
import type { MidiBytes, MidiMessage } from "./midi";
import { initSysex, padColorSysex, showTextSysex } from "./sysex";

/** Starts a timer; returns a function that cancels it. */
export type Scheduler = (ms: number, fn: () => void) => () => void;

export const realScheduler: Scheduler = (ms, fn) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

/** How long a temporary screen message stays before the next one (or the base screen). */
export const SCREEN_MESSAGE_MS = 1000;

export class FxSlot {
  isActive = false;
  fxName: FxName;
  beatPeriod: BeatPeriod;
  /** Last knob position (0-127), for the app's display only. */
  level: number | null = null;
  private beatByFx = new Map<FxName, BeatPeriod>();

  constructor(
    private config: FxConfig,
    fxName?: FxName,
    beatPeriod?: BeatPeriod,
  ) {
    this.fxName = fxName ?? config.availableFx[0];
    this.beatPeriod = beatPeriod ?? "1/16";
    this.normalize(true);
  }

  private remember() {
    if (beatPeriodsOf(this.config, this.fxName).includes(this.beatPeriod)) this.beatByFx.set(this.fxName, this.beatPeriod);
  }

  /** The beat period last used with this FX on this slot, else the FX minimum. */
  normalize(preferCurrentIfValid = false): BeatPeriod {
    const periods = beatPeriodsOf(this.config, this.fxName);
    const saved = this.beatByFx.get(this.fxName);
    if (saved !== undefined && periods.includes(saved)) this.beatPeriod = saved;
    else if (!(preferCurrentIfValid && periods.includes(this.beatPeriod))) this.beatPeriod = periods[0];
    this.beatByFx.set(this.fxName, this.beatPeriod);
    return this.beatPeriod;
  }

  private move(delta: 1 | -1) {
    const fx = this.config.availableFx;
    const i = fx.indexOf(this.fxName);
    if (i < 0) {
      this.fxName = delta > 0 ? fx[0] : fx[fx.length - 1];
    } else {
      this.remember();
      this.fxName = fx[(i + delta + fx.length) % fx.length];
    }
    this.normalize();
    return this.fxName;
  }
  upOneEffect = () => this.move(1);
  downOneEffect = () => this.move(-1);

  private moveBeat(delta: 1 | -1) {
    const periods = beatPeriodsOf(this.config, this.fxName);
    const i = periods.indexOf(this.beatPeriod);
    this.beatPeriod = i < 0 ? periods[0] : periods[Math.min(Math.max(i + delta, 0), periods.length - 1)];
    this.beatByFx.set(this.fxName, this.beatPeriod);
    return this.beatPeriod;
  }
  upOneBeatPeriod = () => this.moveBeat(1);
  downOneBeatPeriod = () => this.moveBeat(-1);

  get description() {
    return `${this.fxName} (${this.beatPeriod})`;
  }
}

export interface ScreenLines {
  /** Top line of the MiniLab 3 screen. */
  top: string;
  bottom: string;
}

export class ControllerState {
  /** Pads 1-4: FX1 on decks 1-4; pads 5-8: FX2 on decks 1-4. */
  pads = [true, false, false, false, false, true, false, false];
  fx1: FxSlot[];
  fx2: FxSlot[];
  samplerVolumeOn = true;
  padColors: Rgb[] = [];
  screen: ScreenLines = { top: "", bottom: "" };

  private queue: [string, string][] = [];
  private cancelTimer: (() => void) | null = null;

  constructor(
    readonly config: FxConfig,
    private toController: (bytes: MidiBytes) => void,
    private schedule: Scheduler = realScheduler,
    private onChange: () => void = () => {},
  ) {
    this.fx1 = this.slotsFromPreset(config.presets[0]);
    this.fx2 = this.slotsFromPreset(config.presets[1]);
  }

  private slotsFromPreset(preset: Preset) {
    return preset.map(([fx, beat]) => new FxSlot(this.config, fx, beat));
  }

  /** Initial SysEx, pad colours and screen (StateMachine.__init__). */
  start() {
    this.toController(initSysex());
    this.setPadLights();
    this.setBaseScreen();
  }

  close() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.queue = [];
  }

  get slots() {
    return [...this.fx1, ...this.fx2];
  }
  get activeFx1Channels() {
    return this.pads.slice(0, 4);
  }
  get activeFxSlots() {
    return this.slots.map((s) => s.isActive);
  }

  switchPad(index: number) {
    if (index < 0 || index >= this.pads.length) throw new Error(`Invalid pad index: ${index}`);
    this.pads[index] = !this.pads[index];
    this.setPadLights();
    this.setBaseScreen();
  }

  switchFxSlot(unit: 1 | 2, slot: number) {
    const s = (unit === 1 ? this.fx1 : this.fx2)[slot];
    s.isActive = !s.isActive;
    this.setPadLights();
    this.setBaseScreen();
  }

  setPadLights() {
    const n1 = this.fx1.filter((s) => s.isActive).length;
    const n2 = this.fx2.filter((s) => s.isActive).length;
    const fx1Colors = [COLORS.WHITE, COLORS.YELLOW, COLORS.ORANGE, COLORS.RED];
    const fx2Colors = [COLORS.WHITE, COLORS.LIGHT_BLUE, COLORS.BLUE, COLORS.DARK_BLUE];
    this.padColors = this.pads.map((on, i) => (!on ? COLORS.DARK : i < 4 ? fx1Colors[n1] : fx2Colors[n2]));
    this.padColors.forEach((c, i) => this.toController(padColorSysex(i + 1, c[0], c[1], c[2])));
    this.onChange();
  }

  private show(line1: string, line2: string) {
    this.toController(showTextSysex(line1, line2));
    // the MiniLab shows the second argument on its top line
    this.screen = { top: line2, bottom: line1 };
    this.onChange();
  }

  baseScreenLines(): [string, string] {
    const letter = (s: FxSlot) => s.fxName.slice(0, 1) || "_";
    const fx1 = this.fx1.map((s) => (s.isActive ? `${letter(s)} ` : "_")).join("");
    const fx2 = this.fx2.map((s) => (s.isActive ? ` ${letter(s)}` : "_")).join("");
    const pad = (on: boolean) => `[${on ? "X" : " "}]`;
    const pads = `${this.pads.slice(0, 4).map(pad).join("")} ${this.pads.slice(4).map(pad).join("")}`;
    return [`${fx1}    ${fx2}`, pads];
  }

  setBaseScreen() {
    this.show(...this.baseScreenLines());
  }

  private showNextOrBase() {
    const next = this.queue.shift();
    if (!next) {
      this.cancelTimer = null;
      this.setBaseScreen();
      return;
    }
    this.show(next[0], next[1]);
    this.cancelTimer = this.schedule(SCREEN_MESSAGE_MS, () => this.showNextOrBase());
  }

  /** Shows a message for a second (after the ones already waiting, unless clearPile), then the base screen. */
  flash(line1: string, line2: string, clearPile = false) {
    if (clearPile) {
      this.queue = [];
      this.cancelTimer?.();
      this.cancelTimer = null;
    }
    this.queue.push([line1, line2]);
    if (this.cancelTimer === null) this.showNextOrBase();
  }

  static knobBar(value: number) {
    const percent = Math.trunc((value / 127) * 100);
    const bars = Math.trunc((percent / 100) * 13);
    return `${"I".repeat(bars * 2)}${"-".repeat(13 - bars)}   ${String(percent).padStart(3, "0")}`;
  }

  /** Updates lights and screen after a message from the controller (ims_to_playback). */
  playback(m: MidiMessage) {
    if (m.type === "note_off" && m.note === SAMPLER_VOLUME_SWITCH) {
      this.samplerVolumeOn = !this.samplerVolumeOn;
      this.onChange();
    } else if (m.type === "note_off" && (PAD_NOTES as readonly number[]).includes(m.note)) {
      this.switchPad(m.note - PAD_NOTES[0]);
    } else if (m.type === "note_on" && (FX_ACTIVATE_NOTES as readonly number[]).includes(m.note)) {
      const i = FX_ACTIVATE_NOTES.indexOf(m.note as (typeof FX_ACTIVATE_NOTES)[number]);
      this.switchFxSlot(i < 3 ? 1 : 2, i % 3);
    } else if (m.type === "control_change" && (KNOB_CONTROLS as readonly number[]).includes(m.control)) {
      const i = KNOB_CONTROLS.indexOf(m.control as (typeof KNOB_CONTROLS)[number]);
      const slot = this.slots[i];
      slot.level = m.value;
      this.flash(ControllerState.knobBar(m.value), slot.description, true);
    } else if (m.type === "note_on" && SAMPLE_NOTES.includes(m.note)) {
      this.flash(`SAMPLE ${m.note - 52}`, "");
    }
  }

  /** Stepped knob: next/previous FX (or beat period with shift) on every active slot. */
  steppedKnobTurn(right: boolean, shift: boolean) {
    const units: [1 | 2, FxSlot[]][] = [
      [1, this.fx1],
      [2, this.fx2],
    ];
    for (const [unit, slots] of units) {
      slots.forEach((s, i) => {
        if (!s.isActive) return;
        if (shift) right ? s.upOneBeatPeriod() : s.downOneBeatPeriod();
        else right ? s.upOneEffect() : s.downOneEffect();
        this.flash(`FX ${unit} - ${i + 1}`, s.description, true);
      });
    }
  }
}
