import app from './app.js';
import { initialize } from './bootstrap.js';
import dns from 'node:dns';

const port = 4000;
try { dns.setServers(['1.1.1.1', '8.8.8.8']); } catch { /* The environment may provide a restricted DNS setup. */ }
async function start() {
  await initialize();
  app.listen(port, () => console.log(`Conclusion Files API listening on ${port}`));
}
start().catch((error) => { console.error('Startup failed:', error.message); process.exit(1); });
