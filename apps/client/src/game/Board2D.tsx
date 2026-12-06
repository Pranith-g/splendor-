import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { GEMS, canAfford, qualifiesForPatron, type Card, type Tier, type TokenColor } from '@gemcrest/engine';
import { canvasUrl, cardBackCanvas, cardFaceCanvas, patronCanvas } from '../art/cardArt';
import { useStore } from '../store';
import { GEM_STYLE, TIER_STYLE, TOKEN_ORDER } from '../theme';
import { GemMark } from '../ui/GemMark';

/**
 * The flat 2D board: the same table as the 3D view, laid out as large, upright cards so every
 * cost and prestige number is easy to read. Uses the same store actions as the 3D table.
 */

const CARD_RATIO = 1.4; // 448 / 320
const TIERS: Tier[] = [3, 2, 1];

interface Layout {
  cw: number;
  gap: number;
  portrait: boolean;
}

/** Largest card width that fits the board into the box. */
function fit(w: number, h: number): Layout {
  const portrait = w / Math.max(1, h) < 0.95;
  const gap = Math.max(6, Math.min(14, Math.min(w, h) / 60));
  let cw: number;
  if (portrait) {
    // patrons · 3 market rows · bank row · reserve row
    const byW = (w - 6 * gap) / 5;
    const byH = (h - 10 * gap - 24) / (0.62 + 3 * CARD_RATIO + 0.62 + 0.7 * CARD_RATIO);
    cw = Math.min(byW, byH);
  } else {
    // [deck + 4 cards] · bank column · reserve column, under a patron row
    // (padding and gaps between groups add up to about 11 gaps across and 6 down)
    const byW = (w - 11 * gap) / (5 + 0.72 + 0.86);
    const byH = (h - 6 * gap) / (0.7 + 3 * CARD_RATIO);
    cw = Math.min(byW, byH);
  }
  return { cw: Math.max(48, Math.floor(cw)), gap, portrait };
}

function CardFace({ card, onClick, glow, selected, label }: { card: Card; onClick?: () => void; glow?: boolean; selected?: boolean; label: string }) {
  return (
    <button
      className={`b2-card${glow ? ' glow' : ''}${selected ? ' selected' : ''}`}
      disabled={!onClick}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      aria-label={label}
      aria-pressed={selected}
    >
      <img src={canvasUrl(cardFaceCanvas(card))} alt="" draggable={false} />
    </button>
  );
}

function cardLabel(card: Card): string {
  const cost = GEMS.filter((g) => card.cost[g] > 0)
    .map((g) => `${card.cost[g]} ${GEM_STYLE[g].label}`)
    .join(', ');
  return `${card.title}: ${card.points} prestige, gives ${GEM_STYLE[card.bonus].label}, costs ${cost}`;
}

function BankChip({ color, count, picked, onClick }: { color: TokenColor; count: number; picked: number; onClick?: () => void }) {
  const s = GEM_STYLE[color];
  const left = count - picked;
  return (
    <button
      className={`b2-chip${picked ? ' picked' : ''}${left <= 0 ? ' empty' : ''}`}
      style={{ '--c': s.base, '--c-light': s.light, '--c-dark': s.dark } as CSSProperties}
      disabled={!onClick}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      aria-label={`${s.label}: ${left} in the bank${picked ? `, ${picked} picked` : ''}`}
    >
      <span className="b2-chip-face">
        <GemMark color={color} size={34} />
      </span>
      <span key={left} className="b2-chip-count">
        {left}
      </span>
      {picked > 0 && <span className="b2-chip-picked">+{picked}</span>}
    </button>
  );
}

export function Board2D() {
  const view = useStore((s) => s.view)!;
  const room = useStore((s) => s.room)!;
  const picked = useStore((s) => s.picked);
  const selected = useStore((s) => s.selected);
  const pick = useStore((s) => s.pick);
  const select = useStore((s) => s.select);

  const boxRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout>({ cw: 100, gap: 10, portrait: false });
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setLayout(fit(el.clientWidth, el.clientHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const youId = room.youId;
  const me = view.players.find((p) => p.id === youId) ?? null;
  const myTurn = !!me && view.phase === 'turn' && view.players[view.current]?.id === youId;
  const pickedCount = (c: TokenColor) => picked.filter((g) => g === c).length;

  const style = { '--cw': `${layout.cw}px`, '--gap': `${layout.gap}px` } as CSSProperties;

  const patrons = (
    <div className="b2-patrons">
      {view.patrons.map((pt) => (
        <div key={pt.id} className={`b2-patron${me && qualifiesForPatron(me, pt) ? ' glow' : ''}`} title={pt.name}>
          <img src={canvasUrl(patronCanvas(pt))} alt={`${pt.name}: ${pt.points} prestige`} draggable={false} />
        </div>
      ))}
    </div>
  );

  const market = (
    <div className="b2-market">
      {TIERS.map((tier) => {
        const deckSel = selected?.kind === 'deck' && selected.tier === tier;
        const count = view.decks[tier - 1];
        return (
          <div key={tier} className="b2-row">
            <button
              className={`b2-deck${deckSel ? ' selected' : ''}${count === 0 ? ' empty' : ''}`}
              disabled={!myTurn || count === 0}
              onClick={(e) => {
                e.stopPropagation();
                select({ kind: 'deck', tier });
              }}
              aria-label={`${TIER_STYLE[tier].name} deck, ${count} cards`}
            >
              {count > 0 && <img src={canvasUrl(cardBackCanvas(tier))} alt="" draggable={false} />}
              <span className="b2-deck-count">{count}</span>
            </button>
            {view.market[tier - 1].map((card, slot) =>
              card ? (
                <div key={card.id} className="b2-slot deal">
                  <CardFace
                    card={card}
                    label={cardLabel(card)}
                    glow={myTurn && !!me && canAfford(me, card)}
                    selected={selected?.kind === 'market' && selected.tier === tier && selected.slot === slot}
                    onClick={myTurn ? () => select({ kind: 'market', tier, slot, card }) : undefined}
                  />
                </div>
              ) : (
                <div key={`empty-${tier}-${slot}`} className="b2-slot empty" />
              ),
            )}
          </div>
        );
      })}
    </div>
  );

  const bank = (
    <div className="b2-bank" aria-label="Bank">
      {TOKEN_ORDER.map((c) => (
        <BankChip key={c} color={c} count={view.bank[c]} picked={pickedCount(c)} onClick={myTurn && c !== 'gold' ? () => pick(c) : undefined} />
      ))}
    </div>
  );

  const reserved = me ? (
    <div className="b2-reserve">
      <span className="b2-caption">Your reserve</span>
      <div className="b2-reserve-cards">
        {[0, 1, 2].map((i) => {
          const r = me.reserved[i];
          if (!r) return <div key={`r-empty-${i}`} className="b2-slot empty small" />;
          const card = r.card;
          return (
            <div key={card?.id ?? `r-${i}`} className="b2-slot small deal">
              {card ? (
                <CardFace
                  card={card}
                  label={`Reserved: ${cardLabel(card)}`}
                  glow={myTurn && canAfford(me, card)}
                  selected={selected?.kind === 'reserved' && selected.index === i}
                  onClick={myTurn ? () => select({ kind: 'reserved', index: i, card }) : undefined}
                />
              ) : (
                <img className="b2-back" src={canvasUrl(cardBackCanvas(r.tier))} alt="Hidden reserved card" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div className="board2d" onClick={() => select(null)}>
      <div ref={boxRef} className="b2-box">
        <div className={`b2-table${layout.portrait ? ' portrait' : ''}`} style={style}>
          {layout.portrait ? (
            <>
              {patrons}
              {market}
              {bank}
              {reserved}
            </>
          ) : (
            <>
              <div className="b2-main">
                {patrons}
                {market}
              </div>
              {bank}
              {reserved}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
