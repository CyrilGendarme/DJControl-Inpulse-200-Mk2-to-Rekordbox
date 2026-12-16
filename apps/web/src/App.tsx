import { Anchor, AppShell, Group, MantineProvider, Text, UnstyledButton } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { cssVariablesResolver, mantineTheme, PopuriSplash } from "@popuri/kit/web";
import { useEffect, useState } from "react";
import { openLink } from "./desktop";
import { isDemo, useSnapshot } from "./lib/api";
import Credits from "./pages/Credits";
import Live from "./pages/Live";
import Setup from "./pages/Setup";

type Route = "live" | "setup" | "credits";
const routeOf = (): Route => (location.hash.startsWith("#/credits") ? "credits" : location.hash.startsWith("#/setup") ? "setup" : "live");

export default function App() {
  const [route, setRoute] = useState<Route>(routeOf);
  const [fontsReady, setFontsReady] = useState(false);
  const snap = useSnapshot();

  useEffect(() => {
    const on = () => {
      setRoute(routeOf());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    // launch screen until the fonts and the engine's first state are in
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);

  const nav = (r: Route, label: string) => (
    <UnstyledButton component="a" href={`#/${r === "live" ? "" : r}`} className="nav-link" data-active={route === r || undefined}>
      {label}
    </UnstyledButton>
  );

  return (
    <MantineProvider theme={mantineTheme} cssVariablesResolver={cssVariablesResolver} defaultColorScheme="dark" forceColorScheme="dark">
      <Notifications position="bottom-right" />
      <PopuriSplash appName="RekordJog Minilab" appId="rekordjog-minilab" ready={fontsReady && !!snap} />
      <AppShell header={{ height: 60 }} padding={0}>
        <AppShell.Header className="app-header">
          <Group h="100%" px="md" justify="space-between" wrap="nowrap">
            <Group gap={10} align="baseline" wrap="nowrap">
              <a href="#/" className="wordmark">
                RekordJog <span className="wordmark-accent">Minilab</span>
              </a>
              <Anchor
                href="https://popuri.com"
                className="byline"
                underline="hover"
                onClick={(e) => {
                  e.preventDefault();
                  openLink("https://popuri.com");
                }}
              >
                by popuri
              </Anchor>
            </Group>
            <Group gap={4} wrap="nowrap">
              {nav("live", "Live")}
              {nav("setup", "Setup")}
              {nav("credits", "Credits")}
            </Group>
          </Group>
        </AppShell.Header>
        <AppShell.Main>
          {isDemo && (
            <Text className="demo-banner" size="sm" ta="center" py={6}>
              Demo in the browser: no MIDI here. The desktop app talks to your MiniLab 3 and rekordbox.
            </Text>
          )}
          {snap && route === "live" && <Live snap={snap} />}
          {snap && route === "setup" && <Setup snap={snap} />}
          {route === "credits" && <Credits />}
          <Text component="footer" size="xs" c="dimmed" ta="center" py="lg">
            Everything runs on your computer: no account, no server.
          </Text>
        </AppShell.Main>
      </AppShell>
    </MantineProvider>
  );
}
