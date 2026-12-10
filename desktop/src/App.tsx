import { useCallback, useMemo } from 'react';
import { useSettings, useHoverCapture } from './state/hooks';
import { OverlayScene } from './scene/OverlayScene';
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
  const { setCapture } = useHoverCapture();

  const onHoverChange = useCallback(
    (hovering: boolean) => {
      if (settings?.interactionMode === 'smart') setCapture(hovering);
      else setCapture(false);
    },
    [settings?.interactionMode, setCapture],
  );

  if (!settings) return null;

  if (route === 'avatar') return <AvatarModal settings={settings.avatar} />;
  if (route === 'room') return <RoomPrompt />;

  return <OverlayScene settings={settings} onHoverChange={onHoverChange} />;
}
