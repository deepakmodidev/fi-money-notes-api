const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('./openapi');

const authRoutes = require('./routes/auth.routes');
const notesRoutes = require('./routes/notes.routes');
const metaRoutes = require('./routes/meta.routes');

const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

// Catch malformed JSON before it hits handlers
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON body' });
  }
  next(err);
});

// Health probe (handy for Render)
app.get('/', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'notes-api' });
});

app.use('/', authRoutes);
app.use('/', metaRoutes);
app.use('/notes', notesRoutes);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

// 404 fallback
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Centralized error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ message: 'Internal server error' });
});

module.exports = app;
