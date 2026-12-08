import { useEffect } from 'react';
import { useStore } from '../store';
import { Chip } from './GemMark';

export function RulesModal() {
  const close = useStore((s) => s.setShowRules);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  return (
    <div className="modal-backdrop" onClick={() => close(false)}>
      <div className="modal rules" role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn close" aria-label="Close" onClick={() => close(false)}>
          ×
        </button>
        <h2 id="rules-title">How to play Gemcrest</h2>
        <p className="lead">
          You are a gem merchant of a Renaissance city. Collect gems, buy mines, guild halls and palaces, and win the
          favour of noble patrons. <strong>The first merchant to reach 15 prestige</strong> triggers the last round.
        </p>

        <h3>The pieces</h3>
        <ul>
          <li>
            <strong>Gems</strong> in five colours <Chip color="ruby" n="" size={16} /> <Chip color="sapphire" n="" size={16} />{' '}
            <Chip color="emerald" n="" size={16} /> <Chip color="amethyst" n="" size={16} /> <Chip color="pearl" n="" size={16} /> and{' '}
            <strong>gold</strong> <Chip color="gold" n="" size={16} />, which counts as any colour.
          </li>
          <li>
            <strong>Cards</strong> in three tiers (Mines, Guilds, Palaces). Each card shows its cost at the bottom, its prestige in
            the top-left, and the gem it <em>produces</em> in the top-right.
          </li>
          <li>
            <strong>Patrons</strong> want a collection of cards. Each is worth 3 prestige.
          </li>
        </ul>

        <h3>On your turn, do one thing</h3>
        <ol>
          <li>
            <strong>Take 3 gems of different colours.</strong> Click three piles, then Take.
          </li>
          <li>
            <strong>Take 2 gems of one colour</strong> — only from a pile that has 4 or more. Click the same pile twice.
          </li>
          <li>
            <strong>Reserve a card</strong> from the table or blind from the top of a deck, and take 1 gold (if any are left).
            You can hold 3 reserved cards at most.
          </li>
          <li>
            <strong>Buy a card</strong> from the table or from your reserve. Gems you pay go back to the bank.
          </li>
        </ol>

        <h3>Discounts make the engine</h3>
        <p>
          Every card you own gives a permanent discount of one gem of its colour. Own three emerald cards and every future
          emerald cost is 3 cheaper — enough cards and you buy palaces for free.
        </p>

        <h3>End of your turn</h3>
        <ul>
          <li>You may hold at most 10 gems; return the extra ones.</li>
          <li>If your cards meet a patron&apos;s wishes, they visit you automatically (choose if several do). Max one per turn.</li>
        </ul>

        <h3>Winning</h3>
        <p>
          When someone reaches 15 prestige, the round is finished so everyone has had the same number of turns. Most prestige
          wins; on a tie, the merchant with fewer cards wins.
        </p>

        <h3>Views and shortcuts</h3>
        <ul>
          <li>
            Switch between <b>2D</b> (flat board, biggest cards), <b>3D</b> and <b>Cinematic</b> with the switch in the top bar,
            or press <kbd>V</kbd>.
          </li>
          <li>In the 3D views, point at any card to see it full size.</li>
          <li>
            On your turn, <kbd>1</kbd>–<kbd>5</kbd> pick ruby, sapphire, emerald, amethyst and pearl. <kbd>Enter</kbd> takes the
            picked gems and <kbd>Esc</kbd> cancels.
          </li>
        </ul>
        <p className="fine">Gemcrest is an independent fan-made game, not affiliated with any board game publisher.</p>
      </div>
    </div>
  );
}
