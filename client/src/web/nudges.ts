// Web-only prompts: "sign in so you don't lose your progress" and the iPhone "add to home screen"
// guide. Safari on iPhone may wipe a site's storage after a week without a visit, and the guest token
// lives there; signing in with Google or installing to the home screen both protect the player.
import { Platform } from 'react-native';

const HOUR = 60 * 60 * 1000;
const SIGNIN_COOLDOWN = 24 * HOUR;
const HOMEGUIDE_COOLDOWN = 3 * 24 * HOUR;

export const SIGNIN_KEY = 'trivitop.nudge.signin';
export const HOMEGUIDE_KEY = 'trivitop.nudge.homeguide';

export function shouldNudgeSignIn(p: { linked: boolean; lastShownAt: number | null; now: number }): boolean {
  if (p.linked) return false;
  return p.lastShownAt === null || p.now - p.lastShownAt >= SIGNIN_COOLDOWN;
}

// Only Safari on iPhone/iPad can add a site to the home screen from its share sheet. iPadOS reports
// itself as a Mac, so a "Mac" with a touch screen is an iPad.
export function isIosSafari(ua: string, maxTouchPoints = 0): boolean {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  return ios && /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

export function shouldShowHomeGuide(p: { iosSafari: boolean; standalone: boolean; dismissedAt: number | null; now: number }): boolean {
  if (!p.iosSafari || p.standalone) return false;
  return p.dismissedAt === null || p.now - p.dismissedAt >= HOMEGUIDE_COOLDOWN;
}

export function readTime(key: string): number | null {
  try {
    const v = globalThis.localStorage?.getItem(key);
    const n = Number(v);
    return v && Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function writeTime(key: string, at: number) {
  try { globalThis.localStorage?.setItem(key, String(at)); } catch { /* private mode */ }
}

// At most one of the two prompts per visit. The guide only gets its turn at start-up, when the
// sign-in nudge is not due (the nudge wins).
export const session = { guideShown: false, nudgeShown: false };

export type NudgeTrigger = 'result' | 'diamonds' | 'rank';
let listener: ((t: NudgeTrigger) => void) | null = null;

// Moments worth suggesting sign-in: a finished game, diamonds won, a place on the leaderboard.
export function requestSignInNudge(trigger: NudgeTrigger) {
  if (Platform.OS !== 'web') return;
  listener?.(trigger);
}

export function onSignInNudge(fn: (t: NudgeTrigger) => void) {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}
