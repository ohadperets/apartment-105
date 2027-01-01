(function () {
  var STORE = 'apt105.v1';
  var state = {
    data: null,
    status: {},
    group: 'all',
    filter: 'all',
    q: ''
  };

  function loadStatus() {
    try { state.status = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; }
    catch (e) { state.status = {}; }
  }
  function saveStatus() {
    try { localStorage.setItem(STORE, JSON.stringify(state.status)); } catch (e) {}
  }
  function st(id) { return state.status[id] || 0; }

  function money(n) { return '₪' + Number(n).toLocaleString('he-IL'); }
  function total(it) { return it.price * (it.qty || 1); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function totals() {
    var must = 0, all = 0, done = 0;
    state.data.items.forEach(function (it) {
      var t = total(it);
      all += t;
      if (it.must) must += t;
      if (st(it.id) === 2) done += t;
    });
    return { must: must, all: all, done: done, left: all - done };
  }

  function paintSummary() {
    var t = totals();
    var credit = state.data.kitchenCredit || 0;
    document.getElementById('sum-must').textContent = money(t.must);
    document.getElementById('sum-all').textContent = money(t.all);
    var creditEl = document.getElementById('sum-credit');
    creditEl.dir = 'ltr';
    creditEl.textContent = '−' + money(credit);
    var net = t.must - credit;
    document.getElementById('sum-net').textContent = net <= 0 ? 'עודף ' + money(-net) : money(net);
    document.getElementById('sum-done').textContent = money(t.done);
    document.getElementById('sum-left').textContent = money(t.left);
    var pct = t.all ? Math.round((t.done / t.all) * 100) : 0;
    document.getElementById('bar').style.width = pct + '%';
    var items = state.data.items;
    var open = items.filter(function (it) { return st(it.id) !== 2; }).length;
    document.getElementById('count-left').textContent = open;
    document.getElementById('count-all').textContent = items.length;
  }

  function buildChips() {
    var box = document.getElementById('group-chips');
    box.innerHTML = '';
    var defs = [{ id: 'all', label: 'הכול' }].concat(state.data.groups);
    defs.forEach(function (g) {
      var b = el('button', 'chip', g.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.group === g.id));
      b.addEventListener('click', function () {
        state.group = g.id;
        buildChips();
        render();
      });
      box.appendChild(b);
    });
  }

  function matches(it) {
    if (state.group !== 'all' && it.group !== state.group) return false;
    if (state.filter === 'must' && !it.must) return false;
    if (state.filter === 'optional' && it.must) return false;
    if (state.filter === 'open' && st(it.id) === 2) return false;
    if (state.filter === 'done' && st(it.id) !== 2) return false;
    if (state.q) {
      var hay = (it.title + ' ' + it.note + ' ' + it.store + ' ' + it.owner).toLowerCase();
      if (hay.indexOf(state.q.toLowerCase()) === -1) return false;
    }
    return true;
  }

  function statusLabel(s) {
    return s === 0 ? 'לא נסגר' : s === 1 ? 'הוזמן' : 'הגיע';
  }

  function itemNode(it) {
    var s = st(it.id);
    var row = el('article', 'item' + (s === 2 ? ' is-done' : ''));

    var btn = el('button', 'status', s === 2 ? '✓' : s === 1 ? '·' : '');
    btn.type = 'button';
    btn.dataset.s = String(s);
    btn.setAttribute('aria-label', it.title + ' — ' + statusLabel(s) + '. לחיצה לקידום הסטטוס.');
    btn.addEventListener('click', function () {
      var cur = st(it.id);
      var next = (cur + 1) % 3;
      if (next === 0) delete state.status[it.id];
      else state.status[it.id] = next;
      saveStatus();
      row.replaceWith(itemNode(it));
      paintSummary();
    });

    var body = el('div', 'item-body');
    var title = el('p', 'item-title');
    if (it.url) {
      var a = el('a', null, it.title);
      a.href = it.url;
      a.target = '_blank';
      a.rel = 'noopener';
      title.appendChild(a);
    } else {
      title.textContent = it.title;
    }
    if (!it.must) {
      var tag = el('span', 'tag opt', 'רשות');
      title.appendChild(tag);
    }

    var meta = el('p', 'item-meta');
    var bits = [];
    bits.push('<b>' + money(total(it)) + '</b>');
    if ((it.qty || 1) > 1) bits.push(it.qty + ' × ' + money(it.price));
    bits.push(it.store);
    bits.push('אחריות: ' + it.owner);
    meta.innerHTML = bits.join(' · ');

    var note = el('p', 'item-note', it.note);

    body.appendChild(title);
    body.appendChild(meta);
    if (it.note) body.appendChild(note);
    row.appendChild(btn);
    row.appendChild(body);
    return row;
  }

  function render() {
    var list = document.getElementById('list');
    list.innerHTML = '';
    var visible = state.data.items.filter(matches);
    if (!visible.length) {
      list.appendChild(el('p', 'empty', 'אין פריטים שמתאימים לסינון.'));
      return;
    }
    state.data.groups.forEach(function (g) {
      var items = visible.filter(function (it) { return it.group === g.id; });
      if (!items.length) return;
      var sec = el('section', 'group');
      var head = el('div', 'group-head');
      head.appendChild(el('h2', null, g.label));
      var sum = items.reduce(function (a, it) { return a + total(it); }, 0);
      head.appendChild(el('span', null, items.length + ' פריטים · ' + money(sum)));
      sec.appendChild(head);
      items.forEach(function (it) { sec.appendChild(itemNode(it)); });
      list.appendChild(sec);
    });
  }

  document.getElementById('search').addEventListener('input', function (e) {
    state.q = e.target.value.trim();
    render();
  });
  document.getElementById('filter').addEventListener('change', function (e) {
    state.filter = e.target.value;
    render();
  });
  document.getElementById('reset').addEventListener('click', function () {
    if (!confirm('לאפס את כל הסימונים בדפדפן הזה?')) return;
    state.status = {};
    saveStatus();
    render();
    paintSummary();
  });

  loadStatus();
  fetch('data.json', { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (data) {
      state.data = data;
      buildChips();
      render();
      paintSummary();
    })
    .catch(function () {
      document.getElementById('list').innerHTML = '<p class="empty">לא הצלחתי לטעון את הנתונים.</p>';
    });
})();
