const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const auth = require('../middleware/auth');
const { db } = require('../db');

const enrichSwap = swap => {
  const fromShift = db.findOne('shifts', { id: swap.from_shift_id });
  const toShift   = db.findOne('shifts', { id: swap.to_shift_id });
  return {
    id: swap.id,
    fromUserId: swap.from_user_id,
    fromShiftId: swap.from_shift_id,
    toUserId: swap.to_user_id,
    toShiftId: swap.to_shift_id,
    status: swap.status,
    createdAt: swap.created_at,
    fromShift: fromShift ? { id: fromShift.id, day: fromShift.day, start: fromShift.start_time, end: fromShift.end_time, hours: fromShift.hours, userName: fromShift.user_name } : null,
    toShift:   toShift   ? { id: toShift.id,   day: toShift.day,   start: toShift.start_time,   end: toShift.end_time,   hours: toShift.hours,   userName: toShift.user_name   } : null,
  };
};

// GET /swaps
router.get('/', auth, (req, res) => {
  const all = db.findAll('swaps');
  const rows = req.user.role === 'management' ? all : all.filter(s => s.from_user_id === req.user.id || s.to_user_id === req.user.id);
  res.json(rows.map(enrichSwap));
});

// POST /swaps
router.post('/', auth, (req, res) => {
  const { fromShiftId, toShiftId } = req.body;
  const toShift = db.findOne('shifts', { id: toShiftId });
  if (!toShift) return res.status(404).json({ error: 'Target shift not found' });
  const swap = { id: uuidv4(), from_user_id: req.user.id, from_shift_id: fromShiftId, to_user_id: toShift.user_id, to_shift_id: toShiftId, status: 'pending' };
  db.insert('swaps', swap);
  const enriched = enrichSwap(swap);
  const io = req.app.get('io');
  io.to(`user:${toShift.user_id}`).emit('swap:incoming', enriched);
  io.emit('swaps:updated');
  res.json(enriched);
});

// PATCH /swaps/:id
router.patch('/:id', auth, (req, res) => {
  const { status } = req.body;
  if (!['accepted','rejected'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const swap = db.findOne('swaps', { id: req.params.id });
  if (!swap) return res.status(404).json({ error: 'Not found' });
  if (swap.to_user_id !== req.user.id && req.user.role !== 'management') return res.status(403).json({ error: 'Forbidden' });

  db.update('swaps', { id: swap.id }, { status });

  if (status === 'accepted') {
    const from = db.findOne('shifts', { id: swap.from_shift_id });
    const to   = db.findOne('shifts', { id: swap.to_shift_id });
    if (from && to) {
      db.update('shifts', { id: from.id }, { user_id: to.user_id, user_name: to.user_name });
      db.update('shifts', { id: to.id   }, { user_id: from.user_id, user_name: from.user_name });
    }
  }

  const updated = enrichSwap(db.findOne('swaps', { id: swap.id }));
  const io = req.app.get('io');
  io.to(`user:${swap.from_user_id}`).emit('swap:resolved', updated);
  io.emit('shifts:generated');
  io.emit('swaps:updated');
  res.json(updated);
});

module.exports = router;
