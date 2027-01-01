// Builds the browser version (Expo web export, base URL /play) and copies it to the server,
// which serves it at https://trivitop.com/play. The output is committed, so Render needs no web build.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist-web');
const target = path.join(root, '..', 'server', 'public', 'play');

execSync('npx expo export -p web --output-dir dist-web --clear', { cwd: root, stdio: 'inherit' });
fs.rmSync(target, { recursive: true, force: true });
fs.cpSync(out, target, { recursive: true });
console.log(`Copied ${out} -> ${target}`);
