import { useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { AvatarTraits } from '@brickwinter/shared';
import { MAX_PLAYERS_PER_ROOM } from '@brickwinter/shared';

export const MULTIPLAYER_URL: string =
  (import.meta.env.VITE_MULTIPLAYER_URL as string | undefined) ?? 'http://localhost:8787';

export interface PeerState {
  id: string;
  avatar: AvatarTraits;
  x: number;
  z: number;
}

export interface ThrowPayload {
  from: { x: number; z: number };
  to: { x: number; z: number };
}

export interface SnowmanPayload {
  x: number;
  z: number;
}

export type MultiplayerStatus = 'disabled' | 'connecting' | 'online' | 'error' | 'full';

export interface MultiplayerSession {
  status: MultiplayerStatus;
  peers: PeerState[];
  notifyPosition: (x: number, z: number) => void;
  sendThrow: (payload: ThrowPayload) => void;
  sendSnowman: (payload: SnowmanPayload) => void;
  onPeerThrow: (handler: (payload: ThrowPayload & { fromId: string }) => void) => () => void;
  onPeerSnowman: (handler: (payload: SnowmanPayload & { fromId: string }) => void) => () => void;
}

interface JoinMessage {
  room: string;
  avatar: AvatarTraits;
  x: number;
  z: number;
}

/**
 * Real-time snowball-fight session. Returns an inert session (status
 * 'disabled', no socket) whenever multiplayer is off or no avatar exists, so
 * the scene code never branches on connectivity. Step 2 only needs `/server`
 * speaking this same message protocol.
 */
export function useMultiplayer(
  enabled: boolean,
  room: string,
  avatar: AvatarTraits | null,
  initialX = 0,
  initialZ = 0,
): MultiplayerSession {
  const [status, setStatus] = useState<MultiplayerStatus>('disabled');
  const [peers, setPeers] = useState<PeerState[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const posRef = useRef({ x: initialX, z: initialZ });

  const disabled = !enabled || avatar === null;

  useEffect(() => {
    if (disabled) {
      setStatus('disabled');
      setPeers([]);
      return;
    }
    setStatus('connecting');
    const socket = io(MULTIPLAYER_URL, { transports: ['websocket'], reconnectionAttempts: 3 });
    socketRef.current = socket;

    const join: JoinMessage = { room, avatar: avatar as AvatarTraits, x: initialX, z: initialZ };
    socket.on('connect', () => socket.emit('join', join));
    socket.on('peers', (list: PeerState[]) => {
      setPeers(list);
      setStatus('online');
    });
    socket.on('peer:joined', (peer: PeerState) => setPeers((p) => [...p.filter((q) => q.id !== peer.id), peer]));
    socket.on('peer:left', (id: string) => setPeers((p) => p.filter((q) => q.id !== id)));
    socket.on('peer:pos', (update: { id: string; x: number; z: number }) =>
      setPeers((p) => p.map((q) => (q.id === update.id ? { ...q, x: update.x, z: update.z } : q))),
    );
    socket.on('room:full', () => setStatus('full'));
    socket.on('connect_error', () => setStatus('error'));
    socket.on('disconnect', () => setStatus('connecting'));

    return () => {
      socket.close();
      socketRef.current = null;
      setPeers([]);
      setStatus('disabled');
    };
  }, [disabled, room, avatar, initialX, initialZ]);

  return useMemo<MultiplayerSession>(
    () => ({
      status,
      peers,
      notifyPosition: (x, z) => {
        posRef.current = { x, z };
        socketRef.current?.emit('pos', { x, z });
      },
      sendThrow: (payload) => socketRef.current?.emit('throw', payload),
      sendSnowman: (payload) => socketRef.current?.emit('snowman', payload),
      onPeerThrow: (handler) => {
        socketRef.current?.on('throw', handler);
        return () => socketRef.current?.off('throw', handler);
      },
      onPeerSnowman: (handler) => {
        socketRef.current?.on('snowman', handler);
        return () => socketRef.current?.off('snowman', handler);
      },
    }),
    [status, peers],
  );
}

export const ROOM_CAP = MAX_PLAYERS_PER_ROOM;
