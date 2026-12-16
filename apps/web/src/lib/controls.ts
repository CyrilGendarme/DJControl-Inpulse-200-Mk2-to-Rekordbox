/** The messages the MiniLab 3 sends for each control, so the app can press them too. */
import {
  FX_ACTIVATE_NOTES,
  PAD_NOTES,
  SAMPLE_NOTES,
  SAMPLER_VOLUME_SWITCH,
  SEMITONE_DOWN_NOTE,
  SEMITONE_UP_NOTE,
  STEPPED_KNOB_CONTROL,
  STEPPED_KNOB_CONTROL_SHIFT,
} from "@rekordjog/core";
import { api } from "./api";

/** Pads play on MIDI channel 10, keys on channel 1. */
const press = (note: number, channel: number) => [
  [0x90 | channel, note, 100],
  [0x80 | channel, note, 0],
];

export const pressPad = (i: number) => api.inject(press(PAD_NOTES[i], 9));
export const pressFxSlot = (unit: 1 | 2, slot: number) => api.inject(press(FX_ACTIVATE_NOTES[(unit - 1) * 3 + slot], 0));
export const pressSemitone = (up: boolean) => api.inject(press(up ? SEMITONE_UP_NOTE : SEMITONE_DOWN_NOTE, 0));
export const pressSamplerVolume = () => api.inject(press(SAMPLER_VOLUME_SWITCH, 0));
export const pressSample = (i: number) => api.inject(press(SAMPLE_NOTES[i], 0));
export const turnSteppedKnob = (right: boolean, shift: boolean) =>
  api.inject([[0xb0, shift ? STEPPED_KNOB_CONTROL_SHIFT : STEPPED_KNOB_CONTROL, right ? 65 : 61]]);
