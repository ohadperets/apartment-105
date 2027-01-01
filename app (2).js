(function () {
  var STORE = 'apt105.v2';
  var SKIP = 3;
  var VERIFY = 4;
  var state = { data: null, status: {}, group: 'all', filter: 'all', q: '', showSkip: true };

  function loadStatus() {
    try { state.status = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { state.status = {}; }
  }
  function saveStatus() { try { localStorage.setItem(STORE, JSON.stringify(state.status)); } catch (e) {} }
  function st(id) {
    var v = state.status[id];
    if (v != null) return v;
    var it = state.data && state.data.items.filter(function (x) { return x.id === id; })[0];
    return it && it.default ? it.default : 0;
  }
  function money(n) { return '₪' + Math.round(n).toLocaleString('he-IL'); }
  function range(lo, hi) { return lo === hi ? money(lo) : money(lo) + '–' + Math.round(hi).toLocaleString('he-IL'); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function sum(items) {
    var lo = 0, hi = 0;
    items.forEach(function (it) { var q = it.qty || 1; lo += it.low * q; hi += it.high * q; });
    return { lo: lo, hi: hi };
  }
  function counted(items) { return items.filter(function (it) { var s = st(it.id); return s !== SKIP && s !== VERIFY; }); }

  function paintSummary() {
    var items = state.data.items;
    var kitchen = counted(items.filter(function (it) { return it.group === 'kitchen'; }));
    var restAll = counted(items.filter(function (it) { return it.group !== 'kitchen'; }));
    var restMust = restAll.filter(function (it) { return it.must; });
    var k = sum(kitchen), ra = sum(restAll), rm = sum(restMust);
    var credit = state.data.kitchenCredit || 0;

    document.getElementById('s-kitchen').textContent = range(k.lo, k.hi);
    document.getElementById('s-credit').textContent = '−' + money(credit);
    var sLo = credit - k.hi, sHi = credit - k.lo;
    document.getElementById('s-ksurplus').textContent = range(Math.max(sLo, 0), Math.max(sHi, 0));
    document.getElementById('s-rest-must').textContent = range(rm.lo, rm.hi);
    document.getElementById('s-rest-all').textContent = range(ra.lo, ra.hi);

    var done = items.filter(function (it) { return st(it.id) === 2; });
    var open = items.filter(function (it) { return st(it.id) === 0 || st(it.id) === 1; });
    var skipped = items.filter(function (it) { return st(it.id) === SKIP; });
    var verify = items.filter(function (it) { return st(it.id) === VERIFY; });
    document.getElementById('c-open').textContent = open.length;
    document.getElementById('c-all').textContent = items.length;
    document.getElementById('c-done').textContent = money(sum(done).lo);
    document.getElementById('c-skip').textContent = skipped.length;
    document.getElementById('c-verify').textContent = verify.length;
    var pct = items.length ? Math.round((done.length / items.length) * 100) : 0;
    document.getElementById('bar').style.width = pct + '%';
  }

  function buildChips() {
    var box = document.getElementById('group-chips');
    box.innerHTML = '';
    var defs = [{ id: 'all', label: 'הכול' }].concat(state.data.groups);
    defs.forEach(function (g) {
      var b = el('button', 'chip', g.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.group === g.id));
      b.addEventListener('click', function () { state.group = g.id; buildChips(); render(); });
      box.appendChild(b);
    });
  }

  function matches(it) {
    if (state.group !== 'all' && it.group !== state.group) return false;
    var sid = st(it.id);
    if (!state.showSkip && (sid === SKIP || sid === VERIFY)) return false;
    if (state.filter === 'must' && !it.must) return false;
    if (state.filter === 'optional' && it.must) return false;
    if (state.filter === 'open' && st(it.id) !== 0 && st(it.id) !== 1) return false;
    if (state.filter === 'done' && sid !== 2) return false;
    if (state.filter === 'verify' && sid !== VERIFY) return false;
    if (state.q) {
      var hay = (it.title + ' ' + it.note + ' ' + it.store + ' ' + it.owner).toLowerCase();
      if (hay.indexOf(state.q.toLowerCase()) === -1) return false;
    }
    return true;
  }

  var LABELS = ['לא נסגר', 'הוזמן', 'הגיע', 'לא רלוונטי', 'לבדוק'];

  function rowNode(it) {
    var s = st(it.id);
    var row = el('div', 'row' + (s === 2 ? ' is-done' : '') + (s === SKIP ? ' is-skip' : '') + (s === VERIFY ? ' is-verify' : ''));

    var name = el('div', 'cell name');
    var t = el('div', 'item-title');
    if (it.url) {
      var a = el('a', null, it.title);
      a.href = it.url; a.target = '_blank'; a.rel = 'noopener';
      t.appendChild(a);
    } else { t.textContent = it.title; }
    if (!it.must) t.appendChild(el('span', 'tag opt', 'רשות'));
    name.appendChild(t);
    if (it.note) name.appendChild(el('p', 'note', it.note));

    var rng = el('div', 'cell range');
    var bdi = document.createElement('bdi');
    var q = it.qty || 1;
    bdi.textContent = (q > 1 ? '×' + q + ' · ' : '') + range(it.low * q, it.high * q);
    rng.appendChild(bdi);

    var owner = el('div', 'cell owner', it.owner);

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
      if (v === 0) delete state.status[it.id]; else state.status[it.id] = v;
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
    state.data.groups.forEach(function (g) {
      var items = visible.filter(function (it) { return it.group === g.id; });
      if (!items.length) return;
      var sec = el('section', 'group');
      var head = el('div', 'group-head');
      head.appendChild(el('h2', null, g.label));
      var s = sum(counted(items));
      var sub = el('span', null, items.length + ' פריטים · ');
      var sb = document.createElement('bdi');
      sb.textContent = range(s.lo, s.hi);
      sub.appendChild(sb);
      head.appendChild(sub);
      sec.appendChild(head);
      var table = el('div', 'table');
      var thead = el('div', 'thead');
      ['פריט', 'טווח מחירים', 'אחריות', 'סטטוס'].forEach(function (label) {
        thead.appendChild(el('div', 'cell', label));
      });
      table.appendChild(thead);
      items.forEach(function (it) { table.appendChild(rowNode(it)); });
      sec.appendChild(table);
      list.appendChild(sec);
    });
  }

  document.getElementById('search').addEventListener('input', function (e) { state.q = e.target.value.trim(); render(); });
  document.getElementById('filter').addEventListener('change', function (e) { state.filter = e.target.value; render(); });
  document.getElementById('showskip').addEventListener('change', function (e) { state.showSkip = e.target.checked; render(); });
  document.getElementById('showskip').checked = state.showSkip;
  document.getElementById('reset').addEventListener('click', function () {
    if (!confirm('לאפס את כל הסימונים בדפדפן הזה?')) return;
    state.status = {}; saveStatus(); render(); paintSummary();
  });

  loadStatus();
  fetch('data.json', { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (data) { state.data = data; buildChips(); render(); paintSummary(); })
    .catch(function () { document.getElementById('list').innerHTML = '<p class="empty">לא הצלחתי לטעון את הנתונים.</p>'; });
})();
