"use strict";
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { Pool } = require('pg');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));

const allowedOrigins = String(process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',').map(x => x.trim()).filter(Boolean);

app.use(cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error('Origen no autorizado por CORS.'));
  },
  methods: Array.of('GET', 'POST', 'PUT', 'OPTIONS'),
  allowedHeaders: Array.of('Content-Type', 'Authorization')
}));

app.use(express.json({ limit: '12mb' }));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

const PORT = Number(process.env.PORT || 3000);
const SEED = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf8'));
const caseSeedPath = path.join(__dirname, 'service-cases-seed.json');
const CASE_SEED = fs.existsSync(caseSeedPath) ? JSON.parse(fs.readFileSync(caseSeedPath, 'utf8')) : Array.of();

const ROLE_FIELDS = {
  ventas: Array.of('pronostico', 'ventasReales'),
  produccion: Array.of('produccion', 'capacidadProduccionMaxima'),
  logistica: Array.of('inventario', 'capacidad'),
  servicio: Array.of()
};

const scrypt = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex');
function makePassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scrypt(password, salt)}`;
}
function verifyPassword(password, encoded) {
  const parts = String(encoded).split('$');
  const algo = parts.at(0), salt = parts.at(1), hash = parts.at(2);
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const actual = Buffer.from(scrypt(password, salt), 'hex');
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
const sha = x => crypto.createHash('sha256').update(x).digest('hex');
function safeUser(u) {
  return { id: u.id, username: u.username, fullName: u.full_name, role: u.role };
}

async function init() {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  const adminUser = String(process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  const adminPass = String(process.env.ADMIN_PASSWORD || '');
  const adminName = String(process.env.ADMIN_FULL_NAME || 'Administrador EURO-SMART');
  if (!adminPass || adminPass.length < 12) {
    throw new Error('Configura ADMIN_PASSWORD con mínimo 12 caracteres antes de iniciar el servidor.');
  }
  await pool.query(
    'INSERT INTO users(username,full_name,password_hash,role) VALUES($1,$2,$3,$4) ON CONFLICT(username) DO NOTHING',
    Array.of(adminUser, adminName, makePassword(adminPass), 'admin')
  );
  for (const m of SEED.months) {
    await pool.query(
      'INSERT INTO monthly_snapshots(month,data,note,source,version) VALUES($1,$2::jsonb,$3,$4,1) ON CONFLICT(month) DO NOTHING',
      Array.of(m.month, JSON.stringify(m.data), m.note || '', m.source || 'Carga inicial')
    );
  }
  await pool.query(
    'INSERT INTO app_settings(id,data) VALUES(1,$1::jsonb) ON CONFLICT(id) DO NOTHING',
    Array.of(JSON.stringify(SEED.settings))
  );
  const casesCount = await pool.query('SELECT COUNT(*)::int AS n FROM service_cases');
  if (casesCount.rows.at(0).n === 0) {
    for (const c of CASE_SEED) {
      await pool.query(
        'INSERT INTO service_cases(id,period,data,version) VALUES($1,$2,$3::jsonb,1) ON CONFLICT(id) DO NOTHING',
        Array.of(c.id, c.period, JSON.stringify(c))
      );
    }
  }
  await pool.query('DELETE FROM sessions WHERE expires_at<NOW()');
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Intenta más tarde.' }
});

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: true, service: 'EURO-SMART CEDI 4.4 API + Gemini AI' });
  } catch (e) {
    res.status(503).json({ ok: false, database: false, error: 'Base de datos no disponible' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!username || !password) return res.status(400).json({ error: 'Ingresa usuario y contraseña.' });
    const q = await pool.query('SELECT * FROM users WHERE username=$1 AND active=TRUE', Array.of(username));
    if (!q.rowCount || !verifyPassword(password, q.rows.at(0).password_hash)) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    }
    const user = q.rows.at(0);
    const token = crypto.randomBytes(40).toString('base64url');
    const expires = new Date(Date.now() + 12 * 60 * 60 * 1000);
    await pool.query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)', Array.of(sha(token), user.id, expires));
    res.json({ token, expiresAt: expires.toISOString(), user: safeUser(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'No fue posible iniciar sesión.' });
  }
});

async function requireAuth(req, res, next) {
  try {
    const token = String(req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Inicia sesión para continuar.' });
    const q = await pool.query(
      'SELECT u.id,u.username,u.full_name,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>NOW() AND u.active=TRUE',
      Array.of(sha(token))
    );
    if (!q.rowCount) return res.status(401).json({ error: 'Sesión vencida o inválida. Vuelve a ingresar.' });
    req.user = q.rows.at(0);
    req.tokenHash = sha(token);
    next();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error validando sesión.' });
  }
}

const adminOnly = (req, res, next) => req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'Esta acción requiere perfil Administrador.' });

app.post('/api/auth/logout', requireAuth, async (req, res) => {
  await pool.query('DELETE FROM sessions WHERE token_hash=$1', Array.of(req.tokenHash));
  res.json({ ok: true });
});

app.get('/api/bootstrap', requireAuth, async (req, res) => {
  try {
    const results = await Promise.all(Array.of(
      pool.query('SELECT month,data,note,source,version,updated_at,updated_by FROM monthly_snapshots ORDER BY month'),
      pool.query('SELECT data FROM app_settings WHERE id=1'),
      pool.query('SELECT a.month,a.action,a.detail,a.created_at,u.full_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 20')
    ));
    const months = results.at(0), settings = results.at(1), logs = results.at(2);
    const names = await pool.query('SELECT id,full_name FROM users');
    const userMap = new Map(names.rows.map(x => Array.of(String(x.id), x.full_name)));
    res.json({
      user: safeUser(req.user),
      settings: settings.rows.at(0)?.data || SEED.settings,
      months: months.rows.map(x => ({
        month: x.month,
        data: x.data,
        note: x.note,
        source: x.source,
        version: x.version,
        updatedAt: x.updated_at,
        updatedBy: userMap.get(String(x.updated_by)) || 'Carga inicial'
      })),
      activity: logs.rows.map(x => ({ at: x.created_at, by: x.full_name || 'Sistema', msg: `${x.action} · ${x.month || ''}` }))
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'No fue posible cargar los datos compartidos.' });
  }
});

function validateRows(rows) {
  if (!Array.isArray(rows) || rows.length > 2000) throw new Error('El período debe contener entre 1 y 2.000 referencias.');
  const ids = new Set();
  for (const p of rows) {
    if (!p || typeof p.id !== 'string' || !p.id.trim() || typeof p.producto !== 'string' || !p.producto.trim()) {
      throw new Error('Cada fila debe tener ID y nombre de producto.');
    }
    if (ids.has(p.id)) throw new Error('Hay IDs de fila duplicados.');
    ids.add(p.id);
    for (const f of Array.of('pronostico', 'inventario', 'produccion', 'capacidad')) {
      const n = Number(p[f]);
      if (!Number.isFinite(n) || n < 0) throw new Error(`Valor inválido en ${f} para ${p.producto}.`);
    }
    for (const f of Array.of('ventasReales', 'capacidadProduccionMaxima')) {
      if (p[f] !== null && p[f] !== undefined && p[f] !== '' && (!Number.isFinite(Number(p[f])) || Number(p[f]) < 0)) {
        throw new Error(`Valor inválido en ${f} para ${p.producto}.`);
      }
    }
  }
  if (!rows.length) throw new Error('No se puede guardar un período sin referencias.');
}

function enforceRole(role, oldRows, newRows) {
  if (role === 'admin') return;
  const allowed = ROLE_FIELDS[role] || Array.of();
  const oldMap = new Map(oldRows.map(x => Array.of(x.id, x)));
  if (oldRows.length !== newRows.length) throw new Error('Tu perfil no puede agregar ni eliminar referencias.');
  for (const n of newRows) {
    const o = oldMap.get(n.id);
    if (!o) throw new Error('Tu perfil no puede cambiar la estructura de referencias.');
    if (n.producto !== o.producto) throw new Error('Tu perfil no puede cambiar nombres de productos.');
