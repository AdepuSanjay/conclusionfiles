import app from '../src/app.js';
import { initialize } from '../src/bootstrap.js';

export default async function handler(request, response) {
  await initialize();
  return app(request, response);
}
