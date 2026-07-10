// server.js
require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');

const catalogRoutes = require('./src/routes/catalog');
const buildRoutes = require('./src/routes/build');
const recommendRoutes = require('./src/routes/recommend');
const compareRoutes = require('./src/routes/compare');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 4 }, // 4 hours, roughly mirrors a PHP session lifetime
}));
// NOTE: express-session defaults to an in-memory store, which is fine for
// local development but will leak memory and won't work across multiple
// server processes in production. For production, pair this with a store
// like `connect-redis` or `express-mysql-session`.

app.use(express.static(path.join(__dirname, 'public')));

app.use(catalogRoutes);
app.use(buildRoutes);
app.use(recommendRoutes);
app.use(compareRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).send('Page not found.');
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Something went wrong: ' + err.message);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`MashKit running at http://localhost:${PORT}`);
});
