require('./instrument'); // must stay first
const http = require('http');
const app = require('./src/app');
const { attachDuels } = require('./src/duel/socket');
const release = require('./src/release');
const { announceRelease } = require('./src/services/release');

const port = process.env.PORT || 3001;
const server = http.createServer(app);
attachDuels(server);

server.listen(port, () => {
  console.log(`TriviTop server listening on port ${port}`);
  // A new version in src/release.js: notify older devices once.
  announceRelease(release)
    .then(n => { if (n) console.log(`update notice for build ${release.versionCode} sent to ${n} devices`); })
    .catch(err => console.error('update notice failed', err.message));
});
