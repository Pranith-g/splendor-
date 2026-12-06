import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGameServer } from './server';

const here = path.dirname(fileURLToPath(import.meta.url));
// In dev the Vite proxy expects 3001; PORT may belong to the client dev server.
const port = process.argv.includes('--dev') ? 3001 : Number(process.env.PORT ?? 3001);
const clientDist = process.env.CLIENT_DIST ?? path.resolve(here, '../../client/dist');

const server = await createGameServer({ port, clientDist });
console.log(`Gemcrest server listening on http://localhost:${server.port}`);

const shutdown = () => {
  server.close().then(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
