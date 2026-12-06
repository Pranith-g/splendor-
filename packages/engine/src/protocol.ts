import type { BotLevel } from './bot';
import type { Action, GameView } from './types';

/** Socket.IO message contract shared by the server and the browser client. */

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface PublicSeat {
  id: string;
  name: string;
  isBot: boolean;
  botLevel: BotLevel | null;
  connected: boolean;
  isHost: boolean;
}

export interface RoomInfo {
  code: string;
  status: RoomStatus;
  seats: PublicSeat[];
  /** Your seat id, or null when watching as a spectator. */
  youId: string | null;
  spectators: number;
  maxSeats: number;
}

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export interface ClientToServerEvents {
  'room:create': (p: { name: string; session: string }, cb: (r: Ack<{ code: string }>) => void) => void;
  'room:join': (p: { code: string; name: string; session: string }, cb: (r: Ack<{ code: string }>) => void) => void;
  'room:leave': (cb?: (r: Ack) => void) => void;
  'room:addBot': (p: { level: BotLevel }, cb: (r: Ack) => void) => void;
  'room:removeSeat': (p: { seatId: string }, cb: (r: Ack) => void) => void;
  'room:start': (cb: (r: Ack) => void) => void;
  'room:rematch': (cb: (r: Ack) => void) => void;
  'game:action': (p: { action: Action }, cb: (r: Ack) => void) => void;
}

export interface ServerToClientEvents {
  'room:update': (room: RoomInfo) => void;
  'game:update': (view: GameView) => void;
  'room:closed': (reason: string) => void;
}

export const MAX_NAME_LENGTH = 18;
export const ROOM_CODE_LENGTH = 5;
