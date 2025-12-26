/*
	app.js - Crystal Wallet
	Vanilla JS app: wallet (localStorage) + market data (CoinGecko)
*/

const API_URL = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false';
const LS_WALLET = 'cw_wallet_v1';
const LS_WATCH = 'cw_watch_v1';
const LS_THEME = 'cw_theme_v1';
// Users + session (for simple client-side auth)
const LS_USERS = 'bn_users_v1';
const LS_CURRENT = 'bn_current_v1';

let state = {
	market: [],
	wallet: [],
	watch: [],
	lastUpdated: null,
};

// --- Helpers ---
const $ = sel => document.querySelector(sel);
const el = (tag, cls) => { const d = document.createElement(tag); if (cls) d.className = cls; return d };
const fmt = n => Number(n).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });

function loadState() {
	try { state.wallet = JSON.parse(localStorage.getItem(LS_WALLET)) || []; } catch (e) { state.wallet = [] }
	try { state.watch = JSON.parse(localStorage.getItem(LS_WATCH)) || []; } catch (e) { state.watch = [] }
	const theme = localStorage.getItem(LS_THEME);
	if (theme === 'light') document.body.classList.add('light');
}

function saveWallet() { localStorage.setItem(LS_WALLET, JSON.stringify(state.wallet)); }
function saveWatch() { localStorage.setItem(LS_WATCH, JSON.stringify(state.watch)); }
function saveTheme(v) { localStorage.setItem(LS_THEME, v); }

// Find coin in market by id or symbol (case-insensitive)
function findMarketCoin(key) {
	if (!key) return null;
	const k = String(key).toLowerCase();
	return state.market.find(c => c.id === k || c.symbol === k || c.name.toLowerCase() === k || c.symbol === k);
}

// --- UI Rendering ---
function setLoading(yes) { $('#loading').hidden = !yes; }

function renderDatalist() {
	const dl = $('#coinsList');
	if (!dl) return;
	dl.innerHTML = '';
	state.market.slice(0, 200).forEach(c => {
		const o = document.createElement('option'); o.value = `${c.name} (${c.symbol.toUpperCase()})`; dl.appendChild(o);
	});
}

function renderMarket(filter = 'top', search = '') {
	const wrap = $('#marketList'); wrap.innerHTML = '';
	let list = state.market.slice();
	if (filter === 'gainers') list = list.sort((a, b) => b.price_change_percentage_24h - a.price_change_percentage_24h).slice(0, 60);
	if (filter === 'losers') list = list.sort((a, b) => a.price_change_percentage_24h - b.price_change_percentage_24h).slice(0, 60);
	if (search) {
		const q = search.toLowerCase();
		list = list.filter(c => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q));
	}
	list.slice(0, 100).forEach(c => {
		const card = el('div', 'market-card');
		const left = el('div', 'asset-left');
		const logo = el('img', 'asset-logo'); logo.src = c.image; logo.alt = c.symbol; logo.width = 40; logo.height = 40;
		const meta = el('div', 'asset-meta');
		const name = el('div', 'asset-name'); name.textContent = `${c.name}`;
		const sym = el('div', 'asset-symbol muted'); sym.textContent = c.symbol.toUpperCase();
		meta.appendChild(name); meta.appendChild(sym);
		left.appendChild(logo); left.appendChild(meta);

		const right = el('div', 'asset-right');
		const price = el('div', 'price'); price.textContent = fmt(c.current_price);
		const change = el('div', c.price_change_percentage_24h >= 0 ? 'change-up' : 'change-down');
		const pct = (c.price_change_percentage_24h || 0).toFixed(2) + '%';
		change.innerHTML = `${pct} <span class="arrow">${c.price_change_percentage_24h >= 0 ? '▲' : '▼'}</span>`;
		right.appendChild(price); right.appendChild(change);

		const actions = el('div', 'asset-actions');
		const watchBtn = el('button', 'btn ghost'); watchBtn.textContent = state.watch.includes(c.id) ? 'Watching' : 'Watch';
		watchBtn.onclick = () => toggleWatch(c.id);
		const addBtn = el('button', 'btn small'); addBtn.textContent = 'Add';
		addBtn.onclick = () => prefillAdd(c);
		actions.appendChild(watchBtn); actions.appendChild(addBtn);

		card.appendChild(left); card.appendChild(right); card.appendChild(actions);
		wrap.appendChild(card);
	});
}

function renderWatchlist() {
	const w = $('#watchlist'); w.innerHTML = '';
	state.watch.forEach(id => {
		const c = state.market.find(x => x.id === id);
		if (!c) return;
		const item = el('div', 'watchlist-item');
		item.innerHTML = `<div>${c.name} <span class="muted">${c.symbol.toUpperCase()}</span></div><div>${fmt(c.current_price)}</div>`;
		const removeBtn = el('button', 'btn ghost'); removeBtn.textContent = 'Remove'; removeBtn.onclick = () => { state.watch = state.watch.filter(x => x !== id); saveWatch(); renderWatchlist(); renderMarket(); };
		item.appendChild(removeBtn);
		w.appendChild(item);
	});
}

function renderWallet() {
	const wrap = $('#walletList'); wrap.innerHTML = '';
	state.wallet.forEach((a, idx) => {
		const coin = findMarketCoin(a.symbol) || state.market.find(x => x.id === a.symbol);
		const card = el('div', 'asset-card');
		const left = el('div', 'asset-left');
		const logo = el('img', 'asset-logo'); logo.width = 40; logo.height = 40; if (coin) logo.src = coin.image; else logo.src = '';
		const meta = el('div', 'asset-meta');
		const name = el('div', 'asset-name'); name.textContent = coin ? coin.name : a.symbol.toUpperCase();
		const sym = el('div', 'asset-symbol muted'); sym.textContent = a.symbol.toUpperCase();
		meta.appendChild(name); meta.appendChild(sym);
		left.appendChild(logo); left.appendChild(meta);

		const right = el('div', 'asset-right');
		const amt = el('div'); amt.textContent = `${a.amount}`;
		const val = el('div', 'muted');
		const price = coin ? coin.current_price : 0;
		val.textContent = fmt((a.amount || 0) * price);
		right.appendChild(amt); right.appendChild(val);

		const actions = el('div', 'asset-actions');
		const upd = el('button', 'btn ghost'); upd.textContent = 'Edit'; upd.onclick = () => fillEdit(idx);
		const del = el('button', 'btn outline'); del.textContent = 'Remove'; del.onclick = () => { state.wallet.splice(idx, 1); saveWallet(); renderWallet(); renderTotals(); };
		actions.appendChild(upd); actions.appendChild(del);

		card.appendChild(left); card.appendChild(right); card.appendChild(actions);
		wrap.appendChild(card);
	});
}

function renderTotals() {
	const totalEl = $('#totalBalance');
	let total = 0;
	state.wallet.forEach(a => {
		const coin = findMarketCoin(a.symbol) || state.market.find(x => x.id === a.symbol);
		const price = coin ? coin.current_price : 0;
		total += (a.amount || 0) * price;
	});
	totalEl.textContent = fmt(total);
}

// --- Actions ---
function toggleWatch(id) {
	if (state.watch.includes(id)) { state.watch = state.watch.filter(x => x !== id); }
	else state.watch.push(id);
	saveWatch(); renderWatchlist(); renderMarket();
}

function prefillAdd(coin) {
	$('#assetSymbol').value = coin.symbol;
	$('#assetSearch').value = `${coin.name} (${coin.symbol.toUpperCase()})`;
	$('#assetAmount').focus();
}

function fillEdit(idx) {
	const a = state.wallet[idx];
	$('#assetSymbol').value = a.symbol; $('#assetAmount').value = a.amount; $('#assetSearch').value = a.symbol.toUpperCase();
}

// --- API ---
async function fetchMarket() {
	setLoading(true);
	try {
		const res = await fetch(API_URL);
		if (!res.ok) throw new Error('Failed to fetch market data');
		const data = await res.json();
		state.market = data;
		state.lastUpdated = Date.now();
		renderDatalist(); renderMarket(); renderWallet(); renderWatchlist(); renderTotals();
	} catch (err) {
		console.error(err); alert('Market API error — see console');
	} finally { setLoading(false); }
}

// --- Form handlers ---
function handleAddAsset(e) {
	e.preventDefault();
	const sym = ($('#assetSymbol').value || '').trim().toLowerCase();
	const amt = parseFloat($('#assetAmount').value) || 0;
	if (!sym || amt <= 0) { alert('Please enter a symbol and positive amount'); return }
	const exists = state.wallet.find(w => w.symbol.toLowerCase() === sym);
	if (exists) { exists.amount = amt; }
	else state.wallet.push({ symbol: sym, amount: amt });
	saveWallet(); renderWallet(); renderTotals();
	$('#assetAmount').value = '';
}

function handleClearWallet() { if (confirm('Clear entire wallet?')) { state.wallet = []; saveWallet(); renderWallet(); renderTotals(); } }

// Modal send/receive (mock)
function openModal(type) {
	const modal = $('#modal'); modal.setAttribute('aria-hidden', 'false');
	$('#modalTitle').textContent = type === 'send' ? 'Send (mock)' : 'Receive (mock)';
	const sel = $('#modalAsset'); sel.innerHTML = '';
	state.wallet.forEach(a => { const opt = document.createElement('option'); opt.value = a.symbol; opt.textContent = a.symbol.toUpperCase(); sel.appendChild(opt); });
	modal.dataset.type = type;
}
function closeModal() { const modal = $('#modal'); modal.setAttribute('aria-hidden', 'true'); }

function handleModalSubmit(e) {
	e.preventDefault(); const type = document.getElementById('modal').dataset.type; const sym = $('#modalAsset').value; const amt = parseFloat($('#modalAmount').value) || 0; if (!sym || amt <= 0) { alert('Invalid'); return }
	const a = state.wallet.find(w => w.symbol === sym);
	if (type === 'send') { if (a) a.amount = Math.max(0, a.amount - amt); }
	else { if (a) a.amount = a.amount + amt; else state.wallet.push({ symbol: sym, amount: amt }); }
	saveWallet(); renderWallet(); renderTotals(); closeModal();
}

// --- Init / Events ---
function wire() {
	loadState();
	fetchMarket();
	// auto refresh
	setInterval(fetchMarket, 60000);

	$('#addAssetForm').addEventListener('submit', handleAddAsset);
	$('#clearWalletBtn').addEventListener('click', handleClearWallet);
	$('#marketSearch').addEventListener('input', e => renderMarket($('#marketFilter').value, e.target.value));
	$('#marketFilter').addEventListener('change', e => renderMarket(e.target.value, $('#marketSearch').value));
	$('#refreshBtn').addEventListener('click', () => fetchMarket());

	$('#openSend').addEventListener('click', () => openModal('send'));
	$('#openReceive').addEventListener('click', () => openModal('receive'));
	$('#modalClose').addEventListener('click', closeModal);
	$('#modalCancel').addEventListener('click', closeModal);
	$('#modalForm').addEventListener('submit', handleModalSubmit);

	$('#themeToggle').addEventListener('change', (e) => {
		if (e.target.checked) { document.body.classList.remove('light'); saveTheme('dark'); }
		else { document.body.classList.add('light'); saveTheme('light'); }
	});

	// Attach register/login handlers when those forms exist on the page
	const regForm = $('#registerForm');
	if (regForm) regForm.addEventListener('submit', registerUser);
	const loginForm = $('#loginForm');
	if (loginForm) loginForm.addEventListener('submit', loginUser);

	// fill suggestions when selecting from datalist
	$('#assetSearch').addEventListener('input', e => {
		const v = e.target.value; const m = state.market.find(c => (`${c.name} (${c.symbol.toUpperCase()})`).toLowerCase() === v.toLowerCase());
		if (m) { $('#assetSymbol').value = m.symbol; }
	});
}

// --- Simple client-side auth (localStorage) ---
function getUsers() { try { return JSON.parse(localStorage.getItem(LS_USERS)) || []; } catch (e) { return [] } }
function saveUsers(u) { localStorage.setItem(LS_USERS, JSON.stringify(u)); }

function registerUser(e) {
	e.preventDefault();
	const name = (document.getElementById('regName') || {}).value || '';
	const email = ((document.getElementById('regEmail') || {}).value || '').toLowerCase().trim();
	const pw = (document.getElementById('regPassword') || {}).value || '';
	const pw2 = (document.getElementById('regPassword2') || {}).value || '';
	if (!email || !pw) { alert('Please enter email and password'); return }
	if (pw.length < 6) { alert('Password must be at least 6 characters'); return }
	if (pw !== pw2) { alert('Passwords do not match'); return }
	const users = getUsers();
	if (users.find(u => u.email === email)) { alert('An account with that email already exists'); return }
	users.push({ name: name, email: email, password: pw });
	saveUsers(users);
	localStorage.setItem(LS_CURRENT, email);
	alert('Registration successful — you are now logged in');
	window.location.href = 'index.html';
}

function loginUser(e) {
	e.preventDefault();
	const email = ((document.getElementById('loginEmail') || {}).value || '').toLowerCase().trim();
	const pw = (document.getElementById('loginPassword') || {}).value || '';
	if (!email || !pw) { alert('Please enter email and password'); return }
	const users = getUsers();
	const u = users.find(x => x.email === email && x.password === pw);
	if (!u) { alert('Invalid credentials'); return }
	localStorage.setItem(LS_CURRENT, email);
	alert('Login successful');
	window.location.href = 'index.html';
}

// Start
document.addEventListener('DOMContentLoaded', () => { wire(); });