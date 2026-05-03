require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const jwt = require('jsonwebtoken');
const { db, safeUser } = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '15mb' }));
app.use(passport.initialize());
app.set('io', io);

// Google OAuth
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  const { v4: uuidv4 } = require('uuid');
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: `http://localhost:${process.env.PORT || 3001}/auth/google/callback`,
  }, (accessToken, refreshToken, profile, done) => {
    const email = profile.emails[0].value;
    let user = db.findOne('users', { google_id: profile.id }) || db.findOne('users', { email });
    if (!user) {
      user = { id: uuidv4(), email, google_id: profile.id, name: profile.displayName, dob:'', address:'', phone:'', role:'staff', pic:null, password:null };
      db.insert('users', user);
    } else if (!user.google_id) {
      db.update('users', { id: user.id }, { google_id: profile.id });
      user = db.findOne('users', { id: user.id });
    }
    done(null, user);
  }));
  console.log('✓ Google OAuth enabled');
} else {
  console.log('⚠  Google OAuth not configured (optional)');
}

// Routes
app.use('/auth',         require('./routes/auth'));
app.use('/users',        require('./routes/users'));
app.use('/availability', require('./routes/availability'));
app.use('/shifts',       require('./routes/shifts'));
app.use('/swaps',        require('./routes/swaps'));
app.get('/health', (_, res) => res.json({ status: 'ok' }));

// Socket.io auth
io.use((socket, next) => {
  try {
    const payload = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
    socket.userId = payload.id;
    socket.userRole = payload.role;
    next();
  } catch { next(new Error('Invalid token')); }
});

io.on('connection', socket => {
  socket.join(`user:${socket.userId}`);
  if (socket.userRole === 'management') socket.join('management');
  console.log(`⚡ Connected: ${socket.userId}`);
  socket.on('disconnect', () => console.log(`✗  Disconnected: ${socket.userId}`));
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`\n🚀 Rota server → http://localhost:${PORT}`);
  console.log(`📁 Data folder → ${require('path').join(__dirname, '../data')}\n`);
});
