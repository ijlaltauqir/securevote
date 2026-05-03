const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../models/database');
const { JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

function logAudit(event_type, user_id, ip, details) {
  db.run(`INSERT INTO audit_log (event_type, user_id, ip_address, details) VALUES (?, ?, ?, ?)`,
    [event_type, user_id, ip, JSON.stringify(details)]).catch(console.error);
}

// Register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    const existing = await db.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    const hashed = await bcrypt.hash(password, 12);
    const voter_id = uuidv4();
    const result = await db.run(
      'INSERT INTO users (name, email, password, voter_id) VALUES (?, ?, ?, ?)',
      [name, email, hashed, voter_id]
    );
    logAudit('USER_REGISTERED', result.lastID, req.ip, { email, name });
    res.status(201).json({
      message: 'Account created successfully',
      voter_id
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }
    const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      logAudit('FAILED_LOGIN', null, req.ip, { email });
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name, voter_id: user.voter_id },
      JWT_SECRET,
      { expiresIn: '8h' }
    );
    logAudit('USER_LOGIN', user.id, req.ip, { email });
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, voter_id: user.voter_id }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get current user
router.get('/me', require('../middleware/auth').authenticateToken, async (req, res) => {
  const user = await db.get('SELECT id, name, email, role, voter_id FROM users WHERE id = ?', [req.user.id]);
  res.json(user);
});

module.exports = router;
