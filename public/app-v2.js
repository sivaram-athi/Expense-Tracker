'use strict';
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const categories = ['Rent','Family','Education Loan','Fuel','Weekday Breakfast','Weekday Lunch','Weekday Dinner','Weekend Breakfast','Weekend Lunch','Weekend Dinner','BV','AJ','JONAH','Investment','Groceries','Shopping','Entertainment','Mobile & Internet','Electricity & Water','Health & Medical','Travel','Other','Food','Housing','Transport','Bills','Health','Income'];
const payments = ['UPI','Cash','Debit Card','Credit Card','Net Banking','Other'];
const colors = ['#268d7b','#e88143','#6192d1','#c66aae','#e4ba39','#bc665e','#75b9b4','#a78bd5','#8ba846','#c49865'];
const root = document.getElementById('app');
let year = new Date().getFullYear(), view = 'Year', items = [], budgets = {}, sample = false, editing = null, mode = 'loading';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', maximumFractionDigits:2 }).format(Number(n) || 0);
const sum = (a, type) => a.filter(x => (x.type || 'expense') === type).reduce((s,x) => s + Number(x.amount || 0), 0);
const ym = i => String(year) + '-' + String(i + 1).padStart(2,'0');
function examples() { return months.flatMap((m,i) => [{_id:'s'+i+'a',type:'income',date:ym(i)+'-01',category:'Income',title:'Salary',amount:80000,payment:'Net Banking'}, ...[['Rent',15000],['Groceries',6800],['Weekday Lunch',4200],['Transport',3100],['Shopping',2600+i*100]].map(([category,amount],j) => ({_id:'s'+i+j,type:'expense',date:ym(i)+'-'+String(3+j*4).padStart(2,'0'),category,title:category,amount,payment:payments[(i+j)%5]}))]); }
function selectedRows() { const all = sample ? examples() : items; return all.filter(x => String(x.date || '').startsWith(String(year) + '-')); }
function groups(a, key) { const map = {}; a.filter(x => (x.type || 'expense') === 'expense').forEach(x => { const k = x[key] || 'Other'; map[k] = (map[k] || 0) + Number(x.amount || 0); }); return Object.entries(map).sort((a,b) => b[1]-a[1]); }
async function request(url, options) { const r = await fetch(url, options); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Request failed'); return d; }
async function load() { try { const [a,b] = await Promise.all([request('/api/expenses'),request('/api/budgets')]); items = a.items; budgets = b.budgets || {}; mode = a.mode; render(); } catch (e) { mode = 'offline'; render(); showError(e.message); } }
function showError(message) { const el = document.getElementById('error'); if (el) { el.textContent = message; el.hidden = false; } }
function stats(a) { const inc = sum(a,'income'), exp = sum(a,'expense'), bal = inc-exp, rate = inc ? (bal/inc*100).toFixed(1)+'%' : '–'; return `<div class="stats">${[['Income',money(inc)],['Expense',money(exp)],['Balance',money(bal)],['Savings rate',rate]].map(([k,v]) => `<div class="stat"><span>${k}</span><strong>${v}</strong></div>`).join('')}</div>`; }
function ring(entries) { const total = entries.reduce((s,x) => s+x[1],0); if (!total) return '<p class="empty">Add entries to see this chart.</p>'; let start = 0; const stops = entries.map((x,i) => { const a = start; start += x[1]/total*100; return `${colors[i%colors.length]} ${a}% ${start}%`; }).join(','); return `<div class="ring-layout"><div class="ring" style="background:conic-gradient(${stops})"><span>${money(total)}</span></div><div class="legend">${entries.map(([name,n],i) => `<div><i style="background:${colors[i%colors.length]}"></i><span>${esc(name)}</span><b>${money(n)}</b></div>`).join('')}</div></div>`; }
function flow(a) { if (!a.length) return '<p class="empty">Add entries to see this chart.</p>'; const v = months.map((_,i) => { const r = a.filter(x => x.date.startsWith(ym(i))); const income = sum(r,'income'), expense = sum(r,'expense'); return { income, expense, balance:income-expense }; }); const lo = Math.min(0,...v.map(x=>x.balance)), hi = Math.max(1,...v.flatMap(x=>[x.income,x.expense,x.balance])); const y = n => 180-(n-lo)/(hi-lo)*150, zero=y(0); const grid = [0,1,2,3].map(i => { const value=lo+(hi-lo)*i/3, yy=y(value); return `<line x1="48" x2="700" y1="${yy}" y2="${yy}" class="gridline"/><text x="43" y="${yy+4}" text-anchor="end">${Math.abs(value)>=1000?(value/1000).toFixed(1)+'k':Number(value.toFixed(2))}</text>`; }).join(''); const bars = v.map((x,i) => { const left=55+i*53; return `<rect x="${left}" y="${Math.min(y(x.income),zero)}" width="16" height="${Math.abs(y(x.income)-zero)}" fill="#268d7b"><title>${months[i]} income ${money(x.income)}</title></rect><rect x="${left+19}" y="${Math.min(y(x.expense),zero)}" width="16" height="${Math.abs(y(x.expense)-zero)}" fill="#e88143"><title>${months[i]} expense ${money(x.expense)}</title></rect><text x="${left+16}" y="205" text-anchor="middle">${months[i]}</text>`; }).join(''); const points=v.map((x,i)=>`${71+i*53},${y(x.balance)}`).join(' '); return `<div class="chart-legend"><span class="income-dot">Income</span><span class="expense-dot">Expense</span><span class="balance-dot">Balance</span></div><svg class="chart" viewBox="0 0 720 220" role="img" aria-label="Monthly income, expense and balance">${grid}${bars}<polyline points="${points}" fill="none" stroke="#6192d1" stroke-width="2.5"/></svg>`; }
function trend(a) { if (!a.length) return '<p class="empty">Add entries to see this chart.</p>'; let run=0; const values=months.map((_,i)=>{const r=a.filter(x=>x.date.startsWith(ym(i))); run+=sum(r,'income')-sum(r,'expense'); return run;}); const lo=Math.min(0,...values), hi=Math.max(1,...values), y=n=>145-(n-lo)/(hi-lo)*115, points=values.map((n,i)=>`${28+i*25},${y(n)}`).join(' '); return `<svg class="chart" viewBox="0 0 330 180" role="img" aria-label="Running savings"><line x1="28" x2="308" y1="${y(0)}" y2="${y(0)}" class="gridline"/><polyline points="${points}" fill="none" stroke="#35aa91" stroke-width="3"/>${values.map((n,i)=>`<circle cx="${28+i*25}" cy="${y(n)}" r="3" fill="#35aa91"><title>${months[i]}: ${money(n)}</title></circle><text x="${28+i*25}" y="168" text-anchor="middle">${months[i]}</text>`).join('')}</svg><p class="muted">Saved so far: <strong>${money(run)}</strong></p>`; }
function ranking(entries) { if (!entries.length) return '<p class="empty">Add entries to see this chart.</p>'; const max = entries[0][1] || 1; return `<div class="ranking">${entries.slice(0,10).map(([name,n])=>`<div class="rank"><div><span>${esc(name)}</span><b>${money(n)}</b></div><div class="track"><i style="width:${n/max*100}%"></i></div></div>`).join('')}</div>`; }
const reactRoot = ReactDOM.createRoot(root);
const panel = (title, content) => `<section class="panel"><h2>${title}</h2>${content}</section>`;
const options = (list, value) => list.map(v => `<option${v === value ? ' selected' : ''}>${esc(v)}</option>`).join('');
function yearPage(a) {
const rows = months.map((m,i) => { const r = a.filter(x => String(x.date).startsWith(ym(i))); const inc = sum(r,'income'), exp = sum(r,'expense'); return `<tr><td>${m}</td><td>${money(inc)}</td><td>${money(exp)}</td><td>${money(inc-exp)}</td></tr>`; }).join('');
return stats(a) + panel('Income, expense & balance', flow(a)) + `<div class="grid">${panel('Where expenses go',ring(groups(a,'category')))}${panel('Running savings',trend(a))}</div>` + panel('Monthly summary',`<div class="table-wrap"><table><tr><th>Month</th><th>Income</th><th>Expense</th><th>Balance</th></tr>${rows}</table></div>`);
}
const field = (label, control) => `<label>${esc(label)}${control}</label>`;
const input = (name,type,value,attrs='') => `<input name="${esc(name)}" type="${type}" value="${esc(value ?? '')}" ${attrs}>`;
const select = (name,list,value) => `<select name="${name}">${options(list,value)}</select>`;
function monthPage(a,i) {
const x = editing || {}, cats = x.category && !categories.includes(x.category) ? [x.category,...categories] : categories;
const controls = field('Type',select('type',['expense','income'],x.type || 'expense')) +
field('Date',input('date','date',x.date || ym(i)+'-01','required')) +
field('Category',select('category',cats,x.category || 'Other')) +
field('Payment',select('payment',payments,x.payment || 'UPI')) +
field('Amount',input('amount','number',x.amount,'required min="0.01" max="100000000" step="0.01"')) +
field('Title',input('title','text',x.title,'maxlength="100"')) +
field('Note',input('note','text',x.note,'maxlength="300"'));
const locked = sample || !['atlas','demo'].includes(mode);
const form = `<form id="entry"><div class="fields">${controls}</div><div class="actions"><button class="primary" ${locked?'disabled':''}>${editing?'Save changes':'Add entry'}</button>${editing?'<button type="button" class="secondary" data-cancel>Cancel</button>':''}</div></form>`;
const rows = [...a].sort((x,y)=>String(y.date).localeCompare(x.date)).map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.title || x.category)}<small>${esc(x.note)}</small></td>` +
`<td>${esc(x.type || 'expense')}</td><td>${esc(x.category)}</td><td>${esc(x.payment || 'Other')}</td><td class="amount-${x.type==='income'?'income':'expense'}">${money(x.amount)}</td>` +
`<td><button type="button" class="secondary" data-edit="${esc(x._id)}" ${locked?'disabled':''}>Edit</button> <button type="button" class="danger" data-delete="${esc(x._id)}" ${locked?'disabled':''}>Delete</button></td></tr>`).join('');
const table = rows ? `<div class="table-wrap"><table><tr><th>Date</th><th>Title</th><th>Type</th><th>Category</th><th>Payment</th><th>Amount</th><th>Actions</th></tr>${rows}</table></div>` : '<p class="empty">No entries yet.</p>';
return stats(a) + panel(editing?'Edit entry':'Add entry',form) + `<div class="grid">${panel('Expenses by category',ring(groups(a,'category')))}${panel('Payment methods',ring(groups(a,'payment')))}</div>` + panel('Budget progress',budgetProgress(a)) + panel('Entries',table);
}
function budgetPage() {
const cats = [...new Set([...categories.filter(c=>c!=='Income'),...Object.keys(budgets)])];
const inputs = cats.map(c=>field(c,input(c,'number',budgets[c] ?? '', 'min="0" max="100000000" step="0.01"'))).join('');
const locked = sample || !['atlas','demo'].includes(mode);
return panel('Monthly budgets',`<p class="muted">Set a monthly limit for each category.</p><form id="budget"><div class="budget-grid">${inputs}</div><div class="actions"><button class="primary" ${locked?'disabled':''}>Save budgets</button></div></form>`);
}
function render() {
const a = selectedRows(), i = months.indexOf(view);
const content = view === 'Budgets' ? budgetPage() : i < 0 ? yearPage(a) : monthPage(a.filter(x=>String(x.date).startsWith(ym(i))),i);
const tabs = ['Year',...months,'Budgets'].map(t=>`<button type="button" data-tab="${t}" class="${view===t?'active':''}">${t}</button>`).join('');
const status = sample ? 'Sample preview - changes disabled' : mode==='atlas' ? 'Connected to MongoDB Atlas' : mode==='demo' ? 'Demo - memory only' : mode==='loading' ? 'Loading...' : 'Offline';
const head = `<header class="hero"><div><p>PERSONAL FINANCE</p><h1>Expense Tracker</h1><p>See where your money goes</p></div><label class="year-label">Year<input id="year" type="number" min="1900" max="2100" value="${year}"></label></header>`;
const controls = `<div class="actions"><span class="muted">${status}</span><button type="button" class="secondary" data-sample>${sample?'Use my data':'Preview sample'}</button></div>`;
const html = `<div class="shell">${head}${controls}<nav class="tabs" aria-label="Periods">${tabs}</nav><div id="error" class="error" hidden></div>${content}</div>`;
ReactDOM.flushSync(()=>reactRoot.render(React.createElement('div',{dangerouslySetInnerHTML:{__html:html}})));
}
root.addEventListener('click', async e => {
const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
if (b.dataset.tab) { view=b.dataset.tab; editing=null; render(); window.scrollTo(0,0); return; }
if (b.hasAttribute('data-sample')) { sample=!sample; editing=null; render(); return; }
if (b.hasAttribute('data-cancel')) { editing=null; render(); return; }
if (b.dataset.edit) { editing=items.find(x=>String(x._id)===b.dataset.edit); render(); window.scrollTo(0,0); return; }
if (b.dataset.delete && window.confirm('Delete this entry?')) {
b.disabled=true;
try { await request('/api/expenses/'+encodeURIComponent(b.dataset.delete),{method:'DELETE'}); await load(); }
catch (err) { b.disabled=false; showError(err.message); }
}
});
root.addEventListener('change', e => {
if (e.target.id !== 'year') return;
const n = Number(e.target.value); if (Number.isInteger(n) && n>=1900 && n<=2100) { year=n; editing=null; }
render();
});
root.addEventListener('submit', async e => {
const form=e.target; if (!['entry','budget'].includes(form.id)) return;
e.preventDefault(); if (sample || !['atlas','demo'].includes(mode)) return;
const data=Object.fromEntries(new FormData(form)), isBudget=form.id==='budget';
if (isBudget) { for (const k of Object.keys(data)) if (data[k]==='') delete data[k]; } else { data.title=data.title.trim() || data.category; }
const button=form.querySelector('button.primary'); button.disabled=true;
try {
const url=isBudget ? '/api/budgets' : '/api/expenses'+(editing ? '/'+encodeURIComponent(editing._id) : '');
const method=isBudget || editing ? 'PUT' : 'POST';
await request(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
editing=null; await load();
} catch (err) { button.disabled=false; showError(err.message); }
});
render(); load();
function budgetProgress(a) {
const limits=Object.entries(budgets).filter(([,n])=>Number(n)>0);
if (!limits.length) return '<p class="empty">Set monthly budgets to compare spending.</p>';
const spent = new Map(groups(a,'category'));
const rows = limits.map(([c,n])=> { const used=Number(spent.get(c)||0), cap=Number(n), width=Math.min(100,used/cap*100);
return `<div class="rank"><div><span>${esc(c)}</span><b>${money(used)} / ${money(cap)}</b></div><div class="track"><i style="width:${width}%;background:${used>cap?'#e88143':'#35aa91'}"></i></div></div>`; }).join('');
return `<div class="ranking">${rows}</div>`;
}