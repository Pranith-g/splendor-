import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import {
  chooseBotAction,
  type Ack,
  type ClientToServerEvents,
  type GameView,
  type RoomInfo,
  type ServerToClientEvents,
} from '@gemcrest/engine';
import { createGameServer, type GameServer } from '../src/server';

type Client = Socket<ServerToClientEvents, ClientToServerEvents> & { room?: RoomInfo; view?: GameView };

let server: GameServer;
const clients: Client[] = [];

function client(): Promise<Client> {
  return new Promise((resolve) => {
    const c = connect(`http://localhost:${server.port}`, { transports: ['websocket'], forceNew: true }) as Client;
    c.on('room:update', (r) => (c.room = r));
    c.on('game:update', (v) => (c.view = v));
    c.on('connect', () => resolve(c));
    clients.push(c);
  });
}

function call<T>(c: Client, event: string, ...args: unknown[]): Promise<Ack<T>> {
  return new Promise((resolve) => (c.emit as (...a: unknown[]) => void)(event, ...args, resolve));
}

const until = async (cond: () => boolean, ms = 20000) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 10));
  }
};

beforeAll(async () => {
  server = await createGameServer({ port: 0, botDelayMs: 0, disconnectGraceMs: 50 });
});

afterAll(async () => {
  for (const c of clients) c.disconnect();
  await server.close();
});

describe('rooms', () => {
  it('creates, joins, adds a bot, plays a full game and reconnects', async () => {
    const alice = await client();
    const bob = await client();

    const created = await call<{ code: string }>(alice, 'room:create', { name: 'Alice', session: 'session-alice' });
    expect(created.ok).toBe(true);
    const code = (created as { code: string }).code;
    expect(code).toMatch(/^[A-Z2-9]{5}$/);

    expect((await call(bob, 'room:join', { code: 'ZZZZZ', name: 'Bob', session: 'session-bob' })).ok).toBe(false);
    expect((await call(bob, 'room:join', { code: code.toLowerCase(), name: 'Bob', session: 'session-bob' })).ok).toBe(true);
    expect((await call(bob, 'room:addBot', { level: 'easy' })).ok).toBe(false); // not host
    expect((await call(alice, 'room:addBot', { level: 'easy' })).ok).toBe(true);
    await until(() => bob.room?.seats.length === 3);
    expect(bob.room!.seats.find((s) => s.isHost)!.name).toBe('Alice');

    expect((await call(alice, 'room:start')).ok).toBe(true);
    await until(() => !!alice.view && !!bob.view);

    // Out-of-turn moves are rejected by the server.
    const notMe = [alice, bob].find((c) => c.view!.players[c.view!.current].id !== c.room!.youId)!;
    const bad = await call(notMe, 'game:action', { action: { type: 'pass' } });
    expect(bad.ok).toBe(false);

    // Drop Bob halfway; autopilot must keep the game going, and he gets his seat back.
    let dropped = false;
    let returned = false;
    while (alice.view!.phase !== 'finished') {
      if (!dropped && alice.view!.round >= 5) {
        bob.disconnect();
        dropped = true;
        await until(() => alice.room!.seats.some((s) => !s.isBot && !s.connected));
      }
      if (dropped && !returned && alice.view!.round >= 7) {
        returned = true;
        bob.connect();
        await until(() => bob.connected);
        const back = await call(bob, 'room:join', { code, name: 'Bob', session: 'session-bob' });
        expect(back.ok).toBe(true);
        await until(() => bob.room?.youId !== null && bob.room?.youId !== undefined);
      }
      const v = alice.view!;
      const turnId = v.players[v.current].id;
      const actor = [alice, bob].find((c) => c.connected && c.room?.youId === turnId);
      if (actor) {
        await until(() => actor.view?.seq === v.seq);
        const action = chooseBotAction(actor.view!, turnId, 'normal');
        const r = await call(actor, 'game:action', { action });
        expect(r).toEqual({ ok: true });
      }
      const seq = v.seq;
      await until(() => alice.view!.seq !== seq || alice.view!.phase === 'finished');
    }
    expect(alice.room!.status).toBe('finished');
    expect(alice.view!.winners.length).toBeGreaterThan(0);

    // Bob only ever sees his own blind reserves.
    for (const p of bob.view!.players) {
      for (const r of p.reserved) if (p.id !== bob.room!.youId && r.hidden) expect(r.card).toBeNull();
    }
    expect(Array.isArray(bob.view!.decks) && typeof bob.view!.decks[0] === 'number').toBe(true);

    expect((await call(alice, 'room:rematch')).ok).toBe(true);
    await until(() => alice.room!.status === 'playing');
  }, 60000);

  it('gives two players with the same name distinct names and separate seats', async () => {
    const a = await client();
    const b = await client();
    const created = await call<{ code: string }>(a, 'room:create', { name: 'Pat', session: 'session-tab-1' });
    const code = (created as { code: string }).code;
    expect((await call(b, 'room:join', { code, name: 'pat', session: 'session-tab-2' })).ok).toBe(true);
    await until(() => a.room?.seats.length === 2);
    expect(a.room!.seats.map((s) => s.name)).toEqual(['Pat', 'pat 2']);
    expect(a.room!.youId).not.toBe(b.room!.youId);
  });
});
