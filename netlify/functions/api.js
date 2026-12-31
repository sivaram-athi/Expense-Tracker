'use strict';

const crypto = require('node:crypto');
const { MongoClient, ObjectId } = require('mongodb');

const COOKIE = 'sid';
const SESSION_SECONDS = 8 * 60 * 60;
let clientPromise;

function json(statusCode, data, headers = {}) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
    body: JSON.stringify(data),
  };
}

function secret() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must be set to a random value at least 32 characters long.');
  }
  return process.env.SESSION_SECRET;
}

async function collection() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not configured.');
  clientPromise ||= new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 }).connect();
  const client = await clientPromise;
  return client.db('expense_tracker').collection('personal_expenses');
}

function sign(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('hex');
}

function makeCookie(id, name) {
  const payload = Buffer.from(JSON.stringify({ id, name, exp: Date.now() + SESSION_SECONDS * 1000 })).toString('base64url');
  const value = `${payload}.${sign(payload)}`;
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_SECONDS}${secure}`;
}

function readSession(event) {
  const cookies = event.headers.cookie || event.headers.Cookie || '';
  const raw = cookies.split(';').map(x => x.trim()).find(x => x.startsWith(`${COOKIE}=`));
  if (!raw) return null;
  const value = raw.slice(COOKIE.length + 1), dot = value.lastIndexOf('.');
  if (dot < 1) return null;
  const payload = value.slice(0, dot), supplied = value.slice(dot + 1), expected = sign(payload);
  const a = Buffer.from(supplied), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return s && typeof s.id === 'string' && typeof s.name === 'string' && s.exp > Date.now() ? s : null;
  } catch { return null; }
}

function body(event) {
  try {
    const value = JSON.parse(event.body || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch { throw new Error('Invalid request body.'); }
}

function validate(d) {
  const category = String(d.category || '').trim(), title = String(d.title || category).trim();
  const note = String(d.note || '').trim(), date = String(d.date || ''), amount = Number(d.amount);
  const type = d.type || 'expense', payment = String(d.payment || 'Other').trim();
  if (!category || category.length > 80 || !title || title.length > 100 || note.length > 300 || payment.length > 40 || !['income', 'expense'].includes(type)) throw new Error('Check entry details.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Check the date.');
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001) throw new Error('Enter a positive amount with up to two decimals.');
  return { title, category, note, date, amount: Math.round(amount * 100) / 100, type, payment };
}

function validateBudgets(d) {
  if (Object.keys(d).length > 100) throw new Error('Invalid budgets.');
  const out = {};
  for (const [key, value] of Object.entries(d)) {
    const n = Number(value);
    if (!key.trim() || key.length > 80 || !Number.isFinite(n) || n < 0 || n > 100000000) throw new Error('Budget amounts must be non-negative numbers.');
    out[key] = Math.round(n * 100) / 100;
  }
  return out;
}

function routePath(event) {
  const raw = event.rawUrl || `https://${event.headers.host || 'localhost'}${event.path || '/'}`;
  let path = new URL(raw).pathname;
  path = path.replace(/^\/.netlify\/functions\/api(?=\/|$)/, '');
  path = path.replace(/^\/api(?=\/|$)/, '');
  return path || '/';
}

exports.handler = async event => {
  try {
    const path = routePath(event), method = event.httpMethod;
    const s = readSession(event);
    const db = await collection();
    if (path === '/session' && method === 'GET') return json(200, { user: s?.name || null });

    if ((path === '/signup' || path === '/login') && method === 'POST') {
      const d = body(event), name = typeof d.username === 'string' ? d.username.trim().toLowerCase() : '';
      const password = typeof d.password === 'string' ? d.password : '';
      if (!/^[a-z0-9_.-]{3,40}$/.test(name) || password.length < 12 || password.length > 128) return json(400, { error: 'Use a 3-40 character username and a 12-128 character password.' });
      const id = `user:${name}`;
      if (path === '/signup') {
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = await new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (err, key) => err ? reject(err) : resolve(key.toString('hex'))));
        try { await db.insertOne({ _id: id, kind: 'user', name, salt, hash }); }
        catch (e) { if (e.code === 11000) return json(409, { error: 'Username already exists' }); throw e; }
        return json(201, { user: name }, { 'Set-Cookie': makeCookie(id, name) });
      }
      const u = await db.findOne({ _id: id, kind: 'user' });
      const key = await new Promise((resolve, reject) => crypto.scrypt(password, u?.salt || '00000000000000000000000000000000', 64, (err, result) => err ? reject(err) : resolve(result)));
      const correct = u && crypto.timingSafeEqual(key, Buffer.from(u.hash, 'hex'));
      if (!correct) return json(401, { error: 'Invalid username or password' });
      return json(200, { user: name }, { 'Set-Cookie': makeCookie(id, name) });
    }

    if (path === '/logout' && method === 'POST') {
      return json(200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}` });
    }
    if (!s) return json(401, { error: 'Please sign in' });

    if (path === '/budgets') {
      const id = `budget:${s.id}`;
      if (method === 'GET') {
        const doc = await db.findOne({ _id: id, userId: s.id, kind: 'budget' });
        return json(200, { budgets: doc?.values || {} });
      }
      if (method === 'PUT') {
        const values = validateBudgets(body(event));
        await db.updateOne({ _id: id, userId: s.id, kind: 'budget' }, { $set: { values, userId: s.id, kind: 'budget' } }, { upsert: true });
        return json(200, { budgets: values });
      }
      return json(405, { error: 'Method not allowed' });
    }

    const match = path.match(/^\/expenses(?:\/([a-f0-9]{24}))?$/);
    if (!match) return json(404, { error: 'Not found' });
    const id = match[1];
    if (method === 'GET' && !id) {
      const items = await db.find({ userId: s.id, kind: { $ne: 'budget' } }).sort({ date: -1 }).limit(5000).toArray();
      return json(200, { mode: 'atlas', items });
    }
    if (method === 'POST' && !id) {
      const item = { ...validate(body(event)), userId: s.id };
      item._id = (await db.insertOne(item)).insertedId;
      return json(201, item);
    }
    if (id && method === 'PUT') {
      const result = await db.updateOne({ _id: new ObjectId(id), userId: s.id, kind: { $ne: 'budget' } }, { $set: validate(body(event)) });
      return result.matchedCount ? json(200, { ok: true }) : json(404, { error: 'Entry not found' });
    }
    if (id && method === 'DELETE') {
      const result = await db.deleteOne({ _id: new ObjectId(id), userId: s.id, kind: { $ne: 'budget' } });
      return result.deletedCount ? json(200, { ok: true }) : json(404, { error: 'Entry not found' });
    }
    return json(405, { error: 'Method not allowed' });
  } catch (e) {
    console.error('API request failed:', e.message);
    const status = e.message === 'Invalid request body.' || e.message.startsWith('Check ') || e.message.startsWith('Enter ') || e.message.startsWith('Budget ') ? 400 : 500;
    return json(status, { error: status === 400 ? e.message : 'The service is temporarily unavailable. Check the Netlify function logs.' });
  }
};
