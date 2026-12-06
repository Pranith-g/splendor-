import { describe, expect, it } from 'vitest';
import { chooseBotAction, type GameView, type RoomInfo } from '@gemcrest/engine';
import { LocalSocket } from '../src/localServer';

type Reply = { ok: boolean; error?: string; code?: string };

function call(socket: LocalSocket, event: string, ...args: unknown[]): Promise<Reply> {
  return new Promise((resolve) => socket.emit(event, ...args, resolve));
}

describe('local (browser-only) table', () => {
  it('plays a full game against computer opponents and offers a rematch', async () => {
    const socket = new LocalSocket(0);
    let room: RoomInfo | null = null;
    let view: GameView | null = null;
    socket.on('room:update', (r) => (room = r as RoomInfo));
    socket.on('game:update', (v) => (view = v as GameView));
    socket.connect();

    expect((await call(socket, 'room:create', { name: 'Tester', session: 'session-123' })).ok).toBe(true);
    expect(room!.seats).toHaveLength(1);
    expect((await call(socket, 'room:start')).ok).toBe(false); // needs 2+ players
    await call(socket, 'room:addBot', { level: 'easy' });
    await call(socket, 'room:addBot', { level: 'normal' });
    expect(room!.seats).toHaveLength(3);
    expect((await call(socket, 'room:join', { code: 'ABCDE', name: 'x', session: 'session-123' })).ok).toBe(false);
    expect((await call(socket, 'room:start')).ok).toBe(true);

    const youId = room!.youId!;
    for (let i = 0; i < 5000 && view!.phase !== 'finished'; i++) {
      const v: GameView = view!;
      if (v.players[v.current].id === youId) {
        const r = await call(socket, 'game:action', { action: chooseBotAction(v, youId, 'normal') });
        expect(r.error).toBeUndefined();
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(view!.phase).toBe('finished');
    expect(room!.status).toBe('finished');
    expect(view!.winners.length).toBeGreaterThan(0);

    expect((await call(socket, 'room:rematch')).ok).toBe(true);
    expect(room!.status).toBe('playing');
    await call(socket, 'room:leave');
  });
});
