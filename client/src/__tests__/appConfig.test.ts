// The browser build (npm run build:web) and the Android build read the same app config.
/* eslint-disable @typescript-eslint/no-require-imports */
const appJson = require('../../app.json');
const appConfig = require('../../app.config.js');

const build = (env: Record<string, string | undefined>) => {
  const saved = process.env.TRIVITOP_WEB;
  if (env.TRIVITOP_WEB === undefined) delete process.env.TRIVITOP_WEB; else process.env.TRIVITOP_WEB = env.TRIVITOP_WEB;
  try {
    return appConfig({ config: appJson.expo });
  } finally {
    if (saved === undefined) delete process.env.TRIVITOP_WEB; else process.env.TRIVITOP_WEB = saved;
  }
};

test('the Android build gets no /play base URL', () => {
  expect(build({}).experiments?.baseUrl).toBeUndefined();
});

test('the browser build is served under /play', () => {
  expect(build({ TRIVITOP_WEB: '1' }).experiments.baseUrl).toBe('/play');
});

test('web routes are bundled up front, so a deploy cannot break a game that is already open', () => {
  // The expo-router plugin turns lazy web routes on unless its own options say otherwise.
  const plugins: unknown[] = build({ TRIVITOP_WEB: '1' }).plugins;
  const router = plugins.find(p => p === 'expo-router' || (Array.isArray(p) && p[0] === 'expo-router'));
  expect(Array.isArray(router) ? router[1]?.asyncRoutes?.web : undefined).toBe(false);
});
