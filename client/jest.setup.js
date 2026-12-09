// Native audio has no jest implementation; sounds are silent in tests.
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(() => Promise.resolve()), playing: false, loop: false, volume: 1 }),
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
}));
