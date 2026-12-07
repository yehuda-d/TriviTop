require('./instrument'); // must stay first
const http = require('http');
const app = require('./src/app');
const { attachDuels } = require('./src/duel/socket');

const port = process.env.PORT || 3001;
const server = http.createServer(app);
attachDuels(server);

server.listen(port, () => {
  console.log(`TriviTop server listening on port ${port}`);
});
