// Signup, login, and role checks
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

function sign(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function requireAuth(req, res, next) {
  const [type, token] = (req.headers.authorization || '').split(' ');
  if (type !== 'Bearer' || !token) return res.status(401).json({ error: 'Login required' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

const requireRole = (role) => (req, res, next) =>
  req.user.role === role ? next() : res.status(403).json({ error: 'Not allowed' });

function createAuthRouter(pool) {
  const router = express.Router();

  router.post('/signup', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 6 || !name) {
      return res.status(400).json({ error: 'Valid email, name and 6+ character password required' });
    }
    try {
      const hash = await bcrypt.hash(password, 10);
      // role is never read from the request: every signup is a fan
      const { rows } = await pool.query(
        `INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3)
         RETURNING id, email, name, role`,
        [email, hash, name]
      );
      res.status(201).json({ token: sign(rows[0]), user: rows[0] });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Email already registered' });
      console.error(err);
      res.status(500).json({ error: 'Signup failed' });
    }
  });

  router.post('/login', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    try {
      const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
      const found = rows[0];
      if (!found || !(await bcrypt.compare(password, found.password_hash))) {
        return res.status(401).json({ error: 'Wrong email or password' });
      }
      const { password_hash, created_at, ...user } = found;
      res.json({ token: sign(user), user });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Login failed' });
    }
  });

  return router;
}

module.exports = { createAuthRouter, requireAuth, requireRole };
