const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const auth = require('../middleware/auth');
const { db } = require('../db');

// GET /availability/me
router.get('/me', auth, (req, res) => {
  const row = db.findOne('availability', { user_id: req.user.id });
  res.json({ availability: row ? row.data : null });
});

// GET /availability/all  (management)
router.get('/all', auth, (req, res) => {
  if (req.user.role !== 'management') return res.status(403).json({ error: 'Forbidden' });
  const rows = db.findAll('availability');
  const result = {};
  rows.forEach(r => { result[r.user_id] = r.data; });
  res.json(result);
});

// POST /availability
router.post('/', auth, (req, res) => {
  const { availability } = req.body;
  if (!availability) return res.status(400).json({ error: 'availability required' });
  const existing = db.findOne('availability', { user_id: req.user.id });
  if (existing) {
    db.update('availability', { user_id: req.user.id }, { data: availability });
  } else {
    db.insert('availability', { id: uuidv4(), user_id: req.user.id, data: availability });
  }
  req.app.get('io').emit('availability:updated', { userId: req.user.id });
  res.json({ ok: true });
});

module.exports = router;
