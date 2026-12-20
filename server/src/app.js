const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const authRoutes = require('./routes/auth.routes');
const entryRoutes = require('./routes/entry.routes');

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN }));
app.use(express.json({ limit: '10kb' }));

const routes = express.Router();

routes.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

routes.use('/auth', authRoutes);
routes.use('/entries', entryRoutes);

app.use('/api', routes);

app.use((req, res, next) => {
  const error = new Error('Not Found');
  error.statusCode = 404;
  next(error);
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const candidate = error.statusCode ?? error.status;
  const statusCode =
    Number.isInteger(candidate) && candidate >= 400 && candidate <= 599 ? candidate : 500;

  if (statusCode >= 500) console.error(error);

  const body = {
    message: statusCode >= 500 ? 'Internal Server Error' : error.message,
  };
  if (statusCode < 500 && error.errors) {
    body.errors = error.errors;
  }

  res.status(statusCode).json(body);
});

module.exports = app;
