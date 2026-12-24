import { describe, expect, it } from 'vitest';
import { isNewVersionAvailable } from './lazyPage';

const page = (entry: string, status = 200) => async () =>
  new Response(`<script type="module" src="${entry}"></script><div id="root"></div>`, { status });

describe('isNewVersionAvailable', () => {
  it('is true only when the server serves another build', async () => {
    expect(await isNewVersionAvailable('/assets/index-old.js', page('/assets/index-new.js'))).toBe(true);
    expect(await isNewVersionAvailable('/assets/index-old.js', page('/assets/index-old.js'))).toBe(false);
  });

  it('does not ask for a reload without a usable answer', async () => {
    const offline = async () => { throw new TypeError('Failed to fetch'); };
    const otherSite = async () => new Response('<html>Sign in to Wi-Fi</html>');
    expect(await isNewVersionAvailable('/assets/index-old.js', offline)).toBe(false);
    expect(await isNewVersionAvailable('/assets/index-old.js', otherSite)).toBe(false);
    expect(await isNewVersionAvailable('/assets/index-old.js', page('/assets/index-new.js', 502))).toBe(false);
    expect(await isNewVersionAvailable(null, page('/assets/index-new.js'))).toBe(false);
  });
});
