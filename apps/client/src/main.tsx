import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/500.css';
import '@fontsource/eb-garamond/600.css';
import './styles.css';
import { App } from './App';
import { loadArtFonts } from './art/cardArt';
import { connect } from './store';

// Card art is painted on canvases once, so wait for the web fonts first.
void loadArtFonts().finally(() => {
  // No StrictMode: drei's <Html> labels create their own React roots and warn on its double mount.
  createRoot(document.getElementById('root')!).render(<App />);
  connect();
});
