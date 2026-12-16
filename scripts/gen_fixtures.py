"""
Golden fixtures for the TypeScript port (packages/core/test/fixtures/*.json).

Runs the original Python bridge (Arturia_Minilab3.main) against fake MIDI ports: a scripted
input sequence goes in, every message sent to rekordbox and to the MiniLab is recorded per
input step. The 1 s screen timers are replaced by manual timers fired on "tick" steps.
Also records the two start-up MIDI sequences.

    python scripts/gen_fixtures.py
"""

import json
import os
import random
import sys
import types
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
OUT = os.path.join(ROOT, "packages", "core", "test", "fixtures")

# OS automation modules are not needed here: stub the ones that are missing
for name in ["pyautogui", "pygetwindow", "win32gui", "win32con", "screeninfo", "psutil", "cv2", "pytesseract", "PIL", "PIL.ImageTk", "tkinter"]:
    try:
        __import__(name)
    except Exception:
        sys.modules[name] = mock.MagicMock()

import mido  # noqa: E402

LOG = []  # (port, bytes)


class Recorder:
    def __init__(self, port):
        self.port = port
        self.closed = False

    def send(self, msg):
        LOG.append([self.port, list(msg.bytes())])

    def close(self):
        self.closed = True

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()
        return False


PENDING = []


class ManualTimer:
    def __init__(self, interval, fn):
        self.fn = fn
        self.cancelled = False

    def start(self):
        PENDING.append(self)

    def cancel(self):
        self.cancelled = True


def fire_timers():
    # fire the timers due now (the ones they start are due one second later)
    due = [t for t in PENDING if not t.cancelled]
    PENDING.clear()
    for t in due:
        t.fn()


TICK = "tick"


class ScriptedInput:
    def __init__(self, steps, results):
        self.steps = list(steps)
        self.results = results

    def receive(self):
        # the outputs of the previous step are complete once main() asks for the next message
        r = self.results
        if not r["steps"] and r["pending"] is None:
            r["steps"].append({"in": "start", "out": LOG.copy()})
        elif r["pending"] is not None:
            r["steps"].append({"in": r["pending"], "out": LOG.copy()})
            r["pending"] = None
        while True:
            LOG.clear()
            if not self.steps:
                raise KeyboardInterrupt
            step = self.steps.pop(0)
            if step == TICK:
                fire_timers()
                r["steps"].append({"in": TICK, "out": LOG.copy()})
                continue
            r["pending"] = step
            return mido.Message.from_bytes(step)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def scripted():
    on = lambda n, v=100, ch=0: [0x90 | ch, n, v]  # noqa: E731
    off = lambda n, ch=0: [0x80 | ch, n, 0]  # noqa: E731
    cc = lambda c, v, ch=0: [0xB0 | ch, c, v]  # noqa: E731
    press = lambda n, ch=0: [on(n, 100, ch), off(n, ch)]  # noqa: E731
    s = []
    s += press(37, 9) + press(38, 9) + press(36, 9) + press(41, 9) + press(42, 9)  # pads
    s += press(48) + press(52) + press(71)  # fx slots on
    s += [cc(114, 65), TICK, cc(114, 66), cc(114, 61), cc(114, 62), cc(114, 64), TICK, TICK]
    s += [cc(112, 65), cc(112, 65), cc(112, 61), TICK, TICK]
    s += [cc(74, 0), cc(74, 64), cc(71, 127), cc(93, 33), TICK, TICK]
    s += [cc(82, 10), cc(83, 64), cc(85, 127), cc(7, 99)]  # faders + unknown cc forwarded
    s += press(49) + press(51)  # semitones
    s += press(70) + press(70) + press(70)  # sampler volume switch
    s += press(53) + press(60) + press(68) + [TICK, TICK, TICK, TICK]
    s += [on(30, 0), [0xE0, 0, 64], [0xD0, 12], [0xF0, 0x00, 0x20, 0x6B, 0xF7]]  # vel 0, pitch, aftertouch, sysex
    s += press(48) + press(50) + press(69) + press(72) + [cc(114, 61)] * 6 + [cc(112, 66)] * 12 + [cc(112, 62)] * 12
    s += [TICK] * 3
    return s


def randomized(seed, n):
    rnd = random.Random(seed)
    notes = [36, 37, 38, 39, 40, 41, 42, 43, 48, 49, 50, 51, 52, 53, 57, 68, 69, 70, 71, 72, 9, 60]
    ccs = [(114, [61, 62, 65, 66, 64]), (112, [61, 62, 65, 66]), (74, None), (71, None), (76, None), (93, None), (18, None), (19, None), (82, None), (83, None), (85, None), (17, None), (20, None)]
    s = []
    for _ in range(n):
        r = rnd.random()
        if r < 0.45:
            note = rnd.choice(notes)
            ch = 9 if note <= 43 and note >= 36 else 0
            s += [[0x90 | ch, note, rnd.randint(1, 127)], [0x80 | ch, note, 0]]
        elif r < 0.9:
            c, vals = rnd.choice(ccs)
            s.append([0xB0, c, rnd.choice(vals) if vals else rnd.randint(0, 127)])
        else:
            s.append(TICK)
    return s


def run_bridge(steps):
    import Arturia_Minilab3
    import minilab_specific.state_machine as sm

    results = {"pending": None, "steps": []}
    outs = {}

    def open_output(name):
        port = "rekordbox" if "Virtual" in name else "controller"
        r = Recorder(port)
        outs[port] = r
        return r

    LOG.clear()
    PENDING.clear()
    with mock.patch.object(mido, "get_input_names", return_value=["Minilab3 MIDI 0"]), mock.patch.object(
        mido, "get_output_names", return_value=["Minilab3 MIDI 1", "Virtual Minilab3 2"]
    ), mock.patch.object(mido, "open_output", side_effect=open_output), mock.patch.object(
        mido, "open_input", return_value=ScriptedInput(steps, results)
    ), mock.patch.object(sm.threading, "Timer", ManualTimer), mock.patch("builtins.print"):
        # StateMachine() sends its start-up messages before the first receive()
        Arturia_Minilab3.main()
    return results["steps"]


def run_startup():
    from minilab_specific import start_up_sequence as sus
    from ocr_and_clicks import actions

    def capture(fn):
        LOG.clear()
        with mock.patch.object(mido, "get_output_names", return_value=["Virtual Minilab3 2"]), mock.patch.object(
            mido, "open_output", side_effect=lambda name: Recorder("rekordbox")
        ):
            fn()
        return [b for _, b in LOG]

    return {
        "beatPeriodMinimums": capture(actions.initialize_fx_beat_periods_minimums),
        "applyPresets": capture(sus._apply_fx_presets_to_software),
    }


def main():
    os.makedirs(OUT, exist_ok=True)
    cases = {"scripted": scripted(), "random1": randomized(1, 600), "random2": randomized(2, 600)}
    for name, steps in cases.items():
        # the first recorded step ("start") holds StateMachine's start-up messages
        recorded = run_bridge(steps)
        with open(os.path.join(OUT, f"bridge-{name}.json"), "w") as f:
            json.dump({"steps": recorded}, f)
        print(f"bridge-{name}: {len(recorded)} steps", file=sys.stderr)
    with open(os.path.join(OUT, "startup.json"), "w") as f:
        json.dump(run_startup(), f)
    print("startup.json written", file=sys.stderr)


if __name__ == "__main__":
    main()
