import { Badge, Button, Group, Progress, Stack, Switch, Text, Tooltip, UnstyledButton } from "@mantine/core";
import type { Snapshot, SlotView } from "@rekordjog/core";
import { useState } from "react";
import { TbChevronLeft, TbChevronRight, TbMinus, TbPlayerPlay, TbPlus, TbX } from "react-icons/tb";
import Monitor from "../components/Monitor";
import StatusStrip from "../components/StatusStrip";
import { api } from "../lib/api";
import { pressFxSlot, pressPad, pressSamplerVolume, pressSemitone, turnSteppedKnob } from "../lib/controls";

const rgb = ([r, g, b]: readonly number[]) => `rgb(${Math.round(r * 2)}, ${Math.round(g * 2)}, ${Math.round(b * 2)})`;

function StartupCard({ snap }: { snap: Snapshot }) {
  const s = snap.startup;
  if (s.phase === "idle") return null;
  const busy = s.phase === "countdown" || s.phase === "running";
  const title =
    s.phase === "countdown"
      ? `Preparing rekordbox in ${s.countdown} s`
      : s.phase === "running"
        ? "Preparing rekordbox"
        : s.phase === "done"
          ? "rekordbox is ready"
          : s.phase === "cancelled"
            ? "Preparation stopped"
            : "rekordbox could not be prepared";
  return (
    <div className="panel startup" data-phase={s.phase}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={6} style={{ flex: 1 }}>
          <Text className="label" c={s.phase === "error" ? "red.4" : undefined}>
            {title}
          </Text>
          {busy && (
            <Text size="sm" c="dimmed">
              {s.phase === "countdown"
                ? "RekordJog will click in rekordbox's top bar and FX slots: leave the mouse alone for about 20 seconds."
                : `${s.current + 1}/${s.steps.length} · ${s.steps[s.current]}`}
            </Text>
          )}
          {s.phase === "error" && <Text size="sm">{s.error}</Text>}
          {s.phase === "running" && <Progress value={((s.current + 0.5) / s.steps.length) * 100} size="sm" color="brand" />}
        </Stack>
        {busy ? (
          <Button variant="default" leftSection={<TbX />} onClick={() => api.cancelPrepare()}>
            {s.phase === "countdown" ? "Skip" : "Stop"}
          </Button>
        ) : (
          s.phase !== "done" && (
            <Button variant="default" leftSection={<TbPlayerPlay />} onClick={() => api.prepareRekordbox()}>
              Try again
            </Button>
          )
        )}
      </Group>
    </div>
  );
}

function Slot({ unit, index, slot }: { unit: 1 | 2; index: number; slot: SlotView }) {
  return (
    <UnstyledButton className="slot" data-on={slot.active || undefined} data-unit={unit} onClick={() => pressFxSlot(unit, index)}>
      <Group justify="space-between" wrap="nowrap">
        <Text className="slot-id">
          FX{unit} · {index + 1}
        </Text>
        <span className="slot-led" />
      </Group>
      <Text className="slot-fx">{slot.fx}</Text>
      <Group justify="space-between" wrap="nowrap" gap={8}>
        <Badge variant="outline" color="gray" radius={0} className="slot-beat">
          {slot.beat}
        </Badge>
        <div className="slot-level" title={slot.level === null ? "Knob not moved yet" : `Knob ${Math.round((slot.level / 127) * 100)} %`}>
          <div style={{ width: `${slot.level === null ? 0 : (slot.level / 127) * 100}%` }} />
        </div>
      </Group>
    </UnstyledButton>
  );
}

export default function Live({ snap }: { snap: Snapshot }) {
  const [shift, setShift] = useState(false);
  const lines = [snap.screen.top, snap.screen.bottom];
  return (
    <Stack gap="md" p="md" maw={1180} mx="auto">
      <StatusStrip snap={snap} />
      <StartupCard snap={snap} />

      <div className="minilab panel" data-off={!snap.bridge || undefined}>
        <div className="minilab-top">
          <div className="oled" aria-label="MiniLab 3 screen">
            {lines.map((l, i) => (
              <div key={i} className="oled-line">
                {l || " "}
              </div>
            ))}
          </div>

          <Stack gap={8} align="center">
            <Text className="label">FX select</Text>
            <Group gap={6} wrap="nowrap">
              <Tooltip label={shift ? "Shorter beat period on active slots" : "Previous FX on active slots"}>
                <Button variant="default" size="compact-lg" onClick={() => turnSteppedKnob(false, shift)} aria-label="Turn left">
                  <TbChevronLeft />
                </Button>
              </Tooltip>
              <div className="knob" data-shift={shift || undefined} />
              <Tooltip label={shift ? "Longer beat period on active slots" : "Next FX on active slots"}>
                <Button variant="default" size="compact-lg" onClick={() => turnSteppedKnob(true, shift)} aria-label="Turn right">
                  <TbChevronRight />
                </Button>
              </Tooltip>
            </Group>
            <Switch size="xs" label="Shift: beat period" checked={shift} onChange={(e) => setShift(e.currentTarget.checked)} />
          </Stack>

          <Stack gap={8} align="center">
            <Text className="label">Key (FX1 decks)</Text>
            <Group gap={6} wrap="nowrap">
              <Button variant="default" size="compact-lg" onClick={() => pressSemitone(false)} aria-label="Semitone down">
                <TbMinus />
              </Button>
              <Button variant="default" size="compact-lg" onClick={() => pressSemitone(true)} aria-label="Semitone up">
                <TbPlus />
              </Button>
            </Group>
            <Text className="label" mt={4}>
              Sampler volume
            </Text>
            <UnstyledButton className="toggle-pill" data-on={snap.samplerVolumeOn || undefined} onClick={pressSamplerVolume}>
              {snap.samplerVolumeOn ? "Next press: full" : "Next press: off"}
            </UnstyledButton>
          </Stack>
        </div>

        <div className="units">
          {([1, 2] as const).map((unit) => (
            <div key={unit} className="unit">
              <Text className="label">FX {unit}</Text>
              <div className="slots">
                {(unit === 1 ? snap.fx1 : snap.fx2).map((s, i) => (
                  <Slot key={i} unit={unit} index={i} slot={s} />
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="pads">
          {snap.pads.map((on, i) => {
            const color = snap.padColors[i];
            return (
              <UnstyledButton
                key={i}
                className="pad"
                data-on={on || undefined}
                style={on && color ? { background: rgb(color), boxShadow: `0 0 18px ${rgb(color)}55` } : undefined}
                onClick={() => pressPad(i)}
                aria-pressed={on}
              >
                <span className="pad-unit">FX{i < 4 ? 1 : 2}</span>
                <span className="pad-deck">Deck {(i % 4) + 1}</span>
              </UnstyledButton>
            );
          })}
        </div>
        <Text size="xs" c="dimmed" ta="center">
          Click any control to press it as if on the MiniLab. Pads 1-4 send FX1 to decks 1-4, pads 5-8 send FX2. The faders drive the part isolators of
          the FX1 decks.
        </Text>
      </div>

      <Monitor />
    </Stack>
  );
}
