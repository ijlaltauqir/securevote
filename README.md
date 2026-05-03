# 🔒 SecureVote — End-to-End Encrypted Voting System

A complete secure online voting system with:
- **RSA-2048 End-to-End Encryption** (votes encrypted on the client, server never sees plaintext)
- **JWT Authentication** with bcrypt password hashing
- **Full Audit Trail** for every action
- **Double-Vote Prevention** using anonymous voter hashes
- **Rate Limiting** to prevent brute force attacks
- **Admin Panel** for managing elections and viewing audit logs

---

## 🚀 BEGINNER'S STEP-BY-STEP DEPLOYMENT GUIDE

### STEP 1: Install Required Software on Your Computer

**A) Install Node.js** (the server language)
1. Go to https://nodejs.org
2. Download the "LTS" version
3. Install it (just click Next, Next, Finish)
4. To verify, open Terminal/Command Prompt and type: `node --version`
   - You should see something like: `v20.0.0`

**B) Install Git** (for uploading to GitHub)
1. Go to https://git-scm.com
2. Download and install it
3. To verify: `git --version`

---

### STEP 2: Create a GitHub Account (free)
1. Go to https://github.com
2. Click "Sign up" and create a free account
3. Verify your email

---

### STEP 3: Upload the Project to GitHub

Open Terminal (Mac/Linux) or Command Prompt (Windows):

```bash
# Go into the project folder
cd securevote

# Initialize git
git init

# Add all files
git add .

# Save snapshot
git commit -m "Initial commit: SecureVote system"

# Go to github.com → click "New repository" (green button)
# Name it: securevote
# Keep it Public
# DON'T check any of the initialization boxes
# Click "Create repository"

# Copy the URL it shows you, then run:
git remote add origin https://github.com/YOUR_USERNAME/securevote.git
git branch -M main
git push -u origin main
```

✅ Your code is now on GitHub!

---

### STEP 4: Deploy to Railway (Free Hosting — No Credit Card Needed)

Railway gives you a real live URL that anyone in the world can access.

1. Go to **https://railway.app**
2. Click "Start a New Project"
3. Click "Sign in with GitHub" → authorize it
4. Click "Deploy from GitHub repo"
5. Select your `securevote` repository
6. Railway will automatically detect it's a Node.js app
7. Click **Deploy** and wait ~2 minutes
8. Click "Settings" → "Domains" → "Generate Domain"
9. You'll get a URL like: `https://securevote-production.up.railway.app`

✅ Your voting system is now LIVE on the internet!

**Set Environment Variables in Railway** (important for security):
1. In Railway, click on your service → "Variables" tab
2. Add these:
   - `JWT_SECRET` = any long random string (e.g., `MySecretKey2025AbcXyz!@#`)
   - `VOTE_SALT` = another random string (e.g., `VoteSalt2025!Abc`)
   - `NODE_ENV` = `production`

---

### STEP 5: Test Your Deployment

1. Open your Railway URL in a browser
2. You should see the SecureVote login page
3. Test with admin credentials:
   - Email: `admin@securevote.com`
   - Password: `Admin@123`
4. Go to `/admin.html` to access the admin panel
5. **IMPORTANT**: Change the admin password after first login!

---

### STEP 6: Access from Other Computers/Phones

Once deployed on Railway, anyone with your URL can:
1. Register a new account
2. Login and vote in active elections
3. All votes are encrypted before leaving their device

Share your Railway URL with your classmates to test!

---

## 🔐 SECURITY FEATURES EXPLAINED

### End-to-End Encryption
- When a voter clicks "Cast Vote", the vote is encrypted using **RSA-2048** directly in the browser
- The encrypted data is what travels over the network
- Only the server's private key can decrypt it
- Even if someone intercepts network traffic, they see only encrypted gibberish

### Voter Authentication
- Passwords stored using **bcrypt** (industry standard, 12 rounds)
- Sessions protected with **JWT tokens** (expire after 8 hours)
- Rate limiting: max 10 login attempts per 15 minutes

### Double-Vote Prevention
- Each voter gets an anonymous hash: `SHA-256(voter_id + election_id + salt)`
- This hash is stored with the vote — not the voter's name or email
- So we can check "has this voter voted?" without knowing WHO voted for WHAT

### Audit Trail
- Every action is logged: registrations, logins, votes, failed attempts
- Admin can view the full audit trail in the Admin Panel
- IP addresses are recorded for suspicious activity detection

---

## 🏃 RUNNING LOCALLY (for testing)

```bash
# Install dependencies
npm install

# Start the server
npm start

# Open browser and go to:
# http://localhost:3000
```

---

## 📁 PROJECT STRUCTURE

```
securevote/
├── server.js              # Main server entry point
├── package.json           # Dependencies list
├── models/
│   └── database.js        # SQLite database with all tables
├── middleware/
│   └── auth.js            # JWT authentication middleware
├── routes/
│   ├── auth.js            # Register, Login endpoints
│   ├── votes.js           # Elections, Cast vote, Results
│   ├── admin.js           # Admin management endpoints
│   └── audit.js           # Audit trail endpoints
└── public/
    ├── index.html         # Voter frontend (login, vote, results)
    └── admin.html         # Admin panel frontend
```

---

## 🎓 ACADEMIC PROJECT NOTES

This project demonstrates:

| Security Concept | Implementation |
|---|---|
| Confidentiality | RSA-2048 + OAEP encryption of votes |
| Integrity | SHA-256 vote signatures |
| Authentication | JWT + bcrypt |
| Non-repudiation | Audit trail with timestamps + IP |
| Anonymity | Voter hash (voter identity separated from vote) |
| Availability | Rate limiting prevents DoS |

---

## ⚠️ IMPORTANT NOTES

- The SQLite database is stored in the filesystem. Railway may reset it on redeploy.
  For a real production system, use PostgreSQL (Railway offers this as an add-on).
- Change ALL default passwords before sharing the URL publicly.
- The JWT_SECRET environment variable MUST be set before deployment.
