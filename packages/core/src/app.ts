/** Types shared by the desktop engine (Electron main) and the interface. */
import type { Rgb } from "./controller";
import { DEFAULT_FX_CONFIG, type BeatPeriod, type FxConfig, type FxName } from "./fx";
import type { ScreenLines } from "./state";

export type PortRole = "input" | "controller" | "rekordbox";

export interface AppSettings {
  /** Port of each role: a name, or a case-insensitive pattern matched against the port names. */
  ports: Record<PortRole, string>;
  fx: FxConfig;
  /** Launch and prepare rekordbox when the app starts (what the Python script did). */
  prepareOnLaunch: boolean;
  /** Restore, move to the main screen and maximize rekordbox before clicking in it. */
  maximizeRekordbox: boolean;
  /** rekordbox.exe; empty: the newest one in C:\Program Files\rekordbox. */
  rekordboxExe: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  ports: { input: "Minilab3 MIDI", controller: "Minilab3 MIDI", rekordbox: "Virtual Minilab3" },
  fx: DEFAULT_FX_CONFIG,
  prepareOnLaunch: true,
  maximizeRekordbox: false,
  rekordboxExe: "",
};

export interface PortStatus {
  pattern: string;
  /** Port in use (or that would be used). */
  name: string | null;
  open: boolean;
  error?: string;
}

export interface SlotView {
  fx: FxName;
  beat: BeatPeriod;
  active: boolean;
  level: number | null;
}

export type StartupPhase = "idle" | "countdown" | "running" | "done" | "error" | "cancelled";

export interface StartupStatus {
  phase: StartupPhase;
  steps: string[];
  /** Index of the step running (or that failed). */
  current: number;
  countdown?: number;
  error?: string;
}

export interface Snapshot {
  bridge: boolean;
  ports: Record<PortRole, PortStatus>;
  available: { inputs: string[]; outputs: string[] };
  pads: boolean[];
  padColors: Rgb[];
  fx1: SlotView[];
  fx2: SlotView[];
  samplerVolumeOn: boolean;
  screen: ScreenLines;
  startup: StartupStatus;
  rekordbox: { exe: string | null; running: boolean | null };
}

export interface MonitorEntry {
  t: number;
  /** in: from the MiniLab (app: pressed in the app), rb: to rekordbox, ctl: to the MiniLab. */
  dir: "in" | "app" | "rb" | "ctl";
  text: string;
}

/** Window API exposed by the desktop preload as window.rekordjog. */
export interface RekordJogApi {
  getSnapshot(): Promise<Snapshot>;
  getSettings(): Promise<AppSettings>;
  setSettings(s: AppSettings): Promise<AppSettings>;
  onSnapshot(cb: (s: Snapshot) => void): () => void;
  onMonitor(cb: (entries: MonitorEntry[]) => void): () => void;
  /** Messages as if sent by the MiniLab (the app's virtual controller). */
  inject(messages: number[][]): void;
  setBridge(on: boolean): void;
  prepareRekordbox(): void;
  cancelPrepare(): void;
  rescanPorts(): void;
  showMappingFile(): void;
  pickRekordboxExe(): Promise<string | null>;
}

/** Steps of the rekordbox start-up sequence, as shown in the interface. */
export const STARTUP_STEP_LABELS = [
  "Start rekordbox",
  "Bring rekordbox to the front",
  "Let rekordbox settle",
  "FX, sampler and mixer panels on, mix point link off",
  "DELAY on the six FX slots",
  "Beat periods to their minimum",
  "FX presets",
];
