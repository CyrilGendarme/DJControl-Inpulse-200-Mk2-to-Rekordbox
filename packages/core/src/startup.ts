/**
 * MIDI sent to rekordbox at start-up so its FX slots match the presets
 * (port of ocr_and_clicks/actions.initialize_fx_beat_periods_minimums and
 * minilab_specific/start_up_sequence._apply_fx_presets_to_software).
 *
 * Both assume rekordbox's six FX slots start on the first available FX (DELAY), which the
 * start-up clicks ensure.
 */
import { FX_BEAT_DOWN_NOTE_OFFSET, FX_BEAT_UP_NOTE_OFFSET, FX_SELECT_BACK_NOTE_OFFSET, FX_SELECT_FORWARD_NOTE_OFFSET } from "./controller";
import { stepsUntilNextAvailableFx, type FxConfig, type FxName } from "./fx";
import { noteOn, type MidiBytes } from "./midi";

export const FX_SLOT_COUNT = 6;

/**
 * Walks every slot through every available FX, setting each one's beat period to its minimum
 * (rekordbox remembers a beat period per FX). Each slot ends on the last available FX.
 */
export function beatPeriodMinimumsSequence(config: FxConfig): MidiBytes[] {
  const out: MidiBytes[] = [];
  for (let slot = 0; slot < FX_SLOT_COUNT; slot++) {
    const select = slot + 1 + FX_SELECT_FORWARD_NOTE_OFFSET;
    const beatDown = slot + 1 + FX_BEAT_DOWN_NOTE_OFFSET;
    let current: FxName = config.availableFx[0];
    for (const target of config.availableFx) {
      if (target !== current) {
        const steps = stepsUntilNextAvailableFx(config, current);
        for (let i = 0; i < steps; i++) out.push(noteOn(select));
        current = target;
      }
      const beats = config.beatPeriods[target]?.length ?? 0;
      for (let i = 0; i < beats; i++) out.push(noteOn(beatDown));
    }
  }
  return out;
}

/** From the last available FX on every slot, moves to the preset FX and beat period. */
export function applyPresetsSequence(config: FxConfig): MidiBytes[] {
  const out: MidiBytes[] = [];
  const fx = config.availableFx;
  const baseline = fx[fx.length - 1];
  const entries = [...config.presets[0], ...config.presets[1]];
  entries.forEach(([targetFx, targetBeat], idx) => {
    if (!fx.includes(targetFx)) return;
    const from = fx.indexOf(baseline);
    const to = fx.indexOf(targetFx);
    const forward = (((to - from) % fx.length) + fx.length) % fx.length;
    const backwardSteps = (((from - to) % fx.length) + fx.length) % fx.length;
    const backward = forward > backwardSteps;
    const select = idx + 1 + (backward ? FX_SELECT_BACK_NOTE_OFFSET : FX_SELECT_FORWARD_NOTE_OFFSET);
    let current = baseline;
    for (let t = 0; t < (backward ? backwardSteps : forward); t++) {
      const steps = stepsUntilNextAvailableFx(config, current, backward);
      for (let i = 0; i < steps; i++) out.push(noteOn(select));
      const ci = fx.indexOf(current);
      current = fx[(ci + (backward ? -1 : 1) + fx.length) % fx.length];
    }
    const periods = config.beatPeriods[targetFx] ?? [];
    const beatSteps = periods.indexOf(targetBeat);
    for (let i = 0; i < beatSteps; i++) out.push(noteOn(idx + 1 + FX_BEAT_UP_NOTE_OFFSET));
  });
  return out;
}
