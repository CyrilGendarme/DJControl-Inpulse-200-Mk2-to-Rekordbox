/**
 * MiniLab 3 display and pad-light SysEx (port of the helpers in minilab_specific/state_machine.py,
 * themselves based on Janiczek's MiniLab 3 notes: https://gist.github.com/Janiczek/04a87c2534b9d1435a1d8159c742d260).
 */
import type { MidiBytes } from "./midi";

const ARTURIA = [0x00, 0x20, 0x6b, 0x7f, 0x42];

const sysex = (...data: number[]): MidiBytes => [0xf0, ...data, 0xf7];

/** Puts the controller in a mode where the display accepts text. */
export const initSysex = (): MidiBytes => sysex(...ARTURIA, 0x02, 0x02, 0x40, 0x6a, 0x21);

/** Colour of pad `button` (1-8), r/g/b 0..127. */
export function padColorSysex(button: number, r: number, g: number, b: number): MidiBytes {
  const id = button + 3;
  if (id < 0 || id > 11) throw new Error("pad must be 0..11");
  for (const v of [r, g, b]) if (v < 0 || v > 0x7f) throw new Error("colour must be 0x00..0x7F");
  return sysex(...ARTURIA, 0x02, 0x01, 0x16, id, r, g, b);
}

function ascii(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c > 0x7f) throw new Error(`not ASCII: ${ch}`);
    out.push(c);
  }
  return out;
}

/** Two lines of text on the MiniLab 3 screen. */
export function showTextSysex(line1: string, line2: string): MidiBytes {
  return sysex(...ARTURIA, 0x04, 0x01, 0x60, 0x01, ...ascii(line2), 0x00, 0x02, ...ascii(line1));
}
