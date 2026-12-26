// The env loader MUST be the first import: it populates process.env from .env / data/.env.generated
// before any other module is evaluated, including reading PORT for the early HTTP listener below.
import './config/load-env';
import * as http from 'http';

export interface EarlyServerHandle {
  server: http.Server;
  setHandler: (handler: (req: http.IncomingMessage, res: http.ServerResponse) => void) => void;
  getBindError: () => Error | undefined;
  isListening: () => boolean;
}

// Hostinger (and similar PaaS Node.js runners) require http.Server.listen() to be called within
// 3 seconds of process startup. Loading the full NestJS module graph and running NestFactory.create()
// can exceed that budget on cold starts, so bind the HTTP server immediately and hand it off to
// ExpressAdapter once Nest finishes booting.
let activeHandler: ((req: http.IncomingMessage, res: http.ServerResponse) => void) | undefined;
let bindError: Error | undefined;
let listening = false;

const earlyServer = http.createServer((req, res) => {
  if (activeHandler) {
    activeHandler(req, res);
    return;
  }
  res.statusCode = 503;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Retry-After', '2');
  res.end(JSON.stringify({ status: 'starting', message: 'OpenWA is initializing' }));
});

earlyServer.once('error', (err: Error) => {
  bindError = err;
});
earlyServer.once('listening', () => {
  listening = true;
});

const port = process.env.PORT || 2785;
// Unset or empty keeps the Node default, every interface.
if (process.env.BIND_HOST) {
  earlyServer.listen(Number(port), process.env.BIND_HOST);
} else {
  earlyServer.listen(port);
}

const earlyServerHandle: EarlyServerHandle = {
  server: earlyServer,
  setHandler: handler => {
    activeHandler = handler;
  },
  getBindError: () => bindError,
  isListening: () => listening,
};

setImmediate(() => {
  // Lazy-require bootstrap so loading NestJS/TypeORM/engines does not delay earlyServer.listen().
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { start } = require('./bootstrap') as typeof import('./bootstrap');
  start(earlyServerHandle);
});
