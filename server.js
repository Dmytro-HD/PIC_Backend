require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const { logger } = require('./utils/logger');
const { createApp } = require('./app');
const app = createApp();

const PORT = process.env.PORT || 3000;

let server;
let stopping = false;

const shutdown = async (reason, exitCode = 0) => {
  if (stopping) return;
  stopping = true;
  logger.info({ reason }, 'server.stopping');
  const deadline = setTimeout(() => {
    logger.fatal('server.shutdown.timeout');
    process.exit(1);
  }, 10000);
  deadline.unref();

  try {
    if (server) await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    await mongoose.disconnect();
    logger.info('server.stopped');
    process.exit(exitCode);
  } catch (err) {
    logger.fatal({ err }, 'server.shutdown.failed');
    process.exit(1);
  }
};

process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('uncaughtException', err => {
  logger.fatal({ err }, 'process.uncaught_exception');
  void shutdown('uncaughtException', 1);
});
process.once('unhandledRejection', err => {
  logger.fatal({ err }, 'process.unhandled_rejection');
  void shutdown('unhandledRejection', 1);
});

mongoose.set('returnDocument', 'after');
mongoose.connection.on('error', err => logger.error({ err }, 'database.error'));
mongoose.connection.on('disconnected', () => logger.warn('database.disconnected'));
mongoose.connection.on('reconnected', () => logger.info('database.reconnected'));

const start = async () => {
  try {
    if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
      logger.fatal('server.config.missing: MONGO_URI and JWT_SECRET are required');
      return await shutdown('configuration', 1);
    }
    await mongoose.connect(process.env.MONGO_URI);
    logger.info('database.connected');
    if (stopping) return;
    server = app.listen(PORT, '0.0.0.0', () => logger.info({ port: PORT }, 'server.started'));
    server.on('error', err => {
      logger.fatal({ err }, 'server.listen.failed');
      void shutdown('listenError', 1);
    });
  } catch (err) {
    logger.fatal({ err }, 'server.start.failed');
    await shutdown('startupError', 1);
  }
};

void start();
