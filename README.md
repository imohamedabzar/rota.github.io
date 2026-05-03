# Rota — Shift Management System

Full-stack shift scheduling app with SQLite database on your laptop, real-time updates, and Google OAuth.

---

## ⚡ Quick Start

### Step 1 — Install Node.js
Download from https://nodejs.org — choose the **LTS** version.

### Step 2 — Start the app

**Mac / Linux:**
```bash
chmod +x start.sh
./start.sh
```

**Windows:**
Double-click `start.bat`

That's it. Open **http://localhost:5173** in your browser.

---

## 🔑 Setting Up Google Login (Optional)

Without this, email/password login works perfectly. To enable Google:

1. Go to https://console.cloud.google.com
2. Create a new project (name it anything)
3. Click **APIs & Services** → **Credentials**
4. Click **Create Credentials** → **OAuth 2.0 Client ID**
5. Application type: **Web application**
6. Add Authorized redirect URI: `http://localhost:3001/auth/google/callback`
7. Copy your **Client ID** and **Client Secret**
8. Open `server/.env` and fill in:
   ```
   GOOGLE_CLIENT_ID=your_client_id_here
   GOOGLE_CLIENT_SECRET=your_client_secret_here
   ```
9. Restart the server

---

## 🗄️ Your Data

All data is stored in a SQLite file on your laptop:
```
data/rota.db
```
This file is created automatically when you first run the server. Back it up anytime by copying it.

To view/edit the database directly, download **DB Browser for SQLite** from https://sqlitebrowser.org

---

## 🏗️ Architecture

```
rota-fullstack/
├── server/               ← Node.js + Express backend
│   ├── index.js          ← Main server (Express + Socket.io + Google OAuth)
│   ├── db.js             ← SQLite database setup
│   ├── middleware/
│   │   └── auth.js       ← JWT token verification
│   ├── routes/
│   │   ├── auth.js       ← Login, signup, Google OAuth
│   │   ├── users.js      ← Profile management
│   │   ├── availability.js
│   │   ├── shifts.js     ← Shift generation algorithm
│   │   └── swaps.js      ← Swap request management
│   ├── .env              ← Your secrets (never share this file)
│   └── package.json
│
├── client/               ← React + Vite frontend
│   ├── src/
│   │   ├── App.jsx       ← Full application UI
│   │   ├── api.js        ← API helper functions
│   │   └── main.jsx      ← React entry point
│   ├── index.html
│   └── package.json
│
├── data/
│   └── rota.db           ← Your SQLite database (auto-created)
│
├── start.sh              ← Mac/Linux launcher
├── start.bat             ← Windows launcher
└── README.md
```

---

## ⚙️ How It Works

| Feature | How |
|---------|-----|
| **Authentication** | JWT tokens stored in browser localStorage |
| **Google OAuth** | Passport.js → Google → redirects back with token |
| **Database** | SQLite file on your laptop (no server needed) |
| **Real-time** | Socket.io — shifts and swaps update instantly across all open tabs |
| **Profile photos** | Stored as base64 in the database |
| **Shift generation** | Algorithm distributes hours across available days, max 8hrs/day |

---

## 🌐 Making It Accessible on Your Network

To let people on your local network (same WiFi) access the app:

1. Find your laptop's IP: run `ipconfig` (Windows) or `ifconfig` (Mac/Linux)
2. Share `http://YOUR_IP:5173` with your team
3. In `server/.env`, change `CLIENT_URL=http://YOUR_IP:5173`
4. In `client/src/api.js`, change `const BASE = 'http://YOUR_IP:3001'`
5. Restart both servers

---

## 🚀 Deploy Online (Optional — Vercel + Railway)

If you want it accessible from anywhere on the internet:

**Backend → Railway (free)**
1. Push the repo to GitHub
2. Go to railway.app → New Project → Deploy from GitHub
3. Select the `server` folder
4. Add environment variables from your `.env`
5. Copy your Railway URL

**Frontend → Vercel (free)**
1. Go to vercel.com → New Project → select the `client` folder
2. Add env var: `VITE_API_URL=https://your-railway-url.railway.app`
3. Update `api.js` to use `import.meta.env.VITE_API_URL`

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/signup` | Register new user |
| POST | `/auth/login` | Login with email/password |
| GET | `/auth/me` | Get current user |
| GET | `/auth/google` | Start Google OAuth |
| GET | `/users` | All users (management) |
| PATCH | `/users/me` | Update profile |
| GET | `/availability/me` | My availability |
| POST | `/availability` | Save availability |
| GET | `/availability/all` | All staff availability (management) |
| GET | `/shifts` | My shifts / all shifts |
| POST | `/shifts/generate` | Generate shifts (management) |
| GET | `/swaps` | Swap requests |
| POST | `/swaps` | Create swap request |
| PATCH | `/swaps/:id` | Accept/reject swap |
