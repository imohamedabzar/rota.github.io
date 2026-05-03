const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const filePath = t => path.join(DATA_DIR, `${t}.json`);

const read = t => {
  try { return JSON.parse(fs.readFileSync(filePath(t), 'utf8') || '[]'); }
  catch { return []; }
};

const write = (t, data) => fs.writeFileSync(filePath(t), JSON.stringify(data, null, 2));

// Initialise empty files if they don't exist
['users','availability','shifts','swaps'].forEach(t => {
  if (!fs.existsSync(filePath(t))) write(t, []);
});

const match = (row, where) => Object.entries(where).every(([k, v]) => row[k] === v);

const db = {
  findAll: (table, where = {}) => read(table).filter(r => match(r, where)),

  findOne: (table, where = {}) => read(table).find(r => match(r, where)) || null,

  insert: (table, row) => {
    const rows = read(table);
    rows.push({ ...row, created_at: new Date().toISOString() });
    write(table, rows);
    return row;
  },

  update: (table, where, updates) => {
    const rows = read(table).map(r => match(r, where) ? { ...r, ...updates, updated_at: new Date().toISOString() } : r);
    write(table, rows);
  },

  remove: (table, where) => {
    write(table, read(table).filter(r => !match(r, where)));
  },

  removeAll: table => write(table, []),
};

const safeUser = u => {
  if (!u) return null;
  const { password, ...rest } = u;
  return rest;
};

module.exports = { db, safeUser };
