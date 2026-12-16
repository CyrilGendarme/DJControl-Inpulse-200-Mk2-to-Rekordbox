/**
 * rekordbox automation on Windows (port of helpers/rekordbox_process.py and ocr_and_clicks/):
 * find, launch, focus the window, read screen colours and click, through a long-running
 * PowerShell helper (resources/rekordbox-helper.ps1).
 */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

export interface WindowInfo {
  hwnd: number;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

export class RekordboxHelper {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private ready: Promise<void> | null = null;
  private pending = new Map<number, Pending>();
  private nextId = 1;

  constructor(private script: string) {}

  private start() {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => {
      const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", this.script], {
        windowsHide: true,
      });
      this.proc = p;
      const rl = readline.createInterface({ input: p.stdout });
      rl.on("line", (line) => {
        let msg: { ready?: boolean; id?: number; ok?: boolean; result?: unknown; error?: string };
        try {
          msg = JSON.parse(line);
        } catch {
          return;
        }
        if (msg.ready) return resolve();
        const w = msg.id !== undefined ? this.pending.get(msg.id) : undefined;
        if (!w || msg.id === undefined) return;
        this.pending.delete(msg.id);
        msg.ok ? w.resolve(msg.result) : w.reject(new Error(msg.error ?? "rekordbox helper error"));
      });
      let err = "";
      p.stderr.on("data", (d) => (err += d.toString()));
      p.on("exit", (code) => {
        const e = new Error(`rekordbox helper stopped (${code}) ${err.trim().slice(0, 300)}`);
        reject(e);
        for (const w of this.pending.values()) w.reject(e);
        this.pending.clear();
        this.proc = null;
        this.ready = null;
      });
      p.on("error", reject);
    });
    return this.ready;
  }

  async call<T>(op: string, args: Record<string, number> = {}): Promise<T> {
    await this.start();
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.proc!.stdin.write(JSON.stringify({ id, op, ...args }) + "\n");
    });
  }

  isRunning = () => this.call<boolean>("running");
  findWindow = () => this.call<WindowInfo | null>("window");
  focus = () => this.call<boolean>("focus");
  maximize = () => this.call<boolean>("maximize");
  median = (x: number, y: number, w: number, h: number) => this.call<[number, number, number]>("median", { x, y, w, h });
  click = (x: number, y: number) => this.call<boolean>("click", { x, y });
  screen = () => this.call<{ w: number; h: number }>("screen");

  stop() {
    this.proc?.kill();
  }
}

/** rekordbox.exe: the configured one, else the newest version in Program Files. */
export function findRekordboxExe(configured: string): string | null {
  if (configured) return fs.existsSync(configured) ? configured : null;
  const roots = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]].filter(Boolean).map((p) => path.join(p!, "rekordbox"));
  const found: { exe: string; version: number[] }[] = [];
  for (const root of roots) {
    let dirs: string[] = [];
    try {
      dirs = fs.readdirSync(root);
    } catch {
      continue;
    }
    for (const d of dirs) {
      const exe = path.join(root, d, "rekordbox.exe");
      if (!fs.existsSync(exe)) continue;
      const version = (d.match(/\d+(\.\d+)*/)?.[0] ?? "0").split(".").map(Number);
      found.push({ exe, version });
    }
  }
  found.sort((a, b) => {
    for (let i = 0; i < Math.max(a.version.length, b.version.length); i++) {
      const d = (b.version[i] ?? 0) - (a.version[i] ?? 0);
      if (d) return d;
    }
    return 0;
  });
  return found[0]?.exe ?? null;
}

/** Screen positions in rekordbox (main window maximized on a 1920x1080 main screen). */
export const LAYOUT = {
  /** Top bar buttons: 1 FX, 2 mix point link, 3 sampler, 4 mixer. */
  topMenuButtons: [
    [200, 54],
    [237, 54],
    [274, 54],
    [311, 54],
    [348, 54],
  ],
  /** 5x5 zones read to tell whether a top bar button is on (blue). */
  topMenuZones: [
    [195, 49],
    [232, 49],
    [269, 49],
    [306, 49],
    [343, 49],
  ],
  activeBlue: [20, 115, 235],
  /** Dropdown arrows of FX1 slots 1-3 and FX2 slots 1-3; DELAY is 15 px below. */
  fxDropdowns: [
    [450, 85],
    [590, 85],
    [730, 85],
    [1284, 85],
    [1424, 85],
    [1564, 85],
  ],
  screen: { w: 1920, h: 1080 },
} as const;

export function isActiveBlue([r, g, b]: [number, number, number]) {
  const [ar, ag, ab] = LAYOUT.activeBlue;
  return Math.abs(r - ar) + Math.abs(g - ag) + Math.abs(b - ab) < 5;
}
