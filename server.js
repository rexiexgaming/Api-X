'use strict';

const path = require('node:path');
const express = require('express');
const { getResults, getProfile } = require('./src/service');
const { PortalError } = require('./src/portal');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const API_KEY = (process.env.API_KEY || '').trim();
const WINDOW_MS = Number(process.env.RATE_WINDOW_MS || 5 * 60 * 1000);
const WINDOW_MAX = Number(process.env.RATE_MAX || 30);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '8kb' }));
app.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// حد المعدل: نافذة ثابتة لكل IP، في الذاكرة بس ومش بيتسجل أي حاجة
const hits = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [key, rec] of hits) if (rec.resetAt <= now) hits.delete(key);
}, 60_000).unref();

function rateLimit(req, res, next) {
  const now = Date.now();
  let rec = hits.get(req.ip);
  if (!rec || rec.resetAt <= now) {
    rec = { count: 0, resetAt: now + WINDOW_MS };
    hits.set(req.ip, rec);
  }
  rec.count += 1;
  res.set('X-RateLimit-Limit', String(WINDOW_MAX));
  res.set('X-RateLimit-Remaining', String(Math.max(0, WINDOW_MAX - rec.count)));
  if (rec.count > WINDOW_MAX) {
    const retry = Math.max(1, Math.ceil((rec.resetAt - now) / 1000));
    res.set('Retry-After', String(retry));
    return res.status(429).json({ error: `طلبات كتير. جرب تاني بعد ${Math.ceil(retry / 60)} دقيقة.`, code: 'RATE_LIMITED' });
  }
  return next();
}

function requireKey(req, res, next) {
  if (!API_KEY) return next();
  if ((req.get('x-api-key') || '') !== API_KEY) {
    return res.status(401).json({ error: 'مفتاح غير صالح.', code: 'BAD_API_KEY' });
  }
  return next();
}

const ID_RE = /^\d{14}$/;

function readInput(body, { needPassword }) {
  const nationalId = String((body && body.nationalId) || '').trim();
  const password = body && body.password != null ? String(body.password) : '';
  if (!ID_RE.test(nationalId)) {
    throw new PortalError('الرقم القومي لازم يكون 14 رقم بالظبط.', { httpStatus: 400, code: 'BAD_INPUT' });
  }
  if (password.length > 128) {
    throw new PortalError('الباسورد طويل بشكل غير معقول.', { httpStatus: 400, code: 'BAD_INPUT' });
  }
  if (needPassword && !password) {
    throw new PortalError('البروفايل محتاج الباسورد كمان، مش الرقم القومي بس.', { httpStatus: 400, code: 'PASSWORD_REQUIRED' });
  }
  return { nationalId, password };
}

function fail(res, err) {
  if (err instanceof PortalError) {
    return res.status(err.httpStatus || 502).json({
      error: err.message,
      code: err.code,
      ...(err.portalMessage ? { portalMessage: err.portalMessage } : {}),
    });
  }
  console.error('unexpected error:', err && err.message);
  return res.status(500).json({ error: 'خطأ غير متوقع في السيرفر.', code: 'INTERNAL' });
}

app.post('/api/results', rateLimit, requireKey, async (req, res) => {
  try {
    const { nationalId, password } = readInput(req.body, { needPassword: false });
    res.json(await getResults(nationalId, password));
  } catch (err) { fail(res, err); }
});

app.post('/api/profile', rateLimit, requireKey, async (req, res) => {
  try {
    const { nationalId, password } = readInput(req.body, { needPassword: true });
    res.json(await getProfile(nationalId, password));
  } catch (err) { fail(res, err); }
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, portal: require('./src/portal').BASE, time: new Date().toISOString() });
});

app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'الـbody مش JSON صحيح.', code: 'BAD_JSON' });
  }
  return next(err);
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`minia-portal-api شغال على http://${HOST}:${PORT}`);
    console.log('الواجهة للتجربة: افتح نفس العنوان في المتصفح.');
  });
}

module.exports = app;
