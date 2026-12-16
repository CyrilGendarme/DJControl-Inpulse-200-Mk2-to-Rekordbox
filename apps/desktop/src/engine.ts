/**
 * Desktop engine (Electron main process): MIDI ports, the bridge, settings and the rekordbox
 * start-up sequence. Everything runs on this computer.
 */
import fs from "node:fs";
import path from "node:path";
import { Input, Output } from "@julusian/midi";
import {
  applyPresetsSequence,
  beatPeriodMinimumsSequence,
  Bridge,
  DEFAULT_SETTINGS,
  describeMidi,
  inRekordboxOrder,
  parseMidi,
  STARTUP_STEP_LABELS,
  type AppSettings,
  type MidiBytes,
  type MonitorEntry,
  type PortRole,
  type PortStatus,
  type Snapshot,
  type StartupStatus,
} from "@rekordjog/core";
import { findRekordboxExe, isActiveBlue, LAYOUT, RekordboxHelper } from "./rekordbox";

export interface EngineHost {
  userData: string;
  resources: string;
  emitSnapshot(s: Snapshot): void;
  emitMonitor(entries: MonitorEntry[]): void;
}

const ROLES: PortRole[] = ["input", "controller", "rekordbox"];

const STARTUP_STEPS = STARTUP_STEP_LABELS;

class Cancelled extends Error {}

/** Port name for a setting: the exact name, else the first name matching it as a pattern. */
export function resolvePort(pattern: string, names: string[]): string | null {
  const p = pattern.trim();
  if (!p) return null;
  const exact = names.find((n) => n.toLowerCase() === p.toLowerCase());
  if (exact) return exact;
  let re: RegExp | null = null;
  try {
    re = new RegExp(p, "i");
  } catch {
    re = null;
  }
  return names.find((n) => (re ? re.test(n) : n.toLowerCase().includes(p.toLowerCase()))) ?? null;
}

function listPorts() {
  const i = new Input();
  const o = new Output();
  const inputs = Array.from({ length: i.getPortCount() }, (_, k) => i.getPortName(k));
  const outputs = Array.from({ length: o.getPortCount() }, (_, k) => o.getPortName(k));
  i.destroy();
  o.destroy();
  return { inputs, outputs };
}

function loadSettings(file: string): AppSettings {
  try {
    const s = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<AppSettings>;
    return sanitize({ ...DEFAULT_SETTINGS, ...s, ports: { ...DEFAULT_SETTINGS.ports, ...s.ports }, fx: { ...DEFAULT_SETTINGS.fx, ...s.fx } });
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

function sanitize(s: AppSettings): AppSettings {
  const fx = inRekordboxOrder(s.fx.availableFx);
  return { ...s, fx: { ...s.fx, availableFx: fx.length ? fx : [...DEFAULT_SETTINGS.fx.availableFx], beatPeriods: DEFAULT_SETTINGS.fx.beatPeriods } };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Engine {
  settings: AppSettings;
  private settingsFile: string;
  private input: Input | null = null;
  private outputs: Partial<Record<"controller" | "rekordbox", Output>> = {};
  private status: Record<PortRole, PortStatus>;
  private available = { inputs: [] as string[], outputs: [] as string[] };
  private bridge: Bridge;
  private bridgeOn = false;
  private bridgeWanted = true;
  private startup: StartupStatus = { phase: "idle", steps: STARTUP_STEPS, current: -1 };
  private cancelToken = { cancelled: false };
  private monitor: MonitorEntry[] = [];
  private snapshotQueued = false;
  private pollTimer: NodeJS.Timeout | null = null;
  private helper: RekordboxHelper;
  private rekordbox: Snapshot["rekordbox"] = { exe: null, running: null };
  /** Test runs: nothing is sent to rekordbox, its port is not opened, no automation. */
  dryRun = false;

  constructor(private host: EngineHost) {
    this.settingsFile = path.join(host.userData, "settings.json");
    this.settings = loadSettings(this.settingsFile);
    this.status = Object.fromEntries(ROLES.map((r) => [r, { pattern: this.settings.ports[r], name: null, open: false }])) as Record<PortRole, PortStatus>;
    this.bridge = this.newBridge();
    this.helper = new RekordboxHelper(path.join(host.resources, "rekordbox-helper.ps1"));
  }

  // ------------------------------------------------------------ lifecycle

  start() {
    this.syncPorts();
    this.pollTimer = setInterval(() => this.syncPorts(), 2000);
    setInterval(() => this.flushMonitor(), 100);
    this.refreshRekordbox();
    if (this.settings.prepareOnLaunch) void this.prepare(3);
    else this.updateBridge();
  }

  stop() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.cancelToken.cancelled = true;
    this.bridge.stop();
    this.input?.closePort();
    this.input?.destroy();
    for (const o of Object.values(this.outputs)) {
      o?.closePort();
      o?.destroy();
    }
    this.helper.stop();
  }

  private newBridge() {
    return new Bridge(
      this.settings.fx,
      {
        toRekordbox: (b) => this.send("rekordbox", b),
        toController: (b) => this.send("controller", b),
      },
      undefined,
      () => this.queueSnapshot(),
    );
  }

  // ------------------------------------------------------------ ports

  private send(role: "controller" | "rekordbox", bytes: MidiBytes) {
    const out = this.outputs[role];
    if (out && !(this.dryRun && role === "rekordbox")) {
      try {
        out.sendMessage(bytes);
      } catch (e) {
        this.status[role].error = String(e);
      }
    }
    if (role === "rekordbox" || bytes[0] !== 0xf0) this.log(role === "rekordbox" ? "rb" : "ctl", describeMidi(bytes));
  }

  private log(dir: MonitorEntry["dir"], text: string) {
    this.monitor.push({ t: Date.now(), dir, text });
    if (this.monitor.length > 500) this.monitor.splice(0, this.monitor.length - 500);
  }

  private flushMonitor() {
    if (!this.monitor.length) return;
    this.host.emitMonitor(this.monitor);
    this.monitor = [];
  }

  /** Opens the ports that appeared, closes the ones that went away. */
  syncPorts() {
    try {
      this.available = listPorts();
    } catch (e) {
      for (const r of ROLES) this.status[r].error = `MIDI unavailable: ${e}`;
      this.queueSnapshot();
      return;
    }
    let changed = false;
    for (const role of ROLES) {
      const st = this.status[role];
      st.pattern = this.settings.ports[role];
      const name = resolvePort(st.pattern, role === "input" ? this.available.inputs : this.available.outputs);
      if (this.dryRun && role === "rekordbox") {
        st.name = "(test run: not opened)";
        st.open = true;
        continue;
      }
      if (st.open && st.name === name) continue;
      // close what is open on another (or a vanished) port
      if (st.open) {
        this.closePort(role);
        changed = true;
      }
      st.name = name;
      st.error = undefined;
      if (!name) continue;
      try {
        if (role === "input") {
          const i = new Input();
          i.ignoreTypes(true, true, true);
          i.on("message", (_dt, msg) => this.onInput(msg, "in"));
          i.openPortByName(name);
          this.input = i;
        } else {
          const o = new Output();
          o.openPortByName(name);
          this.outputs[role] = o;
        }
        st.open = true;
        changed = true;
        // the MiniLab came (back): show the current state on it
        if (role === "controller" && this.bridgeOn) this.bridge.state.start();
      } catch (e) {
        st.error = `Could not open ${name}: ${(e as Error).message ?? e}. Is another program using it?`;
      }
    }
    if (changed) this.updateBridge();
    this.queueSnapshot();
  }

  private closePort(role: PortRole) {
    const st = this.status[role];
    try {
      if (role === "input") {
        this.input?.closePort();
        this.input?.destroy();
        this.input = null;
      } else {
        this.outputs[role]?.closePort();
        this.outputs[role]?.destroy();
        delete this.outputs[role];
      }
    } catch {
      /* already gone */
    }
    st.open = false;
  }

  rescan() {
    for (const r of ROLES) if (this.status[r].open) this.closePort(r);
    this.syncPorts();
  }

  // ------------------------------------------------------------ bridge

  private onInput(msg: number[], dir: "in" | "app") {
    const m = parseMidi(msg);
    if (m.type === "sysex") return;
    this.log(dir, describeMidi(msg));
    if (this.bridgeOn) this.bridge.handle(msg);
  }

  inject(messages: number[][]) {
    for (const m of messages) this.onInput(m, "app");
  }

  setBridge(on: boolean) {
    this.bridgeWanted = on;
    this.updateBridge();
  }

  /** Runs the bridge when wanted, rekordbox's port is open and no start-up sequence is running. */
  private updateBridge() {
    const can = this.bridgeWanted && this.status.rekordbox.open && this.startup.phase !== "running" && this.startup.phase !== "countdown";
    if (can && !this.bridgeOn) {
      this.bridgeOn = true;
      this.bridge.start();
    } else if (!can && this.bridgeOn) {
      this.bridgeOn = false;
      this.bridge.stop();
    }
    this.queueSnapshot();
  }

  private restartBridge() {
    this.bridge.stop();
    this.bridgeOn = false;
    this.bridge = this.newBridge();
    this.updateBridge();
  }

  // ------------------------------------------------------------ settings

  setSettings(next: AppSettings) {
    const prev = this.settings;
    this.settings = sanitize(next);
    fs.mkdirSync(path.dirname(this.settingsFile), { recursive: true });
    fs.writeFileSync(this.settingsFile, JSON.stringify(this.settings, null, 2));
    if (JSON.stringify(prev.ports) !== JSON.stringify(this.settings.ports)) this.rescan();
    if (JSON.stringify(prev.fx) !== JSON.stringify(this.settings.fx)) this.restartBridge();
    this.refreshRekordbox();
    return this.settings;
  }

  private async refreshRekordbox() {
    this.rekordbox.exe = findRekordboxExe(this.settings.rekordboxExe);
    try {
      this.rekordbox.running = process.platform === "win32" ? await this.helper.isRunning() : null;
    } catch {
      this.rekordbox.running = null;
    }
    this.queueSnapshot();
  }

  // ------------------------------------------------------------ rekordbox start-up

  cancelPrepare() {
    this.cancelToken.cancelled = true;
  }

  /** Launches rekordbox if needed and brings its FX slots to the presets, then (re)starts the bridge. */
  async prepare(countdown = 0) {
    if (this.startup.phase === "running" || this.startup.phase === "countdown") return;
    const token = { cancelled: false };
    this.cancelToken = token;
    const check = () => {
      if (token.cancelled) throw new Cancelled();
    };
    const wait = async (ms: number) => {
      for (let t = 0; t < ms; t += 100) {
        check();
        await sleep(Math.min(100, ms - t));
      }
    };
    const step = (i: number) => {
      check();
      this.startup = { ...this.startup, phase: "running", current: i, countdown: undefined };
      this.queueSnapshot();
    };

    try {
      if (process.platform !== "win32") throw new Error("Preparing rekordbox automatically works on Windows only.");
      for (let s = countdown; s > 0; s--) {
        this.startup = { phase: "countdown", steps: STARTUP_STEPS, current: -1, countdown: s };
        this.updateBridge();
        await wait(1000);
      }
      this.startup = { phase: "running", steps: STARTUP_STEPS, current: 0 };
      this.updateBridge();
      const h = this.helper;

      step(0);
      if (!(await h.isRunning())) {
        const exe = findRekordboxExe(this.settings.rekordboxExe);
        if (!exe) throw new Error("rekordbox.exe was not found: set its location in Setup.");
        const { spawn } = await import("node:child_process");
        spawn(exe, [], { detached: true, stdio: "ignore" }).unref();
        const t0 = Date.now();
        while (!(await h.isRunning()) || !(await h.findWindow())) {
          if (Date.now() - t0 > 90_000) throw new Error("rekordbox did not open its window within 90 s.");
          await wait(1000);
        }
      }
      this.rekordbox.running = true;

      step(1);
      if (!(await h.findWindow())) throw new Error("rekordbox's main window was not found.");
      if (this.settings.maximizeRekordbox) await h.maximize();
      await h.focus();

      step(2);
      await wait(5000);

      step(3);
      const zone = async (i: number) => isActiveBlue(await h.median(LAYOUT.topMenuZones[i][0], LAYOUT.topMenuZones[i][1], 5, 5));
      const clickAt = async ([x, y]: readonly [number, number] | readonly number[]) => {
        check();
        await h.focus();
        await h.click(x, y);
        await sleep(300);
      };
      if (!(await zone(0))) await clickAt(LAYOUT.topMenuButtons[0]);
      if (await zone(1)) await clickAt(LAYOUT.topMenuButtons[1]);
      if (!(await zone(2))) await clickAt(LAYOUT.topMenuButtons[2]);
      if (!(await zone(3))) await clickAt(LAYOUT.topMenuButtons[3]);
      await wait(1000);

      step(4);
      for (const [x, y] of LAYOUT.fxDropdowns) {
        await clickAt([x, y]);
        await clickAt([x, y + 15]);
      }

      if (!this.status.rekordbox.open) throw new Error(`MIDI port "${this.settings.ports.rekordbox}" is not available (loopMIDI running?).`);
      step(5);
      for (const b of beatPeriodMinimumsSequence(this.settings.fx)) this.send("rekordbox", b);
      step(6);
      for (const b of applyPresetsSequence(this.settings.fx)) this.send("rekordbox", b);

      this.startup = { phase: "done", steps: STARTUP_STEPS, current: STARTUP_STEPS.length };
    } catch (e) {
      this.startup =
        e instanceof Cancelled
          ? { ...this.startup, phase: "cancelled", countdown: undefined }
          : { ...this.startup, phase: "error", countdown: undefined, error: (e as Error).message ?? String(e) };
    }
    // the controller state starts from the presets again, like rekordbox
    this.restartBridge();
  }

  // ------------------------------------------------------------ snapshot

  private queueSnapshot() {
    if (this.snapshotQueued) return;
    this.snapshotQueued = true;
    setTimeout(() => {
      this.snapshotQueued = false;
      this.host.emitSnapshot(this.snapshot());
    }, 16);
  }

  snapshot(): Snapshot {
    const st = this.bridge.state;
    const view = (s: (typeof st.fx1)[number]) => ({ fx: s.fxName, beat: s.beatPeriod, active: s.isActive, level: s.level });
    return {
      bridge: this.bridgeOn,
      ports: structuredClone(this.status),
      available: this.available,
      pads: [...st.pads],
      padColors: [...st.padColors],
      fx1: st.fx1.map(view),
      fx2: st.fx2.map(view),
      samplerVolumeOn: st.samplerVolumeOn,
      screen: { ...st.screen },
      startup: this.startup,
      rekordbox: { ...this.rekordbox },
    };
  }
}
