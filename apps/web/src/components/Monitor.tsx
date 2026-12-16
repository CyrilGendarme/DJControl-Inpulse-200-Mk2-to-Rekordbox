import { Button, Checkbox, Collapse, Group, Text } from "@mantine/core";
import type { MonitorEntry } from "@rekordjog/core";
import { useEffect, useRef, useState } from "react";
import { TbChevronDown, TbChevronUp } from "react-icons/tb";
import { api } from "../lib/api";

const DIR: Record<MonitorEntry["dir"], string> = { in: "MiniLab →", app: "App →", rb: "→ rekordbox", ctl: "→ MiniLab" };
const MAX = 300;

/** Live list of the MIDI going through the bridge. */
export default function Monitor() {
  const [open, setOpen] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [entries, setEntries] = useState<MonitorEntry[]>([]);
  const box = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      api.onMonitor((batch) => {
        setEntries((prev) => {
          const next = prev.concat(batch);
          return next.length > MAX ? next.slice(next.length - MAX) : next;
        });
      }),
    [],
  );
  useEffect(() => {
    if (open && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [entries, open]);

  const shown = showFeedback ? entries : entries.filter((e) => e.dir !== "ctl");
  return (
    <div className="panel" style={{ padding: 0 }}>
      <Group justify="space-between" px="md" py={8}>
        <Button variant="subtle" color="gray" size="compact-sm" onClick={() => setOpen((o) => !o)} rightSection={open ? <TbChevronUp /> : <TbChevronDown />}>
          <span className="label" style={{ color: "inherit" }}>
            MIDI monitor
          </span>
        </Button>
        {open && (
          <Group gap="md">
            <Checkbox size="xs" label="MiniLab feedback" checked={showFeedback} onChange={(e) => setShowFeedback(e.currentTarget.checked)} />
            <Button variant="subtle" color="gray" size="compact-xs" onClick={() => setEntries([])}>
              Clear
            </Button>
          </Group>
        )}
      </Group>
      <Collapse in={open}>
        <div className="monitor" ref={box}>
          {shown.length === 0 && (
            <Text size="sm" c="dimmed" p="sm">
              Touch a control on the MiniLab (or in the app).
            </Text>
          )}
          {shown.map((e, i) => (
            <div key={i} className="monitor-line" data-dir={e.dir}>
              <span className="monitor-time">{new Date(e.t).toLocaleTimeString(undefined, { hour12: false })}</span>
              <span className="monitor-dir">{DIR[e.dir]}</span>
              <span>{e.text}</span>
            </div>
          ))}
        </div>
      </Collapse>
    </div>
  );
}
