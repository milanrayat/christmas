import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server, type Socket } from 'socket.io';
import { MAX_PLAYERS_PER_ROOM, normalizeAvatarTraits } from '@brickwinter/shared';
import { extractAvatarFromImage } from './extractAvatar.js';

const PORT = Number(process.env.PORT ?? 8787);

const app = express();
app.use(cors());
app.use(express.json({ limit: '8mb' }));

app.post('/api/extract-avatar', async (req, res) => {
  const image = typeof req.body?.image === 'string' ? req.body.image : '';
  if (!image.startsWith('data:image/')) {
    res.status(400).json({ error: 'body.image must be an image data URL' });
    return;
  }
  try {
    const outcome = await extractAvatarFromImage(image);
    // Stateless: the photo is parsed in memory and dropped with the request.
    res.json({ traits: outcome.traits, source: outcome.source });
  } catch (error) {
    console.error('extract-avatar failed:', error);
    res.status(500).json({ error: 'avatar extraction failed' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, transports: ['websocket'] });

interface Player {
  id: string;
  room: string;
  avatar: ReturnType<typeof normalizeAvatarTraits>;
  x: number;
  z: number;
}

const players = new Map<string, Player>();
const roomMembers = new Map<string, Set<string>>();

function joinRoom(socket: Socket, room: string): boolean {
  const members = roomMembers.get(room);
  if (members && members.size >= MAX_PLAYERS_PER_ROOM) return false;
  if (members && members.has(socket.id)) return true;
  socket.join(room);
  if (!members) roomMembers.set(room, new Set());
  roomMembers.get(room)?.add(socket.id);
  return true;
}

function leaveRoom(socket: Socket): void {
  const player = players.get(socket.id);
  if (!player) return;
  socket.leave(player.room);
  roomMembers.get(player.room)?.delete(socket.id);
  players.delete(socket.id);
  io.to(player.room).emit('peer:left', socket.id);
}

io.on('connection', (socket) => {
  socket.on('join', (msg: { room?: string; avatar?: unknown; x?: number; z?: number }) => {
    const room = String(msg.room ?? 'SNOW').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'SNOW';
    if (!joinRoom(socket, room)) {
      socket.emit('room:full');
      return;
    }
    const player: Player = {
      id: socket.id,
      room,
      avatar: normalizeAvatarTraits(msg.avatar),
      x: Number(msg.x) || 0,
      z: Number(msg.z) || 0,
    };
    players.set(socket.id, player);
    const peers = [...players.values()].filter((p) => p.room === room && p.id !== socket.id);
    socket.emit('peers', peers.map((p) => ({ id: p.id, avatar: p.avatar, x: p.x, z: p.z })));
    socket.to(room).emit('peer:joined', { id: player.id, avatar: player.avatar, x: player.x, z: player.z });
  });

  socket.on('pos', (msg: { x?: number; z?: number }) => {
    const player = players.get(socket.id);
    if (!player) return;
    player.x = Number(msg.x) || player.x;
    player.z = Number(msg.z) || player.z;
    socket.to(player.room).emit('peer:pos', { id: socket.id, x: player.x, z: player.z });
  });

  socket.on('throw', (msg: { from?: { x: number; z: number }; to?: { x: number; z: number } }) => {
    const player = players.get(socket.id);
    if (!player || !msg.from || !msg.to) return;
    io.to(player.room).emit('throw', { fromId: socket.id, from: msg.from, to: msg.to });
  });

  socket.on('snowman', (msg: { x?: number; z?: number }) => {
    const player = players.get(socket.id);
    if (!player || typeof msg.x !== 'number' || typeof msg.z !== 'number') return;
    socket.to(player.room).emit('snowman', { fromId: socket.id, x: msg.x, z: msg.z });
  });

  socket.on('disconnect', () => leaveRoom(socket));
});

server.listen(PORT, () => {
  console.log(`BrickWinter server listening on http://localhost:${PORT}`);
});
