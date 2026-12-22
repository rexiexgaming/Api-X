'use strict';

// عميل صغير لبوابة ابن الهيثم. مفيش أي تخزين: كل نداء بيعمل login من جديد وبيخلص.

const BASE = (process.env.PORTAL_BASE || 'http://stda.minia.edu.eg').replace(/\/+$/, '');
const TIMEOUT_MS = Number(process.env.PORTAL_TIMEOUT_MS || 25000);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

class PortalError extends Error {
  constructor(message, opts = {}) {
    super(message);
    this.name = 'PortalError';
    this.httpStatus = opts.httpStatus || 502;
    this.code = opts.code || 'PORTAL_ERROR';
    this.portalMessage = opts.portalMessage || '';
  }
}

function clean(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
}

function baseHeaders() {
  return {
    'User-Agent': UA,
    'Accept': 'application/json, text/javascript, */*; q=0.01',
    'Accept-Language': 'ar,en;q=0.9',
    'X-Requested-With': 'XMLHttpRequest',
    'Origin': BASE,
    'Referer': BASE + '/',
  };
}

function readSetCookies(res) {
  const out = {};
  let list = [];
  if (typeof res.headers.getSetCookie === 'function') list = res.headers.getSetCookie();
  else if (res.headers.get('set-cookie')) list = [res.headers.get('set-cookie')];
  for (const raw of list) {
    const pair = String(raw).split(';')[0];
    const i = pair.indexOf('=');
    if (i > 0) out[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  }
  return out;
}

async function post(pathname, form, cookie) {
  let res;
  try {
    res = await fetch(BASE + pathname, {
      method: 'POST',
      headers: {
        ...baseHeaders(),
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: new URLSearchParams(form),
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new PortalError('تعذر الوصول لبوابة الكلية. اتأكد إن البوابة شغالة وإن الشبكة بتوصلك لها.', { httpStatus: 504, code: 'NETWORK' });
  }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = null; }
  return { status: res.status, text, data, cookies: readSetCookies(res) };
}

// POST /Portallogin  UserName + Password (الاتنين الرقم القومي لأغلب الطلبة)
// بيرجع [{ Message, Link }] وبيحط كوكي PortalStudentUserID
async function login(nationalId, password) {
  const { data, cookies } = await post('/Portallogin', { UserName: nationalId, Password: password });
  const entry = Array.isArray(data) ? data[0] : data;
  const message = clean(entry && entry.Message);
  let session = '';
  for (const [name, value] of Object.entries(cookies)) {
    if (name.toLowerCase() === 'portalstudentuserid') session = value;
  }
  if (!session) {
    throw new PortalError(message || 'فشل تسجيل الدخول للبوابة', { httpStatus: 401, code: 'AUTH_FAILED', portalMessage: message });
  }
  return { cookie: 'PortalStudentUserID=' + session, message, link: (entry && entry.Link) || '/' };
}

// POST /PortalgetJCI  param0 = class, param1 = method, param2 = JSON string
async function jci(cookie, param0, param1, param2) {
  const { status, data, text } = await post('/PortalgetJCI', {
    param0,
    param1,
    param2: JSON.stringify(param2 || {}),
  }, cookie);
  if (status >= 400 || data === null) {
    const portalMessage = clean(data && (data.error || data.Message)) || clean(text);
    throw new PortalError(portalMessage || 'رد غير مفهوم من البوابة', { httpStatus: 502, code: 'PORTAL_REJECTED', portalMessage });
  }
  return data;
}

module.exports = { BASE, PortalError, login, jci, clean };
