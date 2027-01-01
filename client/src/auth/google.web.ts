// Google sign-in in the browser, through Google Identity Services (GIS). Google's script draws its
// own "Sign in with Google" button; we show it in a small overlay and hand back the ID token, which
// the server verifies exactly like the one from the Android app (same web client ID).
import { strings } from '@/strings/he';

const GIS_SRC = 'https://accounts.google.com/gsi/client';

type GisId = {
  initialize(opts: Record<string, unknown>): void;
  renderButton(parent: HTMLElement, opts: Record<string, unknown>): void;
  disableAutoSelect(): void;
};

const gis = (): GisId | undefined =>
  (globalThis as { google?: { accounts?: { id?: GisId } } }).google?.accounts?.id;

let loading: Promise<GisId> | null = null;

// Loads Google's script once. A failed load is forgotten, so the next tap tries again.
function loadGis(): Promise<GisId> {
  const ready = gis();
  if (ready) return Promise.resolve(ready);
  if (!loading) {
    loading = new Promise<GisId>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.onload = () => {
        const id = gis();
        if (id) resolve(id); else reject(new Error('gis_load_failed'));
      };
      script.onerror = () => reject(new Error('gis_load_failed'));
      document.head.appendChild(script);
    }).catch(e => { loading = null; throw e; });
  }
  return loading;
}

function buildOverlay(onClose: () => void) {
  const overlay = document.createElement('div');
  overlay.setAttribute('data-testid', 'google-overlay');
  overlay.setAttribute('dir', 'rtl');
  Object.assign(overlay.style, {
    position: 'fixed', inset: '0', zIndex: '10000', background: 'rgba(0,0,0,0.6)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  });

  const card = document.createElement('div');
  Object.assign(card.style, {
    position: 'relative', background: '#0f1f4d', border: '1px solid #fbbf24', borderRadius: '16px',
    padding: '28px 24px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px',
    fontFamily: 'system-ui, sans-serif', color: '#fde68a', maxWidth: '90vw',
  });

  const close = document.createElement('button');
  close.setAttribute('data-testid', 'google-overlay-close');
  close.setAttribute('aria-label', strings.close);
  close.textContent = '✕';
  Object.assign(close.style, {
    position: 'absolute', top: '8px', insetInlineEnd: '10px', background: 'none', border: 'none',
    color: '#fde68a', fontSize: '18px', cursor: 'pointer',
  });
  close.onclick = onClose;

  const title = document.createElement('div');
  title.textContent = strings.googleSignInWeb;
  Object.assign(title.style, { fontSize: '17px', fontWeight: '700', textAlign: 'center' });

  const buttonSlot = document.createElement('div');
  card.appendChild(close);
  card.appendChild(title);
  card.appendChild(buttonSlot);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
  return { overlay, buttonSlot };
}

// Returns a Google ID token, or null if the player closed the overlay.
export async function getGoogleIdToken(): Promise<string | null> {
  const id = await loadGis();
  return new Promise<string | null>(resolve => {
    let done = false;
    const finish = (token: string | null) => {
      if (done) return;
      done = true;
      overlay.remove();
      resolve(token);
    };
    const { overlay, buttonSlot } = buildOverlay(() => finish(null));
    id.initialize({
      client_id: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      callback: (res: { credential?: string }) => finish(res.credential ?? null),
      ux_mode: 'popup',
      auto_select: false,
    });
    id.renderButton(buttonSlot as HTMLElement, { theme: 'filled_blue', size: 'large', text: 'signin_with', locale: 'he' });
  });
}

// Makes the next sign-in show the account choice again instead of picking the last account.
export async function signOutGoogle(): Promise<void> {
  try { gis()?.disableAutoSelect(); } catch { /* GIS not loaded */ }
}
