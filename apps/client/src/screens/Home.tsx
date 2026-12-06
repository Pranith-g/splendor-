import { useState, type FormEvent } from 'react';
import { MAX_NAME_LENGTH } from '@gemcrest/engine';
import { LOCAL_MODE, codeFromUrl, useStore } from '../store';
import { GemMark } from '../ui/GemMark';

export function Home() {
  const name = useStore((s) => s.name);
  const setName = useStore((s) => s.setName);
  const createRoom = useStore((s) => s.createRoom);
  const joinRoom = useStore((s) => s.joinRoom);
  const connection = useStore((s) => s.connection);
  const closedReason = useStore((s) => s.closedReason);
  const setShowRules = useStore((s) => s.setShowRules);
  const linkCode = LOCAL_MODE ? null : codeFromUrl();
  const [code, setCode] = useState(linkCode ?? '');
  const [busy, setBusy] = useState(false);

  const nameOk = name.trim().length > 0;
  const online = connection === 'online';

  const run = async (fn: () => Promise<boolean>) => {
    if (!nameOk || busy) return;
    setBusy(true);
    await fn();
    setBusy(false);
  };

  const onJoin = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim().length === 5) void run(() => joinRoom(code.trim()));
  };

  return (
    <main className="home">
      <div className="home-card">
        <header className="home-title">
          <GemMark size={64} />
          <h1>Gemcrest</h1>
          <p className="tagline">Trade gems. Build a guild. Win the patrons of the city.</p>
        </header>

        {closedReason && <p className="notice">{closedReason}</p>}

        <label className="field">
          <span>Your name</span>
          <input
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder="e.g. Lucia the Jeweller"
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </label>

        {linkCode ? (
          <button className="btn primary big" disabled={!nameOk || !online || busy} onClick={() => run(() => joinRoom(linkCode))}>
            Join table {linkCode}
          </button>
        ) : (
          <button className="btn primary big" disabled={!nameOk || !online || busy} onClick={() => run(createRoom)}>
            {LOCAL_MODE ? 'Play vs computer' : 'Create a table'}
          </button>
        )}

        {LOCAL_MODE ? (
          <p className="hint">Play against computer opponents right here in your browser.</p>
        ) : (
          <>
            <div className="divider">
              <span>or join with a code</span>
            </div>

            <form className="join-row" onSubmit={onJoin}>
              <input
                className="code-input"
                value={code}
                maxLength={5}
                placeholder="ABCDE"
                aria-label="Room code"
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              />
              <button className="btn" type="submit" disabled={!nameOk || !online || busy || code.length !== 5}>
                Join
              </button>
            </form>
          </>
        )}

        {!nameOk && <p className="hint">Enter a name to play.</p>}

        <button className="link" onClick={() => setShowRules(true)}>
          How to play
        </button>
      </div>
      <footer className="disclaimer">
        Gemcrest is an independent fan-made game. Not affiliated with or endorsed by any board game publisher.
      </footer>
    </main>
  );
}
