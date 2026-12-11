/* Customer Sales Dashboard (Maybell) — LIVE from published Google Sheet CSVs
 * Sheet: https://docs.google.com/spreadsheets/d/1IH-Pnh4UekZENLW7suDisPcqgnBT9HlAsF4Q61-RiVc
 *   Target-26 / Target-25 : columns  Customer | Target | Month (e.g. Apr-26)
 *   2026 Sales / 2025 Sales: raw sale export; columns found by header name:
 *                            "Month", "Customer", "Taxable Amount"
 * Update the sheet -> refresh the page. Nothing to upload to GitHub.
 */
const PUB = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQf6cbqqOTdGoS9CqYToenO1YQb8NIm2GbslsfIKbG6v8cxdGwZLOwpJgSOuxeSIcjkSoY0S8O0MuKR/pub';
const CONFIG = {
  TARGET_CY: PUB + '?gid=0&single=true&output=csv',           // Target-26
  TARGET_LY: PUB + '?gid=949939681&single=true&output=csv',   // Target-25
  SALES_CY:  PUB + '?gid=1435756949&single=true&output=csv',  // 2026 Sales
  SALES_LY:  PUB + '?gid=1618344285&single=true&output=csv',  // 2025 Sales
  DEFAULT_MONTH: ''                                           // '' = latest month with sales
};

/* Customer name matching.
 * Target sheets and sales data spell the same customer differently.
 * Left = name shown on the dashboard, right = every other spelling of it.
 * Matching ignores case, spaces and punctuation, so "Pink & Orange" = "PINK&ORANGE".
 * New spelling in the sheet? Add it to the right list. */
const ALIASES = {
  'Pothys':                                  ['POTHYS'],
  'Instore':                                 ['INSTORE'],
  'ATHIKALATHU ALANGARA MALIGAI':            ['ATHIKALATHU ALANGARA MALIGA', 'Athi Kalathu Alangara Maligai-Thanjavur'],
  'Areena Corporate Services Llp':           ['AREENA CORPORATE SERVICES LLP'],
  'Msp Fashions (Aruvi)':                    ['ARUVI'],
  'ANKUR PLUS':                              ['ANKUR'],
  'AIYAPPA STORE':                           ['Aiyappa Store'],
  'B&G WOMENS BOUTIQUE':                     ['B&G WOMENS BOTIQUE'],
  'Classic':                                 ['CLASSIC'],
  'JYOTI FASHIONS':                          ['JYOTHI FASHIONS', 'jothi', 'JYOTI FASHIONS - JF'],
  'Jack & Jill':                             ['Jack & Jil', 'JACK & JILL'],
  'Ks Readymades':                           ['KS READYMADES'],
  'KUMARAN TRADERS':                         ['KUMARAN'],
  'LAKSHMI DRESSES':                         ['LAKSHMI DRESS'],
  'LAYA BOUTIQUE':                           ['LAYA BOTIQUE'],
  'Majestic Maharaja Retail Private Limited':['MAJESTIC MAHARAJA', 'maharaja', 'Majestic Maharaja Retail Private Limited-Tiruchira', 'MAHARAJA READYMADES'],
  'MANGAI TEX':                              ['MANGAI'],
  'SHREE NAKODA FAMILY SHOP':                ['NAKODA'],
  'Naidu Hall Family Store':                 ['Naidu Hall'],
  'PAZHAMUDHIR':                             ['PALAMUTHIR NILAYAM'],
  'Palar Silk Sarees':                       ['PALAR SILK SAREES'],
  'PINKK & ORANGE':                          ['PINK & ORANGE'],
  'PINKY READMADES':                         ['PINKY', 'PINKY READYMADE', 'PINKY READMADE Junction', 'PINKY READMADES Junction',
                                              'PINKY READYMADE JUNCTION', 'PINKY WOMEN & JUST BORN'],
  'Sagar Woman':                             ['SAGAR WOMEN'],
  'SATHANA COLLECTIONS LLP':                 ['SATHANA COLLECTION LLP', 'SADHANA TEX'],
  'SHABNAM READYMADE':                       ['SHABNAM'],
  'SHRIYAAS':                                ['SHRIYAS'],
  'Space Textiles Private Limited':          ['SPACE TEXTILES PRIVATE LIMITED-COIMBATORE', 'SPACE TEXTAILES (chennai silks)', 'THE CHENNAI SILKS'],
  'SEEMATTI- ERNAKULAM':                     ['Seemati', 'Seematti-ERNAKULAM'],
  'THALIR':                                  ['Thalir'],
  'VARNAM MATCHING CENTRE':                  ['VARNAM MATCHING CENTER'],
  'SRI GUGAN INNER ZONE':                    ['GUGHAN'],
  'GVM':                                     ['GURRAM VENKATESWARLU TEXTILES']
};

const MONTHS = ['Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar'];
const mkey = m => String(m || '').trim().slice(0, 3).toLowerCase();
const nkey = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const CANON = {};
Object.entries(ALIASES).forEach(([name, alts]) => [name, ...alts].forEach(a => { CANON[nkey(a)] = name; }));
const firstSeen = {};
function canon(raw) {
  const s = String(raw || '').trim(); if (!s) return '';
  const k = nkey(s);
  if (CANON[k]) return CANON[k];
  return firstSeen[k] || (firstSeen[k] = s);
}

/* ---------------- Data loading ---------------- */

function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,₹\s]/g, '')); return isNaN(n) ? 0 : n; };

async function fetchCSV(url) {
  const r = await fetch(url + '&_=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return parseCSV(await r.text());
}
const col = (head, ...names) => {
  const h = head.map(x => String(x).trim().toLowerCase());
  for (const n of names) { const i = h.indexOf(n.toLowerCase()); if (i >= 0) return i; }
  return -1;
};

// Sales -> { mon: { customer: amount } }
function salesBook(rows) {
  const book = {};
  if (!rows.length) return book;
  const head = rows[0];
  const iM = col(head, 'Month'), iC = col(head, 'Customer'), iN = col(head, 'Customer name'),
        iT = col(head, 'Taxable Amount');
  if (iM < 0 || iT < 0 || (iC < 0 && iN < 0)) return book;
  for (let r = 1; r < rows.length; r++) {
    const x = rows[r];
    const c = canon((iC >= 0 && x[iC]) || (iN >= 0 && x[iN]));
    const k = mkey(x[iM]);
    if (!c || !k) continue;
    (book[k] = book[k] || {})[c] = (book[k][c] || 0) + num(x[iT]);
  }
  return book;
}

// Targets (Customer | Target | Month) -> { mon: [[customer, target], ...] } in sheet order, duplicates summed
function targetBook(rows) {
  const book = {};
  if (!rows.length) return book;
  const head = rows[0];
  const iC = col(head, 'Customer'), iT = col(head, 'Target'), iM = col(head, 'Month');
  if (iC < 0 || iT < 0 || iM < 0) return book;
  for (let r = 1; r < rows.length; r++) {
    const x = rows[r];
    const c = canon(x[iC]), k = mkey(x[iM]);
    if (!c || !k || c.toLowerCase() === 'total') continue;
    const list = book[k] = book[k] || [];
    const hit = list.find(e => e[0] === c);
    if (hit) hit[1] += num(x[iT]); else list.push([c, num(x[iT])]);
  }
  return book;
}

/* ---------------- Model ---------------- */

let DB;
async function loadData() {
  const [tc, tl, sc, sl] = await Promise.all([
    fetchCSV(CONFIG.TARGET_CY),
    fetchCSV(CONFIG.TARGET_LY).catch(() => []),
    fetchCSV(CONFIG.SALES_CY),
    fetchCSV(CONFIG.SALES_LY).catch(() => [])
  ]);
  const targets = targetBook(tc), targetsLY = targetBook(tl);
  const cy = salesBook(sc), ly = salesBook(sl);
  const master = [];
  const add = n => { if (n && !master.includes(n)) master.push(n); };
  MONTHS.forEach(m => (targets[mkey(m)] || []).forEach(([n]) => add(n)));
  [cy, ly].forEach(b => MONTHS.forEach(m => Object.keys(b[mkey(m)] || {}).forEach(add)));
  return { cy, ly, targets, targetsLY, master, lyEmpty: !Object.keys(ly).length, rows: sc.length - 1 };
}

const sale = (book, mon, cust) => (book[mkey(mon)] || {})[cust] || 0;
const target = (mon, cust, book) => (((book || DB.targets)[mkey(mon)] || []).find(r => r[0] === cust) || [0, 0])[1];
const ytdMonths = mon => MONTHS.slice(0, MONTHS.indexOf(mon) + 1);

/* ---------------- Formatting ---------------- */

const inr = v => String(Math.round(v));          // plain numbers, no commas
const SMALL = 100000;                              // below 1 lakh -> combined into "Other MBO"
const pct = v => (v === null || !isFinite(v)) ? '' : (v * 100).toFixed(1) + '%';
const ratio = (a, b) => b ? a / b : null;
const growth = (cy, ly) => ly ? cy / ly - 1 : null;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lakh = v => (v / 100000).toFixed(2) + ' L';

function cell(v, type) {
  if (type === 'name') return `<td>${esc(v)}</td>`;
  if (type === 'ach') {
    if (v === null) return '<td class="pc"></td>';
    const w = Math.max(0, Math.min(100, v * 100));
    return `<td class="pc ${v >= 1 ? 'good' : 'bad'}"><span class="meter"><i style="width:${w}%"></i></span>${pct(v)}</td>`;
  }
  if (type === 'gr') {
    if (v === null) return '<td class="pc"></td>';
    return `<td class="pc"><span class="pill ${v >= 0 ? 'up' : 'down'}">${v >= 0 ? '▲' : '▼'} ${pct(Math.abs(v))}</span></td>`;
  }
  return `<td class="${v ? '' : 'zero'}">${inr(v)}</td>`;
}
/* rows: [name, v1, v2(, derived)]; vals = indexes of the number columns;
   derive(sums) -> last column (Ach% / Growth%) or undefined.
   Drops all-zero rows, combines rows below 1 lakh into "Other MBO", TOTAL as last row. */
function table(el, headers, types, rows, vals, derive) {
  const keep = rows.filter(r => vals.some(i => r[i]));
  const big = keep.filter(r => vals.some(i => r[i] >= SMALL));
  const small = keep.filter(r => !vals.some(i => r[i] >= SMALL));
  const sumRow = (name, list) => {
    const r = [name]; vals.forEach(i => { r[i] = list.reduce((s, x) => s + x[i], 0); });
    if (derive) r.push(derive(r)); return r;
  };
  const th = headers.map(h => `<th>${h}</th>`).join('');
  const tr = (r, cls = '', title = '') =>
    `<tr class="${cls}"${title ? ` title="${esc(title)}"` : ''}>` + r.map((v, i) => cell(v, types[i])).join('') + '</tr>';
  let body = big.map(r => tr(r)).join('');
  if (small.length) body += tr(sumRow(`Other MBO (${small.length})`, small), 'other', small.map(r => r[0]).join(', '));
  body += tr(sumRow('TOTAL', keep), 'total');
  if (!keep.length) body = `<tr><td colspan="${headers.length}" class="empty">No data for this period</td></tr>`;
  document.getElementById(el).innerHTML = `<thead><tr>${th}</tr></thead><tbody>${body}</tbody>`;
}

/* ---------------- Render ---------------- */

function render(mon) {
  const tNames = [...new Set((DB.targets[mkey(mon)] || []).map(r => r[0]))];
  const monthCust = [...tNames];
  DB.master.forEach(c => {
    if (!monthCust.includes(c) && (sale(DB.cy, mon, c) || sale(DB.ly, mon, c))) monthCust.push(c);
  });
  const achD = r => ratio(r[2], r[1]), grD = r => growth(r[2], r[1]);

  // 1. Month-wise
  const r1 = monthCust.map(c => { const t = target(mon, c), s = sale(DB.cy, mon, c); return [c, t, s, ratio(s, t)]; });
  const T1 = r1.reduce((a, r) => [a[0] + r[1], a[1] + r[2]], [0, 0]);
  table('tbl1', ['Customer', 'Target', 'Sales', 'Ach%'], ['name', 'n', 'n', 'ach'], r1, [1, 2], achD);

  // 2. CY VS LY SALE
  const r2 = monthCust.map(c => { const l = sale(DB.ly, mon, c), s = sale(DB.cy, mon, c); return [c, l, s, growth(s, l)]; });
  const T2 = r2.reduce((a, r) => [a[0] + r[1], a[1] + r[2]], [0, 0]);
  table('tbl2', ['Customer', 'LY', 'CY', 'GROWTH%'], ['name', 'n', 'n', 'gr'], r2, [1, 2], grD);

  // 3. YTD MONTH  &  4. YTD year
  const yms = ytdMonths(mon);
  const ytd = DB.master.map(c => ({
    c,
    t: yms.reduce((s, m) => s + target(m, c), 0),
    s: yms.reduce((s, m) => s + sale(DB.cy, m, c), 0),
    l: yms.reduce((s, m) => s + sale(DB.ly, m, c), 0)
  })).filter(x => x.t || x.s || x.l);
  const T3 = ytd.reduce((a, x) => [a[0] + x.t, a[1] + x.s, a[2] + x.l], [0, 0, 0]);
  table('tbl3', ['Store', 'Target', 'Sale', 'Ach %'], ['name', 'n', 'n', 'ach'], ytd.map(x => [x.c, x.t, x.s, ratio(x.s, x.t)]), [1, 2], achD);
  table('tbl4', ['Store', 'LY', 'CY', 'GROWTH%'], ['name', 'n', 'n', 'gr'], ytd.map(x => [x.c, x.l, x.s, growth(x.s, x.l)]), [1, 2], grD);

  // 5. current month target = month AFTER the selected month (Nov selected -> Dec)
  const cur = MONTHS[(MONTHS.indexOf(mon) + 1) % 12];
  const c5 = [...new Set([...(DB.targets[mkey(cur)] || []), ...(DB.targetsLY[mkey(cur)] || [])].map(r => r[0]))];
  const r5 = c5.map(c => [c, target(cur, c), target(cur, c, DB.targetsLY), sale(DB.cy, mon, c)]);
  const T5 = r5.reduce((s, r) => s + r[1], 0);
  table('tbl5', ['store name', 'target', `LY ${cur} target`, `${mon} sale`], ['name', 'n', 'n', 'n'], r5, [1, 2, 3]);

  // Titles (template names + period)
  const set = (id, a, b) => { document.getElementById(id).innerHTML = `${a} <span class="per">${b}</span>`; };
  set('t1', 'Month-wise', mon);
  set('t2', 'CY VS LY SALE', mon);
  set('t3', 'YTD MONTH', `Apr to ${mon}`);
  set('t4', 'YTD year', `Apr to ${mon}`);
  set('t5', 'current month target', cur);

  // KPI cards: [label, value, sub, ratio, threshold, group]
  const k = [
    ['Month Target', inr(T1[0]), lakh(T1[0]) + ' · ' + mon, , , 'm'],
    ['Month Sales', inr(T1[1]), lakh(T1[1]) + ' · ' + mon, , , 'm'],
    ['Month Ach%', pct(ratio(T1[1], T1[0])), 'Sales ÷ Target', ratio(T1[1], T1[0]), 1, 'm'],
    ['LY Month Sales', inr(T2[0]), mon + ' last year', , , 'm'],
    ['Month Growth%', pct(growth(T2[1], T2[0])), 'CY vs LY', growth(T2[1], T2[0]), 0, 'm'],
    ['YTD Target', inr(T3[0]), lakh(T3[0]) + ' · Apr to ' + mon, , , 'y'],
    ['YTD Sales', inr(T3[1]), lakh(T3[1]) + ' · Apr to ' + mon, , , 'y'],
    ['YTD Ach%', pct(ratio(T3[1], T3[0])), 'Sales ÷ Target', ratio(T3[1], T3[0]), 1, 'y'],
    ['YTD Growth%', pct(growth(T3[1], T3[2])), 'LY ' + inr(T3[2]), growth(T3[1], T3[2]), 0, 'y'],
    ['Current Month Target', inr(T5), lakh(T5) + ' · ' + cur, , , 'n']
  ];
  document.getElementById('kpis').innerHTML = k.map(([lab, val, sub, v, th, g]) => {
    const has = v !== undefined && v !== null;
    const cls = !has ? '' : (v >= th ? 'good' : 'bad');
    const bar = has && th === 1 ? `<div class="kbar"><i style="width:${Math.max(0, Math.min(100, v * 100))}%"></i></div>` : '';
    return `<div class="kpi g-${g} ${cls}"><div class="lab">${lab}</div><div class="val">${val || '–'}</div>${bar}<div class="sub">${sub}</div></div>`;
  }).join('');
}

/* ---------------- Init ---------------- */

async function init() {
  const loading = document.getElementById('loading');
  loading.classList.remove('hide');
  try {
    DB = await loadData();
  } catch (e) {
    console.error(e);
    loading.innerHTML = `<div class="err"><b>Could not read the Google Sheet</b><br>${esc(e.message)}<br>
      <small>Check the sheet is still published to the web (File → Share → Publish to web).</small></div>`;
    return;
  }
  const now = new Date();
  document.getElementById('source').innerHTML =
    `<span class="dot"></span> Live from Google Sheet · ${DB.rows} sale lines · refreshed ${now.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` +
    (DB.lyEmpty ? ' · <b class="warn">2025 Sales tab is empty — LY columns show 0</b>' : '');

  const withSales = MONTHS.filter(m => DB.cy[mkey(m)]);
  const sel = document.getElementById('month');
  const prev = sel.value;
  sel.innerHTML = withSales.map(m => `<option>${m}</option>`).join('');
  sel.value = withSales.includes(prev) ? prev : (CONFIG.DEFAULT_MONTH || withSales[withSales.length - 1] || 'Apr');
  render(sel.value);
  loading.classList.add('hide');
}

document.getElementById('month').addEventListener('change', e => render(e.target.value));
document.getElementById('refresh').addEventListener('click', init);

// Tabs: One View (all tables) or a single table
const setTab = t => {
  document.getElementById('tables').dataset.view = t;
  document.body.classList.toggle('oneview', t === 'all');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  try { localStorage.setItem('csd-tab', t); } catch (e) {}
};
document.getElementById('tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b) setTab(b.dataset.tab);
});
let saved = 'all';
try { saved = localStorage.getItem('csd-tab') || 'all'; } catch (e) {}
setTab(saved);

init();
