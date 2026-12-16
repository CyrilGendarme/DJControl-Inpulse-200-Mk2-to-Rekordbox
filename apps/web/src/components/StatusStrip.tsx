import { Button, Group, Switch, Text, Tooltip } from "@mantine/core";
import type { PortRole, Snapshot } from "@rekordjog/core";
import { TbPlayerPlay } from "react-icons/tb";
import { api, isDemo } from "../lib/api";

const ROLE_LABEL: Record<PortRole, string> = {
  input: "MiniLab 3",
  controller: "Lights & screen",
  rekordbox: "To rekordbox",
};

function Light({ ok, warn, label, detail }: { ok: boolean; warn?: boolean; label: string; detail: string }) {
  return (
    <Tooltip label={detail} multiline maw={320}>
      <div className="status-item" data-state={ok ? "ok" : warn ? "warn" : "off"}>
        <span className="status-dot" />
        <Text size="sm" fw={500}>
          {label}
        </Text>
      </div>
    </Tooltip>
  );
}

export default function StatusStrip({ snap }: { snap: Snapshot }) {
  const busy = snap.startup.phase === "running" || snap.startup.phase === "countdown";
  const rb = snap.rekordbox.running;
  return (
    <div className="panel status-strip">
      <Group gap="lg" wrap="wrap">
        {(Object.keys(ROLE_LABEL) as PortRole[]).map((role) => {
          const p = snap.ports[role];
          const detail = p.error ?? (p.open ? `Connected: ${p.name}` : `No MIDI port matching "${p.pattern}". Plug it in, or pick it in Setup.`);
          return <Light key={role} ok={p.open} warn={!!p.error} label={ROLE_LABEL[role]} detail={detail} />;
        })}
        <Light
          ok={rb === true}
          label="rekordbox"
          detail={rb === null ? "Unknown (Windows only)" : rb ? "rekordbox is running" : "rekordbox is not running"}
        />
      </Group>
      <Group gap="md" wrap="nowrap">
        <Tooltip label="Launches rekordbox if needed, turns its FX, sampler and mixer panels on, and loads your FX presets in its six FX slots">
          <Button leftSection={<TbPlayerPlay />} onClick={() => api.prepareRekordbox()} disabled={busy || isDemo}>
            Prepare rekordbox
          </Button>
        </Tooltip>
        <Switch
          label="Bridge"
          checked={snap.bridge}
          disabled={busy}
          onChange={(e) => api.setBridge(e.currentTarget.checked)}
          title="Forward the MiniLab to rekordbox"
        />
      </Group>
    </div>
  );
}
