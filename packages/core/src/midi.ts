/** Raw MIDI messages as byte arrays, with the same defaults as mido. */
export type MidiBytes = number[];

export type MidiMessage =
  | { type: "note_on" | "note_off"; channel: number; note: number; velocity: number }
  | { type: "control_change"; channel: number; control: number; value: number }
  | { type: "sysex"; data: number[] }
  | { type: "other"; bytes: MidiBytes };

export function parseMidi(bytes: ArrayLike<number>): MidiMessage {
  const b = Array.from(bytes);
  const status = b[0] ?? 0;
  const kind = status & 0xf0;
  const channel = status & 0x0f;
  if (status === 0xf0) return { type: "sysex", data: b.slice(1, b[b.length - 1] === 0xf7 ? -1 : undefined) };
  // mido keeps a note_on with velocity 0 as note_on, so do we
  if (kind === 0x90) return { type: "note_on", channel, note: b[1] ?? 0, velocity: b[2] ?? 0 };
  if (kind === 0x80) return { type: "note_off", channel, note: b[1] ?? 0, velocity: b[2] ?? 0 };
  if (kind === 0xb0) return { type: "control_change", channel, control: b[1] ?? 0, value: b[2] ?? 0 };
  return { type: "other", bytes: b };
}

export function toBytes(m: MidiMessage): MidiBytes {
  switch (m.type) {
    case "note_on":
      return [0x90 | m.channel, m.note, m.velocity];
    case "note_off":
      return [0x80 | m.channel, m.note, m.velocity];
    case "control_change":
      return [0xb0 | m.channel, m.control, m.value];
    case "sysex":
      return [0xf0, ...m.data, 0xf7];
    default:
      return [...m.bytes];
  }
}

/** mido.Message("note_on", note=n): channel 0, velocity 64. */
export const noteOn = (note: number, velocity = 64, channel = 0): MidiBytes => [0x90 | channel, note, velocity];
export const controlChange = (control: number, value: number, channel = 0): MidiBytes => [0xb0 | channel, control, value];

/** Short readable form for the MIDI monitor. */
export function describeMidi(bytes: ArrayLike<number>): string {
  const m = parseMidi(bytes);
  switch (m.type) {
    case "note_on":
      return `note on  ch${m.channel + 1} ${m.note} vel ${m.velocity}`;
    case "note_off":
      return `note off ch${m.channel + 1} ${m.note}`;
    case "control_change":
      return `cc       ch${m.channel + 1} ${m.control} = ${m.value}`;
    case "sysex":
      return `sysex    ${m.data.length} bytes`;
    default:
      return `other    ${m.bytes.map((x) => x.toString(16).padStart(2, "0")).join(" ")}`;
  }
}
