import { useEffect } from 'react';
import { useStore } from './store';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { Game } from './screens/Game';
import { RulesModal } from './ui/RulesModal';
import { Toast } from './ui/Toast';

export function App() {
  const room = useStore((s) => s.room);
  const view = useStore((s) => s.view);
  const showRules = useStore((s) => s.showRules);
  const connection = useStore((s) => s.connection);

  useEffect(() => {
    document.title = room ? `Gemcrest · ${room.code}` : 'Gemcrest';
  }, [room]);

  let screen;
  if (room && view && room.status !== 'lobby') screen = <Game />;
  else if (room) screen = <Lobby />;
  else screen = <Home />;

  return (
    <>
      {screen}
      {showRules && <RulesModal />}
      {connection !== 'online' && (
        <div className="conn-banner" role="status">
          {connection === 'connecting' ? 'Connecting to the guild hall…' : 'Connection lost — retrying…'}
        </div>
      )}
      <Toast />
    </>
  );
}
