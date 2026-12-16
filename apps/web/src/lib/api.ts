/**
 * The engine API: the desktop app's (window.rekordjog), or, in a plain browser, a demo engine
 * running the same bridge with no MIDI ports, so the interface can be tried and developed there.
 */
import {
  Bridge,
  DEFAULT_SETTINGS,
  describeMidi,
  STARTUP_STEP_LABELS,
  type AppSettings,
  type MonitorEntry,
  type RekordJogApi,
  type Snapshot,
} from "@rekordjog/core";
import { useEffect, useState } from "react";

function demoApi(): RekordJogApi {
  let settings: AppSettings = structuredClone(DEFAULT_SETTINGS);
  const snapListeners = new Set<(s: Snapshot) => void>();
  const monListeners = new Set<(m: MonitorEntry[]) => void>();
  const log = (dir: MonitorEntry["dir"], b: number[]) => {
    if (dir === "ctl" && b[0] === 0xf0) return;
    const e = [{ t: Date.now(), dir, text: describeMidi(b) }];
    monListeners.forEach((l) => l(e));
  };
  let bridge: Bridge;
  const make = () => {
    bridge = new Bridge(settings.fx, { toRekordbox: (b) => log("rb", b), toController: (b) => log("ctl", b) }, undefined, () => emit());
    bridge.start();
  };
  const snapshot = (): Snapshot => {
    const st = bridge.state;
    const view = (s: (typeof st.fx1)[number]) => ({ fx: s.fxName, beat: s.beatPeriod, active: s.isActive, level: s.level });
    const port = (pattern: string) => ({ pattern, name: null, open: false, error: "Demo in the browser: no MIDI" });
    return {
      bridge: true,
      ports: { input: port(settings.ports.input), controller: port(settings.ports.controller), rekordbox: port(settings.ports.rekordbox) },
      available: { inputs: [], outputs: [] },
      pads: [...st.pads],
      padColors: [...st.padColors],
      fx1: st.fx1.map(view),
      fx2: st.fx2.map(view),
      samplerVolumeOn: st.samplerVolumeOn,
      screen: { ...st.screen },
      startup: { phase: "idle", steps: STARTUP_STEP_LABELS, current: -1 },
      rekordbox: { exe: null, running: null },
    };
  };
  let queued = false;
  const emit = () => {
    if (queued || !bridge) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      const s = snapshot();
      snapListeners.forEach((l) => l(s));
    });
  };
  make();
  return {
    getSnapshot: async () => snapshot(),
    getSettings: async () => settings,
    setSettings: async (s) => {
      const fxChanged = JSON.stringify(s.fx) !== JSON.stringify(settings.fx);
      settings = s;
      if (fxChanged) {
        bridge.stop();
        make();
      }
      emit();
      return settings;
    },
    onSnapshot: (cb) => (snapListeners.add(cb), () => snapListeners.delete(cb)),
    onMonitor: (cb) => (monListeners.add(cb), () => monListeners.delete(cb)),
    inject: (messages) =>
      messages.forEach((m) => {
        log("app", m);
        bridge.handle(m);
      }),
    setBridge: () => {},
    prepareRekordbox: () => {},
    cancelPrepare: () => {},
    rescanPorts: () => {},
    showMappingFile: () => {},
    pickRekordboxExe: async () => null,
  };
}

export const api: RekordJogApi = typeof window !== "undefined" && window.rekordjog ? window.rekordjog : demoApi();
export const isDemo = typeof window === "undefined" || !window.rekordjog;

export function useSnapshot() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  useEffect(() => {
    let alive = true;
    api.getSnapshot().then((s) => alive && setSnap(s));
    const off = api.onSnapshot((s) => setSnap(s));
    return () => {
      alive = false;
      off();
    };
  }, []);
  return snap;
}

export function useSettings() {
  const [settings, setLocal] = useState<AppSettings | null>(null);
  useEffect(() => {
    api.getSettings().then(setLocal);
  }, []);
  const save = async (next: AppSettings) => {
    setLocal(next);
    setLocal(await api.setSettings(next));
  };
  return [settings, save] as const;
}
