import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  GEMS,
  MAX_RESERVED,
  PATRON_BY_ID,
  bonuses,
  excessTokens,
  paymentFor,
  points,
  tokenTotal,
  validateAction,
  type Action,
  type Card,
  type GameView,
  type TokenColor,
  type TokenCounts,
} from '@gemcrest/engine';
import { canvasUrl, cardBackCanvas, cardFaceCanvas, patronCanvas } from '../art/cardArt';
import { useStore, VIEW_MODES, type ViewMode } from '../store';
import { GEM_STYLE, TOKEN_ORDER } from '../theme';
import { Chip } from '../ui/GemMark';
import { useShortcuts } from './useShortcuts';

function CardImg({ card, width = 120 }: { card: Card; width?: number }) {
  return <img className="card-img" src={canvasUrl(cardFaceCanvas(card))} width={width} alt={`${card.title}: ${card.points} prestige, produces ${card.bonus}`} />;
}

const VIEW_LABEL: Record<ViewMode, { short: string; long: string; title: string }> = {
  '2d': { short: '2D', long: '2D', title: 'Flat board: biggest cards, easiest to read' },
  '3d': { short: '3D', long: '3D', title: 'The 3D table' },
  cinematic: { short: 'Cine', long: 'Cinematic', title: 'Cinematic 3D: low camera, dramatic light, slow drift' },
};

/** Three-way switch between the flat board, the 3D table and the cinematic camera. Press V to cycle. */
function ViewToggle() {
  const viewMode = useStore((s) => s.viewMode);
  const setViewMode = useStore((s) => s.setViewMode);
  const cycleViewMode = useStore((s) => s.cycleViewMode);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'v' || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement)?.closest('input, textarea')) return;
      cycleViewMode();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cycleViewMode]);
  const index = VIEW_MODES.indexOf(viewMode);
  return (
    <div className="view-toggle" role="radiogroup" aria-label="View" style={{ '--i': index } as CSSProperties}>
      <span className="view-toggle-thumb" aria-hidden="true" />
      {VIEW_MODES.map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={viewMode === m}
          className={viewMode === m ? 'on' : ''}
          aria-label={VIEW_LABEL[m].long}
          title={`${VIEW_LABEL[m].title} (press V to switch)`}
          onClick={() => setViewMode(m)}
        >
          <span className="long">{VIEW_LABEL[m].long}</span>
          <span className="short">{VIEW_LABEL[m].short}</span>
        </button>
      ))}
    </div>
  );
}

function TopBar() {
  const room = useStore((s) => s.room)!;
  const view = useStore((s) => s.view)!;
  const muted = useStore((s) => s.muted);
  const toggleMute = useStore((s) => s.toggleMute);
  const setShowRules = useStore((s) => s.setShowRules);
  const showLog = useStore((s) => s.showLog);
  const setShowLog = useStore((s) => s.setShowLog);
  const resetCamera = useStore((s) => s.resetCamera);
  const viewMode = useStore((s) => s.viewMode);
  const leaveRoom = useStore((s) => s.leaveRoom);

  const onLeave = () => {
    if (view.phase === 'finished' || confirm('Leave this game? A bot will play your seat until you come back.')) leaveRoom();
  };

  return (
    <header className="topbar">
      <div className="brand">
        <span className="wordmark">Gemcrest</span>
        <span className="room-code" title="Room code">
          {room.code}
        </span>
        <span className="round">
          Round {view.round}
          {view.finalRound && view.phase !== 'finished' && <b className="final"> · final round</b>}
        </span>
      </div>
      <div className="top-actions">
        <ViewToggle />
        <button className="icon-btn" title="How to play" aria-label="How to play" onClick={() => setShowRules(true)}>
          ?
        </button>
        <button className={`icon-btn${showLog ? ' on' : ''}`} title="Game log" aria-label="Game log" onClick={() => setShowLog(!showLog)}>
          ≡
        </button>
        <button className="icon-btn" title={muted ? 'Unmute' : 'Mute'} aria-label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute}>
          {muted ? '🔇' : '🔊'}
        </button>
        {viewMode !== '2d' && (
          <button className="icon-btn" title="Reset camera" aria-label="Reset camera" onClick={resetCamera}>
            ⟲
          </button>
        )}
        <button className="icon-btn" title="Leave game" aria-label="Leave game" onClick={onLeave}>
          ⎋
        </button>
      </div>
    </header>
  );
}

function PlayersPanel() {
  const view = useStore((s) => s.view)!;
  const room = useStore((s) => s.room)!;
  const [open, setOpen] = useState(true);
  return (
    <aside className={`players${open ? '' : ' collapsed'}`}>
      <button className="players-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '‹' : '›'} Players
      </button>
      {view.players.map((p) => {
        const seat = room.seats.find((s) => s.id === p.id);
        const b = bonuses(p);
        const isTurn = view.players[view.current]?.id === p.id && view.phase !== 'finished';
        const isYou = p.id === room.youId;
        return (
          <section key={p.id} className={`player${isTurn ? ' turn' : ''}${isYou ? ' you' : ''}`}>
            <div className="player-head">
              <span className="player-name">
                {p.name}
                {isYou && <em> (you)</em>}
                {seat?.isBot && <span className="tag small">bot</span>}
                {seat && !seat.isBot && !seat.connected && <span className="tag small warn">away</span>}
              </span>
              <span className="player-pts" title="Prestige">
                {points(p)}
              </span>
            </div>
            <div className="player-gems">
              {GEMS.map((g) => (
                <div key={g} className="gem-col" title={`${GEM_STYLE[g].label}: ${b[g]} cards, ${p.tokens[g]} gems`}>
                  <span className="bonus" style={{ background: GEM_STYLE[g].base, color: GEM_STYLE[g].ink, opacity: b[g] ? 1 : 0.3 }}>
                    {b[g]}
                  </span>
                  <Chip color={g} n={p.tokens[g]} size={22} dim={!p.tokens[g]} />
                </div>
              ))}
              <div className="gem-col" title={`Gold: ${p.tokens.gold}`}>
                <span className="bonus ghost">★</span>
                <Chip color="gold" n={p.tokens.gold} size={22} dim={!p.tokens.gold} />
              </div>
            </div>
            <div className="player-foot">
              <span title="Gems held">{tokenTotal(p)}/10 gems</span>
              <span title="Reserved cards">
                {p.reserved.length}/{MAX_RESERVED} reserved
              </span>
              <span title="Patrons">{p.patrons.length ? `♛ ${p.patrons.length}` : ''}</span>
            </div>
          </section>
        );
      })}
    </aside>
  );
}

function LogDrawer() {
  const view = useStore((s) => s.view)!;
  const show = useStore((s) => s.showLog);
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [view.log.length, show]);
  if (!show) return null;
  return (
    <aside className="log">
      <h3>Chronicle</h3>
      <ol ref={ref}>
        {view.log.map((l, i) => (
          <li key={`${l.seq}-${i}`}>
            <span className="log-round">R{l.round}</span> {l.text}
          </li>
        ))}
      </ol>
    </aside>
  );
}

function costLine(pay: Partial<TokenCounts>) {
  const parts = TOKEN_ORDER.filter((c) => (pay[c] ?? 0) > 0);
  if (!parts.length) return <span className="free">Free — your cards cover it!</span>;
  return (
    <span className="pay-line">
      {parts.map((c) => (
        <Chip key={c} color={c} n={pay[c]!} size={28} />
      ))}
    </span>
  );
}

function ActionPanel() {
  const view = useStore((s) => s.view)!;
  const room = useStore((s) => s.room)!;
  const picked = useStore((s) => s.picked);
  const selected = useStore((s) => s.selected);
  const clearPick = useStore((s) => s.clearPick);
  const select = useStore((s) => s.select);
  const act = useStore((s) => s.act);
  const [busy, setBusy] = useState(false);

  const youId = room.youId;
  const me = view.players.find((p) => p.id === youId);
  const current = view.players[view.current];
  const myTurn = !!me && current?.id === youId && view.phase === 'turn';

  const run = async (a: Action) => {
    if (busy) return;
    setBusy(true);
    await act(a);
    setBusy(false);
  };

  if (view.phase === 'finished') return null;

  if (!me) {
    return (
      <div className="action-panel">
        <p className="status">Spectating · {current?.name}&apos;s turn</p>
      </div>
    );
  }

  if (current?.id === youId && (view.phase === 'discard' || view.phase === 'patron')) {
    return (
      <div className="action-panel your-turn">
        <p className="status">{view.phase === 'discard' ? 'Return gems down to 10 to finish your turn.' : 'Choose which patron visits you.'}</p>
      </div>
    );
  }

  if (!myTurn) {
    const seat = room.seats.find((s) => s.id === current?.id);
    return (
      <div className="action-panel waiting">
        <p className="status">
          <span className="dots" aria-hidden="true" />
          {seat?.isBot ? `${current?.name} is thinking…` : `Waiting for ${current?.name}…`}
          {seat && !seat.isBot && !seat.connected && ' (away — a bot will move for them shortly)'}
        </p>
      </div>
    );
  }

  if (selected) {
    if (selected.kind === 'deck') {
      const action: Action = { type: 'reserve', source: { kind: 'deck', tier: selected.tier } };
      const err = validateAction(view, me.id, action);
      return (
        <div className="action-panel card-mode">
          <img className="card-img" src={canvasUrl(cardBackCanvas(selected.tier))} width={92} alt={`Tier ${selected.tier} deck`} />
          <div className="card-actions">
            <h4>Tier {selected.tier} deck</h4>
            <p>Reserve the top card without looking at it first{view.bank.gold > 0 ? ', and take 1 gold.' : '.'}</p>
            <div className="btn-row">
              <button className="btn primary" disabled={!!err || busy} onClick={() => run(action)} title={err ?? ''}>
                Reserve blind
              </button>
              <button className="btn" onClick={() => select(null)}>
                Cancel
              </button>
            </div>
            {err && <p className="err">{err}</p>}
          </div>
        </div>
      );
    }
    const card = selected.card;
    const buy: Action =
      selected.kind === 'market'
        ? { type: 'buy', source: { kind: 'market', tier: selected.tier, slot: selected.slot } }
        : { type: 'buy', source: { kind: 'reserved', index: selected.index } };
    const buyErr = validateAction(view, me.id, buy);
    const pay = paymentFor(me, card);
    const reserve: Action | null =
      selected.kind === 'market' ? { type: 'reserve', source: { kind: 'market', tier: selected.tier, slot: selected.slot } } : null;
    const reserveErr = reserve ? validateAction(view, me.id, reserve) : null;
    const b = bonuses(me);
    return (
      <div className="action-panel card-mode">
        <CardImg card={card} width={130} />
        <div className="card-actions">
          <h4>{card.title}</h4>
          <p className="card-meta">
            {card.points ? `${card.points} prestige · ` : ''}produces <b style={{ color: GEM_STYLE[card.bonus].light }}>{GEM_STYLE[card.bonus].label}</b>
          </p>
          <p className="cost-row">
            Cost:{' '}
            <span className="pay-line">
              {GEMS.filter((g) => card.cost[g] > 0).map((g) => (
                <Chip key={g} color={g} n={card.cost[g]} size={28} />
              ))}
            </span>
          </p>
          {pay ? (
            <p>You pay: {costLine(pay)}</p>
          ) : (
            <p className="muted">
              Still missing:{' '}
              {GEMS.filter((g) => card.cost[g] - b[g] - me.tokens[g] > 0).map((g) => (
                <Chip key={g} color={g} n={card.cost[g] - b[g] - me.tokens[g]} size={28} />
              ))}
              {me.tokens.gold > 0 && <span> (minus {me.tokens.gold} gold)</span>}
            </p>
          )}
          <div className="btn-row">
            <button className="btn primary" disabled={!!buyErr || busy} onClick={() => run(buy)}>
              Buy
            </button>
            {reserve && (
              <button className="btn" disabled={!!reserveErr || busy} onClick={() => run(reserve)} title={reserveErr ?? ''}>
                Reserve{view.bank.gold > 0 ? ' +1 gold' : ''}
              </button>
            )}
            <button className="btn ghost" onClick={() => select(null)}>
              Cancel
            </button>
          </div>
          {reserveErr && selected.kind === 'market' && me.reserved.length >= MAX_RESERVED && <p className="err">{reserveErr}</p>}
        </div>
      </div>
    );
  }

  if (picked.length) {
    const action: Action =
      picked.length === 2 && picked[0] === picked[1] ? { type: 'takeSame', gem: picked[0] } : { type: 'takeDifferent', gems: picked };
    const err = validateAction(view, me.id, action);
    const after = tokenTotal(me) + picked.length;
    return (
      <div className="action-panel">
        <div className="picked">
          {picked.map((g, i) => (
            <Chip key={i} color={g} n="" size={34} />
          ))}
        </div>
        <div className="btn-row">
          <button className="btn primary" disabled={!!err || busy} onClick={() => run(action)}>
            Take {picked.length === 1 ? 'gem' : 'gems'}
          </button>
          <button className="btn ghost" onClick={clearPick}>
            Clear
          </button>
        </div>
        <p className="hint">
          {err ?? (after > 10 ? `You will have ${after} gems and must return ${after - 10}.` : 'Ready. Press Enter to take, Esc to clear.')}
        </p>
      </div>
    );
  }

  return (
    <div className="action-panel your-turn">
      <p className="status">
        <b>Your turn.</b> Click gem piles (or press 1–5) to take gems, or click a card to buy or reserve it.
      </p>
    </div>
  );
}

function DiscardDialog({ view, meId }: { view: GameView; meId: string }) {
  const me = view.players.find((p) => p.id === meId)!;
  const need = excessTokens(me);
  const act = useStore((s) => s.act);
  const [ret, setRet] = useState<Partial<Record<TokenColor, number>>>({});
  const [busy, setBusy] = useState(false);
  const chosen = TOKEN_ORDER.reduce((a, c) => a + (ret[c] ?? 0), 0);

  const change = (c: TokenColor, d: number) => {
    const v = (ret[c] ?? 0) + d;
    if (v < 0 || v > me.tokens[c]) return;
    if (d > 0 && chosen >= need) return;
    setRet({ ...ret, [c]: v });
  };

  return (
    <div className="modal-backdrop soft">
      <div className="modal small" role="dialog" aria-modal="true" aria-labelledby="discard-title">
        <h2 id="discard-title">Too many gems</h2>
        <p>
          You can hold 10. Choose <b>{need}</b> to return to the bank ({chosen}/{need}).
        </p>
        <div className="discard-grid">
          {TOKEN_ORDER.filter((c) => me.tokens[c] > 0).map((c) => (
            <div key={c} className="discard-row">
              <Chip color={c} n={me.tokens[c] - (ret[c] ?? 0)} size={30} />
              <button className="icon-btn" aria-label={`Keep one more ${c}`} onClick={() => change(c, -1)} disabled={!ret[c]}>
                −
              </button>
              <span className="discard-n">{ret[c] ?? 0}</span>
              <button className="icon-btn" aria-label={`Return one ${c}`} onClick={() => change(c, 1)} disabled={chosen >= need || (ret[c] ?? 0) >= me.tokens[c]}>
                +
              </button>
            </div>
          ))}
        </div>
        <button
          className="btn primary big"
          disabled={chosen !== need || busy}
          onClick={async () => {
            setBusy(true);
            const ok = await act({ type: 'discard', tokens: ret });
            setBusy(false);
            if (ok) setRet({});
          }}
        >
          Return gems
        </button>
      </div>
    </div>
  );
}

function PatronDialog({ view }: { view: GameView }) {
  const act = useStore((s) => s.act);
  return (
    <div className="modal-backdrop soft">
      <div className="modal small" role="dialog" aria-modal="true" aria-labelledby="patron-title">
        <h2 id="patron-title">Patrons are calling</h2>
        <p>More than one patron admires your collection. Choose who visits you this turn.</p>
        <div className="patron-choices">
          {view.pendingPatrons.map((id) => {
            const p = PATRON_BY_ID.get(id)!;
            return (
              <button key={id} className="patron-choice" onClick={() => act({ type: 'choosePatron', patronId: id })}>
                <img src={canvasUrl(patronCanvas(p))} width={120} alt="" />
                <span>{p.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function GameOver() {
  const view = useStore((s) => s.view)!;
  const room = useStore((s) => s.room)!;
  const rematch = useStore((s) => s.rematch);
  const leaveRoom = useStore((s) => s.leaveRoom);
  const [hidden, setHidden] = useState(false);
  const ranking = useMemo(
    () => [...view.players].sort((a, b) => points(b) - points(a) || a.cards.length - b.cards.length),
    [view.players],
  );
  const isHost = room.seats.find((s) => s.id === room.youId)?.isHost;
  const youWon = !!room.youId && view.winners.includes(room.youId);
  if (hidden) {
    return (
      <button className="btn primary results-btn" onClick={() => setHidden(false)}>
        Show results
      </button>
    );
  }
  return (
    <div className="modal-backdrop soft">
      <div className="modal results" role="dialog" aria-modal="true" aria-labelledby="results-title">
        <h2 id="results-title">{youWon ? 'Victory!' : 'The season is over'}</h2>
        <ol className="ranking">
          {ranking.map((p) => (
            <li key={p.id} className={view.winners.includes(p.id) ? 'winner' : ''}>
              <span className="rank-name">
                {view.winners.includes(p.id) && '♛ '}
                {p.name}
                {p.id === room.youId && ' (you)'}
              </span>
              <span className="rank-detail">
                {p.cards.length} cards · {p.patrons.length} patrons
              </span>
              <span className="rank-pts">{points(p)}</span>
            </li>
          ))}
        </ol>
        <div className="btn-row center">
          {isHost ? (
            <button className="btn primary" onClick={rematch}>
              Play again
            </button>
          ) : (
            <span className="hint">Waiting for the host to start a rematch…</span>
          )}
          <button className="btn" onClick={() => setHidden(true)}>
            View table
          </button>
          <button className="btn ghost" onClick={leaveRoom}>
            Leave
          </button>
        </div>
      </div>
    </div>
  );
}

/** In the 3D views, the card under the pointer shown full size at the side of the screen. */
function HoverPreview() {
  const hovered = useStore((s) => s.hovered);
  const selected = useStore((s) => s.selected);
  const viewMode = useStore((s) => s.viewMode);
  if (!hovered || selected || viewMode === '2d') return null;
  return (
    <div className="hover-preview" key={hovered.id} aria-hidden="true">
      <CardImg card={hovered} width={210} />
      <p>
        {hovered.points ? `${hovered.points} prestige · ` : ''}gives <b style={{ color: GEM_STYLE[hovered.bonus].light }}>{GEM_STYLE[hovered.bonus].label}</b>
      </p>
    </div>
  );
}

export function Hud() {
  useShortcuts();
  const view = useStore((s) => s.view)!;
  const room = useStore((s) => s.room)!;
  const youId = room.youId;
  const myTurn = !!youId && view.players[view.current]?.id === youId;

  return (
    <div className="hud">
      <TopBar />
      <HoverPreview />
      <PlayersPanel />
      <LogDrawer />
      <ActionPanel />
      {myTurn && view.phase === 'discard' && <DiscardDialog view={view} meId={youId!} />}
      {myTurn && view.phase === 'patron' && <PatronDialog view={view} />}
      {view.phase === 'finished' && <GameOver />}
    </div>
  );
}
