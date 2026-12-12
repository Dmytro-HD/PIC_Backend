const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { createRequestLogger } = require('./middleware/requestLogger');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const createApp = ({ logger } = {}) => {
  const app = express();
  // Include CORS preflights and malformed JSON in request logging.
  app.use(createRequestLogger(logger));
  app.use(helmet());
  app.use(cors({ exposedHeaders: ['X-Request-ID'] }));
  app.use(express.json());
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Render probes the root with GET/HEAD; Express also handles HEAD for this GET route.
  app.get('/', (req, res) => res.json({ status: 'ok', service: 'pic-backend' }));

  app.use('/api/products', require('./routes/ProductRouter'));
  app.use('/api/categories', require('./routes/CategoryRouter'));
  app.use('/api/networks', require('./routes/NetworkRouter'));
  app.use('/api/network-products', require('./routes/NetworkProductRouter'));
  app.use('/api/users', require('./routes/UserRouter'));
  app.use('/api/app-releases', require('./routes/AppReleaseRouter'));
  app.use(notFound);
  app.use(errorHandler);
  return app;
};

module.exports = { createApp };
