// Google sign-in in the browser goes through Google Identity Services (GIS): a script from Google
// draws its own "Sign in with Google" button, and we show it in an overlay.
// The RN jest preset can't run under jsdom, so these tests use a tiny fake DOM with just what
// google.web.ts touches.

type Gis = { initialize: jest.Mock; renderButton: jest.Mock; disableAutoSelect: jest.Mock };

class FakeEl {
  attrs: Record<string, string> = {};
  children: FakeEl[] = [];
  parent: FakeEl | null = null;
  style: Record<string, string> = {};
  textContent = '';
  src = '';
  async = false;
  onclick: (() => void) | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public tag: string) {}
  setAttribute(k: string, v: string) { this.attrs[k] = String(v); }
  appendChild(c: FakeEl) { c.parent = this; this.children.push(c); return c; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; }
  click() { this.onclick?.(); }
}

const all = (root: FakeEl): FakeEl[] => root.children.flatMap(c => [c, ...all(c)]);
const byTestId = (id: string) => all(fakeDoc.body).find(e => e.attrs['data-testid'] === id);
const gisScripts = () => all(fakeDoc.head).filter(e => e.tag === 'script' && e.src === 'https://accounts.google.com/gsi/client');

let fakeDoc: { head: FakeEl; body: FakeEl; createElement: (t: string) => FakeEl };
const g = globalThis as unknown as { document?: unknown; google?: unknown };

// What the real script does when it loads: defines window.google, then fires onload.
function loadGis(): Gis {
  const id: Gis = { initialize: jest.fn(), renderButton: jest.fn(), disableAutoSelect: jest.fn() };
  g.google = { accounts: { id } };
  gisScripts().forEach(s => s.onload?.());
  return id;
}

const flush = () => new Promise(r => setTimeout(r, 0));

let mod: typeof import('../google.web');
beforeEach(() => {
  jest.resetModules();
  fakeDoc = { head: new FakeEl('head'), body: new FakeEl('body'), createElement: (t: string) => new FakeEl(t) };
  g.document = fakeDoc;
  delete g.google;
  mod = require('../google.web');
});
afterAll(() => { delete g.document; delete g.google; });

test('injects the GIS script only once, even across two sign-ins', async () => {
  const first = mod.getGoogleIdToken();
  await flush();
  const id = loadGis();
  await flush();
  id.initialize.mock.calls[0][0].callback({ credential: 'a' });
  await first;

  const second = mod.getGoogleIdToken();
  await flush();
  id.initialize.mock.calls[1][0].callback({ credential: 'b' });
  await expect(second).resolves.toBe('b');

  expect(gisScripts()).toHaveLength(1);
});

test('resolves with the credential from the GIS callback and removes the overlay', async () => {
  const p = mod.getGoogleIdToken();
  await flush();
  const id = loadGis();
  await flush();

  expect(id.initialize).toHaveBeenCalledWith(expect.objectContaining({ ux_mode: 'popup', auto_select: false }));
  expect(id.renderButton).toHaveBeenCalledWith(expect.any(FakeEl), expect.objectContaining({ locale: 'he', text: 'signin_with' }));
  expect(byTestId('google-overlay')?.attrs.dir).toBe('rtl');

  id.initialize.mock.calls[0][0].callback({ credential: 'tok' });
  await expect(p).resolves.toBe('tok');
  expect(byTestId('google-overlay')).toBeUndefined();
});

test('resolves null when the player closes the overlay', async () => {
  const p = mod.getGoogleIdToken();
  await flush();
  loadGis();
  await flush();

  byTestId('google-overlay-close')!.click();
  await expect(p).resolves.toBeNull();
  expect(byTestId('google-overlay')).toBeUndefined();
});

test('a failed script load rejects, and the next sign-in tries to load it again', async () => {
  const p = mod.getGoogleIdToken();
  await flush();
  gisScripts()[0].onerror?.();
  await expect(p).rejects.toThrow('gis_load_failed');

  mod.getGoogleIdToken();
  await flush();
  expect(gisScripts()).toHaveLength(2);
});

test('signOutGoogle turns off auto-select, and never throws when GIS is missing', async () => {
  await expect(mod.signOutGoogle()).resolves.toBeUndefined();
  const id = loadGis();
  await mod.signOutGoogle();
  expect(id.disableAutoSelect).toHaveBeenCalled();
});
