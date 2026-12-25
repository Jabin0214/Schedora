import { mkdirSync, writeFileSync } from 'node:fs';
import { request } from '@playwright/test';
import { TOKEN_KEY, USERNAME_KEY } from '../src/auth/session';

/** Signs in once for all tests, because the server allows only a few sign-ins a minute. */
export default async function globalSetup() {
  const { E2E_BASE_URL: baseURL, E2E_USERNAME: username, E2E_PASSWORD: password } = process.env;
  if (!baseURL || !username || !password) throw new Error('Start these tests with scripts/e2e.sh');

  const context = await request.newContext({ baseURL });
  const login = await context.post('/api/auth/login', { data: { username, password } });
  if (!login.ok()) throw new Error(`Sign-in failed with ${login.status()}`);
  const { token } = await login.json();

  // The tests add and delete data, so they must never meet a database that is in use.
  const properties = await context.get('/api/properties?includeInactive=true', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const inUse = (await properties.json()).some((p: { ownerName?: string }) => p.ownerName?.startsWith('E2E') !== true);
  if (inUse) throw new Error('Refusing to run: this database holds properties the tests did not create.');
  await context.dispose();

  mkdirSync('node_modules/.tmp', { recursive: true });
  writeFileSync('node_modules/.tmp/e2e-session.json', JSON.stringify({
    cookies: [],
    origins: [{
      origin: baseURL,
      localStorage: [{ name: TOKEN_KEY, value: token }, { name: USERNAME_KEY, value: username }],
    }],
  }));
}
