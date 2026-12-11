import { useMemo } from 'react';
import { useSettings } from './state/hooks';
import { SnowOverlay } from './snow/SnowOverlay';
import Welcome from './welcome/Welcome';
import RoomPrompt from './room/RoomPrompt';

type Route = 'overlay' | 'welcome' | 'room';

function currentRoute(): Route {
  const hash = window.location.hash.replace('#/', '').replace('#', '');
  if (hash === 'welcome') return 'welcome';
  if (hash === 'room') return 'room';
  return 'overlay';
}

export default function App() {
  const route = useMemo(currentRoute, []);
  const settings = useSettings();

  if (!settings) return null;

  if (route === 'welcome') return <Welcome profile={settings.profile} />;
  if (route === 'room') return <RoomPrompt />;

  return <SnowOverlay settings={settings} />;
}
