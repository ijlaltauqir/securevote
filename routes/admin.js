const express = require('express');
const forge = require('node-forge');
const db = require('../models/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken, requireAdmin);

// Get all elections
router.get('/elections', async (req, res) => {
  try {
    const elections = await db.all(`SELECT e.*, u.name as creator_name,
      (SELECT COUNT(*) FROM votes v WHERE v.election_id = e.id) as vote_count
      FROM elections e LEFT JOIN users u ON e.created_by = u.id ORDER BY e.created_at DESC`);
    res.json(elections);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch elections' });
  }
});

// Create election
router.post('/elections', async (req, res) => {
  try {
    const { title, description, candidates } = req.body;
    if (!title || !candidates || candidates.length < 2) {
      return res.status(400).json({ error: 'Title and at least 2 candidates required' });
    }
    const result = await db.run(
      'INSERT INTO elections (title, description, status, created_by) VALUES (?, ?, ?, ?)',
      [title, description || '', 'active', req.user.id]
    );
    const electionId = result.lastID;

    for (const c of candidates) {
      await db.run('INSERT INTO candidates (election_id, name, party, description) VALUES (?, ?, ?, ?)',
        [electionId, c.name, c.party || '', c.description || '']);
    }

    // Generate RSA keypair for E2E encryption
    const keypair = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
    const publicKeyPem = forge.pki.publicKeyToPem(keypair.publicKey);
    const privateKeyPem = forge.pki.privateKeyToPem(keypair.privateKey);
    await db.run('INSERT INTO server_keys (election_id, public_key, private_key) VALUES (?, ?, ?)',
      [electionId, publicKeyPem, privateKeyPem]);

    await db.run(`INSERT INTO audit_log (event_type, user_id, ip_address, details) VALUES (?, ?, ?, ?)`,
      ['ELECTION_CREATED', req.user.id, req.ip, JSON.stringify({ title, electionId })]);

    res.status(201).json({ message: 'Election created', electionId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create election' });
  }
});

// Close election
router.patch('/elections/:id/close', async (req, res) => {
  try {
    await db.run("UPDATE elections SET status = 'closed' WHERE id = ?", [req.params.id]);
    await db.run(`INSERT INTO audit_log (event_type, user_id, ip_address, details) VALUES (?, ?, ?, ?)`,
      ['ELECTION_CLOSED', req.user.id, req.ip, JSON.stringify({ electionId: req.params.id })]);
    res.json({ message: 'Election closed' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to close election' });
  }
});

// Get all users
router.get('/users', async (req, res) => {
  try {
    const users = await db.all('SELECT id, name, email, role, voter_id, created_at FROM users ORDER BY created_at DESC');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Stats
router.get('/stats', async (req, res) => {
  try {
    const totalUsers = await db.get('SELECT COUNT(*) as count FROM users WHERE role = "voter"');
    const totalElections = await db.get('SELECT COUNT(*) as count FROM elections');
    const totalVotes = await db.get('SELECT COUNT(*) as count FROM votes');
    const activeElections = await db.get("SELECT COUNT(*) as count FROM elections WHERE status = 'active'");
    res.json({
      totalUsers: totalUsers.count,
      totalElections: totalElections.count,
      totalVotes: totalVotes.count,
      activeElections: activeElections.count
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

module.exports = router;
