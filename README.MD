# RekordJog Minilab · by Popuri

![RekordJog Minilab](docs/logo.png)

Your **Arturia MiniLab 3** as a 4-deck FX controller for **rekordbox**: pads assign FX1 and FX2 to decks 1-4,
keys switch the six FX slots, the stepped knob walks through your chosen effects (or their beat periods with
Shift), knobs set FX levels, faders drive the part isolators, and the MiniLab's pads and screen show it all.
Everything runs on your computer.

## Credits: built on RekordJog

This project is a fork of **[RekordJog](https://github.com/timkondratev/RekordJog) by
[Tim Kondratiev](https://github.com/timkondratev)**, a Python bridge that lets a MIDI controller drive
rekordbox through a virtual MIDI port, with contributions from
[Tobi (TKtheDEV)](https://github.com/TKtheDEV), [Jacob Young](https://github.com/jacobyoungmtl) and
[Do Dinh Hoang Anh](https://github.com/dodinhhoanganh). Thank you!

RekordJog is MIT licensed (Copyright (c) 2023 timkondratiev); this fork keeps the [MIT license](LICENSE).
The MiniLab 3 screen and pad-light SysEx come from
[Janiczek's notes](https://gist.github.com/Janiczek/04a87c2534b9d1435a1d8159c742d260).

## Desktop app

```
packages/core   bridge logic in TypeScript (port of the Python, checked against it)
apps/web        interface (Vite, React, Mantine, @popuri/kit look, launch screen and credits)
apps/desktop    Electron: MIDI ports (RtMidi), the bridge, rekordbox start-up automation
```

```bash
npm install
npm run desktop          # builds the interface and starts the app
npm test                 # TypeScript bridge vs the Python one (golden fixtures)
npm run smoke -w @rekordjog/desktop   # end-to-end check (sends nothing to rekordbox)
```

`@popuri/kit` is expected next to this folder (`../popuri-kit`). On the Popuri machine, the
**RekordJog Minilab (Desktop)** shortcut in the desktop's Popuri folder runs it.

### First time

1. Install [loopMIDI](https://www.tobias-erichsen.de/software/loopmidi.html) and create a port named `Virtual Minilab3`.
2. In rekordbox, Preferences › Controller › MIDI: import `midi_mappings/Minilab3.csv` for that port
   (the app's Setup page has a button that shows the file).
3. Use a 4-deck horizontal layout. "Prepare rekordbox" clicks at fixed places of a maximized rekordbox on a
   1920×1080 main screen (`apps/desktop/src/rekordbox.ts`, `LAYOUT`).

### What "Prepare rekordbox" does

Launches rekordbox if needed (newest version in `C:\Program Files\rekordbox`, or the one picked in Setup),
brings it to the front, turns the FX, sampler and mixer panels on and the mix point link off (by reading
the colour of their buttons), puts DELAY on the six FX slots, sets every effect's beat period to its
minimum, then loads the FX presets. It runs when the app starts (3 s countdown, can be skipped or turned off
in Setup) and from the Live page.

### Keeping the port faithful

`scripts/gen_fixtures.py` runs the original Python bridge (`Arturia_Minilab3.py`) against fake MIDI ports
and records every message it sends for scripted and random input; `packages/core/test/parity.test.ts`
replays them through the TypeScript bridge. Run `npm run fixtures` after changing the Python.

## Python version

The original script still works:

```bash
pip install -r requirements.txt   # plus pyautogui, pygetwindow, pywin32, psutil, screeninfo, numpy for the start-up automation
python Arturia_Minilab3.py
```
