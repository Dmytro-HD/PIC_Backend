const notFound = (req, res) => {
  res.status(404).json({ message: 'Маршрут не знайдено', requestId: req.id });
};

// Four arguments are required for Express to recognise an error handler.
const errorHandler = (err, req, res, next) => {
  res.err = err; // pino-http emits one completion/error record for the request.
  if (res.headersSent) return next(err);

  const candidate = res.statusCode >= 400 ? res.statusCode : (err.status || err.statusCode);
  let status = Number.isInteger(candidate) && candidate >= 400 && candidate <= 599 ? candidate : 500;
  let message = status < 500 ? err.message : 'Внутрішня помилка сервера';
  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некоректний JSON у запиті';
  } else if (err.name === 'ValidationError' || err.name === 'CastError') {
    status = 400;
    message = 'Некоректні дані запиту';
  } else if (err.code === 11000) {
    status = 409;
    message = 'Запис із такими даними вже існує';
  }

  res.status(status).json({ message, requestId: req.id });
};

module.exports = { errorHandler, notFound };
