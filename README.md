# 🧵 TailorWala — Full Stack Web App v2.0

**Find & Book Local Tailors with AI-Powered Suggestions**

---

## 📁 Project Structure

```
TailorWala_Complete/
├── index.html              ← Main app (all screens: home, search, profile, login, dashboard)
├── register.html           ← Customer & tailor registration
├── measurements.html       ← Standalone measurement page with AI body scan
├── tailor-dashboard.html   ← Full-featured standalone tailor dashboard
├── welcome.html            ← Splash/welcome screen
├── script.js               ← All frontend JS logic
├── style.css               ← All styles
├── server.js               ← Express + SQLite backend
├── package.json            ← Dependencies
├── .env.example            ← Environment variable template
├── tailor-bg.png           ← Background image
└── README.md               ← This file
```

---

## 🚀 Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Set up environment variables
```bash
cp .env.example .env
# Edit .env and add your GEMINI_API_KEY
```

### 3. Start the server
```bash
node server.js
# OR for auto-restart on file changes:
npm run dev
```

### 4. Open in browser
- **Main App:** http://localhost:3000
- **Tailor Dashboard:** http://localhost:3000/tailor-dashboard.html
- **Measurements:** http://localhost:3000/measurements.html

---

## 🔑 API Keys Setup

### Gemini AI (Required for AI Suggestions)
1. Go to https://makersuite.google.com/app/apikey
2. Create an API key
3. Add to `.env`: `GEMINI_API_KEY=your_key_here`

### Firebase (Optional — for analytics & real-time DB)
1. Go to https://console.firebase.google.com
2. Create a project → Add Web App
3. Enable **Realtime Database** (Start in test mode)
4. Enable **Google Analytics**
5. Copy your config into `index.html` (look for `YOUR_API_KEY`)

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🔐 Auth | Customer & tailor registration/login |
| 🗺 Map | Leaflet.js map with live location |
| 📏 Measurements | Save measurements, auto-fill on orders |
| 🤖 AI Suggestions | Gemini generates Indian outfit suggestions |
| 📦 Orders | Place, track, accept, reject, complete |
| 🧵 Designs | Tailors upload portfolio designs |
| 📊 Dashboard | Real-time stats, filters, measurement grids |
| 🔥 Firebase | Analytics + Realtime Database logging |
| 🌐 Bilingual | English / Hindi language toggle |
| 📱 Responsive | Works on mobile & desktop |

---

## 📡 API Reference

### Auth
| Method | Endpoint | Body |
|--------|----------|------|
| POST | `/api/register` | name, username, phone, password, role, [shopName, specialty, lat, lng, area, city, state] |
| POST | `/api/login` | phone, password |

### Measurements
| Method | Endpoint | Body |
|--------|----------|------|
| POST | `/api/measurements` | customerId, chest, waist, shoulder, hip, length, gender |
| GET | `/api/measurements/:customerId` | — |

### AI
| Method | Endpoint | Body |
|--------|----------|------|
| POST | `/api/ai-suggestion` | chest, waist, shoulder, hip, length, garmentType, gender |

### Tailors
| Method | Endpoint | Body |
|--------|----------|------|
| GET | `/api/tailors` | — |
| PATCH | `/api/tailors/:id/status` | isActive |

### Orders
| Method | Endpoint | Body |
|--------|----------|------|
| POST | `/api/orders` | customerId, tailorId, garmentType, measurements |
| GET | `/api/orders/tailor/:tailorId` | — |
| GET | `/api/orders/customer/:customerId` | — |
| PATCH | `/api/orders/:id/status` | status (pending/accepted/rejected/completed) |
| PATCH | `/api/orders/:id/timeframe` | estimatedTime |

### Designs
| Method | Endpoint | Body |
|--------|----------|------|
| POST | `/api/designs` | tailorId, title, price, imageData (base64) |
| GET | `/api/designs/:tailorId` | — |

---

## 🗄 Database Schema

The SQLite database (`tailorwala.db`) is auto-created on first run:

- **users** — all accounts (customers & tailors)
- **tailors** — tailor shop details, location, specialty
- **orders** — order details, measurements, status
- **measurements** — customer body measurements (one per customer)
- **designs** — tailor portfolio images
- **analytics** — event logs

---

## 🧪 Test Accounts

Register two accounts to test:
1. **Customer** — use any phone number + password
2. **Tailor** — select "I am a Tailor", fill shop details

Then log in as customer → visit tailor profile → add measurements → place order.
Then log in as tailor → see order with measurements → accept/reject.

