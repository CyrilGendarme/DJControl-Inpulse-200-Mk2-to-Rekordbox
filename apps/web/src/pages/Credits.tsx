import { Anchor, List, Stack, Text, Title } from "@mantine/core";
import { PopuriCredits } from "@popuri/kit/web";
import { desktop, openLink } from "../desktop";

const ORIGINAL = "https://github.com/timkondratev/RekordJog";

const CONTRIBUTORS: [string, string, string][] = [
  ["Tim Kondratiev", "https://github.com/timkondratev", "author of RekordJog"],
  ["Tobi (TKtheDEV, LeGENdaryZ)", "https://github.com/TKtheDEV", "MIDI device checks, RekordJog update, Hercules fixes"],
  ["Jacob Young", "https://github.com/jacobyoungmtl", "jog wheel mapping notes"],
  ["Do Dinh Hoang Anh", "https://github.com/dodinhhoanganh", "Numark Mixtrack 3 support and VU meter"],
];

const LIBS: [string, string, string][] = [
  ["Janiczek's MiniLab 3 notes", "https://gist.github.com/Janiczek/04a87c2534b9d1435a1d8159c742d260", "screen and pad light SysEx"],
  ["RtMidi via @julusian/midi", "https://github.com/Julusian/node-midi", "MIDI ports, MIT"],
  ["loopMIDI by Tobias Erichsen", "https://www.tobias-erichsen.de/software/loopmidi.html", "the virtual port rekordbox listens to (installed separately)"],
  ["Electron", "https://www.electronjs.org", "desktop shell, MIT"],
  ["Mantine", "https://mantine.dev", "interface, MIT"],
  ["React", "https://react.dev", "MIT"],
  ["Staatliches, DM Sans", "https://fonts.google.com", "SIL Open Font License"],
];

export default function Credits() {
  const link = (url: string, label: string) => (
    <Anchor
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => {
        e.preventDefault();
        openLink(url);
      }}
    >
      {label}
    </Anchor>
  );
  return (
    <PopuriCredits currentAppId="rekordjog-minilab" openLink={desktop ? openLink : undefined}>
      <Stack gap="xs">
        <Title order={2}>Built on RekordJog</Title>
        <Text size="sm" maw={720}>
          RekordJog Minilab is a fork of {link(ORIGINAL, "RekordJog")} by <b>Tim Kondratiev</b>, a Python bridge that lets any MIDI controller drive
          rekordbox through a virtual port. Popuri turned it into an Arturia MiniLab 3 controller for four decks and two FX units, with pad lights,
          screen feedback, FX presets and rekordbox start-up automation, and wrapped it in this desktop app. Thank you Tim and every contributor.
        </Text>
        <List size="sm" spacing={4}>
          {CONTRIBUTORS.map(([name, url, what]) => (
            <List.Item key={name}>
              {link(url, name)}{" "}
              <Text span c="dimmed" size="sm">
                · {what}
              </Text>
            </List.Item>
          ))}
        </List>
        <Text size="xs" c="dimmed">
          RekordJog: MIT License, Copyright (c) 2023 timkondratiev. RekordJog Minilab keeps that license.
        </Text>
      </Stack>
      <Stack gap="xs">
        <Title order={2}>How it works</Title>
        <Text size="sm" c="dimmed" maw={720}>
          The MiniLab 3 talks to RekordJog, never to rekordbox directly. RekordJog keeps track of which decks each FX unit is on and which effect
          and beat period each of the six FX slots holds, rewrites the messages for rekordbox (one part-isolator or key message per deck, several
          FX-select steps to skip the effects you do not use), and lights the pads and writes on the MiniLab's screen. Nothing leaves your computer.
        </Text>
      </Stack>
      <Stack gap="xs">
        <Title order={2}>Open source inside</Title>
        <List size="sm" spacing={4}>
          {LIBS.map(([name, url, what]) => (
            <List.Item key={name}>
              {link(url, name)}{" "}
              <Text span c="dimmed" size="sm">
                · {what}
              </Text>
            </List.Item>
          ))}
        </List>
      </Stack>
    </PopuriCredits>
  );
}
