/**
 * The MiniLab 3 → rekordbox bridge: what each controller message becomes on the virtual port,
 * and how it updates the controller state. Port of the main loop of Arturia_Minilab3.py.
 */
import {
  FADERS_ISO_VOLUME,
  FX_BEAT_DOWN_NOTE_OFFSET,
  FX_BEAT_UP_NOTE_OFFSET,
  FX_SELECT_BACK_NOTE_OFFSET,
  FX_SELECT_FORWARD_NOTE_OFFSET,
  SAMPLER_VOLUME_SWITCH,
  SEMITONE_DOWN_NOTE,
  SEMITONE_UP_NOTE,
  STEPPED_KNOB_CONTROL,
  STEPPED_KNOB_CONTROL_SHIFT,
  STEPPED_KNOB_LEFT_VALUES,
  STEPPED_KNOB_RIGHT_VALUES,
} from "./controller";
import { stepsUntilNextAvailableFx, type FxConfig } from "./fx";
import { controlChange, noteOn, parseMidi, toBytes, type MidiBytes, type MidiMessage } from "./midi";
import { ControllerState, realScheduler, type Scheduler } from "./state";

export interface BridgeOutputs {
  /** The virtual port rekordbox listens to. */
  toRekordbox(bytes: MidiBytes): void;
  /** The MiniLab 3 itself (pad lights, screen). */
  toController(bytes: MidiBytes): void;
}

export class Bridge {
  readonly state: ControllerState;

  constructor(
    readonly config: FxConfig,
    private out: BridgeOutputs,
    schedule: Scheduler = realScheduler,
    onChange: () => void = () => {},
  ) {
    this.state = new ControllerState(config, (b) => out.toController(b), schedule, onChange);
  }

  start() {
    this.state.start();
  }

  stop() {
    this.state.close();
  }

  /** Handles one message from the MiniLab 3. */
  handle(bytes: ArrayLike<number>) {
    const m = parseMidi(bytes);
    if (m.type === "sysex") return;
    const send = (b: MidiBytes) => this.out.toRekordbox(b);
    const st = this.state;

    if (m.type === "control_change") {
      if ((FADERS_ISO_VOLUME as readonly number[]).includes(m.control)) {
        // one control per deck with FX1 assigned: vocal 22/27/32/37, inst 23/..., drums 25/...
        st.activeFx1Channels.forEach((on, i) => on && send(toBytes({ ...m, control: m.control - 80 + 20 + 5 * i })));
      } else if (m.control === STEPPED_KNOB_CONTROL) {
        this.steppedKnob(m.value, false);
      } else if (m.control === STEPPED_KNOB_CONTROL_SHIFT) {
        this.steppedKnob(m.value, true);
      } else {
        send(toBytes(m));
      }
    } else if (m.type === "note_on") {
      if (m.note === SEMITONE_DOWN_NOTE || m.note === SEMITONE_UP_NOTE) {
        const base = m.note === SEMITONE_DOWN_NOTE ? 10 : 20;
        st.activeFx1Channels.forEach((on, i) => on && send(toBytes({ ...m, note: base + i + 1 })));
      } else if (m.note === SAMPLER_VOLUME_SWITCH) {
        send(controlChange(20, st.samplerVolumeOn ? 127 : 0));
        send(toBytes(m));
      } else {
        send(toBytes(m));
      }
    }
    // note_off and everything else only update the state
    st.playback(m);
  }

  /** Stepped knob: rekordbox has no "next available FX", so step over the unavailable ones. */
  private steppedKnob(value: number, shift: boolean) {
    const right = (STEPPED_KNOB_RIGHT_VALUES as readonly number[]).includes(value);
    const left = (STEPPED_KNOB_LEFT_VALUES as readonly number[]).includes(value);
    if (!right && !left) return;
    const slots = this.state.slots;
    const active = slots.map((s) => s.isActive);
    const before = slots.map((s) => s.fxName);
    this.state.steppedKnobTurn(right, shift);
    const offset = shift
      ? left
        ? FX_BEAT_DOWN_NOTE_OFFSET
        : FX_BEAT_UP_NOTE_OFFSET
      : left
        ? FX_SELECT_BACK_NOTE_OFFSET
        : FX_SELECT_FORWARD_NOTE_OFFSET;
    active.forEach((on, i) => {
      if (!on) return;
      const repeat = shift ? 1 : stepsUntilNextAvailableFx(this.config, before[i], left);
      for (let r = 0; r < repeat; r++) this.out.toRekordbox(noteOn(i + 1 + offset));
    });
  }
}

export type { MidiMessage };
