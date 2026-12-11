const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./config/env');
const { pool } = require('./config/db');
const { errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const clientRoutes = require('./routes/clients');
const documentRoutes = require('./routes/documents');
const publicRoutes = require('./routes/public');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

const helmetOptions = {
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
};
if (!env.cookieSecure) helmetOptions.strictTransportSecurity = false;
app.use(helmet(helmetOptions));
app.use(cors({
  origin: env.corsOrigin || false,
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, data: { status: 'ok' } });
  } catch (error) {
    next(error);
  }
});

app.get('/api/config', (req, res) => {
  res.json({
    success: true,
    data: {
      maxVideoSeconds: env.maxVideoSeconds,
      maxVideoMb: env.maxVideoMb,
      maxDocumentMb: env.maxDocumentMb,
      maxLogoMb: env.maxLogoMb,
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/public', publicRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Not found.' });
});

app.use(errorHandler);

module.exports = app;
