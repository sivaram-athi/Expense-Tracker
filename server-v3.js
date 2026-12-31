'use strict';
const http = require('node:http'), fs = require('node:fs');
const { MongoClient, ObjectId } = require('mongodb');
if (fs.existsSync('.env')) process.loadEnvFile('.env');
const demo = process.env.DEMO === '1', port = Number(process.env.PORT || 3000);
let collection, problem = '', memory = [], budgetMemory = {};
async function initialize() { if (demo) return; if (!process.env.MONGODB_URI) { problem = 'Add MONGODB_URI to .env and restart the server.'; return; } try { const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 }); await client.connect(); collection = client.db('expense_tracker').collection('personal_expenses'); } catch (e) { problem = 'Could not connect to MongoDB Atlas. Check the URI, database user and network access, then restart.'; console.error(problem); } }
function send(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
async function body(req) { let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) throw new Error('Request too large'); } return JSON.parse(raw || '{}'); }
function validate(d) { const category = String(d.category || '').trim(), title = String(d.title || category).trim(), note = String(d.note || '').trim(), date = String(d.date || ''), amount = Number(d.amount), type = d.type || 'expense', payment = String(d.payment || 'Other').trim();  if (!category || category.length > 80 || !title || title.length > 100 || note.length > 300 || payment.length > 40 || !['income','expense'].includes(type)) throw new Error('Check entry details.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) throw new Error('Check the date.'); if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001) throw new Error('Enter a positive amount with up to two decimals.'); return { title, category, note, date, amount: Math.round(amount * 100) / 100, type, payment }; }
function validateBudgets(d) { const out = {}; if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).length > 100) throw new Error('Invalid budgets'); for (const [key, value] of Object.entries(d)) { const n = Number(value); if (!key.trim() || key.length > 80 || !Number.isFinite(n) || n < 0 || n > 100000000) throw new Error('Budget amounts must be non-negative numbers.'); out[key] = Math.round(n * 100) / 100; } return out; }
const crypto = require('node:crypto');
const files = { '/': ['index-v3.html','text/html'], '/auth.js': ['auth.js','text/javascript'], '/app-v2.js': ['app-v2.js','text/javascript'], '/style-v2.css': ['style-v2.css','text/css'], '/react.js': ['node_modules/react/umd/react.production.min.js','text/javascript'], '/react-dom.js': ['node_modules/react-dom/umd/react-dom.production.min.js','text/javascript'] };
const usersDemo = new Map(), budgetsDemo = new Map(), sessions = new Map(), attempts = new Map();
const derive = (password, salt) => new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (err, key) => err ? reject(err) : resolve(key)));
function session(req) { const m = String(req.headers.cookie || '').match(/(?:^|;\s*)sid=([a-f0-9]{64})(?:;|$)/); if (!m) return null; const s = sessions.get(m[1]); if (!s || s.until < Date.now()) { sessions.delete(m[1]); return null; } return { ...s, token: m[1] }; }
function issue(res, id, name) { const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, { id, name, until: Date.now() + 28800000 }); res.setHeader('Set-Cookie', 'sid=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'); }
function rate(req) { const key = req.socket.remoteAddress, now = Date.now(); let a = (attempts.get(key) || []).filter(t => t > now - 600000); if (a.length >= 15) { attempts.set(key, a); return false; } a.push(now); attempts.set(key, a); return true; }
async function api(req, res, url) { const p = url.pathname, s = session(req);
if (problem) return send(res, 503, { error: problem });
if (req.method !== 'GET' && req.headers.origin !== 'http://127.0.0.1:' + port) return send(res, 403, { error: 'Origin not allowed' });
if (p === '/api/session' && req.method === 'GET') return send(res, 200, { user: s ? s.name : null });
if ((p === '/api/signup' || p === '/api/login') && req.method === 'POST') {
if (!rate(req)) return send(res, 429, { error: 'Too many attempts. Try later.' });
const d = await body(req), name = typeof d.username === 'string' ? d.username.trim().toLowerCase() : '', password = typeof d.password === 'string' ? d.password : '';
if (!/^[a-z0-9_.-]{3,40}$/.test(name) || password.length < 12 || password.length > 128) return send(res, 400, { error: 'Use a 3-40 character username and a 12-128 character password.' });
const id = 'user:' + name;
if (p === '/api/signup') {
const salt = crypto.randomBytes(16).toString('hex'), key = await derive(password, salt);
const u = { _id: id, kind: 'user', name, salt, hash: key.toString('hex') };
if (demo) { if (usersDemo.has(id)) return send(res, 409, { error: 'Username already exists' }); usersDemo.set(id, u); }
else { try { await collection.insertOne(u); } catch (e) { if (e.code === 11000) return send(res, 409, { error: 'Username already exists' }); throw e; } }
if (s) sessions.delete(s.token); issue(res, id, name); return send(res, 201, { user: name });
}
const u = demo ? usersDemo.get(id) : await collection.findOne({ _id: id, kind: 'user' });
const key = await derive(password, u ? u.salt : '00000000000000000000000000000000');
if (!u || !crypto.timingSafeEqual(key, Buffer.from(u.hash, 'hex'))) return send(res, 401, { error: 'Invalid username or password' });
if (s) sessions.delete(s.token); issue(res, id, name); return send(res, 200, { user: name });
}
if (p === '/api/logout' && req.method === 'POST') { if (s) sessions.delete(s.token); res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return send(res, 200, { ok: true }); }
if (!s) return send(res, 401, { error: 'Please sign in' });
if (p === '/api/budgets') { const bid = 'budget:' + s.id;
if (req.method === 'GET') { const doc = demo ? null : await collection.findOne({ _id: bid, userId: s.id, kind: 'budget' });
return send(res, 200, { budgets: demo ? (budgetsDemo.get(s.id) || {}) : ((doc && doc.values) || {}) }); }
if (req.method === 'PUT') { const values = validateBudgets(await body(req));
if (demo) budgetsDemo.set(s.id, values); else await collection.updateOne({ _id: bid, userId: s.id, kind: 'budget' }, { $set: { values, userId: s.id, kind: 'budget' } }, { upsert: true });
return send(res, 200, { budgets: values }); }
return send(res, 405, { error: 'Method not allowed' }); }
const match = p.match(/^\/api\/expenses(?:\/([a-f0-9]{24}))?$/); if (!match) return send(res, 404, { error: 'Not found' }); const id = match[1];
if (req.method === 'GET' && !id) { const items = demo ? memory.filter(x => x.userId === s.id) : await collection.find({ userId: s.id, kind: { $ne: 'budget' } }).sort({ date: -1 }).limit(5000).toArray();
return send(res, 200, { mode: demo ? 'demo' : 'atlas', items }); }
if (req.method === 'POST' && !id) { const item = { ...validate(await body(req)), userId: s.id };
if (demo) { item._id = new ObjectId().toString(); memory.push(item); } else item._id = (await collection.insertOne(item)).insertedId;
return send(res, 201, item); }
if (id && req.method === 'PUT') { const item = validate(await body(req));
if (demo) { const i = memory.findIndex(x => String(x._id) === id && x.userId === s.id); if (i < 0) return send(res, 404, { error: 'Entry not found' }); memory[i] = { ...memory[i], ...item }; }
else { const r = await collection.updateOne({ _id: new ObjectId(id), userId: s.id, kind: { $ne: 'budget' } }, { $set: item }); if (!r.matchedCount) return send(res, 404, { error: 'Entry not found' }); }
return send(res, 200, { ok: true }); }
if (id && req.method === 'DELETE') {
if (demo) { const i = memory.findIndex(x => String(x._id) === id && x.userId === s.id); if (i < 0) return send(res, 404, { error: 'Entry not found' }); memory.splice(i, 1); }
else { const r = await collection.deleteOne({ _id: new ObjectId(id), userId: s.id, kind: { $ne: 'budget' } }); if (!r.deletedCount) return send(res, 404, { error: 'Entry not found' }); }
return send(res, 200, { ok: true }); }
return send(res, 405, { error: 'Method not allowed' }); }
async function main() { await initialize(); http.createServer(async (req, res) => {
res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'no-referrer');
res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
if (req.headers.host !== '127.0.0.1:' + port) return send(res, 403, { error: 'Forbidden host' });
try { const url = new URL(req.url, 'http://127.0.0.1:' + port); if (url.pathname.startsWith('/api/')) return await api(req, res, url);
const file = files[url.pathname]; if (req.method !== 'GET' || !file) { res.writeHead(404); return res.end('Not found'); }
fs.readFile(file[0], (err, data) => { if (err) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(data); });
} catch (e) { if (!res.headersSent) return send(res, 400, { error: 'Request failed' }); res.end(); }
}).listen(port, '127.0.0.1', () => console.log('Expense Tracker running at http://127.0.0.1:' + port + (demo ? ' (demo)' : ''))); }
main();