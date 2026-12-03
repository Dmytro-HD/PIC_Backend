const pino = require('pino');

// Error messages may contain Mongo validation values or connection credentials.
// Keep the type, code and stack frames, never the payload.
const serializeError = (error) => ({
  type: error instanceof Error ? error.name : 'UnknownError',
  ...(typeof error?.code === 'number' ? { code: error.code } : {}),
  ...(error instanceof Error && error.stack ? {
    stack: error.stack.split('\n').filter(line => /^\s+at /.test(line)).slice(0, 15).join('\n'),
  } : {}),
});

const createLogger = (destination, level = process.env.LOG_LEVEL || 'info') => pino({
  level,
  base: { service: 'pic-backend', environment: process.env.NODE_ENV || 'development' },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: label => ({ level: label }) },
  serializers: { err: serializeError },
  redact: {
    paths: [
      'password', 'passwordHash', 'token', 'authorization', 'cookie',
      '*.password', '*.passwordHash', '*.token', '*.authorization', '*.cookie',
      'req.headers', 'req.body', 'res.headers',
    ],
    remove: true,
  },
}, destination);

const logger = createLogger();
module.exports = { logger, createLogger, serializeError };
