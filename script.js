// ════════════════════════════════════════════════════════════════════════════
//  TailorWala — Main Frontend Script v2.0
//  Handles: Auth · Tailors · Orders · Measurements · AI · Firebase
// ════════════════════════════════════════════════════════════════════════════

// Auto-detect API URL — works whether you open via file:// or http://
const API = "http://localhost:3000";

let currentLang     = 'en';
let searchMap       = null;
let userLat         = null;
let userLng         = null;
let tailors         = [];
let currentTailorId = null;

// ── i18n strings ─────────────────────────────────────────────────────────────
const i18n = {
  en: {
    noTailors: 'No tailors registered yet.',
    allShown: '📍 All tailors shown',
    tailorsFound: ' verified tailors found',
    locDetecting: '📍 Detecting your location...',
    locSet: '✅ Location: ',
    locAllow: '❌ Please allow location access!',
    youAreHere: 'You are here',
    bookNow: 'Book Now',
    noResult: 'No tailor found. Try a different search.',
  },
  hi: {
    noTailors: 'अभी कोई दर्जी रजिस्टर नहीं।',
    allShown: '📍 सभी दर्जी दिख रहे हैं',
    tailorsFound: ' verified दर्जी मिले',
    locDetecting: '📍 लोकेशन पता की जा रही है...',
    locSet: '✅ लोकेशन: ',
    locAllow: '❌ कृपया लोकेशन की अनुमति दें!',
    youAreHere: 'आप यहाँ हैं',
    bookNow: 'अभी बुक करें',
    noResult: 'कोई दर्जी नहीं मिला। कुछ और खोजें।',
  }
};

// ── App init ──────────────────────────────────────────────────────────────────
window.onload = async function () {
  setLang('en');
  await restoreSession();

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('view') === 'dashboard') {
    const u = getUser();
    if (u) setTimeout(() => show('dashboard'), 1500);
  }

  try {
    const res = await fetch(`${API}/api/tailors`);
    if (res.ok) tailors = await res.json();
  } catch (e) { console.warn('Could not load tailors:', e.message); }

  renderTailors(tailors);
  initSearchMap(27.1767, 78.0081);
};

// ── Session helpers ───────────────────────────────────────────────────────────
function getUser()         { return JSON.parse(localStorage.getItem('tw_user') || 'null'); }
function getMeasurements() { return JSON.parse(localStorage.getItem('tw_measurements') || '{}'); }

async function restoreSession() {
  const u = getUser();
  if (!u) return;

  // Show user bar
  const navBtn = document.getElementById('login-btn');
  if (navBtn) navBtn.style.display = 'none';
  const ubar = document.getElementById('user-bar');
  if (ubar) ubar.style.display = 'block';
  const unameEl = document.getElementById('user-name-show');
  if (unameEl) unameEl.textContent = u.name;

  if (u.role === 'tailor') {
    addNavBtn('nav-dash', 'My Dashboard', '#D85A30', () => show('dashboard'));
    const tog = document.getElementById('dash-active-toggle');
    if (tog) tog.checked = !!u.isActive;
  }

  if (u.role === 'customer') {
    addNavBtn('nav-orders', '📦 My Orders', '#1D9E75', () => { loadCustomerOrders(); show('my-orders'); });
    // Load saved measurements from server
    try {
      const res = await fetch(`${API}/api/measurements/${u.id}`);
      if (res.ok) {
        const m = await res.json();
        localStorage.setItem('tw_measurements', JSON.stringify(m));
        prefillMeasurementInputs(m);
      }
    } catch (_) {}
  }
}

function addNavBtn(id, label, bg, onClick) {
  const navLinks = document.querySelector('.nav-links');
  if (!navLinks || document.getElementById(id)) return;
  const btn = document.createElement('button');
  btn.className = 'btn-nav';
  btn.id = id;
  btn.style.background = bg;
  btn.style.marginLeft = '8px';
  btn.textContent = label;
  btn.onclick = onClick;
  navLinks.appendChild(btn);
}

function prefillMeasurementInputs(m) {
  ['chest','waist','shoulder','hip','length'].forEach(k => {
    const el = document.getElementById('m-' + k);
    if (el && m[k]) el.value = m[k];
  });
  const g = document.getElementById('m-gender');
  if (g && m.gender) g.value = m.gender;
}

// ── Logout ───────────────────────────────────────────────────────────────────
function logout() {
  localStorage.removeItem('tw_user');
  localStorage.removeItem('tw_measurements');
  ['login-btn'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = ''; });
  const ubar = document.getElementById('user-bar');
  if (ubar) ubar.style.display = 'none';
  ['nav-dash','nav-orders'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); });
  window.location.href = 'register.html?mode=login';
}

// ── Language ──────────────────────────────────────────────────────────────────
function setLang(lang) {
  currentLang = lang;
  ['en','hi'].forEach(l => {
    const btn = document.getElementById('btn-' + l);
    if (!btn) return;
    const active = l === lang;
    btn.style.background = active ? 'white' : 'rgba(255,255,255,0.2)';
    btn.style.color      = active ? '#0F6E56' : 'white';
    btn.style.border     = active ? 'none' : '1px solid rgba(255,255,255,0.5)';
  });
  document.querySelectorAll('[data-en]').forEach(el => {
    const val = el.getAttribute('data-' + lang);
    if (!val) return;
    if (el.tagName === 'INPUT') el.placeholder = val;
    else if (['BUTTON','OPTION'].includes(el.tagName)) el.textContent = val;
    else el.innerHTML = val;
  });
  renderTailors(tailors);
}

// ── Screen routing ────────────────────────────────────────────────────────────
function show(screenName) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const scr = document.getElementById('screen-' + screenName);
  if (scr) scr.classList.add('active');
  window.scrollTo(0, 0);

  if (screenName === 'search') {
    renderTailors(tailors);
    setTimeout(() => { if (searchMap) searchMap.invalidateSize(); }, 200);
  } else if (screenName === 'dashboard') {
    loadMyDesigns();
    loadOrders();
  } else if (screenName === 'my-orders') {
    loadCustomerOrders();
  }
}

// ── Map ───────────────────────────────────────────────────────────────────────
function initSearchMap(lat, lng) {
  const el = document.getElementById('real-search-map');
  if (!el) return;
  if (searchMap) { searchMap.remove(); searchMap = null; }
  searchMap = L.map('real-search-map').setView([lat, lng], 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(searchMap);
}

function useLocation() {
  const status = document.getElementById('loc-status');
  if (status) status.textContent = i18n[currentLang].locDetecting;
  navigator.geolocation?.getCurrentPosition(
    pos => {
      userLat = pos.coords.latitude.toFixed(4);
      userLng = pos.coords.longitude.toFixed(4);
      if (searchMap) {
        searchMap.setView([+userLat, +userLng], 14);
        const icon = L.divIcon({ html: '<div style="background:#D85A30;width:16px;height:16px;border-radius:50%;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>', className: '', iconAnchor: [8,8] });
        L.marker([+userLat, +userLng], { icon }).addTo(searchMap).bindPopup(`<b>${i18n[currentLang].youAreHere}</b>`).openPopup();
      }
      fetch(`https://nominatim.openstreetmap.org/reverse?lat=${userLat}&lon=${userLng}&format=json`)
        .then(r => r.json())
        .then(d => { const a = d.address; status.textContent = i18n[currentLang].locSet + (a.city || a.town || '') + ', ' + (a.state || ''); })
        .catch(() => { if(status) status.textContent = i18n[currentLang].locSet + userLat + ', ' + userLng; });
      renderTailors(tailors);
    },
    () => { if(status) status.textContent = i18n[currentLang].locAllow; }
  );
}

// ── Search ────────────────────────────────────────────────────────────────────
function doSearch() {
  const q = (document.getElementById('search-q')?.value || '').toLowerCase().trim();
  const filtered = !q ? tailors : tailors.filter(t =>
    t.name.toLowerCase().includes(q) ||
    t.area.toLowerCase().includes(q) ||
    t.tags.some(tag => tag.toLowerCase().includes(q))
  );
  renderTailors(filtered);
}

// ── Render tailors ────────────────────────────────────────────────────────────
function renderTailors(list) {
  const grid     = document.getElementById('tailor-results');
  const homeGrid = document.getElementById('home-tailors');
  const count    = document.getElementById('result-count');
  const lang     = i18n[currentLang];

  const emptyHTML = `<div style="text-align:center;padding:3rem;grid-column:1/-1;color:#888780"><div style="font-size:48px;margin-bottom:1rem">🧵</div><p>${lang.noTailors}</p></div>`;

  const cardHTML = t => `
    <div class="tailor-card">
      <div class="tailor-img">${t.emoji}</div>
      <div class="tailor-body">
        <div class="tailor-top">
          <div>
            <div style="display:flex;align-items:center;gap:8px;">
              <div class="tailor-name">${t.name}</div>
              <div class="status-dot ${t.isActive ? 'status-online' : 'status-offline'}"></div>
            </div>
            <div class="tailor-loc">📍 ${t.area}, ${t.city}</div>
          </div>
          <span class="rating">⭐ ${t.rating}</span>
        </div>
        <div class="tags">${t.tags.map(tag => `<span class="tag tag-teal">${tag}</span>`).join('')}</div>
        <button class="btn-view" onclick="openProfile(${t.id},'${t.name}','${t.area + ', ' + t.city}','${t.rating}','${t.phone}',${t.isActive})">${lang.bookNow}</button>
      </div>
    </div>`;

  if (grid) {
    if (count) count.textContent = list.length > 0 ? list.length + lang.tailorsFound : lang.allShown;
    grid.innerHTML = list.length === 0
      ? `<div style="text-align:center;padding:3rem;grid-column:1/-1;color:#888780"><p>${lang.noResult}</p></div>`
      : list.map(cardHTML).join('');
  }
  if (homeGrid) homeGrid.innerHTML = tailors.length === 0 ? emptyHTML : tailors.slice(0,3).map(cardHTML).join('');
}

// ── Tailor profile ────────────────────────────────────────────────────────────
function openProfile(id, name, addr, rating, phone, isActive) {
  currentTailorId = id;
  document.getElementById('profile-name').textContent  = name;
  document.getElementById('profile-addr').textContent  = addr;
  document.getElementById('profile-rating').textContent = rating;
  document.getElementById('order-num').textContent = Math.floor(1000 + Math.random() * 9000);

  const badge = document.getElementById('profile-status-badge');
  badge.textContent = isActive ? 'Available' : 'Busy';
  badge.style.background = isActive ? '#1D9E75' : '#888780';

  const callBtn = document.getElementById('profile-call-btn');
  if (callBtn) { callBtn.href = 'tel:' + phone; callBtn.querySelector('span').textContent = 'Call ' + phone; }

  // Show measurement section only for customers
  const u = getUser();
  const mSection = document.getElementById('profile-measurements-section');
  if (mSection) {
    mSection.style.display = (u && u.role === 'customer') ? 'block' : 'none';
    if (u && u.role === 'customer') {
      const saved = getMeasurements();
      prefillMeasurementInputs(saved);
    }
  }

  loadTailorDesigns(id);
  show('profile');
}

// Backward compat alias
function openProfileExplicit(id, name, addr, rating, phone, isActive) {
  openProfile(id, name, addr, rating, phone, isActive);
}

async function loadTailorDesigns(id) {
  const dList = document.getElementById('tailor-designs-list');
  if (!dList) return;
  dList.innerHTML = '<p style="font-size:13px;color:#888780;">Loading designs...</p>';
  try {
    const res = await fetch(`${API}/api/designs/${id}`);
    const designs = await res.json();
    dList.innerHTML = designs.length === 0
      ? '<p style="font-size:13px;color:#888780;">No designs uploaded yet.</p>'
      : designs.map(d => `
          <div style="min-width:120px;border:1px solid #eee;border-radius:8px;overflow:hidden;flex-shrink:0;">
            <img src="${d.image_data}" style="width:120px;height:100px;object-fit:cover;" loading="lazy">
            <div style="padding:8px;">
              <div style="font-weight:600;font-size:12px;">${d.title}</div>
              <div style="color:#D85A30;font-size:12px;font-weight:bold;">${d.price}</div>
            </div>
          </div>`).join('');
  } catch (_) { dList.innerHTML = '<p style="font-size:13px;color:red;">Failed to load designs</p>'; }
}

// ── Measurements ──────────────────────────────────────────────────────────────
function getMeasurementsFromForm() {
  return {
    chest:    document.getElementById('m-chest')?.value    || '',
    waist:    document.getElementById('m-waist')?.value    || '',
    shoulder: document.getElementById('m-shoulder')?.value || '',
    hip:      document.getElementById('m-hip')?.value      || '',
    length:   document.getElementById('m-length')?.value   || '',
  };
}

async function saveMeasurements() {
  const u = getUser();
  if (!u) { alert('Please login first.'); return; }

  const m   = getMeasurementsFromForm();
  const btn = document.getElementById('save-measurements-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }

  try {
    const res = await fetch(`${API}/api/measurements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerId: u.id, ...m, gender: document.getElementById('m-gender')?.value || 'male' })
    });
    const data = await res.json();
    if (res.ok) {
      localStorage.setItem('tw_measurements', JSON.stringify({ ...m, size: data.size }));
      const el = document.getElementById('m-size-result');
      if (el) el.innerHTML = `✅ Saved! Predicted size: <strong style="color:#0F6E56;font-size:18px;">${data.size}</strong>`;
      fbLog('measurements_saved', { userId: u.id });
    } else { alert('Error: ' + data.error); }
  } catch (err) { console.error(err); alert('Cannot reach server. Make sure node server.js is running.'); }
  finally { if (btn) { btn.disabled = false; btn.textContent = '💾 Save Measurements'; } }
}

async function getAISuggestion() {
  const m           = getMeasurementsFromForm();
  const garmentType = document.getElementById('order-garment')?.value || document.getElementById('ai-garment')?.value || 'Kurta';
  const gender      = document.getElementById('m-gender')?.value || 'male';
  const btn         = document.getElementById('ai-suggest-btn');
  const box         = document.getElementById('ai-suggestion-box');

  if (btn) { btn.disabled = true; btn.textContent = '🤖 Generating...'; }
  if (box) box.innerHTML = '<p style="color:#888;font-size:13px;">✨ Analysing your measurements...</p>';

  try {
    const res = await fetch(`${API}/api/ai-suggestion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...m, garmentType, gender })
    });
    const data = await res.json();
    if (res.ok) {
      const html = data.suggestion
        .replace(/\n/g, '<br>')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>');
      if (box) box.innerHTML = `
        <div style="background:#E1F5EE;border-left:4px solid #0F6E56;padding:12px 14px;border-radius:8px;font-size:13px;line-height:1.8;">${html}</div>
        <p style="font-size:11px;color:#888;margin-top:6px;">Predicted Size: <strong>${data.size}</strong></p>`;
      fbLog('ai_suggestion', { garmentType, size: data.size });
    } else {
      if (box) box.innerHTML = `<p style="color:red;font-size:13px;">❌ ${data.error}</p>`;
    }
  } catch (_) {
    if (box) box.innerHTML = '<p style="color:red;font-size:13px;">Could not connect to AI server.</p>';
  }
  finally { if (btn) { btn.disabled = false; btn.textContent = '✨ Get AI Suggestion'; } }
}

// ── Place order ───────────────────────────────────────────────────────────────
async function confirmOrder() {
  const u = getUser();
  if (!u) { alert('Please login to place an order.'); show('login'); return; }

  const garmentType = document.getElementById('order-garment').value;
  const m           = getMeasurementsFromForm();
  const btn         = document.getElementById('book-confirm-btn');
  btn.disabled = true; btn.textContent = 'Placing Order...';

  try {
    const res = await fetch(`${API}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerId: u.id, tailorId: currentTailorId, garmentType, measurements: m })
    });
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem('tw_measurements', JSON.stringify(m));
      document.getElementById('order-num').textContent = data.orderId;
      fbLog('order_placed', { tailorId: currentTailorId, garmentType, customerId: u.id });
      // Firebase: push order record
      await fbPush('orders', { customerId: u.id, tailorId: currentTailorId, garmentType, measurements: m, status: 'pending' });
      // Firebase: update measurements
      if (m.chest || m.waist) await fbSet(`measurements/${u.id}`, { customerId: u.id, ...m, size: predictSizeClient(m.chest) });
      show('success');
    } else { alert('Error placing order.'); }
  } catch (err) { console.error(err); alert('Cannot reach server. Make sure node server.js is running.'); }
  finally { btn.disabled = false; btn.textContent = '✅ Confirm Booking'; }
}

// ── Customer orders ───────────────────────────────────────────────────────────
async function loadCustomerOrders() {
  const u = getUser();
  if (!u) return;
  const list = document.getElementById('customer-orders-list');
  if (!list) return;
  list.innerHTML = '<p style="font-size:13px;color:#888780;padding:1rem;">Loading your orders...</p>';

  try {
    const res = await fetch(`${API}/api/orders/customer/${u.id}`);
    const orders = await res.json();
    if (orders.length === 0) {
      list.innerHTML = '<p style="font-size:13px;color:#888780;text-align:center;padding:3rem;">No orders yet. Book a tailor to get started! 🧵</p>';
      return;
    }
    const sc = { pending:'#F59E0B', accepted:'#1D9E75', rejected:'#E24B4A', completed:'#0F6E56' };
    list.innerHTML = orders.map(o => `
      <div style="background:white;border:1.5px solid #eee;border-radius:14px;padding:16px;margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div>
            <div style="font-weight:700;color:#0F6E56;font-size:15px;">👕 ${o.garment_type}</div>
            <div style="font-size:13px;color:#888780;margin-top:2px;">🏪 ${o.tailor_name}</div>
            <div style="font-size:11px;color:#B4B2A9;margin-top:2px;">${new Date(o.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</div>
          </div>
          <span style="font-size:11px;background:${sc[o.status]||'#888'};color:white;padding:4px 10px;border-radius:10px;font-weight:bold;">${o.status.toUpperCase()}</span>
        </div>
        ${o.estimated_time ? `<div style="margin-top:8px;font-size:13px;color:#0F6E56;">⏱ Estimated delivery: ${o.estimated_time}</div>` : ''}
        ${o.measurements && Object.values(o.measurements).some(v=>v) ? `
        <div style="margin-top:8px;font-size:12px;color:#888;background:#f9f9f9;padding:8px 10px;border-radius:8px;">
          📏 Chest: ${o.measurements.chest||'-'}" · Waist: ${o.measurements.waist||'-'}" · Shoulder: ${o.measurements.shoulder||'-'}"
        </div>` : ''}
      </div>`).join('');
  } catch (_) {
    list.innerHTML = '<p style="color:red;font-size:13px;padding:1rem;">Error loading orders. Is the server running?</p>';
  }
}

// ── Tailor dashboard ──────────────────────────────────────────────────────────
async function toggleAvailability(isActive) {
  const u = getUser();
  if (!u?.tailorId) return;
  try {
    await fetch(`${API}/api/tailors/${u.tailorId}/status`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive })
    });
    u.isActive = isActive;
    localStorage.setItem('tw_user', JSON.stringify(u));
  } catch (_) {}
}

function predictSizeClient(chest) {
  const c = parseFloat(chest);
  if (!c) return 'M'; if (c<=34) return 'S'; if (c<=38) return 'M'; if (c<=42) return 'L'; if (c<=46) return 'XL'; return 'XXL';
}

async function loadOrders() {
  const u = getUser();
  if (!u?.tailorId) return;
  const list = document.getElementById('dash-orders-list');
  if (!list) return;
  list.innerHTML = '<p style="font-size:13px;color:#888780;">Loading orders...</p>';

  try {
    const res = await fetch(`${API}/api/orders/tailor/${u.tailorId}`);
    const orders = await res.json();
    if (orders.length === 0) { list.innerHTML = '<p style="font-size:13px;color:#888780;text-align:center;padding:2rem;">No orders yet!</p>'; return; }
    const sc = { pending:'#F59E0B', accepted:'#1D9E75', rejected:'#E24B4A', completed:'#0F6E56' };
    list.innerHTML = orders.map(o => {
      const m = o.measurements || {};
      const hasMeasure = Object.values(m).some(v=>v);
      return `
        <div style="background:white;border:1.5px solid #eee;border-radius:12px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.04);">
          <div style="padding:14px 15px;display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #f2f2f0;">
            <div>
              <div style="font-weight:700;color:#0F6E56;font-size:15px;">👕 ${o.garment_type}</div>
              <div style="font-size:13px;color:#888780;margin-top:2px;">👤 <strong>${o.customer_name}</strong> &nbsp;📞 <a href="tel:${o.customer_phone}" style="color:#0F6E56;">${o.customer_phone}</a></div>
              <div style="font-size:11px;color:#B4B2A9;margin-top:2px;">${new Date(o.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'})} · #${o.id}</div>
            </div>
            <span style="font-size:10px;background:${sc[o.status]||'#888'};color:white;padding:3px 10px;border-radius:10px;font-weight:bold;">${o.status.toUpperCase()}</span>
          </div>
          ${hasMeasure ? `
          <div style="padding:10px 15px;background:#FAFAF9;border-bottom:1px solid #f2f2f0;">
            <div style="font-size:11px;font-weight:700;color:#888;text-transform:uppercase;margin-bottom:6px;">📏 Measurements</div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;font-size:12px;">
              ${m.chest    ? `<div style="background:#fff;border:1px solid #eee;border-radius:7px;padding:6px;text-align:center;"><div style="font-weight:700;color:#0F6E56;font-size:15px;">${m.chest}"</div><div style="color:#aaa;font-size:10px;">Chest</div></div>` : ''}
              ${m.waist    ? `<div style="background:#fff;border:1px solid #eee;border-radius:7px;padding:6px;text-align:center;"><div style="font-weight:700;color:#0F6E56;font-size:15px;">${m.waist}"</div><div style="color:#aaa;font-size:10px;">Waist</div></div>` : ''}
              ${m.shoulder ? `<div style="background:#fff;border:1px solid #eee;border-radius:7px;padding:6px;text-align:center;"><div style="font-weight:700;color:#0F6E56;font-size:15px;">${m.shoulder}"</div><div style="color:#aaa;font-size:10px;">Shoulder</div></div>` : ''}
              ${m.hip      ? `<div style="background:#fff;border:1px solid #eee;border-radius:7px;padding:6px;text-align:center;"><div style="font-weight:700;color:#0F6E56;font-size:15px;">${m.hip}"</div><div style="color:#aaa;font-size:10px;">Hip</div></div>` : ''}
              ${m.length   ? `<div style="background:#fff;border:1px solid #eee;border-radius:7px;padding:6px;text-align:center;"><div style="font-weight:700;color:#0F6E56;font-size:15px;">${m.length}"</div><div style="color:#aaa;font-size:10px;">Length</div></div>` : ''}
              ${m.chest    ? `<div style="background:#0F6E56;border-radius:7px;padding:6px;text-align:center;"><div style="font-weight:700;color:white;font-size:15px;">${predictSizeClient(m.chest)}</div><div style="color:rgba(255,255,255,0.7);font-size:10px;">Size</div></div>` : ''}
            </div>
          </div>` : '<div style="padding:8px 15px;font-size:12px;color:#aaa;background:#FAFAF9;border-bottom:1px solid #f2f2f0;">No measurements provided</div>'}
          <div style="padding:10px 15px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            ${o.status === 'pending' ? `
              <input type="text" id="time-${o.id}" value="${o.estimated_time||''}" placeholder="Delivery time (e.g. 3 days)" style="flex:1;min-width:120px;border:1px solid #ddd;border-radius:7px;padding:7px 10px;font-size:13px;font-family:'DM Sans',sans-serif;">
              <button onclick="acceptOrder(${o.id})" style="background:#0F6E56;color:white;border:none;padding:7px 14px;border-radius:7px;font-size:13px;cursor:pointer;font-weight:600;">✅ Accept</button>
              <button onclick="updateStatus(${o.id},'rejected')" style="background:#E24B4A;color:white;border:none;padding:7px 14px;border-radius:7px;font-size:13px;cursor:pointer;font-weight:600;">❌ Reject</button>
            ` : o.status === 'accepted' ? `
              <span style="font-size:12px;color:#888;flex:1;">ETA: ${o.estimated_time||'Not set'}</span>
              <button onclick="updateStatus(${o.id},'completed')" style="background:#1D9E75;color:white;border:none;padding:7px 14px;border-radius:7px;font-size:13px;cursor:pointer;font-weight:600;">🎉 Mark Complete</button>
            ` : `<span style="font-size:12px;color:#888;">Order ${o.status}${o.estimated_time?' · ETA: '+o.estimated_time:''}</span>`}
          </div>
        </div>`;
    }).join('');
  } catch (_) { list.innerHTML = '<p style="font-size:13px;color:red;">Error loading orders.</p>'; }
}

async function acceptOrder(orderId) {
  const timeframe = document.getElementById(`time-${orderId}`)?.value?.trim();
  if (!timeframe) { alert('Please enter delivery estimate first.'); return; }
  try {
    const res = await fetch(`${API}/api/orders/${orderId}/timeframe`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estimatedTime: timeframe })
    });
    if (res.ok) loadOrders(); else alert('Error accepting order.');
  } catch (_) { alert('Server error.'); }
}

async function updateStatus(orderId, status) {
  try {
    const res = await fetch(`${API}/api/orders/${orderId}/status`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
    });
    if (res.ok) loadOrders();
  } catch (_) { alert('Error updating status.'); }
}

// Keep backward compat
async function updateTimeframe(orderId) { await acceptOrder(orderId); }

// ── Designs ───────────────────────────────────────────────────────────────────
async function uploadDesign() {
  const title = document.getElementById('design-title')?.value?.trim();
  const price = document.getElementById('design-price')?.value?.trim();
  const file  = document.getElementById('design-image')?.files[0];
  if (!title || !price || !file) { alert('Please fill all fields and select an image.'); return; }
  const u = getUser();
  if (!u || u.role !== 'tailor') return;

  const reader = new FileReader();
  reader.onload = async e => {
    try {
      const res = await fetch(`${API}/api/designs`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tailorId: u.tailorId, title, price, imageData: e.target.result })
      });
      if (res.ok) {
        alert('Design uploaded!');
        document.getElementById('design-title').value = '';
        document.getElementById('design-price').value = '';
        document.getElementById('design-image').value = '';
        loadMyDesigns();
      } else { const d = await res.json(); alert('Error: ' + d.error); }
    } catch (_) { alert('Upload failed.'); }
  };
  reader.readAsDataURL(file);
}

async function loadMyDesigns() {
  const dList = document.getElementById('my-designs-list');
  if (!dList) return;
  const u = getUser();
  if (!u || u.role !== 'tailor') return;
  try {
    const res = await fetch(`${API}/api/designs/${u.tailorId}`);
    const designs = await res.json();
    dList.innerHTML = designs.length === 0
      ? '<p style="font-size:13px;color:#888780;">No designs yet.</p>'
      : designs.map(d => `
          <div style="border:1.5px solid #eee;border-radius:12px;overflow:hidden;">
            <img src="${d.image_data}" style="width:100%;height:140px;object-fit:cover;" loading="lazy">
            <div style="padding:10px;">
              <div style="font-weight:600;font-size:13px;">${d.title}</div>
              <div style="color:#D85A30;font-size:13px;font-weight:bold;margin-top:2px;">${d.price}</div>
            </div>
          </div>`).join('');
  } catch (_) {}
}

// ── Firebase helpers (proxy to window.fb* set in index.html) ─────────────────

async function fbLog(event, data = {}) {
  // 1. Server-side analytics log
  fetch(`${API}/api/analytics`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, data })
  }).catch(() => {});
  // 2. Firebase Analytics
  if (window.fbLogEvent) window.fbLogEvent(event, data);
}

async function fbPush(path, data = {}) {
  return window.fbPush ? await window.fbPush(path, data) : null;
}

async function fbSet(path, data = {}) {
  if (window.fbSet) await window.fbSet(path, data);
}

async function fbUpdate(path, data = {}) {
  if (window.fbUpdate) await window.fbUpdate(path, data);
}

function fbListen(path, cb) {
  if (window.fbListen) window.fbListen(path, cb);
}

// Show Firebase status after page load
window.addEventListener('load', () => {
  setTimeout(() => {
    const status = window.fbReady === true
      ? '🔥 Firebase connected (check console for mode)'
      : '⚠️  Firebase not connected — SQLite-only mode';
    console.log('[TailorWala]', status);
  }, 1500);
});

// ── Login ─────────────────────────────────────────────────────────────────────
function doAnimatedLogin() {
  const phone = document.getElementById('anim-phone')?.value?.trim();
  const pass  = document.getElementById('anim-pass')?.value;
  if (!phone || phone.length !== 10) { alert('Enter valid 10-digit phone number'); return; }
  if (!pass)  { alert('Enter password'); return; }

  const btn    = document.getElementById('anim-login-btn');
  const oldVal = btn.value;
  btn.disabled = true; btn.value = 'Logging in...';

  fetch(`${API}/api/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password: pass })
  })
  .then(r => r.json().then(data => ({ status: r.status, data })))
  .then(({ status, data }) => {
    btn.disabled = false; btn.value = oldVal;
    if (status === 200) {
      localStorage.setItem('tw_user', JSON.stringify(data.user));
      if (data.measurements) localStorage.setItem('tw_measurements', JSON.stringify(data.measurements));
      const u = data.user;

      const navBtn = document.getElementById('login-btn');
      if (navBtn) navBtn.style.display = 'none';
      const ubar = document.getElementById('user-bar');
      if (ubar) ubar.style.display = 'block';
      const unameEl = document.getElementById('user-name-show');
      if (unameEl) unameEl.textContent = u.name;

      if (u.role === 'tailor') {
        addNavBtn('nav-dash', 'My Dashboard', '#D85A30', () => show('dashboard'));
        show('dashboard');
      } else {
        addNavBtn('nav-orders', '📦 My Orders', '#1D9E75', () => { loadCustomerOrders(); show('my-orders'); });
        show('home');
      }

      fbLog('login', { userId: u.id, role: u.role });
      if (window.firebasePush) window.firebasePush('logins', { userId: u.id, role: u.role });
    } else { alert(data.error || 'Login failed'); }
  })
  .catch(err => {
    btn.disabled = false; btn.value = oldVal;
    alert('Cannot connect to server.\n\nMake sure the server is running:\n  node server.js\n\nThen open: http://localhost:3000');
    console.error('Login error:', err);
  });
}

function showTrack() {
  const el = document.getElementById('track-result');
  if (el) el.style.display = 'block';
}

// ── Spider web animation ──────────────────────────────────────────────────────
function initSpiderWeb() {
  const canvas = document.getElementById('spider-web');
  if (!canvas || typeof Verly === 'undefined') return;
  const ctx = canvas.getContext('2d');
  let w = window.innerWidth, h = window.innerHeight;
  canvas.width = w; canvas.height = h;
  const verly = new Verly(16, canvas);
  const web = verly.spider(new Vector(w / 2, -300));
  web.drawParticles = function (ctx, composite) {
    for (const i in composite.particles) {
      const p = composite.particles[i];
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, 1.3, 0, 2 * Math.PI);
      ctx.fillStyle = '#0F6E56';
      ctx.fill();
    }
  };
  (function animate() { ctx.clearRect(0,0,w,h); verly.update(); verly.render(); requestAnimationFrame(animate); })();
  window.addEventListener('resize', () => { w = window.innerWidth; h = window.innerHeight; canvas.width = w; canvas.height = h; });
}

window.addEventListener('load', () => setTimeout(initSpiderWeb, 100));
