import { useMemo } from 'react';
import { useSettings } from './state/hooks';
import { SnowOverlay } from './snow/SnowOverlay';
import AvatarModal from './avatar/AvatarModal';
import RoomPrompt from './room/RoomPrompt';

type Route = 'overlay' | 'avatar' | 'room';

function currentRoute(): Route {
  const hash = window.location.hash.replace('#/', '').replace('#', '');
  if (hash === 'avatar') return 'avatar';
  if (hash === 'room') return 'room';
  return 'overlay';
}

export default function App() {
  const route = useMemo(currentRoute, []);
  const settings = useSettings();

  if (!settings) return null;

  if (route === 'avatar') return <AvatarModal settings={settings.avatar} />;
  if (route === 'room') return <RoomPrompt />;

  return <SnowOverlay settings={settings} />;
}
