// Builds the browser version (Expo web export, base URL /play) and copies it to the server,
// which serves it at https://trivitop.com/play. The output is committed, so Render needs no web build.
//
// The build uses the public values of the "production" profile in eas.json (Google client ID,
// Sentry DSN...) and ignores local .env files, so a developer's .env.local never leaks into it.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist-web');
const target = path.join(root, '..', 'server', 'public', 'play');

// EXPO_PUBLIC_API_URL is left out on purpose: the browser version always talks to the server that
// served it (see resolveApiUrl), so a local test build never reaches production.
const { EXPO_PUBLIC_API_URL: _unused, ...productionEnv } = require(path.join(root, 'eas.json')).build.production.env;
const env = { ...process.env, ...productionEnv, EXPO_NO_DOTENV: '1', TRIVITOP_WEB: '1' };
delete env.EXPO_PUBLIC_API_URL;

execSync('npx expo export -p web --output-dir dist-web --clear', { cwd: root, stdio: 'inherit', env });
fs.rmSync(target, { recursive: true, force: true });
fs.cpSync(out, target, { recursive: true });
console.log(`Copied ${out} -> ${target}`);
