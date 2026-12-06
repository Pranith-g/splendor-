import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import {
  MAX_NAME_LENGTH,
  ROOM_CODE_LENGTH,
  applyAction,
  chooseBotAction,
  createGame,
  randomSeed,
  toPlayerView,
  validateAction,
  type Ack,
  type BotLevel,
  type ClientToServerEvents,
  type GameState,
  type PublicSeat,
  type RoomInfo,
  type RoomStatus,
  type ServerToClientEvents,
} from '@gemcrest/engine';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;
type ClientSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

interface Seat {
  id: string;
  name: string;
  isBot: boolean;
  botLevel: BotLevel | null;
  session: string | null;
  socketId: string | null;
  disconnectedAt: number | null;
}

interface Room {
  code: string;
  status: RoomStatus;
  seats: Seat[];
  hostSeatId: string | null;
  spectators: Set<string>;
  game: GameState | null;
  timer: NodeJS.Timeout | null;
  lastActivity: number;
}

export interface GameServerOptions {
  port?: number;
  /** Delay before a bot moves, so humans can follow along. */
  botDelayMs?: number;
  /** How long a disconnected player's turn waits before autopilot plays it. */
  disconnectGraceMs?: number;
  /** Idle rooms with nobody connected are removed after this long. */
  roomIdleMs?: number;
  /** Folder with the built client (index.html); served when present. */
  clientDist?: string;
}

export interface GameServer {
  http: HttpServer;
  io: IO;
  port: number;
  rooms: Map<string, Room>;
  close: () => Promise<void>;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOT_NAMES = ['Brother Tomasso', 'Signora Vela', 'Master Orsini', 'Old Gaspare', 'Donna Clarice', 'Ser Fabrizio'];

const sanitizeName = (raw: unknown): string => {
  const name = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, MAX_NAME_LENGTH) : '';
  return name || 'Merchant';
};
const isSession = (s: unknown): s is string => typeof s === 'string' && s.length >= 8 && s.length <= 100;
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export function createGameServer(opts: GameServerOptions = {}): Promise<GameServer> {
  const botDelayMs = opts.botDelayMs ?? 1100;
  const graceMs = opts.disconnectGraceMs ?? 60_000;
  const roomIdleMs = opts.roomIdleMs ?? 30 * 60_000;

  const app = express();
  app.disable('x-powered-by');
  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  if (opts.clientDist && existsSync(path.join(opts.clientDist, 'index.html'))) {
    const dist = opts.clientDist;
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    // SPA fallback (e.g. /r/ABCDE share links).
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  const http = createServer(app);
  const io: IO = new Server(http, { cors: { origin: true } });
  const rooms = new Map<string, Room>();
  /** socket id → room code */
  const socketRoom = new Map<string, string>();

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  function newCode(): string {
    for (;;) {
      const bytes = randomBytes(ROOM_CODE_LENGTH);
      let code = '';
      for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
      if (!rooms.has(code)) return code;
    }
  }

  function roomInfoFor(room: Room, socketId: string): RoomInfo {
    const you = room.seats.find((s) => s.socketId === socketId);
    const seats: PublicSeat[] = room.seats.map((s) => ({
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      botLevel: s.botLevel,
      connected: s.isBot || s.socketId !== null,
      isHost: s.id === room.hostSeatId,
    }));
    return { code: room.code, status: room.status, seats, youId: you?.id ?? null, spectators: room.spectators.size, maxSeats: 4 };
  }

  function socketsOf(room: Room): string[] {
    const ids = room.seats.map((s) => s.socketId).filter((x): x is string => !!x);
    return [...ids, ...room.spectators];
  }

  function broadcast(room: Room): void {
    room.lastActivity = Date.now();
    for (const sid of socketsOf(room)) {
      const sock = io.sockets.sockets.get(sid);
      if (!sock) continue;
      sock.emit('room:update', roomInfoFor(room, sid));
      if (room.game) {
        const seat = room.seats.find((s) => s.socketId === sid);
        sock.emit('game:update', toPlayerView(room.game, seat?.id ?? null));
      }
    }
  }

  function assignHost(room: Room): void {
    const current = room.seats.find((s) => s.id === room.hostSeatId && !s.isBot);
    if (current && current.socketId) return;
    const next = room.seats.find((s) => !s.isBot && s.socketId) ?? room.seats.find((s) => !s.isBot);
    room.hostSeatId = next?.id ?? null;
  }

  function clearTimer(room: Room): void {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
  }

  /** Plays bot turns and autopilots disconnected players after the grace period. */
  function scheduleNext(room: Room): void {
    clearTimer(room);
    const g = room.game;
    if (!g || g.phase === 'finished') return;
    const player = g.players[g.current];
    const seat = room.seats.find((s) => s.id === player.id);
    if (!seat) return;
    let delay: number | null = null;
    let level: BotLevel = 'normal';
    if (seat.isBot) {
      delay = botDelayMs;
      level = seat.botLevel ?? 'normal';
    } else if (seat.socketId === null) {
      const since = seat.disconnectedAt ?? Date.now();
      delay = Math.max(botDelayMs, since + graceMs - Date.now());
    }
    if (delay === null) return;
    room.timer = setTimeout(() => {
      room.timer = null;
      const game = room.game;
      if (!game || game.phase === 'finished' || game.players[game.current].id !== seat.id) return;
      if (!seat.isBot && seat.socketId !== null) return; // they came back
      try {
        const action = chooseBotAction(toPlayerView(game, seat.id), seat.id, level);
        room.game = applyAction(game, seat.id, action);
      } catch (e) {
        console.error(`[${room.code}] bot error`, e);
        return;
      }
      afterGameChange(room);
    }, delay);
  }

  function afterGameChange(room: Room): void {
    if (room.game?.phase === 'finished') room.status = 'finished';
    broadcast(room);
    scheduleNext(room);
  }

  function leave(socket: ClientSocket, explicit: boolean): void {
    const code = socketRoom.get(socket.id);
    if (!code) return;
    socketRoom.delete(socket.id);
    socket.leave(code);
    const room = rooms.get(code);
    if (!room) return;
    room.spectators.delete(socket.id);
    const seat = room.seats.find((s) => s.socketId === socket.id);
    if (seat) {
      if (room.status === 'lobby' && explicit) {
        room.seats = room.seats.filter((s) => s !== seat);
      } else {
        seat.socketId = null;
        seat.disconnectedAt = Date.now();
      }
    }
    assignHost(room);
    if (!room.seats.some((s) => !s.isBot) && room.spectators.size === 0) {
      clearTimer(room);
      rooms.delete(code);
      return;
    }
    broadcast(room);
    scheduleNext(room);
  }

  function seatOf(socket: ClientSocket): { room: Room; seat: Seat } | null {
    const code = socketRoom.get(socket.id);
    const room = code ? rooms.get(code) : undefined;
    const seat = room?.seats.find((s) => s.socketId === socket.id);
    return room && seat ? { room, seat } : null;
  }

  /** "Ana" twice at one table becomes "Ana" and "Ana 2", so turns and the log stay readable. */
  function uniqueName(room: Room, name: string, exceptSeatId?: string): string {
    const taken = new Set(room.seats.filter((s) => s.id !== exceptSeatId).map((s) => s.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let n = 2; ; n++) {
      const candidate = `${name.slice(0, MAX_NAME_LENGTH - String(n).length - 1)} ${n}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }

  function enter(socket: ClientSocket, room: Room, name: string, session: string): Ack<{ code: string }> {
    if (socketRoom.has(socket.id)) leave(socket, true);
    const existing = room.seats.find((s) => !s.isBot && s.session === session);
    if (existing) {
      // Reconnect (or same browser in a new tab: the newest tab takes the seat).
      if (existing.socketId && existing.socketId !== socket.id) {
        const old = io.sockets.sockets.get(existing.socketId);
        old?.emit('room:closed', 'You opened this game in another tab.');
        if (old) {
          socketRoom.delete(old.id);
          old.leave(room.code);
        }
      }
      existing.socketId = socket.id;
      existing.disconnectedAt = null;
      if (room.status === 'lobby') existing.name = uniqueName(room, name, existing.id);
    } else if (room.status === 'lobby' && room.seats.length < 4) {
      room.seats.push({ id: randomUUID().slice(0, 8), name: uniqueName(room, name), isBot: false, botLevel: null, session, socketId: socket.id, disconnectedAt: null });
    } else {
      room.spectators.add(socket.id);
    }
    socketRoom.set(socket.id, room.code);
    socket.join(room.code);
    assignHost(room);
    broadcast(room);
    scheduleNext(room);
    return { ok: true, code: room.code };
  }

  // ---------------------------------------------------------------------------
  // Socket handlers
  // ---------------------------------------------------------------------------

  io.on('connection', (socket: ClientSocket) => {
    const safe =
      <A extends unknown[]>(fn: (...args: A) => void) =>
      (...args: A) => {
        try {
          fn(...args);
        } catch (e) {
          console.error('handler error', e);
          const cb = args[args.length - 1];
          if (typeof cb === 'function') (cb as (r: Ack) => void)(fail('Server error'));
        }
      };

    socket.on(
      'room:create',
      safe((p, cb) => {
        if (typeof cb !== 'function') return;
        if (!p || !isSession(p.session)) return cb(fail('Invalid session'));
        const room: Room = {
          code: newCode(),
          status: 'lobby',
          seats: [],
          hostSeatId: null,
          spectators: new Set(),
          game: null,
          timer: null,
          lastActivity: Date.now(),
        };
        rooms.set(room.code, room);
        cb(enter(socket, room, sanitizeName(p.name), p.session));
      }),
    );

    socket.on(
      'room:join',
      safe((p, cb) => {
        if (typeof cb !== 'function') return;
        if (!p || !isSession(p.session)) return cb(fail('Invalid session'));
        const code = String(p.code ?? '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) return cb(fail('No room with that code'));
        cb(enter(socket, room, sanitizeName(p.name), p.session));
      }),
    );

    socket.on(
      'room:leave',
      safe((cb) => {
        leave(socket, true);
        if (typeof cb === 'function') cb({ ok: true });
      }),
    );

    socket.on(
      'room:addBot',
      safe((p, cb) => {
        if (typeof cb !== 'function') return;
        const ctx = seatOf(socket);
        if (!ctx) return cb(fail('You are not in a room'));
        const { room, seat } = ctx;
        if (room.hostSeatId !== seat.id) return cb(fail('Only the host can add bots'));
        if (room.status !== 'lobby') return cb(fail('The game already started'));
        if (room.seats.length >= 4) return cb(fail('The table is full'));
        const level: BotLevel = p?.level === 'easy' ? 'easy' : 'normal';
        const used = new Set(room.seats.map((s) => s.name));
        const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${room.seats.length + 1}`;
        room.seats.push({ id: randomUUID().slice(0, 8), name, isBot: true, botLevel: level, session: null, socketId: null, disconnectedAt: null });
        broadcast(room);
        cb({ ok: true });
      }),
    );

    socket.on(
      'room:removeSeat',
      safe((p, cb) => {
        if (typeof cb !== 'function') return;
        const ctx = seatOf(socket);
        if (!ctx) return cb(fail('You are not in a room'));
        const { room, seat } = ctx;
        if (room.hostSeatId !== seat.id) return cb(fail('Only the host can remove seats'));
        if (room.status !== 'lobby') return cb(fail('The game already started'));
        const target = room.seats.find((s) => s.id === p?.seatId);
        if (!target || target.id === seat.id) return cb(fail('Cannot remove that seat'));
        room.seats = room.seats.filter((s) => s !== target);
        if (target.socketId) {
          const sock = io.sockets.sockets.get(target.socketId);
          if (sock) {
            socketRoom.delete(sock.id);
            sock.leave(room.code);
            sock.emit('room:closed', 'The host removed you from the table.');
          }
        }
        broadcast(room);
        cb({ ok: true });
      }),
    );

    const startGame = (room: Room) => {
      room.game = createGame(
        room.seats.map((s) => ({ id: s.id, name: s.name })),
        randomSeed(),
      );
      room.status = 'playing';
      afterGameChange(room);
    };

    socket.on(
      'room:start',
      safe((cb) => {
        if (typeof cb !== 'function') return;
        const ctx = seatOf(socket);
        if (!ctx) return cb(fail('You are not in a room'));
        const { room, seat } = ctx;
        if (room.hostSeatId !== seat.id) return cb(fail('Only the host can start'));
        if (room.status !== 'lobby') return cb(fail('The game already started'));
        if (room.seats.length < 2) return cb(fail('You need at least 2 players (add a bot!)'));
        // Shuffle seat order so the starting player is random.
        room.seats.sort(() => Math.random() - 0.5);
        startGame(room);
        cb({ ok: true });
      }),
    );

    socket.on(
      'room:rematch',
      safe((cb) => {
        if (typeof cb !== 'function') return;
        const ctx = seatOf(socket);
        if (!ctx) return cb(fail('You are not in a room'));
        const { room, seat } = ctx;
        if (room.hostSeatId !== seat.id) return cb(fail('Only the host can start a rematch'));
        if (room.status !== 'finished') return cb(fail('The game is still running'));
        // Rotate seats so a different player starts.
        room.seats.push(room.seats.shift()!);
        startGame(room);
        cb({ ok: true });
      }),
    );

    socket.on(
      'game:action',
      safe((p, cb) => {
        if (typeof cb !== 'function') return;
        const ctx = seatOf(socket);
        if (!ctx) return cb(fail('You are not seated in a game'));
        const { room, seat } = ctx;
        if (!room.game) return cb(fail('The game has not started'));
        const err = validateAction(room.game, seat.id, p?.action);
        if (err) return cb(fail(err));
        room.game = applyAction(room.game, seat.id, p.action);
        cb({ ok: true });
        afterGameChange(room);
      }),
    );

    socket.on('disconnect', () => leave(socket, false));
  });

  // Remove rooms nobody is connected to.
  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      const anyone = socketsOf(room).length > 0;
      if (!anyone && now - room.lastActivity > roomIdleMs) {
        clearTimer(room);
        rooms.delete(code);
      }
    }
  }, 60_000);
  sweeper.unref();

  return new Promise((resolve) => {
    http.listen(opts.port ?? 3001, () => {
      const addr = http.address();
      const port = typeof addr === 'object' && addr ? addr.port : (opts.port ?? 3001);
      resolve({
        http,
        io,
        port,
        rooms,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(sweeper);
            for (const room of rooms.values()) clearTimer(room);
            io.close(() => done());
          }),
      });
    });
  });
}
