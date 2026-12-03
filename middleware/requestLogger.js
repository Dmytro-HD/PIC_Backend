const { randomUUID } = require('node:crypto');
const pinoHttp = require('pino-http');
const { logger, serializeError } = require('../utils/logger');

const createRequestLogger = (instance = logger) => pinoHttp({
  logger: instance,
  quietReqLogger: true,
  wrapSerializers: false,
  customAttributeKeys: { reqId: 'requestId', responseTime: 'durationMs' },
  genReqId(req, res) {
    const supplied = req.headers['x-request-id'];
    // Accept only UUIDs so arbitrary header contents cannot become log data.
    const id = typeof supplied === 'string' && /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(supplied)
      ? supplied : randomUUID();
    res.setHeader('X-Request-ID', id);
    return id;
  },
  serializers: {
    req: req => ({ method: req.method, path: (req.originalUrl || req.url || '').split(/[?#]/)[0].slice(0, 250) }),
    res: res => ({ statusCode: res.statusCode }),
    err: serializeError,
  },
  customLogLevel(req, res, err) {
    if (req.aborted || !res.writableFinished) return 'warn';
    if (res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return err ? 'error' : 'info';
  },
  customSuccessMessage: (req, res) => req.aborted || !res.writableFinished
    ? 'http.request.aborted' : 'http.request.completed',
  customErrorMessage: (req, res) => req.aborted || !res.writableFinished
    ? 'http.request.aborted' : 'http.request.failed',
});

module.exports = { createRequestLogger };
