import { useState } from 'react';
import { LOCAL_MODE, useStore } from '../store';
import { GemMark } from '../ui/GemMark';

export function Lobby() {
  const room = useStore((s) => s.room)!;
  const addBot = useStore((s) => s.addBot);
  const removeSeat = useStore((s) => s.removeSeat);
  const startGame = useStore((s) => s.startGame);
  const leaveRoom = useStore((s) => s.leaveRoom);
  const setShowRules = useStore((s) => s.setShowRules);
  const notify = useStore((s) => s.notify);
  const [copied, setCopied] = useState(false);

  const you = room.seats.find((s) => s.id === room.youId);
  const isHost = !!you?.isHost;
  const link = `${location.origin}/r/${room.code}`;
  const full = room.seats.length >= room.maxSeats;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('Copy failed — select the link and copy it manually.');
    }
  };

  return (
    <main className="home">
      <div className="home-card lobby">
        <header className="lobby-head">
          <GemMark size={36} color="sapphire" />
          <div>
            <h2>{LOCAL_MODE ? 'Your table' : `Table ${room.code}`}</h2>
            <p className="tagline">
              {LOCAL_MODE ? 'Add 1 to 3 computer opponents' : room.youId ? 'Waiting for players' : 'You are watching this table'}
            </p>
          </div>
        </header>

        {!LOCAL_MODE && (
          <div className="share">
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
            <button className="btn" onClick={copy}>
              {copied ? 'Copied!' : 'Copy link'}
            </button>
          </div>
        )}

        <ol className="seats">
          {room.seats.map((s, i) => (
            <li key={s.id} className={s.id === room.youId ? 'you' : ''}>
              <span className="seat-no">{i + 1}</span>
              <span className="seat-name">
                {s.name}
                {s.id === room.youId && <em> (you)</em>}
              </span>
              <span className="seat-tags">
                {s.isHost && <span className="tag gold">Host</span>}
                {s.isBot && <span className="tag">Bot · {s.botLevel}</span>}
                {!s.isBot && !s.connected && <span className="tag warn">away</span>}
              </span>
              {isHost && s.id !== room.youId && (
                <button className="icon-btn" aria-label={`Remove ${s.name}`} onClick={() => removeSeat(s.id)}>
                  ×
                </button>
              )}
            </li>
          ))}
          {Array.from({ length: room.maxSeats - room.seats.length }, (_, i) => (
            <li key={`empty-${i}`} className="empty">
              <span className="seat-no">{room.seats.length + i + 1}</span>
              <span className="seat-name">Open seat</span>
            </li>
          ))}
        </ol>

        {isHost ? (
          <>
            <div className="bot-row">
              <button className="btn" disabled={full} onClick={() => addBot('easy')}>
                + Easy bot
              </button>
              <button className="btn" disabled={full} onClick={() => addBot('normal')}>
                + Normal bot
              </button>
            </div>
            <button className="btn primary big" disabled={room.seats.length < 2} onClick={startGame}>
              {room.seats.length < 2 ? 'Need 2+ players' : `Start game (${room.seats.length} players)`}
            </button>
          </>
        ) : (
          <p className="hint">The host will start the game. Share the link to invite friends.</p>
        )}

        <div className="lobby-foot">
          <button className="link" onClick={() => setShowRules(true)}>
            How to play
          </button>
          <button className="link" onClick={leaveRoom}>
            Leave table
          </button>
        </div>
      </div>
    </main>
  );
}
