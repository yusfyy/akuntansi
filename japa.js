// app.js - vanilla JS
const STORAGE_KEY = "akuntansi_pribadi_v1";

let transactions = [];
let editingId = null;

// DOM
const form = document.getElementById("tx-form");
const typeEl = document.getElementById("type");
const amountEl = document.getElementById("amount");
const categoryEl = document.getElementById("category");
const dateEl = document.getElementById("date");
const noteEl = document.getElementById("note");
const balanceEl = document.getElementById("balance");
const txCountEl = document.getElementById("tx-count");
const txListEl = document.getElementById("tx-list");
const saveBtn = document.getElementById("save-btn");
const resetBtn = document.getElementById("reset-btn");
const searchEl = document.getElementById("search");
const filterMonthEl = document.getElementById("filter-month");
const filterYearEl = document.getElementById("filter-year");
const exportJsonBtn = document.getElementById("export-json");
const exportCsvBtn = document.getElementById("export-csv");
const importJsonEl = document.getElementById("import-json");
const visibleCountEl = document.getElementById("visible-count");

const barCtx = document.getElementById("barChart").getContext("2d");
const pieCtx = document.getElementById("pieChart").getContext("2d");
let barChart = null;
let pieChart = null;

// init date default
dateEl.value = new Date().toISOString().slice(0,10);

// helpers
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,8); }
function formatCurrency(n){
  try {
    return (Number(n) || 0).toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits:0 });
  } catch(e){ return 'Rp 0'; }
}
function saveStorage(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions)); }
function loadStorage(){
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    transactions = raw ? JSON.parse(raw) : [];
  } catch(e){ transactions = []; }
}
function downloadFile(filename, content, mime='text/plain'){
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// CRUD
function addTransaction(t){
  transactions.unshift(t);
  saveStorage();
  renderAll();
}
function updateTransaction(t){
  transactions = transactions.map(x => x.id === t.id ? t : x);
  saveStorage();
  renderAll();
}
function deleteTransaction(id){
  if(!confirm('Hapus transaksi ini?')) return;
  transactions = transactions.filter(t => t.id !== id);
  saveStorage();
  renderAll();
}

// filters
function getFilters(){
  return {
    q: (searchEl.value || '').trim().toLowerCase(),
    month: filterMonthEl.value,
    year: filterYearEl.value
  };
}

function filteredTransactions(){
  const { q, month, year } = getFilters();
  return transactions.filter(t => {
    if(month){
      const mm = (new Date(t.date).getMonth() + 1).toString();
      if(mm !== month) return false;
    }
    if(year){
      const yy = new Date(t.date).getFullYear().toString();
      if(yy !== year) return false;
    }
    if(q){
      const hay = `${t.category} ${t.note} ${t.amount} ${t.type}`.toLowerCase();
      if(!hay.includes(q)) return false;
    }
    return true;
  });
}

// render
function renderSummary(){
  const bal = transactions.reduce((acc,t) => acc + (t.type === 'income' ? Number(t.amount) : -Number(t.amount)), 0);
  balanceEl.textContent = formatCurrency(bal);
  txCountEl.textContent = transactions.length;
}

function renderList(){
  const list = filteredTransactions();
  txListEl.innerHTML = '';
  visibleCountEl.textContent = list.length;
  if(list.length === 0){
    txListEl.innerHTML = '<div class="tag" style="padding:12px;color:var(--muted)">Tidak ada transaksi untuk filter saat ini.</div>';
    return;
  }
  list.forEach(t => {
    const div = document.createElement('div');
    div.className = 'tx-item';
    div.innerHTML = `
      <div class="tx-left">
        <div style="font-weight:600">${escapeHtml(t.category)} <span class="tag">• ${t.date}</span></div>
        <div class="tag">${escapeHtml(t.note || '')}</div>
        <div class="tx-actions">
          <button data-edit="${t.id}">Edit</button>
          <button data-delete="${t.id}" style="color:var(--danger)">Hapus</button>
        </div>
      </div>
      <div class="tx-right">
        <div class="tx-amount ${t.type === 'income' ? 'badge income' : 'badge expense'}">${t.type === 'income' ? '+' : '-'} ${formatCurrency(t.amount)}</div>
      </div>
    `;
    txListEl.appendChild(div);
  });
}

function escapeHtml(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'); }

function populateFilterOptions(){
  // months
  filterMonthEl.innerHTML = '<option value=\"\">Semua Bulan</option>';
  for(let i=1;i<=12;i++){
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `${i}`;
    filterMonthEl.appendChild(opt);
  }
  // years based on data
  const years = new Set(transactions.map(t => new Date(t.date).getFullYear()));
  const arr = Array.from(years).sort((a,b)=>b-a);
  filterYearEl.innerHTML = '<option value=\"\">Semua Tahun</option>';
  arr.forEach(y => {
    const opt = document.createElement('option');
    opt.value = String(y);
    opt.textContent = String(y);
    filterYearEl.appendChild(opt);
  });
}

// charts
function renderCharts(){
  // monthly series
  const map = {};
  transactions.forEach(t => {
    const d = new Date(t.date);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    if(!map[key]) map[key] = { month: key, income: 0, expense: 0 };
    if(t.type === 'income') map[key].income += Number(t.amount);
    else map[key].expense += Number(t.amount);
  });
  const series = Object.values(map).sort((a,b)=>a.month.localeCompare(b.month));
  const labels = series.map(s => s.month);
  const incomes = series.map(s => s.income);
  const expenses = series.map(s => s.expense);

  if(barChart) barChart.destroy();
  barChart = new Chart(barCtx, {
    type:'bar',
    data:{
      labels,
      datasets:[
        { label:'Pemasukan', data: incomes, stack: 'a' },
        { label:'Pengeluaran', data: expenses, stack: 'a' }
      ]
    },
    options:{
      responsive:true,
      plugins:{legend:{position:'top'}},
      scales:{y:{beginAtZero:true}}
    }
  });

  // pie by category (using filtered view)
  const summaryMap = {};
  filteredTransactions().forEach(t => {
    const key = `${t.type}::${t.category}`;
    summaryMap[key] = (summaryMap[key] || 0) + Number(t.amount);
  });
  const pieLabels = Object.keys(summaryMap).map(k => {
    const [type,cat] = k.split('::'); return `${cat} (${type})`;
  });
  const pieData = Object.values(summaryMap);

  if(pieChart) pieChart.destroy();
  pieChart = new Chart(pieCtx, {
    type:'pie',
    data:{
      labels: pieLabels,
      datasets:[{ data: pieData }]
    },
    options:{responsive:true,plugins:{legend:{position:'right'}}}
  });
}

function renderAll(){
  renderSummary();
  populateFilterOptions();
  renderList();
  renderCharts();
}

// events
form.addEventListener('submit', e => {
  e.preventDefault();
  const t = {
    id: editingId || uid(),
    type: typeEl.value,
    amount: Number(amountEl.value) || 0,
    category: categoryEl.value.trim(),
    date: dateEl.value,
    note: noteEl.value.trim(),
    createdAt: new Date().toISOString()
  };
  if(!t.category){ alert('Isi kategori.'); return; }
  if(editingId){ updateTransaction(t); editingId = null; saveBtn.textContent = 'Tambah Transaksi'; }
  else addTransaction(t);
  form.reset();
  dateEl.value = new Date().toISOString().slice(0,10);
});

resetBtn.addEventListener('click', () => {
  editingId = null; saveBtn.textContent = 'Tambah Transaksi'; form.reset();
  dateEl.value = new Date().toISOString().slice(0,10);
});

txListEl.addEventListener('click', e => {
  const editId = e.target.getAttribute('data-edit');
  const delId = e.target.getAttribute('data-delete');
  if(editId){
    const t = transactions.find(x => x.id === editId);
    if(!t) return;
    editingId = t.id;
    typeEl.value = t.type;
    amountEl.value = t.amount;
    categoryEl.value = t.category;
    dateEl.value = t.date;
    noteEl.value = t.note || '';
    saveBtn.textContent = 'Simpan Perubahan';
    window.scrollTo({top:0,behavior:'smooth'});
  } else if(delId){
    deleteTransaction(delId);
  }
});

// filters
[searchEl, filterMonthEl, filterYearEl].forEach(el => {
  el.addEventListener('input', () => { renderList(); renderCharts(); });
});

// export / import
exportJsonBtn.addEventListener('click', () => {
  downloadFile('transaksi-akuntansi.json', JSON.stringify(transactions, null, 2), 'application/json');
});
exportCsvBtn.addEventListener('click', () => {
  if(transactions.length === 0){ alert('Tidak ada data untuk diekspor.'); return; }
  const header = ['id','type','amount','category','date','note','createdAt'];
  const rows = transactions.map(t => header.map(h => `"${String(t[h] ?? '').replaceAll('"','""')}"`).join(','));
  const csv = [header.join(','), ...rows].join('\n');
  downloadFile('transaksi-akuntansi.csv', csv, 'text/csv');
});

importJsonEl.addEventListener('change', (ev) => {
  const file = ev.target.files?.[0];
  if(!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      if(Array.isArray(data)){
        // ensure each item has id
        const normalized = data.map(item => ({ id: item.id || uid(), type: item.type || 'expense', amount: Number(item.amount) || 0, category: item.category || 'Lainnya', date: item.date || new Date().toISOString().slice(0,10), note: item.note || '', createdAt: item.createdAt || new Date().toISOString() }));
        transactions = [...normalized, ...transactions];
        saveStorage();
        renderAll();
        alert('Impor JSON berhasil.');
      } else alert('Format JSON tidak valid (harus array).');
    } catch(err){ alert('Gagal membaca JSON: ' + err.message); }
  };
  r.readAsText(file);
  ev.target.value = ''; // reset
});

// init
loadStorage();
renderAll();
