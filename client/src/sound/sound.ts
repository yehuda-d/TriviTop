import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { AppState, Platform } from 'react-native';
import { getSettings, settingsReady, subscribeSettings } from '@/settings';

// Sound effects, background music and vibration, each switchable in the profile settings.
const SOURCES = {
  tap: require('../../assets/sounds/tap.wav'),
  correct: require('../../assets/sounds/correct.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  tick: require('../../assets/sounds/tick.wav'),
  timeup: require('../../assets/sounds/timeup.wav'),
  win: require('../../assets/sounds/win.wav'),
  lose: require('../../assets/sounds/lose.wav'),
  coin: require('../../assets/sounds/coin.wav'),
  achievement: require('../../assets/sounds/achievement.wav'),
} as const;
export type Sfx = keyof typeof SOURCES;

const MUSIC_VOLUME = 0.3;
const players = new Map<Sfx, AudioPlayer>();
let music: AudioPlayer | null = null;
let musicHeld = 0; // > 0 while something else needs the speaker (ads)
let started = false;
// Browsers refuse to play sound before the first tap, so on web the music waits for it.
let unlocked = Platform.OS !== 'web';

function player(name: Sfx) {
  let p = players.get(name);
  if (!p) {
    p = createAudioPlayer(SOURCES[name]);
    p.volume = name === 'tap' ? 0.5 : 0.9;
    players.set(name, p);
  }
  return p;
}

export function playSfx(name: Sfx) {
  if (!getSettings().sound) return;
  try {
    const p = player(name);
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // audio is a nicety; never let it break the game
  }
}

export type Buzz = 'light' | 'success' | 'error' | 'warning';
export function buzz(kind: Buzz) {
  if (!getSettings().haptics || Platform.OS === 'web') return;
  const run = kind === 'light'
    ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    : Haptics.notificationAsync(
      kind === 'success' ? Haptics.NotificationFeedbackType.Success
        : kind === 'error' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Warning,
    );
  run.catch(() => {});
}

// Plays the music when it is enabled, the app is in front and nothing holds the speaker.
function syncMusic() {
  const want = started && unlocked && getSettings().music && AppState.currentState === 'active' && musicHeld === 0;
  try {
    if (want) {
      if (!music) {
        music = createAudioPlayer(require('../../assets/sounds/music.wav'));
        music.loop = true;
        music.volume = MUSIC_VOLUME;
      }
      if (!music.playing) music.play();
    } else if (music?.playing) {
      music.pause();
    }
  } catch {
    // ignore
  }
}

// Call once from the root layout.
export function startAudio() {
  if (started) return;
  started = true;
  // Respect the phone's silent mode and let the player's own music keep playing.
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => {});
  settingsReady.then(syncMusic);
  subscribeSettings(syncMusic);
  AppState.addEventListener('change', syncMusic);
  if (!unlocked && typeof document !== 'undefined') {
    const unlock = () => {
      document.removeEventListener('pointerdown', unlock);
      unlocked = true;
      syncMusic();
    };
    document.addEventListener('pointerdown', unlock);
  }
}

// Ads have their own sound: pause the music while one is on screen.
export async function withMusicPaused<T>(run: () => Promise<T>): Promise<T> {
  musicHeld += 1;
  syncMusic();
  try {
    return await run();
  } finally {
    musicHeld -= 1;
    syncMusic();
  }
}
