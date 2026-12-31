const h = React.createElement;
const { useState, useEffect } = React;
const categories = ['Food', 'Housing', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment', 'Other'];
const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const empty = () => ({ title: '', amount: '', category: 'Food', date: today, note: '' });
const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);
const field = (name, control) => h('label', { className: 'field' }, h('span', null, name), control);
function App() {
    const [items, setItems] = useState([]), [mode, setMode] = useState(''), [error, setError] = useState(''), [form, setForm] = useState(empty), [editing, setEditing] = useState(null), [month, setMonth] = useState(today.slice(0, 7)), [busy, setBusy] = useState(false);
    async function load() { try { const r = await fetch('/api/expenses'); const data = await r.json(); if (!r.ok) throw new Error(data.error); setItems(data.items); setMode(data.mode); setError(''); } catch (e) { setError(e.message || 'Unable to load expenses'); } }
    useEffect(() => { load(); }, []);
    const change = key => e => setForm({ ...form, [key]: e.target.value });
    function reset() { setForm(empty()); setEditing(null); }
    async function save(e) { e.preventDefault(); setBusy(true); try { const r = await fetch('/api/expenses' + (editing ? '/' + editing : ''), { method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) }); const data = await r.json(); if (!r.ok) throw new Error(data.error); setMonth(form.date.slice(0, 7)); reset(); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); } }
    async function remove(id) { if (!window.confirm('Delete this expense?')) return; try { const r = await fetch('/api/expenses/' + id, { method: 'DELETE' }); const data = await r.json(); if (!r.ok) throw new Error(data.error); if (editing === id) reset(); await load(); } catch (e) { setError(e.message); } }
    const selected = items.filter(x => x.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
    const total = selected.reduce((sum, x) => sum + x.amount, 0);
    const totals = categories.map(c => [c, selected.filter(x => x.category === c).reduce((sum, x) => sum + x.amount, 0)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const top = totals[0];
    const input = (key, props = {}) => h('input', { ...props, value: form[key], onChange: change(key) });
    const titleField = field('Expense name', input('title', { required: true, maxLength: 100, placeholder: 'e.g. Groceries' }));
    const amountField = field('Amount (INR)', input('amount', { type: 'number', min: '0.01', step: '0.01', required: true, placeholder: '0.00' }));
    const dateField = field('Date', input('date', { type: 'date', required: true }));
    const categoryField = field('Category', h('select', { value: form.category, onChange: change('category') }, categories.map(c => h('option', { key: c, value: c }, c))));
    const noteField = field('Note (optional)', input('note', { maxLength: 300, placeholder: 'Add a note' }));
    const edit = x => { setEditing(x._id); setForm({ title: x.title, amount: String(x.amount), category: x.category, date: x.date, note: x.note || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    const chartRows = totals.map(([name, value]) => h('div', { className: 'bar-row', key: name }, h('div', { className: 'bar-head' }, h('span', null, name), h('strong', null, money(value) + ' · ' + Math.round(value / total * 100) + '%')), h('div', { className: 'track' }, h('div', { className: 'fill', style: { width: (value / total * 100) + '%' } }))));
    const rows = selected.map(x => h('div', { className: 'expense-row', key: x._id }, h('div', { className: 'expense-info' }, h('strong', null, x.title), h('small', null, x.category + ' · ' + x.date + (x.note ? ' · ' + x.note : ''))), h('b', null, money(x.amount)), h('button', { type: 'button', className: 'link', onClick: () => edit(x) }, 'Edit'), h('button', { type: 'button', className: 'link danger', onClick: () => remove(x._id) }, 'Delete')));
    const formCard = h('section', { className: 'card form-card' }, h('div', { className: 'eyebrow' }, 'YOUR SPENDING'), h('h2', null, editing ? 'Edit expense' : 'Add an expense'), h('p', { className: 'muted' }, 'A few details make your spending easier to understand.'), h('form', { onSubmit: save }, titleField, h('div', { className: 'two' }, amountField, dateField), categoryField, noteField, h('div', { className: 'actions' }, h('button', { className: 'primary', disabled: busy }, busy ? 'Saving...' : editing ? 'Save changes' : 'Add expense'), editing && h('button', { type: 'button', onClick: reset }, 'Cancel'))));
    const chartCard = h('section', { className: 'card chart-card' }, h('div', { className: 'eyebrow' }, 'SPENDING BREAKDOWN'), h('h2', null, 'Where your money goes'), h('p', { className: 'muted' }, top ? top[0] + ' is your largest category at ' + Math.round(top[1] / total * 100) + '% of this month.' : 'Add expenses to see your category chart.'), h('div', { className: 'bars', role: 'img', 'aria-label': 'Spending by category for selected month' }, chartRows));
    const listCard = h('section', { className: 'card list-card' }, h('div', { className: 'section-head' }, h('div', null, h('div', { className: 'eyebrow' }, 'HISTORY'), h('h2', null, 'Expenses')), h('span', { className: 'muted' }, selected.length + ' entries')), rows.length ? rows : h('p', { className: 'empty' }, 'No expenses for this month yet.'));
    const stat = (label, value, sub) => h('div', { className: 'stat' }, h('span', null, label), h('strong', null, value), h('small', null, sub));
    const header = h('header', { className: 'header' }, h('div', { className: 'brand' }, h('div', { className: 'logo' }, 'E'), h('div', null, h('strong', null, 'Expense Tracker'), h('small', null, 'A clearer view of your money'))), field('Month', h('input', { type: 'month', value: month, onChange: e => setMonth(e.target.value) })));
    const metrics = h('div', { className: 'metrics' }, stat('TOTAL SPENT', money(total), 'Selected month'), stat('EXPENSES', String(selected.length), 'Recorded this month'), stat('TOP CATEGORY', top ? top[0] : '—', top ? money(top[1]) : 'No spending yet'));
    return h('main', { className: 'app' }, header, h('div', { className: 'intro' }, h('div', { className: 'eyebrow' }, 'YOUR MONTH AT A GLANCE'), h('h1', null, 'Make sense of your spending.'), h('p', null, 'Track expenses, spot patterns and take the next step with confidence.')), mode === 'demo' && h('div', { className: 'notice' }, 'Demo mode: sample expenses are temporary and will not be saved.'), error && h('div', { className: 'error', role: 'alert' }, error), metrics, h('div', { className: 'layout' }, formCard, chartCard), listCard, h('footer', null, mode === 'atlas' ? 'Connected to MongoDB Atlas · Local personal tracker' : 'Local personal tracker'));
}
ReactDOM.createRoot(document.getElementById('root')).render(h(App));