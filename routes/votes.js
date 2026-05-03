const express = require('express');
const crypto = require('crypto');
const forge = require('node-forge');
const db = require('../models/database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

function logAudit(event_type, user_id, ip, details) {
  db.run(`INSERT INTO audit_log (event_type, user_id, ip_address, details) VALUES (?, ?, ?, ?)`,
    [event_type, user_id, ip, JSON.stringify(details)]).catch(console.error);
}

// Get all active elections
router.get('/elections', authenticateToken, async (req, res) => {
  try {
    const elections = await db.all(`SELECT * FROM elections WHERE status = 'active' ORDER BY created_at DESC`);
    res.json(elections);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch elections' });
  }
});

// Get election details with candidates and public key
router.get('/elections/:id', authenticateToken, async (req, res) => {
  try {
    const election = await db.get('SELECT * FROM elections WHERE id = ?', [req.params.id]);
    if (!election) return res.status(404).json({ error: 'Election not found' });

    const candidates = await db.all('SELECT * FROM candidates WHERE election_id = ?', [req.params.id]);
    const serverKey = await db.get('SELECT public_key FROM server_keys WHERE election_id = ?', [req.params.id]);

    // Check if user already voted
    const voterHash = crypto.createHash('sha256')
      .update(req.user.voter_id + req.params.id)
      .digest('hex');
    const alreadyVoted = await db.get('SELECT id FROM votes WHERE election_id = ? AND voter_hash = ?',
      [req.params.id, voterHash]);

    res.json({
      election,
      candidates,
      publicKey: serverKey ? serverKey.public_key : null,
      hasVoted: !!alreadyVoted
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch election details' });
  }
});

// Cast encrypted vote
router.post('/cast', authenticateToken, async (req, res) => {
  try {
    const { election_id, encrypted_vote, vote_signature } = req.body;
    if (!election_id || !encrypted_vote || !vote_signature) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const election = await db.get("SELECT * FROM elections WHERE id = ? AND status = 'active'", [election_id]);
    if (!election) return res.status(404).json({ error: 'Election not found or not active' });

    // Create anonymous voter hash (links voter to election without revealing identity in vote record)
    const voterHash = crypto.createHash('sha256')
      .update(req.user.voter_id + election_id + process.env.VOTE_SALT || 'securevote-salt')
      .digest('hex');

    // Check for double voting
    const existing = await db.get('SELECT id FROM votes WHERE election_id = ? AND voter_hash = ?',
      [election_id, voterHash]);
    if (existing) {
      logAudit('DOUBLE_VOTE_ATTEMPT', req.user.id, req.ip, { election_id });
      return res.status(409).json({ error: 'You have already voted in this election' });
    }

    // Store encrypted vote
    await db.run(
      'INSERT INTO votes (election_id, voter_hash, encrypted_vote, vote_signature) VALUES (?, ?, ?, ?)',
      [election_id, voterHash, encrypted_vote, vote_signature]
    );

    logAudit('VOTE_CAST', req.user.id, req.ip, { election_id, voter_hash: voterHash.substring(0, 8) + '...' });

    res.json({
      success: true,
      message: 'Your vote has been recorded securely',
      receipt: crypto.createHash('sha256').update(voterHash + Date.now()).digest('hex').substring(0, 16).toUpperCase()
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to cast vote' });
  }
});

// Get election results (tally - requires server private key to decrypt)
router.get('/results/:id', authenticateToken, async (req, res) => {
  try {
    const election = await db.get('SELECT * FROM elections WHERE id = ?', [req.params.id]);
    if (!election) return res.status(404).json({ error: 'Election not found' });

    const serverKey = await db.get('SELECT private_key FROM server_keys WHERE election_id = ?', [req.params.id]);
    if (!serverKey) return res.status(500).json({ error: 'Encryption keys not found' });

    const votes = await db.all('SELECT encrypted_vote FROM votes WHERE election_id = ?', [req.params.id]);
    const candidates = await db.all('SELECT * FROM candidates WHERE election_id = ?', [req.params.id]);

    const tally = {};
    candidates.forEach(c => { tally[c.id] = 0; });

    const privateKey = forge.pki.privateKeyFromPem(serverKey.private_key);
    let validVotes = 0;
    let invalidVotes = 0;

    for (const vote of votes) {
      try {
        const encryptedBytes = forge.util.decode64(vote.encrypted_vote);
        const decrypted = privateKey.decrypt(encryptedBytes, 'RSA-OAEP');
        const voteData = JSON.parse(decrypted);
        if (tally.hasOwnProperty(voteData.candidate_id)) {
          tally[voteData.candidate_id]++;
          validVotes++;
        }
      } catch (e) {
        invalidVotes++;
      }
    }

    const results = candidates.map(c => ({
      ...c,
      votes: tally[c.id],
      percentage: validVotes > 0 ? ((tally[c.id] / validVotes) * 100).toFixed(1) : '0.0'
    })).sort((a, b) => b.votes - a.votes);

    res.json({
      election,
      results,
      totalVotes: validVotes,
      invalidVotes
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to tally results' });
  }
});

module.exports = router;
