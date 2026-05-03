const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const passport = require('passport');
const { v4: uuidv4 } = require('uuid');
const { db, safeUser } = require('../db');

const sign = u => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' });

// POST /auth/signup
router.post('/signup', async (req, res) => {
  const { name, email, password, dob, address, phone, role } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required' });
  if (db.findOne('users', { email })) return res.status(409).json({ error: 'Email already registered' });
  const hash = await bcrypt.hash(password, 10);
  const user = { id: uuidv4(), email, password: hash, name, dob: dob||'', address: address||'', phone: phone||'', role: role||'staff', pic: null, google_id: null };
  db.insert('users', user);
  res.json({ token: sign(user), user: safeUser(user) });
});

// POST /auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = db.findOne('users', { email });
  if (!user || !user.password) return res.status(401).json({ error: 'Invalid email or password' });
  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ error: 'Invalid email or password' });
  res.json({ token: sign(user), user: safeUser(user) });
});

// GET /auth/me
router.get('/me', require('../middleware/auth'), (req, res) => {
  res.json({ user: safeUser(req.user) });
});

// Google OAuth
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'], session: false }));

router.get('/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${process.env.CLIENT_URL}?error=google_failed` }),
  (req, res) => res.redirect(`${process.env.CLIENT_URL}?token=${sign(req.user)}`)
);

module.exports = router;
