const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'securevote.db');

let db;

function getDb() {
  if (!db) {
    db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) console.error('DB connection error:', err);
    });
    db.run('PRAGMA journal_mode=WAL');
    db.run('PRAGMA foreign_keys=ON');
  }
  return db;
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    getDb().run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    getDb().get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    getDb().all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function initialize() {
  // Users table
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'voter',
    voter_id TEXT UNIQUE,
    public_key TEXT,
    is_verified INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Elections table
  await run(`CREATE TABLE IF NOT EXISTS elections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT DEFAULT 'active',
    created_by INTEGER,
    starts_at DATETIME,
    ends_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(created_by) REFERENCES users(id)
  )`);

  // Candidates table
  await run(`CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    election_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    party TEXT,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(election_id) REFERENCES elections(id)
  )`);

  // Votes table - stores encrypted votes only
  await run(`CREATE TABLE IF NOT EXISTS votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    election_id INTEGER NOT NULL,
    voter_hash TEXT NOT NULL,
    encrypted_vote TEXT NOT NULL,
    vote_signature TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(election_id, voter_hash),
    FOREIGN KEY(election_id) REFERENCES elections(id)
  )`);

  // Audit trail table
  await run(`CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    user_id INTEGER,
    ip_address TEXT,
    details TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  // Server keypair table (for E2E encryption)
  await run(`CREATE TABLE IF NOT EXISTS server_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    election_id INTEGER NOT NULL,
    public_key TEXT NOT NULL,
    private_key TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(election_id) REFERENCES elections(id)
  )`);

  // Create default admin if not exists
  const admin = await get(`SELECT id FROM users WHERE email = 'admin@securevote.com'`);
  if (!admin) {
    const hashed = await bcrypt.hash('Admin@123', 12);
    const { v4: uuidv4 } = require('uuid');
    await run(
      `INSERT INTO users (name, email, password, role, voter_id) VALUES (?, ?, ?, ?, ?)`,
      ['Administrator', 'admin@securevote.com', hashed, 'admin', uuidv4()]
    );

    // Create a sample election
    const result = await run(
      `INSERT INTO elections (title, description, status, created_by) VALUES (?, ?, ?, ?)`,
      ['Student Council President 2025', 'Vote for your student council president', 'active', 1]
    );
    const electionId = result.lastID;

    // Add sample candidates
    await run(`INSERT INTO candidates (election_id, name, party, description) VALUES (?, ?, ?, ?)`,
      [electionId, 'Alice Johnson', 'Progressive Party', 'Focused on student welfare and campus sustainability']);
    await run(`INSERT INTO candidates (election_id, name, party, description) VALUES (?, ?, ?, ?)`,
      [electionId, 'Bob Martinez', 'Reform Alliance', 'Committed to academic excellence and career development']);
    await run(`INSERT INTO candidates (election_id, name, party, description) VALUES (?, ?, ?, ?)`,
      [electionId, 'Carol Chen', 'Unity Coalition', 'Building bridges between departments and communities']);

    // Generate RSA keypair for the election
    const forge = require('node-forge');
    const keypair = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
    const publicKeyPem = forge.pki.publicKeyToPem(keypair.publicKey);
    const privateKeyPem = forge.pki.privateKeyToPem(keypair.privateKey);
    await run(`INSERT INTO server_keys (election_id, public_key, private_key) VALUES (?, ?, ?)`,
      [electionId, publicKeyPem, privateKeyPem]);

    console.log('✅ Default admin and sample election created');
  }
}

module.exports = { run, get, all, initialize };
