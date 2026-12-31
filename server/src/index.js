import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');
const publicDir = path.join(serverRoot, 'public');

const app = Fastify({ logger: true });

await app.register(cors, { origin: true });
await app.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } });

const { initDb } = await import('./db/init.js');
initDb();

const { seed } = await import('./db/seed.js');
try { await seed(); } catch (e) { console.error('Seed error:', e.message); }

const { registerRoutes } = await import('./routes/api.js');
registerRoutes(app);

if (fs.existsSync(publicDir)) {
  await app.register(fastifyStatic, { root: publicDir, prefix: '/', wildcard: true });
}

const port = Number(process.env.PORT) || 3001;
await app.listen({ port, host: '0.0.0.0' });
console.log(`MashiImports Intelligence running on http://localhost:${port}`);