const router = require('express').Router();
const auth = require('../middleware/auth');
const { db, safeUser } = require('../db');

// GET /users  (management only)
router.get('/', auth, (req, res) => {
  if (req.user.role !== 'management') return res.status(403).json({ error: 'Forbidden' });
  const users = db.findAll('users').map(u => {
    const avRow = db.findOne('availability', { user_id: u.id });
    return { ...safeUser(u), availability: avRow ? avRow.data : null };
  });
  res.json(users);
});

// PATCH /users/me
router.patch('/me', auth, (req, res) => {
  const { name, dob, address, phone, pic } = req.body;
  const updates = {};
  if (name !== undefined) updates.name = name;
  if (dob !== undefined) updates.dob = dob;
  if (address !== undefined) updates.address = address;
  if (phone !== undefined) updates.phone = phone;
  if (pic !== undefined) updates.pic = pic;
  db.update('users', { id: req.user.id }, updates);
  const updated = db.findOne('users', { id: req.user.id });
  res.json({ user: safeUser(updated) });
});

module.exports = router;
