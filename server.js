'use strict';

const express = require('express');
const path = require('node:path');
const fs = require('node:fs');

// Lightweight .env loader (no extra dependency needed)
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const app = express();
const PORT = process.env.PORT || 3000;
const SHEET_WEBAPP_URL = (process.env.GOOGLE_SHEET_WEBAPP_URL || '').trim();
const SHEET_SECRET = (process.env.GOOGLE_SHEET_SECRET || '').trim();
const SHEET_TIMEOUT_MS = 15000;

function isSheetConfigured() {
  return (
    SHEET_WEBAPP_URL.length > 0 &&
    /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec(\?.*)?$/i.test(SHEET_WEBAPP_URL) &&
    !SHEET_WEBAPP_URL.includes('YOUR_DEPLOYMENT_ID')
  );
}

function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

function createSheetError(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode || 502;
  return err;
}

async function fetchJsonWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SHEET_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...options,
      redirect: 'follow',
      signal: controller.signal
    });
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      throw createSheetError(
        'Google Sheet பதில் சரியான வடிவில் இல்லை. Apps Script Deployment அமைப்புகளைச் சரிபார்க்கவும்.',
        502
      );
    }
    if (!response.ok) {
      throw createSheetError(data.error || 'Google Sheet தொடர்பில் பிழை ஏற்பட்டது.', 502);
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw createSheetError('Google Sheet தொடர்பு நேரம் முடிந்துவிட்டது. மீண்டும் முயற்சிக்கவும்.', 504);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function sheetGet(params) {
  if (!isSheetConfigured()) {
    throw createSheetError(
      'Google Sheet இணைக்கப்படவில்லை. .env கோப்பில் GOOGLE_SHEET_WEBAPP_URL அமைக்கவும்.',
      503
    );
  }
  const url = new URL(SHEET_WEBAPP_URL);
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && String(v) !== '') {
      url.searchParams.set(k, String(v));
    }
  }
  if (SHEET_SECRET) {
    url.searchParams.set('secret', SHEET_SECRET);
  }
  return fetchJsonWithTimeout(url.toString(), { method: 'GET' });
}

async function sheetPost(payload) {
  if (!isSheetConfigured()) {
    throw createSheetError(
      'Google Sheet இணைக்கப்படவில்லை. .env கோப்பில் GOOGLE_SHEET_WEBAPP_URL அமைக்கவும்.',
      503
    );
  }
  const body = { ...payload };
  if (SHEET_SECRET) {
    body.secret = SHEET_SECRET;
  }
  return fetchJsonWithTimeout(SHEET_WEBAPP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
}

// Middleware
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));

// Page Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/form/:id', (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.redirect('/');
  }
  res.sendFile(path.join(__dirname, 'public', 'form.html'));
});

// Hidden Committee Admin Route (no login, intentionally unlinked from public UI)
app.get('/committee-teams', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, 'views', 'admin.html'));
});

// Public API: Register a new team directly into Google Sheet
app.post('/api/registrations', async (req, res) => {
  try {
    const teamName = String(req.body.teamName || '').trim().replace(/\s+/g, ' ');
    const captainName = String(req.body.captainName || '').trim().replace(/\s+/g, ' ');
    const captainPhone = normalizePhone(req.body.captainPhone);

    if (!teamName || teamName.length < 2 || teamName.length > 120) {
      return res.status(400).json({
        error: 'தயவுசெய்து சரியான அணியின் பெயரை உள்ளிடவும்.'
      });
    }

    if (!captainName || captainName.length < 2 || captainName.length > 100) {
      return res.status(400).json({
        error: 'தயவுசெய்து சரியான கேப்டன் பெயரை உள்ளிடவும்.'
      });
    }

    if (!/^[0-9]{10}$/.test(captainPhone)) {
      return res.status(400).json({
        error: 'தயவுசெய்து 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.'
      });
    }

    const result = await sheetPost({
      action: 'add',
      teamName,
      captainName,
      captainPhone,
      createdAt: new Date().toISOString()
    });

    if (!result.ok || !result.team) {
      console.error('Google Sheet add failed:', result);
      return res.status(502).json({
        error: result.error || 'Google Sheet-ல் பதிவு சேமிப்பதில் பிழை ஏற்பட்டது.'
      });
    }

    return res.status(201).json(result.team);
  } catch (err) {
    console.error('Error creating registration:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'பதிவு செய்வதில் தொழில்நுட்பப் பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.'
    });
  }
});

// Public API: Fetch a single registration from Google Sheet for the printable form
app.get('/api/registrations/:id', async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'தவறான பதிவு எண்.' });
    }

    const result = await sheetGet({ action: 'get', id });
    if (result.notFound) {
      return res.status(404).json({ error: 'பதிவு விவரம் கிடைக்கவில்லை.' });
    }
    if (!result.ok || !result.team) {
      return res.status(502).json({ error: result.error || 'தகவலை பெறுவதில் பிழை ஏற்பட்டது.' });
    }

    return res.json(result.team);
  } catch (err) {
    console.error('Error fetching registration:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'தகவலை பெறுவதில் பிழை ஏற்பட்டது.'
    });
  }
});

// Committee Admin API: List & search all teams from Google Sheet (newest first)
app.get('/api/committee/teams', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const q = String(req.query.q || '').trim();
    const result = await sheetGet({ action: 'list', q });

    if (!result.ok) {
      return res.status(502).json({
        error: result.error || 'Google Sheet-லிருந்து அணிகள் பட்டியலை பெறுவதில் பிழை.'
      });
    }

    return res.json({
      total: Number(result.total || 0),
      filteredCount: Number(result.filteredCount ?? (result.teams ? result.teams.length : 0)),
      teams: Array.isArray(result.teams) ? result.teams : []
    });
  } catch (err) {
    console.error('Error listing teams from Google Sheet:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'அணிகள் பட்டியலை பெறுவதில் பிழை.'
    });
  }
});

// Committee Admin API: Delete a registration row from Google Sheet
app.delete('/api/committee/teams/:id', async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'தவறான பதிவு எண்.' });
    }

    const result = await sheetPost({ action: 'delete', id });
    if (result.notFound) {
      return res.status(404).json({ error: 'இந்தப் பதிவு ஏற்கனவே நீக்கப்பட்டுள்ளது.' });
    }
    if (!result.ok) {
      return res.status(502).json({ error: result.error || 'பதிவை நீக்குவதில் பிழை ஏற்பட்டது.' });
    }

    return res.json({ deleted: true, id });
  } catch (err) {
    console.error('Error deleting team from Google Sheet:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'பதிவை நீக்குவதில் பிழை ஏற்பட்டது.'
    });
  }
});

// Fallback 404 handler
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not Found' });
  }
  return res.status(404).redirect('/');
});

// Start HTTP server when run directly (Render / local).
// On Vercel, the exported Express app handles serverless requests.
if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    if (isSheetConfigured()) {
      console.log('Google Sheet backend: CONFIGURED');
    } else {
      console.log('Google Sheet backend: NOT CONFIGURED yet. Set GOOGLE_SHEET_WEBAPP_URL in .env');
    }
  });
}

module.exports = app;
