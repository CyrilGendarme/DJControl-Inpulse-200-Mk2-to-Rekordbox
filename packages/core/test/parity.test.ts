// The TypeScript bridge must send exactly what the Python one sends (fixtures: scripts/gen_fixtures.py).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPresetsSequence, beatPeriodMinimumsSequence, Bridge, ControllerState, DEFAULT_FX_CONFIG, type Scheduler } from "../src";

type Step = { in: number[] | "start" | "tick"; out: ["rekordbox" | "controller", number[]][] };
const load = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

function manualScheduler() {
  let pending: { fn: () => void; cancelled: boolean }[] = [];
  const schedule: Scheduler = (_ms, fn) => {
    const t = { fn, cancelled: false };
    pending.push(t);
    return () => {
      t.cancelled = true;
    };
  };
  const fire = () => {
    const due = pending.filter((t) => !t.cancelled);
    pending = [];
    due.forEach((t) => t.fn());
  };
  return { schedule, fire };
}

describe.each(["scripted", "random1", "random2"])("bridge parity: %s", (name) => {
  it("sends the same messages as Arturia_Minilab3.py, step by step", () => {
    const { steps } = load(`bridge-${name}.json`) as { steps: Step[] };
    const log: Step["out"] = [];
    const { schedule, fire } = manualScheduler();
    const bridge = new Bridge(
      DEFAULT_FX_CONFIG,
      { toRekordbox: (b) => log.push(["rekordbox", b]), toController: (b) => log.push(["controller", b]) },
      schedule,
    );
    steps.forEach((step, i) => {
      log.length = 0;
      if (step.in === "start") bridge.start();
      else if (step.in === "tick") fire();
      else bridge.handle(step.in);
      expect(log, `step ${i} (${JSON.stringify(step.in)})`).toEqual(step.out);
    });
  });
});

describe("start-up sequences", () => {
  const fx = load("startup.json") as { beatPeriodMinimums: number[][]; applyPresets: number[][] };
  it("beat period minimums", () => expect(beatPeriodMinimumsSequence(DEFAULT_FX_CONFIG)).toEqual(fx.beatPeriodMinimums));
  it("presets", () => expect(applyPresetsSequence(DEFAULT_FX_CONFIG)).toEqual(fx.applyPresets));
});

describe("screen", () => {
  it("knob bar", () => {
    expect(ControllerState.knobBar(0)).toBe("-------------   000");
    expect(ControllerState.knobBar(127)).toBe("IIIIIIIIIIIIIIIIIIIIIIIIII   100");
  });
  it("tracks what the MiniLab shows", () => {
    const { schedule, fire } = manualScheduler();
    const b = new Bridge(DEFAULT_FX_CONFIG, { toRekordbox: () => {}, toController: () => {} }, schedule);
    b.start();
    expect(b.state.screen).toEqual({ top: "[X][ ][ ][ ] [ ][X][ ][ ]", bottom: "___    ___" });
    b.handle([0xb0, 74, 127]);
    expect(b.state.screen.top).toBe("TRANS (1)");
    fire();
    expect(b.state.screen.top).toBe("[X][ ][ ][ ] [ ][X][ ][ ]");
  });
});
