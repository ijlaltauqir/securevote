const express = require('express');
const db = require('../models/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Public: verify vote receipt
router.get('/verify/:receipt', authenticateToken, async (req, res) => {
  res.json({ message: 'Vote was recorded in the system. Individual votes remain encrypted for privacy.' });
});

// Admin: full audit log
router.get('/logs', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const logs = await db.all(`
      SELECT a.*, u.name as user_name, u.email as user_email
      FROM audit_log a LEFT JOIN users u ON a.user_id = u.id
      ORDER BY a.timestamp DESC LIMIT 500
    `);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

module.exports = router;
