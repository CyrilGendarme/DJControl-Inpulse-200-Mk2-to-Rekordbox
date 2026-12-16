import { Anchor, Autocomplete, Button, Chip, Group, List, Select, SimpleGrid, Stack, Switch, Text, TextInput, Title } from "@mantine/core";
import {
  beatPeriodsOf,
  DEFAULT_SETTINGS,
  FX_NAMES,
  inRekordboxOrder,
  type AppSettings,
  type BeatPeriod,
  type FxName,
  type PortRole,
  type Preset,
  type Snapshot,
} from "@rekordjog/core";
import { TbFileSpreadsheet, TbFolderOpen, TbRefresh } from "react-icons/tb";
import { openLink } from "../desktop";
import { api, isDemo, useSettings } from "../lib/api";

const PORTS: { role: PortRole; label: string; help: string }[] = [
  { role: "input", label: "MiniLab 3 (input)", help: "The controller's MIDI port." },
  { role: "controller", label: "MiniLab 3 lights and screen (output)", help: "The same controller, to light the pads and write on its screen." },
  { role: "rekordbox", label: "To rekordbox (output)", help: "A loopMIDI port that rekordbox listens to through the Minilab3 mapping." },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="panel" style={{ padding: 20 }}>
      <Stack gap="md">
        <Title order={3}>{title}</Title>
        {children}
      </Stack>
    </div>
  );
}

function PresetEditor({ settings, save }: { settings: AppSettings; save: (s: AppSettings) => void }) {
  const fx = settings.fx;
  const setEntry = (p: 0 | 1, i: number, entry: [FxName, BeatPeriod]) => {
    const presets = fx.presets.map((pr) => pr.map((e) => [...e])) as unknown as [Preset, Preset];
    (presets[p] as unknown as [FxName, BeatPeriod][])[i] = entry;
    save({ ...settings, fx: { ...fx, presets } });
  };
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
      {([0, 1] as const).map((p) => (
        <Stack key={p} gap="xs">
          <Text className="label">FX {p + 1} start</Text>
          {fx.presets[p].map(([name, beat], i) => {
            const periods = beatPeriodsOf(fx, name);
            return (
              <Group key={i} gap="xs" wrap="nowrap">
                <Text w={22} c="dimmed" size="sm">
                  {i + 1}
                </Text>
                <Select
                  aria-label={`FX ${p + 1} slot ${i + 1} effect`}
                  data={fx.availableFx}
                  value={name}
                  allowDeselect={false}
                  onChange={(v) => v && setEntry(p, i, [v as FxName, beatPeriodsOf(fx, v as FxName).includes(beat) ? beat : beatPeriodsOf(fx, v as FxName)[0]])}
                  style={{ flex: 1 }}
                />
                <Select
                  aria-label={`FX ${p + 1} slot ${i + 1} beat`}
                  data={[...periods]}
                  value={periods.includes(beat) ? beat : periods[0]}
                  allowDeselect={false}
                  onChange={(v) => v && setEntry(p, i, [name, v as BeatPeriod])}
                  w={100}
                />
              </Group>
            );
          })}
        </Stack>
      ))}
    </SimpleGrid>
  );
}

export default function Setup({ snap }: { snap: Snapshot }) {
  const [settings, save] = useSettings();
  if (!settings) return null;

  const toggleFx = (name: FxName) => {
    const has = settings.fx.availableFx.includes(name);
    const next = inRekordboxOrder(has ? settings.fx.availableFx.filter((f) => f !== name) : [...settings.fx.availableFx, name]);
    if (!next.length) return;
    // presets may only use available FX
    const presets = settings.fx.presets.map((pr) =>
      pr.map(([f, b]) => (next.includes(f) ? [f, b] : [next[0], beatPeriodsOf(settings.fx, next[0])[0]])),
    ) as unknown as [Preset, Preset];
    save({ ...settings, fx: { ...settings.fx, availableFx: next, presets } });
  };

  return (
    <Stack gap="md" p="md" maw={980} mx="auto">
      <Section title="MIDI ports">
        <Text size="sm" c="dimmed">
          Type a port name or part of it (it is matched case-insensitively), or pick one. Ports are picked up as soon as they appear.
        </Text>
        {PORTS.map(({ role, label, help }) => {
          const st = snap.ports[role];
          const names = role === "input" ? snap.available.inputs : snap.available.outputs;
          return (
            <Autocomplete
              key={role}
              label={label}
              description={help}
              data={names}
              value={settings.ports[role]}
              onChange={(v) => save({ ...settings, ports: { ...settings.ports, [role]: v } })}
              error={st.error}
              rightSectionWidth={140}
              rightSection={
                <Text size="xs" c={st.open ? "teal.4" : "dimmed"} pr="sm" ta="right" w="100%" truncate>
                  {st.open ? st.name : "not found"}
                </Text>
              }
            />
          );
        })}
        <Group>
          <Button variant="default" leftSection={<TbRefresh />} onClick={() => api.rescanPorts()} disabled={isDemo}>
            Reconnect ports
          </Button>
          <Button variant="subtle" color="gray" onClick={() => save({ ...settings, ports: DEFAULT_SETTINGS.ports })}>
            Default names
          </Button>
        </Group>
      </Section>

      <Section title="First time in rekordbox">
        <List type="ordered" size="sm" spacing={6}>
          <List.Item>
            Install{" "}
            <Anchor
              href="https://www.tobias-erichsen.de/software/loopmidi.html"
              onClick={(e) => {
                e.preventDefault();
                openLink("https://www.tobias-erichsen.de/software/loopmidi.html");
              }}
            >
              loopMIDI
            </Anchor>{" "}
            and create a port named <code>Virtual Minilab3</code>. Keep loopMIDI running (it can start with Windows).
          </List.Item>
          <List.Item>
            In rekordbox, Preferences › Controller › MIDI, import the mapping <code>Minilab3.csv</code> for that port.
          </List.Item>
          <List.Item>Use a 4-deck horizontal layout. The automatic preparation clicks at fixed places of a maximized rekordbox on a 1920×1080 main screen.</List.Item>
        </List>
        <Group>
          <Button variant="default" leftSection={<TbFileSpreadsheet />} onClick={() => api.showMappingFile()} disabled={isDemo}>
            Show the mapping file
          </Button>
        </Group>
      </Section>

      <Section title="rekordbox">
        <Group align="flex-end" wrap="nowrap">
          <TextInput
            label="rekordbox.exe"
            description={snap.rekordbox.exe ? `In use: ${snap.rekordbox.exe}` : "Not found: pick it"}
            placeholder="Newest one in C:\Program Files\rekordbox"
            value={settings.rekordboxExe}
            onChange={(e) => save({ ...settings, rekordboxExe: e.currentTarget.value })}
            style={{ flex: 1 }}
          />
          <Button
            variant="default"
            leftSection={<TbFolderOpen />}
            disabled={isDemo}
            onClick={async () => {
              const p = await api.pickRekordboxExe();
              if (p) save({ ...settings, rekordboxExe: p });
            }}
          >
            Browse
          </Button>
        </Group>
        <Switch
          label="Prepare rekordbox when RekordJog starts"
          description="Launches rekordbox if needed, turns the FX, sampler and mixer panels on, the mix point link off, and loads your FX presets (3 s countdown, can be skipped)."
          checked={settings.prepareOnLaunch}
          onChange={(e) => save({ ...settings, prepareOnLaunch: e.currentTarget.checked })}
        />
        <Switch
          label="Maximize rekordbox on the main screen first"
          description="Useful when rekordbox is not already full screen: the clicks assume it is."
          checked={settings.maximizeRekordbox}
          onChange={(e) => save({ ...settings, maximizeRekordbox: e.currentTarget.checked })}
        />
      </Section>

      <Section title="FX">
        <Text size="sm" c="dimmed">
          The FX the stepped knob goes through (RekordJog skips the others in rekordbox's list). Effects without a known beat list use every period.
        </Text>
        <Chip.Group multiple value={settings.fx.availableFx}>
          <Group gap={6}>
            {FX_NAMES.map((name) => (
              <Chip key={name} value={name} size="xs" radius={0} onClick={() => toggleFx(name)} variant="outline">
                {name}
              </Chip>
            ))}
          </Group>
        </Chip.Group>
        <PresetEditor settings={settings} save={save} />
        <Text size="xs" c="dimmed">
          Changing FX resets the controller to these presets: run Prepare rekordbox again so rekordbox matches.
        </Text>
        <Group>
          <Button variant="subtle" color="gray" onClick={() => save({ ...settings, fx: DEFAULT_SETTINGS.fx })}>
            Default FX
          </Button>
        </Group>
      </Section>
    </Stack>
  );
}
