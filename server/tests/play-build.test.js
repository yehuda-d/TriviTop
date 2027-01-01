// The browser build in server/public/play is committed and Render serves it as is, so every file
// of it must be in git. Expo puts fonts and icons under assets/node_modules/, which the root
// .gitignore would otherwise drop (production once served a blank page because of that).
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'public', 'play');
const listFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? listFiles(path.join(dir, e.name)) : [path.join(dir, e.name)]));

test('no file of the committed web build is ignored by git', () => {
  if (!fs.existsSync(root)) return;
  const files = listFiles(root).map(f => path.relative(path.join(__dirname, '..', '..'), f).split(path.sep).join('/'));
  let ignored = '';
  try {
    ignored = execFileSync('git', ['check-ignore', '--no-index', '--stdin'], { cwd: path.join(__dirname, '..', '..'), input: files.join('\n') }).toString();
  } catch (e) {
    if (e.status !== 1) throw e; // 1 = nothing ignored
  }
  expect(ignored.split('\n').filter(Boolean)).toEqual([]);
});
