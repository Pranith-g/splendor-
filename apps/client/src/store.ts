import { create } from 'zustand';
import { io, type Socket } from 'socket.io-client';
import type {
  Ack,
  Action,
  BotLevel,
  Card,
  ClientToServerEvents,
  Gem,
  GameView,
  RoomInfo,
  ServerToClientEvents,
  Tier,
} from '@gemcrest/engine';
import { sound } from './sound';
import { LocalSocket } from './localServer';

/**
 * True when this build has no game server behind it (e.g. a static deploy on Vercel): the browser
 * then runs the table itself, for play against computer opponents.
 */
export const LOCAL_MODE: boolean = __GEMCREST_LOCAL__;

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** How the table is drawn: a flat 2D board, the 3D table, or a closer, moodier 3D camera. */
export type ViewMode = '2d' | '3d' | 'cinematic';
export const VIEW_MODES: ViewMode[] = ['2d', '3d', 'cinematic'];

function loadViewMode(): ViewMode {
  const v = localStorage.getItem('gemcrest.view');
  return VIEW_MODES.includes(v as ViewMode) ? (v as ViewMode) : '3d';
}

export type Selected =
  | { kind: 'market'; tier: Tier; slot: number; card: Card }
  | { kind: 'reserved'; index: number; card: Card }
  | { kind: 'deck'; tier: Tier };

interface State {
  connection: 'connecting' | 'online' | 'offline';
  name: string;
  session: string;
  room: RoomInfo | null;
  view: GameView | null;
  toast: { text: string; id: number } | null;
  /** Gems picked from the bank this turn (a colour twice = take two). */
  picked: Gem[];
  selected: Selected | null;
  muted: boolean;
  showRules: boolean;
  showLog: boolean;
  cameraResetKey: number;
  closedReason: string | null;
  viewMode: ViewMode;

  setName: (name: string) => void;
  createRoom: () => Promise<boolean>;
  joinRoom: (code: string) => Promise<boolean>;
  leaveRoom: () => void;
  addBot: (level: BotLevel) => void;
  removeSeat: (seatId: string) => void;
  startGame: () => void;
  rematch: () => void;
  act: (action: Action) => Promise<boolean>;
  pick: (gem: Gem) => void;
  clearPick: () => void;
  select: (s: Selected | null) => void;
  notify: (text: string) => void;
  toggleMute: () => void;
  setShowRules: (v: boolean) => void;
  setShowLog: (v: boolean) => void;
  resetCamera: () => void;
  setViewMode: (mode: ViewMode) => void;
  cycleViewMode: () => void;
}

const LS = {
  session: 'gemcrest.session',
  name: 'gemcrest.name',
  room: 'gemcrest.room',
  muted: 'gemcrest.muted',
};

/**
 * Each browser tab is its own player: the seat token lives in sessionStorage, which survives a
 * reload of that tab but is not shared with other tabs. (In localStorage, a second tab opened to
 * play with a friend on the same computer would take over the first tab's seat.)
 */
const tabStore = sessionStorage;

function loadSession(): string {
  let s = tabStore.getItem(LS.session);
  if (!s) {
    s = crypto.randomUUID();
    tabStore.setItem(LS.session, s);
  }
  return s;
}

/** Room code from a share link like /r/ABCDE. */
export function codeFromUrl(): string | null {
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{5})\/?$/);
  return m ? m[1].toUpperCase() : null;
}

function setUrlForRoom(code: string | null) {
  const target = code && !LOCAL_MODE ? `/r/${code}` : '/';
  if (location.pathname !== target) history.replaceState(null, '', target);
}

const serverUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
const socketOptions = { autoConnect: false, transports: ['websocket', 'polling'] };
const socket: GameSocket = LOCAL_MODE
  ? (new LocalSocket() as unknown as GameSocket)
  : serverUrl
    ? io(serverUrl, socketOptions)
    : io(socketOptions);

function call<T>(emit: (cb: (r: Ack<T>) => void) => void): Promise<Ack<T>> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, error: 'The server did not answer' }), 8000);
    emit((r) => {
      clearTimeout(timer);
      resolve(r);
    });
  });
}

export const useStore = create<State>((set, get) => ({
  connection: 'connecting',
  name: localStorage.getItem(LS.name) ?? '',
  session: loadSession(),
  room: null,
  view: null,
  toast: null,
  picked: [],
  selected: null,
  muted: localStorage.getItem(LS.muted) === '1',
  showRules: false,
  showLog: false,
  cameraResetKey: 0,
  closedReason: null,
  viewMode: loadViewMode(),

  setName: (name) => {
    localStorage.setItem(LS.name, name);
    set({ name });
  },

  createRoom: async () => {
    const { name, session } = get();
    const r = await call<{ code: string }>((cb) => socket.emit('room:create', { name, session }, cb));
    if (!r.ok) {
      get().notify(r.error);
      return false;
    }
    tabStore.setItem(LS.room, r.code);
    setUrlForRoom(r.code);
    set({ closedReason: null });
    return true;
  },

  joinRoom: async (code) => {
    const { name, session } = get();
    const r = await call<{ code: string }>((cb) => socket.emit('room:join', { code, name, session }, cb));
    if (!r.ok) {
      get().notify(r.error);
      if (tabStore.getItem(LS.room) === code.toUpperCase()) tabStore.removeItem(LS.room);
      setUrlForRoom(null);
      return false;
    }
    tabStore.setItem(LS.room, r.code);
    setUrlForRoom(r.code);
    set({ closedReason: null });
    return true;
  },

  leaveRoom: () => {
    socket.emit('room:leave');
    tabStore.removeItem(LS.room);
    setUrlForRoom(null);
    set({ room: null, view: null, picked: [], selected: null });
  },

  addBot: (level) => {
    socket.emit('room:addBot', { level }, (r) => !r.ok && get().notify(r.error));
  },
  removeSeat: (seatId) => {
    socket.emit('room:removeSeat', { seatId }, (r) => !r.ok && get().notify(r.error));
  },
  startGame: () => {
    socket.emit('room:start', (r) => !r.ok && get().notify(r.error));
  },
  rematch: () => {
    socket.emit('room:rematch', (r) => !r.ok && get().notify(r.error));
  },

  act: async (action) => {
    const r = await call((cb) => socket.emit('game:action', { action }, cb));
    if (!r.ok) {
      get().notify(r.error);
      return false;
    }
    set({ picked: [], selected: null });
    return true;
  },

  pick: (gem) => {
    const { picked, view } = get();
    if (!view) return;
    const bank = view.bank[gem];
    let next: Gem[];
    const count = picked.filter((g) => g === gem).length;
    if (picked.length === 1 && picked[0] === gem) next = bank >= 4 ? [gem, gem] : [];
    else if (count === 2) next = [];
    else if (count === 1) next = picked.filter((g) => g !== gem);
    else if (picked.length === 2 && picked[0] === picked[1]) next = [gem];
    else if (picked.length >= 3) next = [gem];
    else next = [...picked, gem];
    if (next.some((g) => view.bank[g] < 1)) return;
    sound.click();
    set({ picked: next, selected: null });
  },
  clearPick: () => set({ picked: [] }),
  select: (selected) => {
    if (selected) sound.click();
    set({ selected, picked: selected ? [] : get().picked });
  },

  notify: (text) => set({ toast: { text, id: Date.now() } }),
  toggleMute: () => {
    const muted = !get().muted;
    localStorage.setItem(LS.muted, muted ? '1' : '0');
    sound.setMuted(muted);
    set({ muted });
  },
  setShowRules: (showRules) => set({ showRules }),
  setShowLog: (showLog) => set({ showLog }),
  resetCamera: () => set({ cameraResetKey: get().cameraResetKey + 1 }),
  setViewMode: (viewMode) => {
    localStorage.setItem('gemcrest.view', viewMode);
    set({ viewMode });
  },
  cycleViewMode: () => {
    const i = VIEW_MODES.indexOf(get().viewMode);
    get().setViewMode(VIEW_MODES[(i + 1) % VIEW_MODES.length]);
  },
}));

// ---------------------------------------------------------------------------
// Socket wiring
// ---------------------------------------------------------------------------

sound.setMuted(useStore.getState().muted);

socket.on('connect', () => {
  useStore.setState({ connection: 'online' });
  // Rejoin after a reload or a dropped connection.
  const st = useStore.getState();
  const code = st.room?.code ?? codeFromUrl() ?? tabStore.getItem(LS.room);
  if (code && st.name) void st.joinRoom(code);
});
socket.on('disconnect', () => useStore.setState({ connection: 'offline' }));
socket.io.on('reconnect_attempt', () => useStore.setState({ connection: 'connecting' }));

socket.on('room:update', (room) => {
  const prev = useStore.getState().room;
  if (prev?.status === 'lobby' && room.status === 'playing') sound.start();
  useStore.setState({ room, ...(room.status === 'lobby' ? { view: null } : {}) });
});

socket.on('game:update', (view) => {
  const st = useStore.getState();
  const prev = st.view;
  const youId = st.room?.youId;
  if (prev && view.seq !== prev.seq) {
    for (const e of view.events) {
      if (e.kind === 'take' || e.kind === 'discard') sound.chips();
      else if (e.kind === 'buy' || e.kind === 'reserve') sound.card();
      else if (e.kind === 'patron') sound.fanfare();
      else if (e.kind === 'gameOver') sound.fanfare();
    }
    const yourTurnNow = view.players[view.current]?.id === youId && view.phase !== 'finished';
    const yourTurnBefore = prev.players[prev.current]?.id === youId && prev.phase !== 'finished';
    if (yourTurnNow && !yourTurnBefore) sound.turn();
  }
  // A new state invalidates choices made against the old one.
  const keep = prev && prev.seq === view.seq;
  useStore.setState({ view, ...(keep ? {} : { picked: [], selected: null }) });
});

socket.on('room:closed', (reason) => {
  tabStore.removeItem(LS.room);
  setUrlForRoom(null);
  useStore.setState({ room: null, view: null, closedReason: reason });
});

export function connect() {
  if (!socket.connected) socket.connect();
}
