const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { MongoClient, ObjectId } = require('mongodb');
if (fs.existsSync('.env')) process.loadEnvFile('.env');
const demo = process.env.DEMO === '1';
const categories = ['Food', 'Housing', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment', 'Other'];
let collection, client, problem = '', memory = [];
const today = new Date().toISOString().slice(0, 10);
async function initialize() {
    if (demo) { memory = [{ _id: new ObjectId().toString(), title: 'Groceries', amount: 2450, category: 'Food', date: today, note: 'Weekly shop' }, { _id: new ObjectId().toString(), title: 'Electricity', amount: 1800, category: 'Bills', date: today, note: '' }, { _id: new ObjectId().toString(), title: 'Commute', amount: 650, category: 'Transport', date: today, note: '' }]; return; }
    if (!process.env.MONGODB_URI) { problem = 'Add MONGODB_URI to .env and restart the server.'; return; }
    try { client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 }); await client.connect(); collection = client.db('expense_tracker').collection('expenses'); }
    catch (error) { problem = 'Could not connect to MongoDB Atlas. Check the URI, database user and network access, then restart.'; console.error(problem); }
}
function send(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
async function body(req) { let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 10000) throw new Error('Request too large'); } return JSON.parse(raw); }
function validate(d) {
    const title = String(d.title || '').trim(), note = String(d.note || '').trim(), category = String(d.category || ''), date = String(d.date || ''), amount = Number(d.amount);
    if (!title || title.length > 100 || note.length > 300 || !categories.includes(category) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001) throw new Error('Please check the title, date, category and positive amount (up to two decimals).');
    return { title, note, category, date, amount: Math.round(amount * 100) / 100 };
}
const files = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/react.js': ['node_modules/react/umd/react.production.min.js', 'text/javascript'], '/react-dom.js': ['node_modules/react-dom/umd/react-dom.production.min.js', 'text/javascript'] };

async function listItems(res) { const items = demo ? memory : await collection.find({}).sort({ date: -1 }).limit(5000).toArray(); send(res, 200, { mode: demo ? 'demo' : 'atlas', items }); }
async function createItem(req, res) { const item = validate(await body(req)); if (demo) { item._id = new ObjectId().toString(); memory.push(item); } else { item._id = (await collection.insertOne(item)).insertedId; } send(res, 201, item); }
async function updateItem(req, res, id) { const item = validate(await body(req)); if (demo) { const i = memory.findIndex(x => x._id === id); if (i < 0) return send(res, 404, { error: 'Expense not found' }); memory[i] = { ...item, _id: id }; } else { const r = await collection.updateOne({ _id: new ObjectId(id) }, { $set: item }); if (!r.matchedCount) return send(res, 404, { error: 'Expense not found' }); } send(res, 200, { ok: true }); }
async function deleteItem(res, id) { if (demo) { const n = memory.length; memory = memory.filter(x => x._id !== id); if (n === memory.length) return send(res, 404, { error: 'Expense not found' }); } else { const r = await collection.deleteOne({ _id: new ObjectId(id) }); if (!r.deletedCount) return send(res, 404, { error: 'Expense not found' }); } send(res, 200, { ok: true }); }
async function api(req, res, url) {
    if (problem) return send(res, 503, { error: problem });
    const m = url.pathname.match(/^\/api\/expenses(?:\/([a-f0-9]{24}))?$/);
    if (!m) return send(res, 404, { error: 'Not found' });
    if (req.method === 'GET' && !m[1]) return listItems(res);
    if (req.method === 'POST' && !m[1]) return createItem(req, res);
    if (req.method === 'PUT' && m[1]) return updateItem(req, res, m[1]);
    if (req.method === 'DELETE' && m[1]) return deleteItem(res, m[1]);
    return send(res, 405, { error: 'Method not allowed' });
}
function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1:3000');
    if (url.pathname.startsWith('/api/')) { if (req.headers.origin && req.headers.origin !== 'http://127.0.0.1:3000') return send(res, 403, { error: 'Origin not allowed' }); return api(req, res, url).catch(e => send(res, 400, { error: e.message })); }
    const file = files[url.pathname];
    if (!file || req.method !== 'GET') { res.writeHead(404); return res.end('Not found'); }
    fs.readFile(path.join(__dirname, file[0]), (err, data) => { if (err) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8' }); res.end(data); });
}
initialize().then(() => http.createServer(handle).listen(3000, '127.0.0.1', () => console.log('Expense tracker: http://127.0.0.1:3000' + (demo ? ' (demo mode)' : ''))));