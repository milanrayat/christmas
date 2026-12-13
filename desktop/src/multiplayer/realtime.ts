import { useEffect, useRef, useState } from 'react';
import { RealtimeClient, type RealtimeChannel } from '@supabase/realtime-js';
import { normalizeProfile, type PlayerProfile } from '@brickwinter/shared';

/**
 * Online play over Supabase Realtime: Presence says who is running
 * BrickWinter right now, Broadcast carries snowball throws. No database, no
 * server of our own. The project URL and publishable key are baked in at
 * build time and are public by design.
 */
const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? '';
export const ONLINE_CONFIGURED = URL.length > 0 && KEY.length > 0;

export interface OnlinePlayer {
  id: string;
  profile: PlayerProfile;
  xf: number;
  since: number;
}

export type OnlineStatus = 'off' | 'unconfigured' | 'connecting' | 'online' | 'error';

export interface ThrowMessage {
  from: string;
  to: string;
}

/**
 * One Realtime socket per session. The client keeps a single channel per
 * topic and removes it asynchronously, so sharing one client across quick
 * re-joins (room switch, React StrictMode) would hand back the old,
 * already-subscribed channel.
 */
function realtimeClient(): RealtimeClient {
  return new RealtimeClient(`${URL.replace(/^http/i, 'ws').replace(/\/$/, '')}/realtime/v1`, {
    params: { apikey: KEY, eventsPerSecond: 8 },
  });
}

/** Stable anonymous id for this computer + a stable spot on the drift. */
export function localIdentity(): { id: string; xf: number } {
  let id = localStorage.getItem('brickwinter.id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('brickwinter.id', id);
  }
  let xf = Number(localStorage.getItem('brickwinter.xf'));
  // figures stand between the caption (left) and the campus vignette (right)
  if (!(xf >= XF_MIN && xf <= XF_MAX)) {
    xf = XF_MIN + Math.random() * (XF_MAX - XF_MIN);
    localStorage.setItem('brickwinter.xf', String(xf));
  }
  return { id, xf };
}

const ID_RE = /^[0-9a-f-]{36}$/i;
const XF_MIN = 0.25;
const XF_MAX = 0.75;

function readPresence(ch: RealtimeChannel, selfId: string): OnlinePlayer[] {
  const state = ch.presenceState<{ profile?: unknown; xf?: unknown; since?: unknown }>();
  const out: OnlinePlayer[] = [];
  for (const [key, metas] of Object.entries(state)) {
    const meta = metas[metas.length - 1];
    if (!meta || key === selfId || !ID_RE.test(key)) continue;
    const profile = normalizeProfile(meta.profile);
    const xf = Number(meta.xf);
    if (!profile) continue;
    out.push({
      id: key,
      profile,
      xf: xf >= XF_MIN && xf <= XF_MAX ? xf : 0.5,
      since: Number(meta.since) || Date.now(),
    });
  }
  return out.sort((a, b) => a.since - b.since);
}

export interface OnlineSession {
  status: OnlineStatus;
  players: OnlinePlayer[];
  sendThrow: (to: string) => boolean;
}

/**
 * Joins `brickwinter:<room>` while enabled. `onThrow` fires for throws other
 * players make (any target), already validated and rate-limited.
 */
export function useOnline(
  enabled: boolean,
  room: string,
  self: { id: string; xf: number; profile: PlayerProfile | null },
  onThrow: (msg: ThrowMessage) => void,
): OnlineSession {
  const [status, setStatus] = useState<OnlineStatus>('off');
  const [players, setPlayers] = useState<OnlinePlayer[]>([]);
  const chRef = useRef<RealtimeChannel | null>(null);
  const onThrowRef = useRef(onThrow);
  onThrowRef.current = onThrow;
  const sent = useRef<number[]>([]);
  const profileJson = JSON.stringify(self.profile);

  useEffect(() => {
    if (!enabled || !self.profile) {
      setStatus('off');
      setPlayers([]);
      return;
    }
    if (!ONLINE_CONFIGURED) {
      setStatus('unconfigured');
      return;
    }
    setStatus('connecting');
    const since = Date.now();
    const rt = realtimeClient();
    const ch = rt.channel(`brickwinter:${room}`, {
      config: { presence: { key: self.id }, broadcast: { self: false, ack: false } },
    });
    chRef.current = ch;
    const received = new Map<string, number[]>();

    ch.on('presence', { event: 'sync' }, () => setPlayers(readPresence(ch, self.id)));
    ch.on('broadcast', { event: 'throw' }, ({ payload }) => {
      const msg = payload as Partial<ThrowMessage>;
      if (typeof msg.from !== 'string' || typeof msg.to !== 'string') return;
      if (!ID_RE.test(msg.from) || !ID_RE.test(msg.to) || msg.from === self.id) return;
      // ignore anyone throwing more than 4 a second
      const now = Date.now();
      const times = (received.get(msg.from) ?? []).filter((t) => now - t < 1000);
      times.push(now);
      received.set(msg.from, times);
      if (times.length > 4) return;
      onThrowRef.current({ from: msg.from, to: msg.to });
    });
    ch.subscribe((s) => {
      if (s === 'SUBSCRIBED') {
        setStatus('online');
        void ch.track({ profile: self.profile, xf: self.xf, since });
      } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setStatus('error');
      else if (s === 'CLOSED') setStatus('connecting');
    });

    return () => {
      chRef.current = null;
      // leaving the channel drops our presence for everyone else
      void ch.unsubscribe().finally(() => rt.disconnect());
      setPlayers([]);
    };
    // profileJson stands in for the profile object
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, room, self.id, self.xf, profileJson]);

  return {
    status,
    players,
    sendThrow: (to: string) => {
      const ch = chRef.current;
      if (!ch || status !== 'online') return false;
      const now = Date.now();
      sent.current = sent.current.filter((t) => now - t < 1000);
      if (sent.current.length >= 2) return false;
      sent.current.push(now);
      void ch.send({ type: 'broadcast', event: 'throw', payload: { from: self.id, to } });
      return true;
    },
  };
}
