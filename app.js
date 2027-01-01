(function () {
  var STORE = 'apt105.v3';
  var SKIP = 3, VERIFY = 4;
  var LABELS = ['לא נסגר', 'הוזמן', 'הגיע', 'לא רלוונטי', 'לבדוק'];
  var OWNERS = ['אוהד', 'עדי'];
  var state = { data: null, status: {}, owner: {}, filter: 'all', q: '', showSkip: true };

  function loadStatus() {
    try { state.status = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { state.status = {}; }
    try { state.owner = JSON.parse(localStorage.getItem(STORE + '.owner') || '{}') || {}; } catch (e) { state.owner = {}; }
  }
  function saveOwner() { try { localStorage.setItem(STORE + '.owner', JSON.stringify(state.owner)); } catch (e) {} }
  function ow(it) {
    var v = state.owner[it.id];
    if (v) return v;
    return OWNERS.indexOf(it.owner) >= 0 ? it.owner : 'אוהד';
  }
  function saveStatus() { try { localStorage.setItem(STORE, JSON.stringify(state.status)); } catch (e) {} }
  function st(it) {
    var v = state.status[it.id];
    if (v != null) return v;
    return it.default || 0;
  }
  function money(n) { return '₪' + Math.round(n).toLocaleString('he-IL'); }
  function range(lo, hi) { return lo === hi ? money(lo) : money(lo) + '–' + Math.round(hi).toLocaleString('he-IL'); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function priceLink(url, label, val, q, name) {
    var n;
    if (url) { n = el('a', 'plink'); n.href = url; n.target = '_blank'; n.rel = 'noopener'; }
    else { n = el('span', 'plink is-plain'); }
    n.textContent = label + ' ' + money(val * q);
    if (name) n.title = name;
    return n;
  }

  function live(items) { return items.filter(function (it) { var s = st(it); return s !== SKIP && s !== VERIFY; }); }
  function sum(items) {
    var lo = 0, hi = 0;
    items.forEach(function (it) { var q = it.qty || 1; lo += it.low * q; hi += it.high * q; });
    return { lo: lo, hi: hi };
  }

  function paintSummary() {
    var items = state.data.items;
    var mine = live(items.filter(function (it) { return it.funded !== 'credit'; }));
    var kitchen = live(items.filter(function (it) { return it.funded === 'credit'; }));
    var done = live(items).filter(function (it) { return st(it) === 2; });
    var credit = state.data.kitchenCredit || 0;
    var m = sum(mine), k = sum(kitchen);

    document.getElementById('s-total').textContent = range(m.lo, m.hi);
    document.getElementById('s-done').textContent = money(sum(done).lo);
    document.getElementById('s-kitchen').textContent = range(k.lo, k.hi);
    document.getElementById('s-credit').textContent = '−' + money(credit);
    document.getElementById('s-ksurplus').textContent = range(Math.max(credit - k.hi, 0), Math.max(credit - k.lo, 0));

    var open = items.filter(function (it) { var s = st(it); return s === 0 || s === 1; }).length;
    var skip = items.filter(function (it) { return st(it) === SKIP; }).length;
    var verify = items.filter(function (it) { return st(it) === VERIFY; }).length;
    document.getElementById('c-open').textContent = open;
    document.getElementById('c-all').textContent = items.length;
    document.getElementById('c-skip').textContent = skip;
    document.getElementById('c-verify').textContent = verify;
    document.getElementById('bar').style.width = Math.round((done.length / items.length) * 100) + '%';
    var fin = document.getElementById('fin-furnish');
    if (fin) fin.textContent = range(m.lo, m.hi);
    var kf = document.getElementById('k-furnish');
    if (kf) kf.textContent = range(m.lo, m.hi);
  }

  function matches(it) {
    var s = st(it);
    if (!state.showSkip && (s === SKIP || s === VERIFY)) return false;
    if (state.filter === 'open' && s !== 0 && s !== 1) return false;
    if (state.filter === 'done' && s !== 2) return false;
    if (state.filter === 'verify' && s !== VERIFY) return false;
    if (state.filter === 'skip' && s !== SKIP) return false;
    if (state.q) {
      var hay = (it.title + ' ' + it.note + ' ' + it.store + ' ' + it.owner).toLowerCase();
      if (hay.indexOf(state.q.toLowerCase()) === -1) return false;
    }
    return true;
  }

  function rowNode(it) {
    var s = st(it);
    var row = el('div', 'row' + (s === 2 ? ' is-done' : '') + (s === SKIP ? ' is-skip' : '') + (s === VERIFY ? ' is-verify' : ''));

    var name = el('div', 'cell name');
    var t = el('div', 'item-title');
    if (it.url) {
      var a = el('a', null, it.title);
      a.href = it.url; a.target = '_blank'; a.rel = 'noopener';
      t.appendChild(a);
    } else { t.textContent = it.title; }
    if (it.funded === 'credit') t.appendChild(el('span', 'tag credit', 'מהזיכוי'));
    name.appendChild(t);
    if (it.note) name.appendChild(el('p', 'note', it.note));

    var rng = el('div', 'cell range');
    var q = it.qty || 1;
    if (q > 1) rng.appendChild(el('span', 'qty', '×' + q));
    rng.appendChild(priceLink(it.lowUrl, 'הזול', it.low, q, it.lowName));
    if (it.high !== it.low || it.highUrl) rng.appendChild(priceLink(it.highUrl, 'ממוצע', it.high, q, it.highName));

    var owner = el('div', 'cell owner');
    var osel = document.createElement('select');
    osel.setAttribute('aria-label', 'אחראי: ' + it.title);
    OWNERS.forEach(function (name) {
      var o = document.createElement('option');
      o.value = name; o.textContent = name;
      if (name === ow(it)) o.selected = true;
      osel.appendChild(o);
    });
    osel.addEventListener('change', function () {
      state.owner[it.id] = osel.value;
      saveOwner();
    });
    owner.appendChild(el('span', 'lbl', 'אחראי'));
    owner.appendChild(osel);

    var stCell = el('div', 'cell status');
    var sel = document.createElement('select');
    sel.setAttribute('aria-label', 'סטטוס: ' + it.title);
    LABELS.forEach(function (label, i) {
      var o = document.createElement('option');
      o.value = String(i); o.textContent = label;
      if (i === s) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      var v = Number(sel.value);
      if (v === (it.default || 0)) delete state.status[it.id]; else state.status[it.id] = v;
      saveStatus();
      row.className = 'row' + (v === 2 ? ' is-done' : '') + (v === SKIP ? ' is-skip' : '') + (v === VERIFY ? ' is-verify' : '');
      paintSummary();
      if (!state.showSkip && (v === SKIP || v === VERIFY)) render();
    });
    stCell.appendChild(sel);

    row.appendChild(name); row.appendChild(rng); row.appendChild(owner); row.appendChild(stCell);
    return row;
  }

  function render() {
    var list = document.getElementById('list');
    list.innerHTML = '';
    var visible = state.data.items.filter(matches);
    if (!visible.length) { list.appendChild(el('p', 'empty', 'אין פריטים שמתאימים לסינון.')); return; }
    var table = el('div', 'table');
    var thead = el('div', 'thead');
    ['פריט', 'טווח מחירים', 'אחריות', 'סטטוס'].forEach(function (label) { thead.appendChild(el('div', 'cell', label)); });
    table.appendChild(thead);
    visible.forEach(function (it) { table.appendChild(rowNode(it)); });
    list.appendChild(table);
  }

  document.getElementById('search').addEventListener('input', function (e) { state.q = e.target.value.trim(); render(); });
  document.getElementById('filter').addEventListener('change', function (e) { state.filter = e.target.value; render(); });
  document.getElementById('showskip').addEventListener('change', function (e) { state.showSkip = e.target.checked; render(); });
  document.getElementById('showskip').checked = state.showSkip;
  document.getElementById('reset').addEventListener('click', function () {
    if (!confirm('לאפס את כל הסימונים בדפדפן הזה?')) return;
    state.status = {}; state.owner = {}; saveStatus(); saveOwner(); render(); paintSummary();
  });

  var TABS = ['dash', 'fin', 'list'];
  function showTab(name) {
    if (TABS.indexOf(name) < 0) name = 'dash';
    TABS.forEach(function (t) {
      var p = document.getElementById('tab-' + t);
      var b = document.querySelector('.tab-btn[data-tab="' + t + '"]');
      if (p) p.hidden = (t !== name);
      if (b) { b.classList.toggle('is-active', t === name); b.setAttribute('aria-selected', t === name ? 'true' : 'false'); }
    });
    try { localStorage.setItem('apt105.tab', name); } catch (e) {}
  }
  Array.prototype.forEach.call(document.querySelectorAll('.tab-btn'), function (b) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
  });
  var initial = 'dash';
  try { initial = (location.hash || '').replace('#', '') || localStorage.getItem('apt105.tab') || 'dash'; } catch (e) {}
  showTab(initial);

  loadStatus();
  fetch('data.json', { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (data) { state.data = data; render(); paintSummary(); })
    .catch(function () { document.getElementById('list').innerHTML = '<p class="empty">לא הצלחתי לטעון את הנתונים.</p>'; });
})();
