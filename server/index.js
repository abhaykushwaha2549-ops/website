require('dotenv').config();
const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3001;
const IS_PROD = process.env.NODE_ENV === 'production' || !!process.env.RENDER;

// ─────────────────────────────────────────────────────────────────────────────
// CONFIG (fail-closed: secrets must come from environment variables)
// ─────────────────────────────────────────────────────────────────────────────
const ADMIN_EMAIL       = (process.env.ADMIN_EMAIL || '').trim();
const ADMIN_PASSWORD    = process.env.ADMIN_PASSWORD || '';
const AUTH_SECRET       = (process.env.AUTH_SECRET || '').trim();
const FIRMWARE_PASSWORD = (process.env.FIRMWARE_PASSWORD || '').trim();
const FIRMWARE_SECRET   = (process.env.FIRMWARE_SECRET || AUTH_SECRET).trim();
const SUPABASE_URL      = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '');
const SUPABASE_KEY      = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const FRONTEND_URL      = (process.env.FRONTEND_URL || 'http://localhost:3000').trim();
const ACTIVE_PLAN_PRICE = 79;

const ADMIN_COOKIE_NAME = 'lim_admin_session';
const SUB_COOKIE_NAME   = 'lim_sub_session';

// If both Supabase env vars are present → use cloud storage, otherwise local disk
const USE_SUPABASE = !!(SUPABASE_URL && SUPABASE_KEY);

let supabase = null;
if (USE_SUPABASE) {
  const { createClient } = require('@supabase/supabase-js');
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
}

const B2_KEY_ID = (process.env.B2_KEY_ID || '').trim();
const B2_APPLICATION_KEY = (process.env.B2_APPLICATION_KEY || '').trim();
const B2_BUCKET_NAME = (process.env.B2_BUCKET_NAME || '').trim();
const B2_ENDPOINT = (process.env.B2_ENDPOINT || '').trim();
const B2_REGION = (process.env.B2_REGION || '').trim();

const USE_B2 = !!(B2_KEY_ID && B2_APPLICATION_KEY && B2_BUCKET_NAME && B2_ENDPOINT && B2_REGION);

let s3Client = null;
if (USE_B2) {
  const { S3Client, PutBucketCorsCommand } = require('@aws-sdk/client-s3');
  
  let endpointUrl = B2_ENDPOINT;
  if (endpointUrl && !endpointUrl.startsWith('http://') && !endpointUrl.startsWith('https://')) {
    endpointUrl = `https://${endpointUrl}`;
  }
  
  s3Client = new S3Client({
    endpoint: endpointUrl,
    region: B2_REGION,
    credentials: {
      accessKeyId: B2_KEY_ID,
      secretAccessKey: B2_APPLICATION_KEY,
    },
  });
  console.log(`📦 Backblaze B2 storage client initialized on bucket: ${B2_BUCKET_NAME}`);

  const corsParams = {
    Bucket: B2_BUCKET_NAME,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedHeaders: ['*'],
          AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'],
          AllowedOrigins: ['*'],
          MaxAgeSeconds: 3600,
        },
      ],
    },
  };
  s3Client.send(new PutBucketCorsCommand(corsParams))
    .then(() => console.log('✅ Backblaze B2 CORS rules automatically set!'))
    .catch(err => console.error('⚠️  Failed to set Backblaze B2 CORS rules on startup:', err.message));
} else {
  console.log('⚠️  Backblaze B2 environment variables are not fully set. Cloud uploads will fail.');
}

// ─────────────────────────────────────────────────────────────────────────────
// LOCAL DISK HELPERS  (only used in dev when Supabase env vars are not set)
// ─────────────────────────────────────────────────────────────────────────────
const DB_PATH    = path.join(__dirname, 'db.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const QRS_DIR = path.join(UPLOADS_DIR, 'qrs');
const SCREENSHOTS_DIR = path.join(UPLOADS_DIR, 'screenshots');
const REVIEWS_DIR = path.join(UPLOADS_DIR, 'reviews');

function readDB()       { return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')); }
function writeDB(data)  { fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2)); }

if (!USE_SUPABASE) {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (!fs.existsSync(QRS_DIR)) fs.mkdirSync(QRS_DIR, { recursive: true });
  if (!fs.existsSync(SCREENSHOTS_DIR)) fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  if (!fs.existsSync(REVIEWS_DIR)) fs.mkdirSync(REVIEWS_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify({ files: [], totalDownloads: 0, subscriptions: [], plans: { 79: null }, productCodes: [], reviews: [] }, null, 2));
  } else {
    const _db = readDB();
    if (typeof _db.totalDownloads !== 'number') { _db.totalDownloads = 0; }
    if (!_db.subscriptions) { _db.subscriptions = []; }
    if (!_db.plans) { _db.plans = { 79: null }; }
    if (!_db.productCodes) { _db.productCodes = []; }
    if (!_db.reviews) { _db.reviews = []; }
    writeDB(_db);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MIDDLEWARE & SECURITY HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  FRONTEND_URL,
  'https://lightinmotion-web.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
].filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    return cb(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
}));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '1mb' }));

// Only serve static uploads folder in local dev
if (!USE_SUPABASE) {
  app.use('/uploads', express.static(UPLOADS_DIR));
}

// ── Per-IP Sliding-Window Rate Limiter ───────────────────────────────────────
const rateBuckets = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (v.resetAt <= now) rateBuckets.delete(k);
  }
}, 5 * 60 * 1000).unref();

const rateLimit = ({ windowMs = 15 * 60 * 1000, max = 20, keyPrefix = 'rl' } = {}) => (req, res, next) => {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const key = `${keyPrefix}:${ip}`;
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > max) {
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  }
  return next();
};

// ── Cookie & Constant-Time Crypto Helpers ────────────────────────────────────
const parseCookies = (req) => {
  const header = req.headers.cookie;
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
};

const constantTimeEqualStr = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
};

const signToken = (payloadObj, secret) => {
  if (!secret) return null;
  const body = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
};

const verifySignedToken = (token, secret) => {
  if (!token || !secret || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot === -1) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
};

const setSessionCookie = (res, name, token, maxAgeMs) => {
  res.cookie(name, token, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: IS_PROD ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeMs,
  });
};

const clearSessionCookie = (res, name) => {
  res.clearCookie(name, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: IS_PROD ? 'none' : 'lax',
    path: '/',
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// AUTH MIDDLEWARE
// ─────────────────────────────────────────────────────────────────────────────
const isAdminRequest = (req) => {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !AUTH_SECRET) return false;
  const cookies = parseCookies(req);
  const cookieToken = cookies[ADMIN_COOKIE_NAME];
  const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
  const token = cookieToken || bearer;
  const payload = verifySignedToken(token, AUTH_SECRET);
  return !!(payload && payload.role === 'admin' && constantTimeEqualStr(payload.email, ADMIN_EMAIL.toLowerCase()));
};

const getSubscriptionSession = (req) => {
  if (!AUTH_SECRET) return null;
  const cookies = parseCookies(req);
  const rawToken = cookies[SUB_COOKIE_NAME] || req.query.dlToken || req.headers['x-download-token'];
  const payload = verifySignedToken(rawToken, AUTH_SECRET);
  if (!payload || payload.role !== 'subscriber') return null;
  return payload;
};

const allowedTypesForPlan = (planPrice) => {
  const p = Number(planPrice);
  if (p === 79 || p === 49 || p === 30 || p >= 599 || p === 149) return ['android', 'iphone', 'tv', 'desktop', 'macbook'];
  if (p >= 399 || p === 109) return ['android', 'iphone', 'desktop', 'macbook'];
  if (p >= 99) return ['desktop', 'macbook'];
  return [];
};

const createFirmwareToken = () => {
  if (!FIRMWARE_SECRET) return null;
  const exp = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
  const sig = crypto.createHmac('sha256', FIRMWARE_SECRET).update(String(exp)).digest('hex');
  return `${exp}.${sig}`;
};

const verifyFirmwareToken = (token) => {
  if (!token || !FIRMWARE_SECRET || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) return false;
  const expected = crypto.createHmac('sha256', FIRMWARE_SECRET).update(expStr).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
};

const hasFirmwareAccess = (req) => {
  if (isAdminRequest(req)) return true;
  const token = req.query.fwToken || req.query.token || req.headers['x-firmware-token'];
  return verifyFirmwareToken(token);
};

const requireAuth = (req, res, next) => {
  if (isAdminRequest(req)) return next();
  return res.status(401).json({ error: 'Unauthorized' });
};

// ─────────────────────────────────────────────────────────────────────────────
// MULTER  — diskStorage for local mode only (no memory storage used to avoid OOM)
// ─────────────────────────────────────────────────────────────────────────────
const ALLOWED_EXT = ['.apk', '.exe', '.dmg', '.zip', '.ipa', '.bin'];

let upload = null;
let uploadScreenshot = null;
let uploadQr = null;
let uploadReviewImage = null;

if (!USE_SUPABASE) {
  upload = multer({
    storage: multer.diskStorage({
      destination: (_, __, cb) => cb(null, UPLOADS_DIR),
      filename:    (_, file, cb) => cb(null, uuidv4() + path.extname(file.originalname)),
    }),
    limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB
    fileFilter: (_, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      ALLOWED_EXT.includes(ext)
        ? cb(null, true)
        : cb(new Error(`File type not allowed. Supported: ${ALLOWED_EXT.join(', ')}`));
    },
  });

  uploadScreenshot = multer({
    storage: multer.diskStorage({
      destination: (_, __, cb) => cb(null, SCREENSHOTS_DIR),
      filename:    (_, file, cb) => cb(null, uuidv4() + path.extname(file.originalname)),
    }),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  });

  uploadQr = multer({
    storage: multer.diskStorage({
      destination: (_, __, cb) => cb(null, QRS_DIR),
      filename:    (_, file, cb) => cb(null, uuidv4() + path.extname(file.originalname)),
    }),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  });

  uploadReviewImage = multer({
    storage: multer.diskStorage({
      destination: (_, __, cb) => cb(null, REVIEWS_DIR),
      filename:    (_, file, cb) => cb(null, uuidv4() + path.extname(file.originalname)),
    }),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────────────────────────────────────
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024, sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// Normalise a Supabase DB row to the same shape the frontend expects
function normaliseFile(row) {
  const originalName = row.original_name ?? row.originalName;
  const storagePath  = row.storage_path  ?? row.storagePath;
  const extUrl       = row.external_url  ?? row.externalUrl ?? 
    (originalName?.startsWith('http') ? originalName : (storagePath?.startsWith('http') ? storagePath : null));

  return {
    id:           row.id,
    name:         row.name,
    originalName: originalName,
    storagePath:  storagePath,
    filename:     row.filename,          // local mode only
    deviceType:   row.device_type    ?? row.deviceType,
    size:         row.size,
    sizeFormatted:row.size_formatted ?? row.sizeFormatted,
    uploadedAt:   row.uploaded_at    ?? row.uploadedAt,
    downloads:    row.downloads      ?? 0,
    externalUrl:  extUrl,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// ROUTES
// ─────────────────────────────────────────────────────────────────────────────

// ── Admin Auth (HMAC-SHA256 HttpOnly cookie, constant-time, rate-limited) ─────
const adminAuthLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, keyPrefix: 'admin-auth' });

app.post('/api/admin/auth', adminAuthLimiter, (req, res) => {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !AUTH_SECRET) {
    return res.status(503).json({ error: 'Admin authentication is not configured on the server' });
  }
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  const emailMatch = constantTimeEqualStr(String(email).trim().toLowerCase(), ADMIN_EMAIL.toLowerCase());
  const passMatch  = constantTimeEqualStr(String(password), ADMIN_PASSWORD);
  if (!emailMatch || !passMatch) {
    return res.status(401).json({ error: 'Incorrect email or password' });
  }

  const maxAgeMs = 12 * 60 * 60 * 1000; // 12 hours
  const token = signToken({ role: 'admin', email: ADMIN_EMAIL.toLowerCase(), iat: Date.now(), exp: Date.now() + maxAgeMs }, AUTH_SECRET);
  setSessionCookie(res, ADMIN_COOKIE_NAME, token, maxAgeMs);
  return res.json({ success: true });
});

app.post('/api/admin/logout', (_, res) => {
  clearSessionCookie(res, ADMIN_COOKIE_NAME);
  return res.json({ success: true });
});

app.get('/api/admin/verify', requireAuth, (_, res) => res.json({ valid: true }));

// ── GET /api/stats  (public) ─────────────────────────────────────────────────
app.get('/api/stats', async (_, res) => {
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('files')
        .select('downloads, device_type');
      if (error) {
        console.error('Stats error:', error.message);
        return res.status(500).json({ error: 'Failed to load stats' });
      }
      const rows = (data || []).filter(r => r.device_type !== 'firmware');
      return res.json({
        totalDownloads: rows.reduce((s, f) => s + (f.downloads || 0), 0),
        totalFiles:     rows.length,
        platforms:      new Set(rows.map(f => f.device_type)).size,
      });
    }
    const db = readDB();
    const visible = (db.files || []).filter(f => f.deviceType !== 'firmware');
    res.json({
      totalDownloads: db.totalDownloads || 0,
      totalFiles:     visible.length,
      platforms:      new Set(visible.map(f => f.deviceType)).size,
    });
  } catch (e) {
    console.error('Stats exception:', e.message);
    res.status(500).json({ error: 'Failed to load stats' });
  }
});

// ── POST /api/firmware/verify (rate-limited, fail-closed, constant-time) ────
const firmwareVerifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, keyPrefix: 'fw-verify' });

app.post('/api/firmware/verify', firmwareVerifyLimiter, (req, res) => {
  if (!FIRMWARE_PASSWORD || !FIRMWARE_SECRET) {
    return res.status(503).json({ error: 'Firmware authentication is not configured on the server' });
  }
  const { password } = req.body || {};
  if (!password || !constantTimeEqualStr(String(password).trim(), FIRMWARE_PASSWORD)) {
    return res.status(401).json({ error: 'Incorrect firmware password' });
  }
  return res.json({ success: true, token: createFirmwareToken(), expiresIn: 7200 });
});

// ── GET /api/firmware/list (protected by firmware token or admin) ──────────
app.get('/api/firmware/list', async (req, res) => {
  if (!hasFirmwareAccess(req)) {
    return res.status(401).json({ error: 'Firmware password required' });
  }
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('files')
        .select('*')
        .eq('device_type', 'firmware')
        .order('uploaded_at', { ascending: false });
      if (error) return res.status(500).json({ error: error.message });
      return res.json((data || []).map(normaliseFile));
    }
    return res.json((readDB().files || []).filter(f => f.deviceType === 'firmware'));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const VALID_CHIP_FAMILIES = ['ESP32-C3', 'ESP32-S3', 'ESP32', 'ESP32-S2', 'ESP32-C6'];
const detectChipFamily = (name = '', requestedChip = '') => {
  const reqChip = String(requestedChip || '').trim().toUpperCase();
  if (VALID_CHIP_FAMILIES.includes(reqChip)) return reqChip;
  const s = String(name || '').toLowerCase();
  if (/esp32[-_]?s3|\bs3\b/.test(s)) return 'ESP32-S3';
  if (/esp32[-_]?s2|\bs2\b/.test(s)) return 'ESP32-S2';
  if (/esp32[-_]?c6|\bc6\b/.test(s)) return 'ESP32-C6';
  if (/esp32[-_]?c3|\bc3\b/.test(s)) return 'ESP32-C3';
  if (/esp32/.test(s)) return 'ESP32';
  return 'ESP32-C3';
};

// ── GET /api/firmware/builtin/manifest.json (protected) ────────────────────
app.get('/api/firmware/builtin/manifest.json', (req, res) => {
  if (!hasFirmwareAccess(req)) {
    return res.status(401).json({ error: 'Firmware password required' });
  }
  const token = req.query.fwToken || req.query.token || '';
  const chipFamily = detectChipFamily('esp32c3', req.query.chip);
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host');
  const baseUrl = `${proto}://${host}`;
  res.json({
    name: `Lightinmotion (${chipFamily})`,
    version: '1.0.4-LIM',
    new_install_prompt_erase: true,
    builds: [
      {
        chipFamily,
        parts: [
          {
            path: `${baseUrl}/api/firmware/builtin/bin?fwToken=${encodeURIComponent(token)}`,
            offset: 0,
          },
        ],
      },
    ],
  });
});

// ── GET /api/firmware/builtin/bin (protected) ──────────────────────────────
app.get('/api/firmware/builtin/bin', (req, res) => {
  if (!hasFirmwareAccess(req)) {
    return res.status(401).json({ error: 'Firmware password required' });
  }
  const binPath = path.join(__dirname, 'firmware', 'lightinmotion_esp32c3_mini_1.0.4-LIM.bin');
  if (!fs.existsSync(binPath)) {
    return res.status(404).json({ error: 'Built-in firmware file not found' });
  }
  res.setHeader('Content-Disposition', 'attachment; filename="lightinmotion_esp32c3_mini_1.0.4-LIM.bin"');
  res.setHeader('Content-Type', 'application/octet-stream');
  res.sendFile(binPath);
});

// ── GET /api/firmware/manifest/:id.json  (protected ESP Web Tools manifest) ─
app.get('/api/firmware/manifest/:id.json', async (req, res) => {
  if (!hasFirmwareAccess(req)) {
    return res.status(401).json({ error: 'Firmware password required' });
  }
  try {
    let fw = null;
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('files')
        .select('*')
        .eq('id', req.params.id)
        .single();
      if (!error && data) fw = normaliseFile(data);
    } else {
      fw = readDB().files.find(f => String(f.id) === String(req.params.id));
    }
    if (!fw) return res.status(404).json({ error: 'Firmware not found' });

    const token = req.query.fwToken || req.query.token || '';
    const chipFamily = detectChipFamily(`${fw.name || ''} ${fw.originalName || ''}`, req.query.chip);
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    const baseUrl = `${proto}://${host}`;

    res.json({
      name: `Lightinmotion (${fw.name || chipFamily})`,
      version: fw.name || fw.originalName || '1.0.4-LIM',
      new_install_prompt_erase: true,
      builds: [
        {
          chipFamily,
          parts: [
            {
              path: `${baseUrl}/api/download/${encodeURIComponent(fw.id)}?fwToken=${encodeURIComponent(token)}`,
              offset: 0,
            },
          ],
        },
      ],
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── GET /api/admin/files  (protected — returns all files including firmware) ──
app.get('/api/admin/files', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('files')
        .select('*')
        .order('uploaded_at', { ascending: false });
      if (error) {
        console.error('Admin files error:', error.message);
        return res.status(500).json({ error: 'Failed to load files' });
      }
      return res.json((data || []).map(normaliseFile));
    }
    return res.json(readDB().files || []);
  } catch (e) {
    console.error('Admin files exception:', e.message);
    res.status(500).json({ error: 'Failed to load files' });
  }
});

// ── GET /api/files  (public — hides firmware & internal storage paths) ────────
app.get('/api/files', async (req, res) => {
  try {
    const sanitisePublicFile = (f) => ({
      id: f.id,
      name: f.name,
      originalName: f.originalName,
      deviceType: f.deviceType,
      size: f.size,
      sizeFormatted: f.sizeFormatted,
      uploadedAt: f.uploadedAt,
      externalUrl: f.externalUrl || null,
    });

    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('files')
        .select('*')
        .order('uploaded_at', { ascending: false });
      if (error) {
        console.error('Public files error:', error.message);
        return res.status(500).json({ error: 'Failed to load files' });
      }
      const mapped = (data || []).map(normaliseFile).filter(f => f.deviceType !== 'firmware');
      return res.json(mapped.map(sanitisePublicFile));
    }
    const allFiles = (readDB().files || []).filter(f => f.deviceType !== 'firmware');
    res.json(allFiles.map(sanitisePublicFile));
  } catch (e) {
    console.error('Public files exception:', e.message);
    res.status(500).json({ error: 'Failed to load files' });
  }
});

// ── POST /api/upload/init  (protected) ───────────────────────────────────────
app.post('/api/upload/init', requireAuth, async (req, res) => {
  if (!USE_SUPABASE) {
    return res.json({ useSupabase: false });
  }

  const { fileName } = req.body;
  if (!fileName) {
    return res.status(400).json({ error: 'fileName is required' });
  }

  const ext = path.extname(fileName).toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) {
    return res.status(400).json({ error: `File type not allowed. Supported: ${ALLOWED_EXT.join(', ')}` });
  }

  try {
    const storagePath = uuidv4() + ext;

    if (!s3Client) {
      return res.status(500).json({ error: 'Backblaze B2 Client is not initialized on the server.' });
    }

    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

    const command = new PutObjectCommand({
      Bucket: B2_BUCKET_NAME,
      Key: storagePath,
      ContentType: 'application/octet-stream',
    });

    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

    return res.json({
      useSupabase: true,
      signedUrl: signedUrl,
      storagePath: storagePath,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/upload/finalize  (protected) ───────────────────────────────────
app.post('/api/upload/finalize', requireAuth, async (req, res) => {
  if (!USE_SUPABASE) {
    return res.status(400).json({ error: 'Finalize endpoint is only for Supabase uploads' });
  }

  const { deviceType, displayName, storagePath, originalName, size } = req.body;

  const validTypes = ['android', 'iphone', 'tv', 'desktop', 'macbook', 'trial', 'firmware'];
  if (!deviceType || !validTypes.includes(deviceType)) {
    return res.status(400).json({ error: 'Valid deviceType is required' });
  }
  if (!storagePath) {
    return res.status(400).json({ error: 'storagePath is required' });
  }
  if (!originalName) {
    return res.status(400).json({ error: 'originalName is required' });
  }
  if (typeof size !== 'number' || size <= 0) {
    return res.status(400).json({ error: 'Valid size is required' });
  }

  try {
    // Save metadata to Supabase DB
    const { data, error: dbErr } = await supabase
      .from('files')
      .insert({
        name:          displayName || originalName,
        original_name: originalName,
        storage_path:  storagePath,
        device_type:   deviceType,
        size:          size,
        size_formatted:formatFileSize(size),
        downloads:     0,
      })
      .select()
      .single();

    if (dbErr) {
      return res.status(500).json({ error: dbErr.message });
    }

    return res.json(normaliseFile(data));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/link/finalize (protected) ──────────────────────────────────
app.post('/api/link/finalize', requireAuth, async (req, res) => {
  const { deviceType, displayName, externalUrl } = req.body;

  const validTypes = ['android', 'iphone', 'tv', 'desktop', 'macbook', 'trial', 'firmware'];
  if (!deviceType || !validTypes.includes(deviceType)) {
    return res.status(400).json({ error: 'Valid deviceType is required' });
  }
  if (!externalUrl) {
    return res.status(400).json({ error: 'externalUrl is required' });
  }

  try {
    if (USE_SUPABASE) {
      const { data, error: dbErr } = await supabase
        .from('files')
        .insert({
          name:          displayName || 'iPhone Web App',
          original_name: externalUrl,
          storage_path:  externalUrl,
          device_type:   deviceType,
          size:          0,
          size_formatted:'Web Link',
          downloads:     0,
        })
        .select()
        .single();

      if (dbErr) {
        return res.status(500).json({ error: dbErr.message });
      }

      return res.json(normaliseFile(data));
    } else {
      const db = readDB();
      db.files = db.files || [];
      const newFile = {
        id:           uuidv4(),
        name:         displayName || 'iPhone Web App',
        originalName: externalUrl,
        storagePath:  externalUrl,
        filename:     externalUrl,
        deviceType:   deviceType,
        size:         0,
        sizeFormatted:'Web Link',
        uploadedAt:   new Date().toISOString(),
        downloads:    0,
        externalUrl:  externalUrl,
      };
      db.files.unshift(newFile);
      writeDB(db);
      return res.json(newFile);
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/upload (protected, local fallback only) ──────────────────────
app.post('/api/upload', requireAuth, (req, res, next) => {
  if (USE_SUPABASE) {
    return res.status(400).json({ error: 'Direct upload is required when using Supabase.' });
  }
  upload.single('file')(req, res, next);
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file provided' });

  const { deviceType, displayName } = req.body;
  const validTypes = ['android', 'iphone', 'tv', 'desktop', 'macbook', 'trial', 'firmware'];
  if (!deviceType || !validTypes.includes(deviceType)) {
    if (req.file.path) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Valid deviceType is required' });
  }

  try {
    const newFile = {
      id:           uuidv4(),
      name:         displayName || req.file.originalname,
      filename:     req.file.filename,
      originalName: req.file.originalname,
      deviceType,
      size:         req.file.size,
      sizeFormatted:formatFileSize(req.file.size),
      uploadedAt:   new Date().toISOString(),
      downloads:    0,
    };
    const db = readDB();
    db.files.unshift(newFile);
    writeDB(db);
    return res.json(newFile);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── GET /api/download/:id  (auth-enforced by device type) ────────────────────
const canAccessDownload = (req, deviceType) => {
  if (deviceType === 'trial') return true;
  if (deviceType === 'firmware') return hasFirmwareAccess(req);
  if (isAdminRequest(req)) return true;
  const sub = getSubscriptionSession(req);
  if (!sub) return false;
  return allowedTypesForPlan(sub.plan).includes(deviceType);
};

app.get('/api/download/:id', async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data: file, error } = await supabase
        .from('files')
        .select('*')
        .eq('id', req.params.id)
        .single();
      if (error || !file) return res.status(404).json({ error: 'File not found' });

      if (!canAccessDownload(req, file.device_type)) {
        return res.status(401).json({ error: file.device_type === 'firmware' ? 'Firmware password required' : 'Active subscription required to download this app' });
      }

      // Increment download counter (non-blocking)
      supabase.from('files')
        .update({ downloads: (file.downloads || 0) + 1 })
        .eq('id', req.params.id)
        .then(() => {});

      if (!s3Client) {
        return res.status(500).json({ error: 'Storage service unavailable' });
      }

      const { GetObjectCommand } = require('@aws-sdk/client-s3');
      const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

      const command = new GetObjectCommand({
        Bucket: B2_BUCKET_NAME,
        Key: file.storage_path,
        ResponseContentDisposition: `attachment; filename="${encodeURIComponent(file.original_name)}"`,
      });

      const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

      return res.redirect(signedUrl);
    }

    // ── Local disk ────────────────────────────────────────────────────────
    const db  = readDB();
    const idx = db.files.findIndex(f => f.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'File not found' });

    const file     = db.files[idx];
    if (!canAccessDownload(req, file.deviceType)) {
      return res.status(401).json({ error: file.deviceType === 'firmware' ? 'Firmware password required' : 'Active subscription required to download this app' });
    }
    const filePath = path.join(UPLOADS_DIR, file.filename);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File missing from disk' });

    db.totalDownloads         = (db.totalDownloads || 0) + 1;
    db.files[idx].downloads   = (db.files[idx].downloads || 0) + 1;
    writeDB(db);

    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.originalName)}"`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.sendFile(filePath);

  } catch (e) {
    console.error('Download error:', e.message);
    res.status(500).json({ error: 'Failed to process download' });
  }
});

// ── DELETE /api/files/:id  (protected) ───────────────────────────────────────
app.delete('/api/files/:id', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data: file, error } = await supabase
        .from('files')
        .select('storage_path')
        .eq('id', req.params.id)
        .single();
      if (error || !file) return res.status(404).json({ error: 'File not found' });

      if (file.device_type === 'firmware' && !hasFirmwareAccess(req)) {
        return res.status(401).json({ error: 'Firmware password required' });
      }

      if (s3Client) {
        try {
          const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
          const command = new DeleteObjectCommand({
            Bucket: B2_BUCKET_NAME,
            Key: file.storage_path,
          });
          await s3Client.send(command);
        } catch (err) {
          console.warn(`File ${file.storage_path} not found in Backblaze B2 during deletion.`, err.message);
        }
      }
      await supabase.from('files').delete().eq('id', req.params.id);
      return res.json({ success: true, id: req.params.id });
    } else {
      const db  = readDB();
      const idx = db.files.findIndex(f => f.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'File not found' });

      const filePath = path.join(UPLOADS_DIR, db.files[idx].filename);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      db.files.splice(idx, 1);
      writeDB(db);
      return res.json({ success: true, id: req.params.id });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// SUBSCRIPTION & PLANS ROUTES
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/status (protected — internal mode info)
app.get('/api/status', requireAuth, (_, res) => {
  res.json({ useSupabase: USE_SUPABASE });
});

// GET /api/plans (public)
app.get('/api/plans', async (req, res) => {
  try {
    const plansData = { 79: null };
    
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('plans')
        .select('*');
      if (error) return res.status(500).json({ error: error.message });
      
      const { GetObjectCommand } = require('@aws-sdk/client-s3');
      const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
      
      for (const row of (data || [])) {
        if (row.qr_path) {
          try {
            const command = new GetObjectCommand({
              Bucket: B2_BUCKET_NAME,
              Key: row.qr_path,
            });
            const url = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
            plansData[row.price] = url;
          } catch (err) {
            console.warn(`Failed to sign QR path: ${row.qr_path}`, err.message);
          }
        }
      }
    } else {
      const db = readDB();
      const plans = db.plans || { 79: null };
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      for (const price of [79, 30, 99, 399, 599, 49, 109, 149]) {
        if (plans[price]) {
          plansData[price] = `${baseUrl}/uploads/qrs/${plans[price]}`;
        }
      }
    }
    return res.json(plansData);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/admin/plans/qr/init (protected)
app.post('/api/admin/plans/qr/init', requireAuth, async (req, res) => {
  if (!USE_SUPABASE) {
    return res.json({ useSupabase: false });
  }
  const { fileName } = req.body;
  if (!fileName) return res.status(400).json({ error: 'fileName is required' });
  
  const ext = path.extname(fileName).toLowerCase();
  const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
  if (!allowed.includes(ext)) {
    return res.status(400).json({ error: 'Only PNG, JPG, JPEG, WEBP allowed.' });
  }
  
  try {
    const storagePath = `qrs/${uuidv4()}${ext}`;
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
    const command = new PutObjectCommand({
      Bucket: B2_BUCKET_NAME,
      Key: storagePath,
      ContentType: 'image/jpeg',
    });
    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
    return res.json({
      useSupabase: true,
      signedUrl,
      storagePath,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/admin/plans/qr/finalize (protected)
app.post('/api/admin/plans/qr/finalize', requireAuth, async (req, res) => {
  const { price, storagePath } = req.body;
  if (!price || !storagePath) return res.status(400).json({ error: 'price and storagePath are required' });
  if (![79, 30, 99, 399, 599, 49, 109, 149].includes(Number(price))) return res.status(400).json({ error: 'Invalid price' });
  
  try {
    const { data, error } = await supabase
      .from('plans')
      .upsert({
        price: Number(price),
        qr_path: storagePath,
      })
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/admin/plans/qr/local (protected, local fallback)
app.post('/api/admin/plans/qr/local', requireAuth, (req, res, next) => {
  if (USE_SUPABASE) return res.status(400).json({ error: 'Local upload not supported in Supabase mode' });
  uploadQr.single('file')(req, res, next);
}, (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file provided' });
  const { price } = req.body;
  if (!price || ![79, 30, 99, 399, 599, 49, 109, 149].includes(Number(price))) {
    if (req.file.path) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Valid price is required' });
  }
  
  const db = readDB();
  db.plans = db.plans || { 79: null };
  const oldFile = db.plans[price];
  if (oldFile) {
    const oldPath = path.join(QRS_DIR, oldFile);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }
  db.plans[price] = req.file.filename;
  writeDB(db);
  res.json({ success: true, qrFilename: req.file.filename });
});

const subCheckLimiter    = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'sub-check' });
const subCheckoutLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, keyPrefix: 'sub-checkout' });
const codeVerifyLimiter  = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: 'code-verify' });

const issueSubscriptionCookie = (res, email, planPrice) => {
  if (!AUTH_SECRET) return null;
  const maxAgeMs = 7 * 24 * 60 * 60 * 1000; // 7 days
  const token = signToken(
    { role: 'subscriber', email: String(email).trim().toLowerCase(), plan: Number(planPrice), iat: Date.now(), exp: Date.now() + maxAgeMs },
    AUTH_SECRET
  );
  setSessionCookie(res, SUB_COOKIE_NAME, token, maxAgeMs);
  return token;
};

// POST /api/subscription/logout (public)
app.post('/api/subscription/logout', (_, res) => {
  clearSessionCookie(res, SUB_COOKIE_NAME);
  return res.json({ success: true });
});

// GET /api/subscription/check (rate-limited, sets signed HttpOnly cookie when approved)
app.get('/api/subscription/check', subCheckLimiter, async (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'Email query param is required' });
  const cleanEmail = String(email).trim().toLowerCase();
  
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('status, plan_price, created_at')
        .eq('email', cleanEmail);
      
      if (error) {
        console.error('Subscription check error:', error.message);
        return res.status(500).json({ error: 'Failed to check subscription status' });
      }
      if (!data || data.length === 0) {
        clearSessionCookie(res, SUB_COOKIE_NAME);
        return res.json({ status: 'none', plan: null });
      }
      
      const sorted = data.sort((a, b) => {
        if (a.status === 'approved' && b.status !== 'approved') return -1;
        if (b.status === 'approved' && a.status !== 'approved') return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
      const sub = sorted[0];
      let downloadToken = null;
      if (sub.status === 'approved') {
        downloadToken = issueSubscriptionCookie(res, cleanEmail, sub.plan_price);
      } else {
        clearSessionCookie(res, SUB_COOKIE_NAME);
      }
      return res.json({ status: sub.status, plan: sub.plan_price, downloadToken });
    } else {
      const db = readDB();
      const subs = db.subscriptions || [];
      const matches = subs.filter(s => s.email.trim().toLowerCase() === cleanEmail);
      if (matches.length === 0) {
        clearSessionCookie(res, SUB_COOKIE_NAME);
        return res.json({ status: 'none', plan: null });
      }
      const sorted = matches.sort((a, b) => {
        if (a.status === 'approved' && b.status !== 'approved') return -1;
        if (b.status === 'approved' && a.status !== 'approved') return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      const sub = sorted[0];
      let downloadToken = null;
      if (sub.status === 'approved') {
        downloadToken = issueSubscriptionCookie(res, cleanEmail, sub.planPrice);
      } else {
        clearSessionCookie(res, SUB_COOKIE_NAME);
      }
      return res.json({ status: sub.status, plan: sub.planPrice, downloadToken });
    }
  } catch (e) {
    console.error('Subscription check exception:', e.message);
    res.status(500).json({ error: 'Failed to check subscription status' });
  }
});

// POST /api/subscription/init (rate-limited)
app.post('/api/subscription/init', subCheckoutLimiter, async (req, res) => {
  if (!USE_SUPABASE) {
    return res.json({ useSupabase: false });
  }
  const { fileName } = req.body || {};
  if (!fileName) return res.status(400).json({ error: 'fileName is required' });
  
  const ext = path.extname(String(fileName)).toLowerCase();
  const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
  if (!allowed.includes(ext)) {
    return res.status(400).json({ error: 'Only PNG, JPG, JPEG, WEBP allowed.' });
  }
  
  try {
    const storagePath = `screenshots/${uuidv4()}${ext}`;
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
    const command = new PutObjectCommand({
      Bucket: B2_BUCKET_NAME,
      Key: storagePath,
      ContentType: 'image/jpeg',
    });
    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
    return res.json({
      useSupabase: true,
      signedUrl,
      storagePath,
    });
  } catch (e) {
    console.error('Subscription init error:', e.message);
    res.status(500).json({ error: 'Failed to initialize payment upload' });
  }
});

// POST /api/subscription/finalize (rate-limited, server-enforced catalog pricing & pending status)
app.post('/api/subscription/finalize', subCheckoutLimiter, async (req, res) => {
  const { name, email, planPrice, storagePath, status, paymentStatus } = req.body || {};
  if (!name || !email || !storagePath) {
    return res.status(400).json({ error: 'name, email, and storagePath are required' });
  }
  // Reject forged pricing or forged paid status
  if (planPrice !== undefined && Number(planPrice) !== ACTIVE_PLAN_PRICE) {
    return res.status(400).json({ error: 'Invalid plan price' });
  }
  if (status || paymentStatus) {
    return res.status(400).json({ error: 'Payment status cannot be set by client' });
  }
  const cleanPath = String(storagePath).trim();
  if (!cleanPath.startsWith('screenshots/') || cleanPath.includes('..')) {
    return res.status(400).json({ error: 'Invalid screenshot path' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanName = String(name).trim().slice(0, 100);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Valid email is required' });
  }
  
  try {
    // Reject replayed screenshot path from another submission
    const { data: replayRow } = await supabase
      .from('subscriptions')
      .select('email')
      .eq('screenshot_path', cleanPath)
      .maybeSingle();
    if (replayRow && replayRow.email !== cleanEmail) {
      return res.status(400).json({ error: 'Duplicate payment screenshot rejected' });
    }

    const { data, error } = await supabase
      .from('subscriptions')
      .upsert({
        id: uuidv4(),
        name: cleanName,
        email: cleanEmail,
        plan_price: ACTIVE_PLAN_PRICE,
        screenshot_path: cleanPath,
        status: 'pending',
        created_at: new Date().toISOString(),
      }, { onConflict: 'email' })
      .select('id, status, plan_price')
      .single();
      
    if (error) {
      console.error('Subscription finalize error:', error.message);
      return res.status(500).json({ error: 'Failed to submit payment verification' });
    }
    return res.json({ success: true, data });
  } catch (e) {
    console.error('Subscription finalize exception:', e.message);
    res.status(500).json({ error: 'Failed to submit payment verification' });
  }
});

// POST /api/subscription/upload-local (rate-limited, local fallback, server-enforced pricing)
app.post('/api/subscription/upload-local', subCheckoutLimiter, (req, res, next) => {
  if (USE_SUPABASE) return res.status(400).json({ error: 'Local upload not supported in cloud mode' });
  uploadScreenshot.single('file')(req, res, next);
}, (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file provided' });
  const { name, email, planPrice, status, paymentStatus } = req.body || {};
  if (!name || !email) {
    if (req.file.path) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'name and email are required' });
  }
  if (planPrice !== undefined && Number(planPrice) !== ACTIVE_PLAN_PRICE) {
    if (req.file.path) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Invalid plan price' });
  }
  if (status || paymentStatus) {
    if (req.file.path) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Payment status cannot be set by client' });
  }
  
  const db = readDB();
  const sub = {
    id: uuidv4(),
    name: String(name).trim().slice(0, 100),
    email: String(email).trim().toLowerCase(),
    planPrice: ACTIVE_PLAN_PRICE,
    filename: req.file.filename,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  
  db.subscriptions = (db.subscriptions || []).filter(s => s.email !== sub.email);
  db.subscriptions.push(sub);
  writeDB(db);
  res.json({ success: true, data: { id: sub.id, status: sub.status, planPrice: sub.planPrice } });
});

// GET /api/admin/subscriptions (protected)
app.get('/api/admin/subscriptions', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) return res.status(500).json({ error: error.message });
      
      const subs = [];
      const { GetObjectCommand } = require('@aws-sdk/client-s3');
      const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
      
      for (const row of (data || [])) {
        let screenshotUrl = '';
        if (row.screenshot_path) {
          try {
            const command = new GetObjectCommand({
              Bucket: B2_BUCKET_NAME,
              Key: row.screenshot_path,
            });
            screenshotUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
          } catch (err) {
            console.warn(`Failed to sign screenshot path: ${row.screenshot_path}`, err.message);
          }
        }
        subs.push({
          id: row.id,
          name: row.name,
          email: row.email,
          planPrice: row.plan_price,
          screenshotPath: row.screenshot_path,
          screenshotUrl: screenshotUrl,
          status: row.status,
          createdAt: row.created_at,
          approvedAt: row.approved_at,
        });
      }
      return res.json(subs);
    } else {
      const db = readDB();
      const subs = db.subscriptions || [];
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const result = subs.map(sub => ({
        ...sub,
        planPrice: sub.planPrice,
        createdAt: sub.createdAt,
        screenshotUrl: `${baseUrl}/uploads/screenshots/${sub.filename}`,
      }));
      result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return res.json(result);
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/admin/subscriptions/approve/:id (protected)
app.post('/api/admin/subscriptions/approve/:id', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('subscriptions')
        .update({ status: 'approved', approved_at: new Date().toISOString() })
        .eq('id', req.params.id)
        .select()
        .single();
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ success: true, data });
    } else {
      const db = readDB();
      const idx = db.subscriptions.findIndex(s => s.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Subscription not found' });
      db.subscriptions[idx].status = 'approved';
      db.subscriptions[idx].approvedAt = new Date().toISOString();
      writeDB(db);
      return res.json({ success: true, data: db.subscriptions[idx] });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/admin/subscriptions/reject/:id (protected)
app.post('/api/admin/subscriptions/reject/:id', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('subscriptions')
        .update({ status: 'rejected' })
        .eq('id', req.params.id)
        .select()
        .single();
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ success: true, data });
    } else {
      const db = readDB();
      const idx = db.subscriptions.findIndex(s => s.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Subscription not found' });
      db.subscriptions[idx].status = 'rejected';
      writeDB(db);
      return res.json({ success: true, data: db.subscriptions[idx] });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/admin/subscriptions/:id (protected)
app.delete('/api/admin/subscriptions/:id', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data: sub, error: fetchErr } = await supabase
        .from('subscriptions')
        .select('screenshot_path')
        .eq('id', req.params.id)
        .single();
      if (fetchErr || !sub) return res.status(404).json({ error: 'Subscription not found' });
      
      if (s3Client && sub.screenshot_path) {
        try {
          const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
          const command = new DeleteObjectCommand({
            Bucket: B2_BUCKET_NAME,
            Key: sub.screenshot_path,
          });
          await s3Client.send(command);
        } catch (err) {
          console.warn(`Screenshot file ${sub.screenshot_path} not found in B2 during deletion.`, err.message);
        }
      }
      await supabase.from('subscriptions').delete().eq('id', req.params.id);
      return res.json({ success: true, id: req.params.id });
    } else {
      const db = readDB();
      const idx = db.subscriptions.findIndex(s => s.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Subscription not found' });
      
      const filePath = path.join(SCREENSHOTS_DIR, db.subscriptions[idx].filename);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      
      db.subscriptions.splice(idx, 1);
      writeDB(db);
      return res.json({ success: true, id: req.params.id });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PRODUCT AUTHORIZATION CODES
// ─────────────────────────────────────────────────────────────────────────────

function generateProductCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const genPart = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `LIM-${genPart()}-${genPart()}`;
}

// GET /api/admin/product-codes (protected)
app.get('/api/admin/product-codes', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('product_codes')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) return res.status(500).json({ error: error.message });
      return res.json(data || []);
    } else {
      const db = readDB();
      const codes = db.productCodes || [];
      codes.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return res.json(codes);
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/admin/product-codes/generate (protected)
app.post('/api/admin/product-codes/generate', requireAuth, async (req, res) => {
  const code = generateProductCode();
  const id = uuidv4();
  const createdAt = new Date().toISOString();
  
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('product_codes')
        .insert({
          id,
          code,
          status: 'active',
          created_at: createdAt
        })
        .select()
        .single();
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ success: true, data });
    } else {
      const db = readDB();
      db.productCodes = db.productCodes || [];
      const newCode = {
        id,
        code,
        status: 'active',
        createdAt
      };
      db.productCodes.push(newCode);
      writeDB(db);
      return res.json({ success: true, data: newCode });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/admin/product-codes/:id (protected)
app.delete('/api/admin/product-codes/:id', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { error } = await supabase
        .from('product_codes')
        .delete()
        .eq('id', req.params.id);
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ success: true, id: req.params.id });
    } else {
      const db = readDB();
      db.productCodes = db.productCodes || [];
      const idx = db.productCodes.findIndex(c => c.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Product code not found' });
      db.productCodes.splice(idx, 1);
      writeDB(db);
      return res.json({ success: true, id: req.params.id });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/subscription/verify-code (rate-limited, sets signed HttpOnly cookie)
app.post('/api/subscription/verify-code', codeVerifyLimiter, async (req, res) => {
  const { email, code } = req.body || {};
  if (!email || !code) return res.status(400).json({ error: 'email and code are required' });
  
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanCode = String(code).trim().toUpperCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Valid email is required' });
  }
  
  try {
    if (USE_SUPABASE) {
      const { data: codeRow, error: codeErr } = await supabase
        .from('product_codes')
        .select('*')
        .eq('code', cleanCode)
        .eq('status', 'active')
        .maybeSingle();
        
      if (codeErr || !codeRow) {
        return res.status(400).json({ error: 'Invalid or already used product code' });
      }
      
      const now = new Date().toISOString();
      await supabase
        .from('product_codes')
        .update({
          status: 'used',
          used_by: cleanEmail,
          used_at: now
        })
        .eq('id', codeRow.id);
        
      const { data: subData, error: subErr } = await supabase
        .from('subscriptions')
        .upsert({
          id: uuidv4(),
          name: 'Product Owner',
          email: cleanEmail,
          plan_price: ACTIVE_PLAN_PRICE,
          screenshot_path: `product-code: ${cleanCode}`,
          status: 'approved',
          created_at: now,
          approved_at: now
        }, { onConflict: 'email' })
        .select('id, status, plan_price')
        .single();
        
      if (subErr) {
        console.error('Verify code error:', subErr.message);
        return res.status(500).json({ error: 'Failed to verify product code' });
      }
      const downloadToken = issueSubscriptionCookie(res, cleanEmail, ACTIVE_PLAN_PRICE);
      return res.json({ success: true, data: subData, downloadToken });
    } else {
      const db = readDB();
      db.productCodes = db.productCodes || [];
      const idx = db.productCodes.findIndex(c => c.code === cleanCode && c.status === 'active');
      if (idx === -1) return res.status(400).json({ error: 'Invalid or already used product code' });
      
      const now = new Date().toISOString();
      db.productCodes[idx].status = 'used';
      db.productCodes[idx].usedBy = cleanEmail;
      db.productCodes[idx].usedAt = now;
      
      db.subscriptions = db.subscriptions || [];
      const subIdx = db.subscriptions.findIndex(s => s.email === cleanEmail);
      const newSub = {
        id: subIdx !== -1 ? db.subscriptions[subIdx].id : uuidv4(),
        name: 'Product Owner',
        email: cleanEmail,
        planPrice: ACTIVE_PLAN_PRICE,
        filename: 'product-code',
        screenshotUrl: 'product-code',
        status: 'approved',
        createdAt: subIdx !== -1 ? db.subscriptions[subIdx].createdAt : now,
        approvedAt: now
      };
      
      if (subIdx !== -1) {
        db.subscriptions[subIdx] = newSub;
      } else {
        db.subscriptions.push(newSub);
      }
      
      writeDB(db);
      const downloadToken = issueSubscriptionCookie(res, cleanEmail, ACTIVE_PLAN_PRICE);
      return res.json({ success: true, data: { id: newSub.id, status: newSub.status, planPrice: newSub.planPrice }, downloadToken });
    }
  } catch (e) {
    console.error('Verify code exception:', e.message);
    res.status(500).json({ error: 'Failed to verify product code' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// REVIEWS
// ─────────────────────────────────────────────────────────────────────────────

const reviewLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: 'reviews' });

// GET /api/reviews (public — strips customer email PII!)
app.get('/api/reviews', async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('reviews')
        .select('id, name, rating, content, image_path, created_at')
        .order('created_at', { ascending: false });
        
      if (error) {
        console.error('Reviews fetch error:', error.message);
        return res.status(500).json({ error: 'Failed to load reviews' });
      }
      
      const { GetObjectCommand } = require('@aws-sdk/client-s3');
      const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
      
      const results = [];
      for (const row of (data || [])) {
        let imageUrl = null;
        if (row.image_path) {
          try {
            const command = new GetObjectCommand({
              Bucket: B2_BUCKET_NAME,
              Key: row.image_path,
            });
            imageUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
          } catch (err) {
            console.warn(`Failed to sign review image path: ${row.image_path}`, err.message);
          }
        }
        results.push({
          id: row.id,
          name: row.name,
          rating: row.rating,
          content: row.content,
          imageUrl,
          createdAt: row.created_at
        });
      }
      return res.json(results);
    } else {
      const db = readDB();
      const reviews = db.reviews || [];
      const sorted = [...reviews].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      
      const results = sorted.map(r => ({
        id: r.id,
        name: r.name,
        rating: r.rating,
        content: r.content,
        imageUrl: r.filename ? `${baseUrl}/uploads/reviews/${r.filename}` : null,
        createdAt: r.createdAt
      }));
      return res.json(results);
    }
  } catch (e) {
    console.error('Reviews exception:', e.message);
    res.status(500).json({ error: 'Failed to load reviews' });
  }
});

// GET /api/admin/reviews (protected — includes email for admin moderation)
app.get('/api/admin/reviews', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('reviews')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        console.error('Admin reviews error:', error.message);
        return res.status(500).json({ error: 'Failed to load reviews' });
      }
      const { GetObjectCommand } = require('@aws-sdk/client-s3');
      const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
      const results = [];
      for (const row of (data || [])) {
        let imageUrl = null;
        if (row.image_path) {
          try {
            const command = new GetObjectCommand({ Bucket: B2_BUCKET_NAME, Key: row.image_path });
            imageUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
          } catch {}
        }
        results.push({ id: row.id, name: row.name, email: row.email, rating: row.rating, content: row.content, imageUrl, createdAt: row.created_at });
      }
      return res.json(results);
    }
    const db = readDB();
    const sorted = [...(db.reviews || [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    return res.json(sorted.map(r => ({
      id: r.id, name: r.name, email: r.email, rating: r.rating, content: r.content,
      imageUrl: r.filename ? `${baseUrl}/uploads/reviews/${r.filename}` : null, createdAt: r.createdAt
    })));
  } catch (e) {
    console.error('Admin reviews exception:', e.message);
    res.status(500).json({ error: 'Failed to load reviews' });
  }
});

// POST /api/reviews/init (rate-limited)
app.post('/api/reviews/init', reviewLimiter, async (req, res) => {
  if (!USE_SUPABASE) return res.json({ useSupabase: false });
  const { filename, contentType } = req.body || {};
  if (!filename || !contentType) return res.status(400).json({ error: 'filename and contentType are required' });
  
  const ext = path.extname(String(filename)).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    return res.status(400).json({ error: 'Only PNG, JPG, JPEG, WEBP allowed.' });
  }
  const fileKey = `reviews/${uuidv4()}${ext}`;
  
  try {
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
    
    const command = new PutObjectCommand({
      Bucket: B2_BUCKET_NAME,
      Key: fileKey,
      ContentType: contentType,
    });
    
    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 900 });
    return res.json({ useSupabase: true, uploadUrl, storagePath: fileKey });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/reviews/finalize (rate-limited)
app.post('/api/reviews/finalize', reviewLimiter, async (req, res) => {
  const { name, email, rating, content, storagePath } = req.body || {};
  if (!name || !email || !content) {
    return res.status(400).json({ error: 'name, email, and content are required' });
  }
  if (storagePath) {
    const cleanPath = String(storagePath).trim();
    if (!cleanPath.startsWith('reviews/') || cleanPath.includes('..')) {
      return res.status(400).json({ error: 'Invalid review image path' });
    }
  }
  
  const cleanEmail = email.trim().toLowerCase();
  const numRating = rating ? Number(rating) : 5;
  const id = uuidv4();
  const now = new Date().toISOString();
  
  try {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from('reviews')
        .insert({
          id,
          name,
          email: cleanEmail,
          rating: numRating,
          content,
          image_path: storagePath || null,
          created_at: now
        })
        .select()
        .single();
        
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ success: true, data });
    } else {
      const db = readDB();
      db.reviews = db.reviews || [];
      const newReview = {
        id,
        name,
        email: cleanEmail,
        rating: numRating,
        content,
        filename: storagePath || null,
        createdAt: now
      };
      db.reviews.push(newReview);
      writeDB(db);
      return res.json({ success: true, data: newReview });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/reviews/upload-local (rate-limited)
app.post('/api/reviews/upload-local', reviewLimiter, (req, res, next) => {
  if (USE_SUPABASE) return res.status(400).json({ error: 'Local upload not supported in Supabase mode' });
  uploadReviewImage.single('file')(req, res, next);
}, (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file provided' });
  return res.json({ storagePath: req.file.filename });
});

// DELETE /api/admin/reviews/:id (protected)
app.delete('/api/admin/reviews/:id', requireAuth, async (req, res) => {
  try {
    if (USE_SUPABASE) {
      const { data: rev, error: fetchErr } = await supabase
        .from('reviews')
        .select('image_path')
        .eq('id', req.params.id)
        .maybeSingle();
        
      if (fetchErr || !rev) {
        return res.status(404).json({ error: 'Review not found' });
      }
      
      if (rev.image_path) {
        try {
          const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
          const command = new DeleteObjectCommand({
            Bucket: B2_BUCKET_NAME,
            Key: rev.image_path,
          });
          await s3Client.send(command);
        } catch (err) {
          console.warn(`Review file ${rev.image_path} not found in B2 during deletion.`, err.message);
        }
      }
      
      const { error: delErr } = await supabase
        .from('reviews')
        .delete()
        .eq('id', req.params.id);
        
      if (delErr) return res.status(500).json({ error: delErr.message });
      return res.json({ success: true, id: req.params.id });
    } else {
      const db = readDB();
      db.reviews = db.reviews || [];
      const idx = db.reviews.findIndex(r => r.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Review not found' });
      
      if (db.reviews[idx].filename) {
        const filePath = path.join(REVIEWS_DIR, db.reviews[idx].filename);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
      
      db.reviews.splice(idx, 1);
      writeDB(db);
      return res.json({ success: true, id: req.params.id });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


// ─────────────────────────────────────────────────────────────────────────────


// ─────────────────────────────────────────────────────────────────────────────
// HEALTH CHECK (used by keep-alive self-ping — no internal uptime/host leaks)
// ─────────────────────────────────────────────────────────────────────────────
app.get('/api/health', (_, res) => {
  res.json({ status: 'ok' });
});

// ─────────────────────────────────────────────────────────────────────────────
// ERROR HANDLER
// ─────────────────────────────────────────────────────────────────────────────
app.use((err, _, res, __) => {
  if (err.code === 'LIMIT_FILE_SIZE')
    return res.status(400).json({ error: 'File too large. Maximum is 500 MB.' });
  res.status(400).json({ error: 'Bad request' });
});

// ─────────────────────────────────────────────────────────────────────────────
// START
// ─────────────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('  🚀  Lightinmotion Server');
  console.log(`  📡  http://localhost:${PORT}`);
  console.log(`  📦  Storage  : ${USE_SUPABASE ? '☁️  Supabase' : '💾  Local disk (dev mode)'}`);
  console.log('');

  // ── Keep-Alive Self-Ping (prevents Render free tier from sleeping) ──
  const RENDER_URL = process.env.RENDER_EXTERNAL_URL || 'https://website-x8xr.onrender.com';
  if (process.env.RENDER || (RENDER_URL && RENDER_URL.includes('onrender.com'))) {
    const PING_INTERVAL = 14 * 60 * 1000; // 14 minutes
    setInterval(async () => {
      try {
        const res = await fetch(`${RENDER_URL}/api/health`);
        console.log(`  💓  Keep-alive ping: ${res.status} @ ${new Date().toISOString()}`);
      } catch (err) {
        console.warn(`  ⚠️  Keep-alive ping failed: ${err.message}`);
      }
    }, PING_INTERVAL);
    console.log(`  💓  Keep-alive enabled — pinging every 14 min`);
  }
});
