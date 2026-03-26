// ═══════════════════════════════════════════════════════════════════════
//  TailorWala — Server v3.2  (Fixed startup)
//  • HTTP server starts IMMEDIATELY (no waiting for Firebase)
//  • Firebase Emulator connects in background
//  • All data saved to SQLite always; Firebase is bonus sync
// ═══════════════════════════════════════════════════════════════════════

require('dotenv').config();

const express   = require('express');
const Database  = require('better-sqlite3');
const cors      = require('cors');
const path      = require('path');
const http      = require('http');
const { spawn } = require('child_process');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──────────────────────────────────────────────────────────
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.static(__dirname));

// ── SQLite (always-on) ──────────────────────────────────────────────────
const db = new Database(path.join(__dirname, 'tailorwala.db'));
db.pragma('journal_mode = WAL');
console.log('✅  SQLite connected → tailorwala.db');

// ── Schema ──────────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL, username TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL, email TEXT, password TEXT NOT NULL,
    role TEXT NOT NULL, fb_key TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS tailors (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER,
    shop_name TEXT NOT NULL, specialty TEXT,
    lat REAL, lng REAL, area TEXT, city TEXT, state TEXT,
    is_active INTEGER DEFAULT 1, fb_key TEXT
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER, tailor_id INTEGER,
    garment_type TEXT NOT NULL, measurements TEXT,
    status TEXT DEFAULT 'pending', estimated_time TEXT,
    notes TEXT, fb_key TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS measurements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER UNIQUE,
    chest REAL, waist REAL, shoulder REAL,
    hip REAL, length REAL, sleeve REAL, inseam REAL, neck REAL,
    gender TEXT DEFAULT 'male', notes TEXT, fb_key TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS designs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, tailor_id INTEGER,
    title TEXT NOT NULL, price TEXT NOT NULL,
    image_data TEXT NOT NULL, fb_key TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event TEXT, data TEXT,
    logged_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);
[
  "ALTER TABLE tailors      ADD COLUMN is_active INTEGER DEFAULT 1",
  "ALTER TABLE tailors      ADD COLUMN fb_key TEXT",
  "ALTER TABLE orders       ADD COLUMN measurements TEXT",
  "ALTER TABLE orders       ADD COLUMN notes TEXT",
  "ALTER TABLE orders       ADD COLUMN fb_key TEXT",
  "ALTER TABLE users        ADD COLUMN fb_key TEXT",
  "ALTER TABLE measurements ADD COLUMN fb_key TEXT",
  "ALTER TABLE designs      ADD COLUMN fb_key TEXT",
].forEach(sql => { try { db.exec(sql); } catch (_) {} });

// ── Firebase (background, non-blocking) ─────────────────────────────────
let FB           = null;
let fbMode       = 'connecting'; // 'emulator' | 'production' | 'none'
let emulatorProc = null;

// Safe Firebase helpers — work even when FB is still null
const fbPush = async (p, d) => {
  if (!FB) return null;
  try { const r = await FB.ref(p).push({...d, _ts: Date.now()}); return r.key; }
  catch(_) { return null; }
};
const fbSet = async (p, d) => {
  if (!FB) return;
  try { await FB.ref(p).set({...d, _ts: Date.now()}); } catch(_) {}
};
const fbUpdate = async (p, d) => {
  if (!FB) return;
  try { await FB.ref(p).update({...d, _ts: Date.now()}); } catch(_) {}
};

function connectAdminToEmulator() {
  try {
    process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
    const admin = require('firebase-admin');
    if (!admin.apps.length) {
      admin.initializeApp({
        projectId:   'tailorwala-local',
        databaseURL: 'http://127.0.0.1:9000/?ns=tailorwala-local'
      });
    }
    FB     = admin.database();
    fbMode = 'emulator';
    console.log('🔥  Firebase Emulator connected!');
    console.log('    📊 View data live → http://localhost:4000');
  } catch (e) {
    fbMode = 'none';
    console.log('⚠️   Firebase Admin error: ' + e.message);
  }
}

function connectAdminToProduction() {
  try {
    const admin = require('firebase-admin');
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId:   process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey:  process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
        }),
        databaseURL: process.env.FIREBASE_DATABASE_URL
      });
    }
    FB     = admin.database();
    fbMode = 'production';
    console.log('🔥  Firebase Production connected → ' + process.env.FIREBASE_DATABASE_URL);
  } catch (e) {
    fbMode = 'none';
    console.log('⚠️   Firebase Production error: ' + e.message);
  }
}

function isPortOpen(port) {
  return new Promise(resolve => {
    const req = http.get(`http://127.0.0.1:${port}/.json?ns=tailorwala-local`, res => resolve(true));
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => { req.destroy(); resolve(false); });
  });
}

// This runs AFTER the HTTP server is already listening
async function initFirebaseBackground() {
  const hasProductionCreds =
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY &&
    process.env.FIREBASE_DATABASE_URL;

  if (hasProductionCreds) {
    connectAdminToProduction();
    return;
  }

  // Check if emulator already running
  const alreadyUp = await isPortOpen(9000);
  if (alreadyUp) {
    console.log('🔧  Firebase Emulator already running on :9000');
    connectAdminToEmulator();
    return;
  }

  // Auto-start emulator
  console.log('🔧  Starting Firebase Emulator in background...');
  const cmd  = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const args = ['firebase', 'emulators:start', '--only', 'database', '--project', 'tailorwala-local'];

  try {
    emulatorProc = spawn(cmd, args, {
      cwd:   __dirname,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    // Wait for emulator ready signal in output
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };

      const onData = (data) => {
        const line = data.toString();
        if (line.includes('All emulators ready') || line.includes('localhost:9000')) finish();
      };

      emulatorProc.stdout.on('data', onData);
      emulatorProc.stderr.on('data', onData);
      emulatorProc.on('error', finish);
      emulatorProc.on('close', finish);
      setTimeout(finish, 25000); // max 25s wait
    });

    // Verify it actually started
    const started = await isPortOpen(9000);
    if (started) {
      connectAdminToEmulator();
    } else {
      fbMode = 'none';
      console.log('ℹ️   Firebase Emulator did not start — SQLite-only mode.');
      console.log('    Tip: npm install  to install firebase-tools locally.');
    }
  } catch (e) {
    fbMode = 'none';
    console.log('ℹ️   Could not start Firebase Emulator: ' + e.message);
  }
}

// Cleanup on exit
process.on('SIGINT',  () => { if (emulatorProc) emulatorProc.kill('SIGTERM'); process.exit(0); });
process.on('SIGTERM', () => { if (emulatorProc) emulatorProc.kill('SIGTERM'); process.exit(0); });

// ── Helpers ─────────────────────────────────────────────────────────────
const predictSize = chest => {
  const c = parseFloat(chest);
  if (!c)    return 'M';
  if (c<=34) return 'S';
  if (c<=38) return 'M';
  if (c<=42) return 'L';
  if (c<=46) return 'XL';
  return 'XXL';
};
const specialtyMeta = s => ({
  'Bridal Wear':    { emoji:'👗', tags:['Bridal','Lehenga','Premium'] },
  'Menswear':       { emoji:'👔', tags:['Suits','Shirts','Formal'] },
  'Kids Wear':      { emoji:'🧸', tags:['Kids','Custom'] },
  'Casual / Daily': { emoji:'👕', tags:['Casual','Alteration'] },
  'Ladies Wear':    { emoji:'🥻', tags:['Saree Blouse','Kurti','Salwar'] },
}[s] || { emoji:'🧵', tags: s ? ['Stitching', s] : ['Stitching'] });

const fail = (res, code, msg) => res.status(code).json({ error: msg });

// ═══════════════════════════════════════════════════════════════════════
//  ROUTES
// ═══════════════════════════════════════════════════════════════════════

app.get('/api/ping', (_req, res) => res.json({
  status: 'ok', server: 'TailorWala v3.2', sqlite: 'connected', firebase: fbMode
}));

// ── Register ────────────────────────────────────────────────────────────
app.post('/api/register', async (req, res) => {
  const { role, name, username, phone, email, password,
          shopName, specialty, lat, lng, area, city, state } = req.body;
  if (!name || !username || !phone || !password || !role)
    return fail(res, 400, 'Missing required fields');
  try {
    const { lastInsertRowid: userId } = db
      .prepare('INSERT INTO users (name,username,phone,email,password,role) VALUES (?,?,?,?,?,?)')
      .run(name, username, phone, email||null, password, role);
    const fbKey = await fbPush('users', { id:userId, name, username, phone, role });
    if (fbKey) db.prepare('UPDATE users SET fb_key=? WHERE id=?').run(fbKey, userId);
    if (role === 'tailor') {
      if (!shopName) return fail(res, 400, 'shopName required for tailors');
      const { lastInsertRowid: tailorId } = db
        .prepare('INSERT INTO tailors (user_id,shop_name,specialty,lat,lng,area,city,state) VALUES (?,?,?,?,?,?,?,?)')
        .run(userId, shopName, specialty||null, lat||null, lng||null, area||null, city||null, state||null);
      const tKey = await fbPush('tailors', { id:tailorId, userId, shopName, specialty, area, city, isActive:true });
      if (tKey) db.prepare('UPDATE tailors SET fb_key=? WHERE id=?').run(tKey, tailorId);
      return res.status(201).json({ message:'Tailor registered successfully', userId, tailorId });
    }
    res.status(201).json({ message:'Customer registered successfully', userId });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return fail(res, 400, 'Username already exists');
    fail(res, 500, e.message);
  }
});

// ── Login ───────────────────────────────────────────────────────────────
app.post('/api/login', async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) return fail(res, 400, 'Phone and password required');
  const user = db.prepare('SELECT * FROM users WHERE phone=? AND password=?').get(phone, password);
  if (!user) return fail(res, 401, 'Invalid phone number or password');
  let tailorId = null, isActive = 1;
  if (user.role === 'tailor') {
    const t = db.prepare('SELECT id,is_active FROM tailors WHERE user_id=?').get(user.id);
    if (t) { tailorId = t.id; isActive = t.is_active; }
  }
  let measurements = null;
  if (user.role === 'customer') {
    const m = db.prepare('SELECT * FROM measurements WHERE customer_id=?').get(user.id);
    if (m) measurements = { ...m, size: predictSize(m.chest) };
  }
  await fbPush('activity/logins', { userId:user.id, name:user.name, role:user.role });
  db.prepare("INSERT INTO analytics(event,data) VALUES('login',?)").run(JSON.stringify({ userId:user.id }));
  res.json({
    message: 'Login successful',
    user: { id:user.id, name:user.name, role:user.role, tailorId, isActive:!!isActive },
    measurements
  });
});

// ── Measurements ────────────────────────────────────────────────────────
app.post('/api/measurements', async (req, res) => {
  const { customerId, chest, waist, shoulder, hip, length,
          sleeve, inseam, neck, gender, notes } = req.body;
  if (!customerId) return fail(res, 400, 'customerId required');
  db.prepare(`
    INSERT INTO measurements
      (customer_id,chest,waist,shoulder,hip,length,sleeve,inseam,neck,gender,notes,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(customer_id) DO UPDATE SET
      chest=excluded.chest, waist=excluded.waist, shoulder=excluded.shoulder,
      hip=excluded.hip, length=excluded.length, sleeve=excluded.sleeve,
      inseam=excluded.inseam, neck=excluded.neck, gender=excluded.gender,
      notes=excluded.notes, updated_at=CURRENT_TIMESTAMP
  `).run(customerId, chest||null, waist||null, shoulder||null, hip||null,
         length||null, sleeve||null, inseam||null, neck||null, gender||'male', notes||null);
  await fbSet(`measurements/${customerId}`, {
    customerId, chest, waist, shoulder, hip, length, gender:gender||'male', size:predictSize(chest)
  });
  res.json({ message:'Measurements saved', size:predictSize(chest) });
});

app.get('/api/measurements/:customerId', (req, res) => {
  const m = db.prepare('SELECT * FROM measurements WHERE customer_id=?').get(req.params.customerId);
  if (!m) return fail(res, 404, 'No measurements found');
  res.json({ ...m, size:predictSize(m.chest) });
});

// ── AI Suggestion ───────────────────────────────────────────────────────
app.post('/api/ai-suggestion', async (req, res) => {
  const { chest, waist, shoulder, hip, length,
          garmentType='Kurta', gender='male', occasion='casual' } = req.body;
  const KEY = process.env.GEMINI_API_KEY;
  if (!KEY || KEY === 'your_gemini_key_here')
    return fail(res, 400, 'Add GEMINI_API_KEY to .env — free key at makersuite.google.com');
  const size = predictSize(chest);
  const prompt = `You are an expert Indian fashion stylist. Customer measurements:
Chest:${chest||'?'}" Waist:${waist||'?'}" Shoulder:${shoulder||'?'}" Hip:${hip||'?'}" Length:${length||'?'}"
Size:${size} | Gender:${gender} | Garment:${garmentType} | Occasion:${occasion}
Give 3 specific Indian outfit suggestions. Each: style name, fabric, one stitching tip. Under 200 words.`;
  try {
    const fetch = require('node-fetch');
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${KEY}`,
      { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ contents:[{ parts:[{ text:prompt }] }] }) }
    );
    const data = await r.json();
    const suggestion = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!suggestion) throw new Error('Empty response from Gemini');
    await fbPush('activity/ai_suggestions', { garmentType, gender, size });
    res.json({ suggestion, size });
  } catch (e) { fail(res, 500, 'AI failed: ' + e.message); }
});

// ── Tailors ─────────────────────────────────────────────────────────────
app.get('/api/tailors', (_req, res) => {
  const rows = db.prepare(`
    SELECT t.id, t.shop_name as name, t.specialty,
           t.lat, t.lng, t.area, t.city, t.state, t.is_active, u.phone
    FROM tailors t JOIN users u ON t.user_id=u.id WHERE u.role='tailor'
  `).all();
  res.json(rows.map(r => {
    const { emoji, tags } = specialtyMeta(r.specialty);
    return { id:r.id, name:r.name, phone:r.phone,
             area:r.area||'Unknown', city:r.city||'Unknown',
             rating:(4.5+Math.random()*0.5).toFixed(1),
             tags, emoji, lat:r.lat, lng:r.lng, isActive:!!r.is_active };
  }));
});

app.patch('/api/tailors/:id/status', async (req, res) => {
  const { isActive } = req.body;
  db.prepare('UPDATE tailors SET is_active=? WHERE id=?').run(isActive?1:0, req.params.id);
  const t = db.prepare('SELECT fb_key FROM tailors WHERE id=?').get(req.params.id);
  if (t?.fb_key) await fbUpdate(`tailors/${t.fb_key}`, { isActive });
  res.json({ message:'Status updated' });
});

// ── Orders ──────────────────────────────────────────────────────────────
app.post('/api/orders', async (req, res) => {
  const { customerId, tailorId, garmentType, measurements, notes } = req.body;
  if (!customerId || !tailorId || !garmentType)
    return fail(res, 400, 'customerId, tailorId and garmentType are required');
  const mJson = measurements ? JSON.stringify(measurements) : null;
  const { lastInsertRowid: orderId } = db
    .prepare('INSERT INTO orders (customer_id,tailor_id,garment_type,measurements,notes) VALUES (?,?,?,?,?)')
    .run(customerId, tailorId, garmentType, mJson, notes||null);
  const customer = db.prepare('SELECT name,phone FROM users WHERE id=?').get(customerId);
  const tailor   = db.prepare('SELECT shop_name FROM tailors WHERE id=?').get(tailorId);
  const fbKey = await fbPush('orders', {
    orderId, customerId, tailorId,
    customerName:customer?.name||'', customerPhone:customer?.phone||'',
    tailorName:tailor?.shop_name||'', garmentType,
    measurements:measurements||{}, status:'pending'
  });
  if (fbKey) db.prepare('UPDATE orders SET fb_key=? WHERE id=?').run(fbKey, orderId);
  if (measurements && (measurements.chest || measurements.waist)) {
    try {
      db.prepare(`
        INSERT INTO measurements (customer_id,chest,waist,shoulder,hip,length,updated_at)
        VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(customer_id) DO UPDATE SET
          chest=excluded.chest, waist=excluded.waist, shoulder=excluded.shoulder,
          hip=excluded.hip, length=excluded.length, updated_at=CURRENT_TIMESTAMP
      `).run(customerId, measurements.chest||null, measurements.waist||null,
             measurements.shoulder||null, measurements.hip||null, measurements.length||null);
      await fbSet(`measurements/${customerId}`, { customerId, ...measurements, size:predictSize(measurements.chest) });
    } catch (_) {}
  }
  await fbPush('activity/orders_placed', { orderId, customerId, tailorId, garmentType });
  db.prepare("INSERT INTO analytics(event,data) VALUES('order_placed',?)").run(JSON.stringify({ orderId, garmentType }));
  res.status(201).json({ message:'Order placed successfully', orderId });
});

app.get('/api/orders/tailor/:tailorId', (req, res) => {
  const rows = db.prepare(`
    SELECT o.*, u.name as customer_name, u.phone as customer_phone
    FROM orders o JOIN users u ON o.customer_id=u.id
    WHERE o.tailor_id=? ORDER BY o.created_at DESC
  `).all(req.params.tailorId);
  res.json(rows.map(o => ({ ...o, measurements:o.measurements?JSON.parse(o.measurements):{} })));
});

app.get('/api/orders/customer/:customerId', (req, res) => {
  const rows = db.prepare(`
    SELECT o.*, t.shop_name as tailor_name
    FROM orders o JOIN tailors t ON o.tailor_id=t.id
    WHERE o.customer_id=? ORDER BY o.created_at DESC
  `).all(req.params.customerId);
  res.json(rows.map(o => ({ ...o, measurements:o.measurements?JSON.parse(o.measurements):{} })));
});

app.patch('/api/orders/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!['pending','accepted','rejected','completed'].includes(status))
    return fail(res, 400, 'Invalid status');
  db.prepare('UPDATE orders SET status=? WHERE id=?').run(status, req.params.id);
  const o = db.prepare('SELECT fb_key FROM orders WHERE id=?').get(req.params.id);
  if (o?.fb_key) await fbUpdate(`orders/${o.fb_key}`, { status });
  await fbPush('activity/status_updates', { orderId:req.params.id, status });
  res.json({ message:`Order marked as ${status}`, status });
});

app.patch('/api/orders/:id/timeframe', async (req, res) => {
  const { estimatedTime } = req.body;
  if (!estimatedTime) return fail(res, 400, 'estimatedTime required');
  db.prepare("UPDATE orders SET estimated_time=?,status='accepted' WHERE id=?").run(estimatedTime, req.params.id);
  const o = db.prepare('SELECT fb_key FROM orders WHERE id=?').get(req.params.id);
  if (o?.fb_key) await fbUpdate(`orders/${o.fb_key}`, { estimatedTime, status:'accepted' });
  res.json({ message:'Order accepted with delivery estimate' });
});

// ── Designs ─────────────────────────────────────────────────────────────
app.post('/api/designs', async (req, res) => {
  const { tailorId, title, price, imageData } = req.body;
  if (!tailorId||!title||!price||!imageData) return fail(res, 400, 'All fields required');
  const { lastInsertRowid: designId } = db
    .prepare('INSERT INTO designs (tailor_id,title,price,image_data) VALUES (?,?,?,?)')
    .run(tailorId, title, price, imageData);
  const fbKey = await fbPush(`designs/${tailorId}`, { designId, tailorId, title, price });
  if (fbKey) db.prepare('UPDATE designs SET fb_key=? WHERE id=?').run(fbKey, designId);
  res.status(201).json({ message:'Design uploaded', designId });
});

app.get('/api/designs/:tailorId', (req, res) => {
  res.json(db.prepare(
    'SELECT id,title,price,image_data,created_at FROM designs WHERE tailor_id=? ORDER BY id DESC'
  ).all(req.params.tailorId));
});

// ── Analytics ───────────────────────────────────────────────────────────
app.post('/api/analytics', async (req, res) => {
  const { event, data } = req.body;
  db.prepare('INSERT INTO analytics(event,data) VALUES(?,?)').run(event||'misc', JSON.stringify(data||{}));
  await fbPush(`activity/${event||'misc'}`, data||{});
  res.json({ message:'logged' });
});

app.get('/api/analytics/summary', (_req, res) => res.json({
  total_orders:   db.prepare("SELECT COUNT(*) as c FROM orders").get().c,
  total_users:    db.prepare("SELECT COUNT(*) as c FROM users").get().c,
  total_tailors:  db.prepare("SELECT COUNT(*) as c FROM tailors").get().c,
  pending_orders: db.prepare("SELECT COUNT(*) as c FROM orders WHERE status='pending'").get().c,
  firebase: fbMode
}));

// ═══════════════════════════════════════════════════════════════════════
//  START — HTTP server starts immediately, Firebase in background
// ═══════════════════════════════════════════════════════════════════════
app.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║   ✅  TailorWala server is READY             ║');
  console.log('  ║                                              ║');
  console.log('  ║   👉  http://localhost:' + PORT + '                ║');
  console.log('  ║                                              ║');
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
  console.log('  🔧  Firebase connecting in background...');
  console.log('      (app works fully while Firebase starts)');
  console.log('');

  // Start Firebase AFTER server is listening — never blocks requests
  initFirebaseBackground();
});
