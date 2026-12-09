import * as StoreReview from 'expo-store-review';
import { Platform } from 'react-native';
import { tokenStorage } from '@/api/tokenStorage';

// Asks for a Google Play rating with the in-app review sheet, after the player has had the app
// for two weeks and right after a win. Google decides whether the sheet actually shows (it has its
// own quota), so we just ask once, then again at most every 60 days.
const FIRST_SEEN = 'trivitop_first_seen';
const LAST_ASKED = 'trivitop_review_asked';
const DAY = 24 * 60 * 60 * 1000;
const AFTER_DAYS = 14;
const AGAIN_DAYS = 60;

// Remembers when the app was first opened on this device. Call once on startup.
export function markFirstSeen() {
  tokenStorage.get(FIRST_SEEN)
    .then(v => (v ? undefined : tokenStorage.set(FIRST_SEEN, String(Date.now()))))
    .catch(() => {});
}

let askedThisRun = false;

export async function maybeAskForReview() {
  if (askedThisRun || Platform.OS === 'web') return;
  try {
    const now = Date.now();
    const first = Number(await tokenStorage.get(FIRST_SEEN));
    if (!first || now - first < AFTER_DAYS * DAY) return;
    const last = Number(await tokenStorage.get(LAST_ASKED));
    if (last && now - last < AGAIN_DAYS * DAY) return;
    if (!(await StoreReview.isAvailableAsync())) return;
    askedThisRun = true;
    await tokenStorage.set(LAST_ASKED, String(now));
    // Let the win screen settle first.
    setTimeout(() => { StoreReview.requestReview().catch(() => {}); }, 1500);
  } catch {
    // never block the game on this
  }
}
