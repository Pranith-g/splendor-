/**
 * In-browser stand-in for the Socket.IO game server, used when the client is hosted without the
 * Node server (for example as a static site on Vercel). It runs the same engine rules locally for
 * one table of you against computer opponents, and speaks the same event contract as the real
 * server, so the store and screens work unchanged.
 */
import {
  MAX_NAME_LENGTH,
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

interface Seat {
  id: string;
  name: string;
  isBot: boolean;
  botLevel: BotLevel | null;
}

interface Room {
  code: string;
  status: RoomStatus;
  seats: Seat[];
  youId: string;
  game: GameState | null;
}

const BOT_NAMES = ['Brother Tomasso', 'Signora Vela', 'Master Orsini', 'Old Gaspare', 'Donna Clarice', 'Ser Fabrizio'];
const SAVE_KEY = 'gemcrest.localRoom';
const BOT_DELAY_MS = 1100;
/** Code used for the local table; never a valid online room code (those are 5 characters). */
export const LOCAL_CODE = 'SOLO';

type Listener = (...args: unknown[]) => void;
type Reply = Ack<{ code?: string }>;
const ok: Reply = { ok: true };
const fail = (error: string) => ({ ok: false as const, error });

const sanitizeName = (raw: unknown): string => {
  const name = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, MAX_NAME_LENGTH) : '';
  return name || 'Merchant';
};
const newId = () => crypto.randomUUID().slice(0, 8);

export class LocalSocket {
  connected = false;
  private listeners = new Map<string, Listener[]>();
  private room: Room | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Minimal stand-in for socket.io's Manager, which the store subscribes to. */
  readonly io = { on: (_event: string, _fn: Listener) => this.io };

  constructor(private readonly botDelayMs = BOT_DELAY_MS) {
    this.room = loadRoom();
  }

  on(event: string, fn: Listener): this {
    const list = this.listeners.get(event) ?? [];
    list.push(fn);
    this.listeners.set(event, list);
    return this;
  }

  connect(): this {
    if (this.connected) return this;
    this.connected = true;
    // Async like a real connection, so listeners registered after connect() still fire.
    queueMicrotask(() => this.fire('connect'));
    return this;
  }

  emit(event: string, ...args: unknown[]): this {
    const cb = typeof args[args.length - 1] === 'function' ? (args.pop() as (r: Reply) => void) : undefined;
    const payload = args[0] as Record<string, unknown> | undefined;
    // Answer asynchronously, as the network would.
    queueMicrotask(() => {
      let result: Reply;
      try {
        result = this.handle(event as keyof ClientToServerEvents, payload);
      } catch (e) {
        console.error('local game error', e);
        result = fail('Something went wrong');
      }
      cb?.(result);
    });
    return this;
  }

  // ---------------------------------------------------------------------------

  private fire(event: keyof ServerToClientEvents | 'connect', ...args: unknown[]): void {
    for (const fn of this.listeners.get(event) ?? []) fn(...args);
  }

  private handle(event: keyof ClientToServerEvents, p: Record<string, unknown> | undefined): Reply {
    const room = this.room;
    switch (event) {
      case 'room:create': {
        this.clearTimer();
        const you: Seat = { id: newId(), name: sanitizeName(p?.name), isBot: false, botLevel: null };
        this.room = { code: LOCAL_CODE, status: 'lobby', seats: [you], youId: you.id, game: null };
        this.update();
        return { ok: true, code: LOCAL_CODE };
      }
      case 'room:join': {
        const code = String(p?.code ?? '').trim().toUpperCase();
        if (room && code === room.code) {
          this.update();
          this.scheduleBot();
          return { ok: true, code: room.code };
        }
        return fail('Online tables are not available on this site. Create a table to play against the computer.');
      }
      case 'room:leave':
        this.clearTimer();
        this.room = null;
        saveRoom(null);
        return ok;
      case 'room:addBot': {
        if (!room) return fail('You are not at a table');
        if (room.status !== 'lobby') return fail('The game already started');
        if (room.seats.length >= 4) return fail('The table is full');
        const level: BotLevel = p?.level === 'easy' ? 'easy' : 'normal';
        const used = new Set(room.seats.map((s) => s.name));
        const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${room.seats.length + 1}`;
        room.seats.push({ id: newId(), name, isBot: true, botLevel: level });
        this.update();
        return ok;
      }
      case 'room:removeSeat': {
        if (!room) return fail('You are not at a table');
        if (room.status !== 'lobby') return fail('The game already started');
        const target = room.seats.find((s) => s.id === p?.seatId);
        if (!target || target.id === room.youId) return fail('Cannot remove that seat');
        room.seats = room.seats.filter((s) => s !== target);
        this.update();
        return ok;
      }
      case 'room:start': {
        if (!room) return fail('You are not at a table');
        if (room.status !== 'lobby') return fail('The game already started');
        if (room.seats.length < 2) return fail('You need at least 2 players (add a bot!)');
        room.seats.sort(() => Math.random() - 0.5);
        this.startGame(room);
        return ok;
      }
      case 'room:rematch': {
        if (!room) return fail('You are not at a table');
        if (room.status !== 'finished') return fail('The game is still running');
        room.seats.push(room.seats.shift()!);
        this.startGame(room);
        return ok;
      }
      case 'game:action': {
        if (!room?.game) return fail('The game has not started');
        const action = (p as { action?: unknown } | undefined)?.action as Parameters<typeof applyAction>[2];
        const err = validateAction(room.game, room.youId, action);
        if (err) return fail(err);
        room.game = applyAction(room.game, room.youId, action);
        // Reply first, then broadcast, matching the server's order.
        queueMicrotask(() => this.afterGameChange());
        return ok;
      }
      default:
        return fail('Unknown request');
    }
  }

  private startGame(room: Room): void {
    room.game = createGame(
      room.seats.map((s) => ({ id: s.id, name: s.name })),
      randomSeed(),
    );
    room.status = 'playing';
    this.afterGameChange();
  }

  private afterGameChange(): void {
    const room = this.room;
    if (!room) return;
    if (room.game?.phase === 'finished') room.status = 'finished';
    this.update();
    this.scheduleBot();
  }

  private update(): void {
    const room = this.room;
    saveRoom(room);
    if (!room) return;
    const seats: PublicSeat[] = room.seats.map((s) => ({
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      botLevel: s.botLevel,
      connected: true,
      isHost: s.id === room.youId,
    }));
    const info: RoomInfo = { code: room.code, status: room.status, seats, youId: room.youId, spectators: 0, maxSeats: 4 };
    this.fire('room:update', info);
    if (room.game) this.fire('game:update', toPlayerView(room.game, room.youId));
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Plays the computer opponents' turns with a short pause so you can follow along. */
  private scheduleBot(): void {
    this.clearTimer();
    const room = this.room;
    const g = room?.game;
    if (!room || !g || g.phase === 'finished') return;
    const seat = room.seats.find((s) => s.id === g.players[g.current].id);
    if (!seat?.isBot) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const game = room.game;
      if (this.room !== room || !game || game.phase === 'finished' || game.players[game.current].id !== seat.id) return;
      try {
        const action = chooseBotAction(toPlayerView(game, seat.id), seat.id, seat.botLevel ?? 'normal');
        room.game = applyAction(game, seat.id, action);
      } catch (e) {
        console.error('bot error', e);
        return;
      }
      this.afterGameChange();
    }, this.botDelayMs);
  }
}

function loadRoom(): Room | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const room = JSON.parse(raw) as Room;
    return room && room.code === LOCAL_CODE && Array.isArray(room.seats) ? room : null;
  } catch {
    return null;
  }
}

function saveRoom(room: Room | null): void {
  try {
    if (room) localStorage.setItem(SAVE_KEY, JSON.stringify(room));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage full or blocked: the game still works, it just won't survive a reload.
  }
}
