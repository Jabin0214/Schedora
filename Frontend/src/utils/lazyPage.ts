import { lazy } from 'react';
import type { ComponentType } from 'react';

/** A page's code could not be loaded, usually because of a weak signal. */
export class PageLoadError extends Error {
  constructor() {
    super('页面加载失败，请检查网络后重试');
    this.name = 'PageLoadError';
  }
}

const currentEntry = (): string | null => {
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  return script ? new URL(script.src).pathname : null;
};

/**
 * True when the server now serves another build than the one this tab is running.
 * False when that cannot be confirmed, for example without a signal.
 */
export async function isNewVersionAvailable(
  entry: string | null = currentEntry(),
  fetchPage: () => Promise<Response> = () => fetch('/', { cache: 'no-store' }),
): Promise<boolean> {
  if (!entry) return false;
  try {
    const response = await fetchPage();
    if (!response.ok) return false;
    const html = await response.text();
    return html.includes('<div id="root">') && !html.includes(entry);
  } catch {
    return false;
  }
}

/**
 * Loads a page on demand. A tab left open during an update asks for files that no longer
 * exist, so it reloads into the new version instead of showing an error.
 */
export const lazyPage = (load: () => Promise<{ default: ComponentType }>) => lazy(async () => {
  try {
    return await load();
  } catch (error) {
    console.error(error);
    if (await isNewVersionAvailable()) {
      window.location.reload();
      return new Promise<never>(() => {});
    }
    throw new PageLoadError();
  }
});
