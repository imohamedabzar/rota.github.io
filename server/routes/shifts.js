const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const auth = require('../middleware/auth');
const { db } = require('../db');

const DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const toMins = t => { const [h,m] = t.split(':').map(Number); return h*60+m; };
const toTime = m => `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;

function generateForUser(user, avail, hours) {
  const shifts = [];
  let rem = +hours;
  for (const day of DAYS) {
    if (rem <= 0.01) break;
    const slot = avail[day];
    if (!slot || !slot.on) continue;
    const availH = (toMins(slot.to) - toMins(slot.from)) / 60;
    const workH = Math.min(availH, rem, 8);
    if (workH <= 0) continue;
    shifts.push({ id: uuidv4(), user_id: user.id, user_name: user.name, day, start_time: slot.from, end_time: toTime(toMins(slot.from) + workH * 60), hours: Math.round(workH * 10) / 10 });
    rem -= workH;
  }
  return shifts;
}

// GET /shifts
router.get('/', auth, (req, res) => {
  const all = db.findAll('shifts');
  res.json(req.user.role === 'management' ? all : all.filter(s => s.user_id === req.user.id));
});

// POST /shifts/generate  (management)
router.post('/generate', auth, (req, res) => {
  if (req.user.role !== 'management') return res.status(403).json({ error: 'Forbidden' });
  const { allocations } = req.body;
  if (!allocations) return res.status(400).json({ error: 'allocations required' });

  db.removeAll('shifts');
  db.removeAll('swaps');

  const allShifts = [];
  for (const [userId, hours] of Object.entries(allocations)) {
    if (!hours || +hours <= 0) continue;
    const user = db.findOne('users', { id: userId });
    const avRow = db.findOne('availability', { user_id: userId });
    if (!user || !avRow) continue;
    const shifts = generateForUser(user, avRow.data, hours);
    shifts.forEach(s => db.insert('shifts', s));
    allShifts.push(...shifts);
  }

  req.app.get('io').emit('shifts:generated', allShifts);
  res.json(allShifts);
});

module.exports = router;
