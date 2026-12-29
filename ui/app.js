const $ = s => document.querySelector(s);
const mode = new URLSearchParams(location.search).get('mode') || 'all';
const NAMES = { word:'Word', excel:'Excel', note:'OneNote' };
const L = { vi:{new:'Mới',open:'Mở',save:'Lưu thành',image:'Ảnh',table:'Bảng',sheet:'Thêm sheet',sort:'Sắp xếp cột',page:'Thêm trang',todo:'Việc cần làm',saved:'Đã tự động lưu',full:'Bộ nhớ tự lưu đã đầy, hãy lưu ra tệp'},
  en:{new:'New',open:'Open',save:'Save as',image:'Image',table:'Table',sheet:'Add sheet',sort:'Sort column',page:'Add page',todo:'To-do',saved:'Autosaved',full:'Autosave is full, save to a file'} };
let lang = localStorage.lang || 'vi', tabs = JSON.parse(localStorage.tabs || '[]'), cur = 0, col = 'A', undo = [], redo = [];
const t = k => L[lang][k];
const tab = () => tabs[cur];
const blank = type => ({ type, name: NAMES[type] + ' ' + (tabs.length + 1),
  data: type === 'word' ? '<p><br></p>' : type === 'excel' ? { sheets:[{name:'Sheet1',cells:{}}], cur:0 } : { pages:['<p><br></p>'], cur:0 } });
const autosave = () => {
  try { localStorage.tabs = JSON.stringify(tabs); $('#status').textContent = t('saved'); }
  catch { $('#status').textContent = t('full'); }
};
const el = (parent, tag, text, fn) => {
  const e = parent.appendChild(document.createElement(tag));
  if (text !== undefined) e.textContent = text;
  if (fn) e.onclick = fn;
  return e;
};
const cmd = (c, v) => { document.execCommand(c, false, v); $('.page').dispatchEvent(new Event('input')); };

function value(sheet, key, seen = new Set()) {
  const raw = sheet.cells[key] ?? '';
  if (raw[0] !== '=') return raw !== '' && !isNaN(raw) ? Number(raw) : raw;
  if (seen.has(key)) return '#CIRC!';
  const next = new Set(seen).add(key), p = new formulaParser.Parser();
  const at = (r, c) => value(sheet, letter(c.index) + (r.index + 1), next);
  p.on('callCellValue', (c, done) => done(at(c.row, c.column)));
  p.on('callRangeValue', (a, b, done) => {
    const rows = [];
    for (let r = a.row.index; r <= b.row.index; r++) {
      const row = [];
      for (let c = a.column.index; c <= b.column.index; c++) row.push(at({index:r}, {index:c}));
      rows.push(row);
    }
    done(rows);
  });
  const out = p.parse(raw.slice(1));
  return out.error || out.result;
}
const letter = i => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);

function grid(main) {
  const d = tab().data, s = d.sheets[d.cur];
  let rows = 50, cols = 15;
  for (const k of Object.keys(s.cells)) {
    const [, c, r] = k.match(/([A-Z]+)(\d+)/);
    rows = Math.max(rows, +r); cols = Math.max(cols, [...c].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0));
  }
  const table = el(main, 'table'), head = el(table, 'tr'), inputs = [];
  el(head, 'th');
  for (let c = 0; c < cols; c++) el(head, 'th', letter(c));
  for (let r = 1; r <= rows; r++) {
    const tr = el(table, 'tr'); el(tr, 'th', r);
    for (let c = 0; c < cols; c++) {
      const key = letter(c) + r, i = el(el(tr, 'td'), 'input');
      i.value = value(s, key);
      inputs.push([key, i]);
      i.onfocus = () => { col = letter(c); i.value = s.cells[key] ?? ''; };
      i.onblur = () => i.value = value(s, key);
      i.onkeydown = e => { if (e.key === 'Enter') i.blur(); };
      i.oninput = () => {
        undo.push(JSON.stringify(d)); redo = [];
        if (undo.length > 100) undo.shift();
        s.cells[key] = i.value; if (!i.value) delete s.cells[key];
        for (const [k, other] of inputs) if (other !== i) other.value = value(s, k);
        autosave();
      };
    }
  }
}

function sortColumn() {
  const s = tab().data.sheets[tab().data.cur], rows = {};
  if (Object.values(s.cells).some(v => v[0] === '=')) return alert('Chưa sắp xếp được sheet có công thức');
  undo.push(JSON.stringify(tab().data));
  for (const [k, v] of Object.entries(s.cells)) {
    const [, c, r] = k.match(/([A-Z]+)(\d+)/);
    if (r > 1) (rows[r] ||= {})[c] = v;
  }
  const sorted = Object.values(rows).sort((a, b) => String(a[col] ?? '').localeCompare(String(b[col] ?? ''), 'vi', { numeric: true }));
  for (const k of Object.keys(s.cells)) if (+k.match(/\d+/)[0] > 1) delete s.cells[k];
  sorted.forEach((row, i) => { for (const c in row) s.cells[c + (i + 2)] = row[c]; });
  render();
}

function editor(main, html, store) {
  const page = el(main, 'div');
  page.className = 'page'; page.contentEditable = true; page.innerHTML = html;
  page.oninput = () => { store(page.innerHTML); autosave(); };
  page.onchange = e => { e.target.toggleAttribute('checked', e.target.checked); page.oninput(); };
}

function insertImage() {
  const sel = getSelection(), range = sel.rangeCount && sel.getRangeAt(0).cloneRange();
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
  f.onchange = () => {
    const reader = new FileReader();
    reader.onload = () => { $('.page').focus(); if (range) { sel.removeAllRanges(); sel.addRange(range); } cmd('insertImage', reader.result); };
    reader.readAsDataURL(f.files[0]);
  };
  f.click();
}

function render() {
  const nav = $('#tabs'), rib = $('#ribbon'), main = $('#main');
  nav.textContent = rib.textContent = main.textContent = '';
  tabs.forEach((x, i) => {
    const b = el(nav, 'button', x.name, () => { cur = i; undo = []; redo = []; render(); });
    if (i === cur) b.className = 'on';
    el(nav, 'button', '×', () => {
      if (!confirm('Đóng ' + x.name + '? Phần chưa lưu ra tệp sẽ mất.')) return;
      tabs.splice(i, 1); cur = 0; undo = []; redo = []; if (!tabs.length) tabs.push(blank(mode === 'all' ? 'word' : mode)); render();
    });
  });
  const btn = (label, fn) => { const b = el(rib, 'button', label, fn); b.onmousedown = e => e.preventDefault(); };
  for (const type of mode === 'all' ? Object.keys(NAMES) : [mode]) btn(t('new') + ' ' + NAMES[type], () => { tabs.push(blank(type)); cur = tabs.length - 1; render(); });
  btn(t('open'), api.open); btn(t('save'), saveFile);
  btn('VI/EN', () => { lang = localStorage.lang = lang === 'vi' ? 'en' : 'vi'; render(); });
  const x = tab(), d = x.data;
  if (x.type === 'excel') {
    d.sheets.forEach((s, i) => btn(s.name, () => { d.cur = i; render(); }));
    btn(t('sheet'), () => { d.sheets.push({ name: 'Sheet' + (d.sheets.length + 1), cells: {} }); d.cur = d.sheets.length - 1; render(); });
    btn(t('sort'), sortColumn);
    grid(main);
  } else {
    [['B','bold'],['I','italic'],['U','underline'],['⯇','justifyLeft'],['☰','justifyCenter'],['⯈','justifyRight'],['•','insertUnorderedList']].forEach(([a, c]) => btn(a, () => cmd(c)));
    for (const [c, list] of [['fontName',['Arial','Times New Roman','Calibri','Consolas']],['fontSize',['3','1','2','4','5','6','7']]]) {
      const s = el(rib, 'select'); list.forEach(v => el(s, 'option', v)); s.onchange = () => cmd(c, s.value);
    }
    const color = el(rib, 'input'); color.type = 'color'; color.onchange = () => cmd('foreColor', color.value);
    btn(t('image'), insertImage);
    btn(t('table'), () => cmd('insertHTML', '<table>' + ('<tr>' + '<td><br></td>'.repeat(3) + '</tr>').repeat(3) + '</table><p><br></p>'));
    if (x.type === 'note') {
      d.pages.forEach((_, i) => btn(String(i + 1), () => { d.cur = i; render(); }));
      btn(t('page'), () => { d.pages.push('<p><br></p>'); d.cur = d.pages.length - 1; render(); });
      btn(t('todo'), () => cmd('insertHTML', '<div><input type="checkbox">&nbsp;</div>'));
      editor(main, d.pages[d.cur], h => d.pages[d.cur] = h);
    } else editor(main, d, h => x.data = h);
  }
  autosave();
}

async function saveFile() {
  const x = tab(), d = x.data;
  let data = d, text = '';
  if (x.type === 'excel') data = d.sheets.map(s => ({ name: s.name, cells: Object.fromEntries(Object.entries(s.cells).map(([k, raw]) => {
    const v = value(s, k), c = { v, t: typeof v === 'number' ? 'n' : typeof v === 'boolean' ? 'b' : 's' };
    if (raw[0] === '=') c.f = raw.slice(1);
    return [k, c];
  })) }));
  else if (x.type === 'note') data = JSON.stringify(d);
  else text = $('.page').innerText;
  try {
    const file = await api.save({ type: x.type, data, raw: d, text, name: x.name });
    if (file) { x.name = file.split(/[\\/]/).pop(); render(); }
  } catch (e) { alert('Lưu lỗi: ' + e.message); }
}

api.onFile(f => {
  let data = f.data;
  if (f.type === 'note' && typeof data === 'string') data = JSON.parse(data);
  tabs.push({ type: f.type, name: f.path.split(/[\\/]/).pop(), data });
  cur = tabs.length - 1; render();
});
const find = () => window.find($('#q').value, false, false, true);
$('#next').onclick = find;
$('#rep').onclick = () => {
  const s = getSelection();
  if ($('.page') && s.rangeCount && $('.page').contains(s.anchorNode) && s.toString().toLowerCase() === $('#q').value.toLowerCase()) cmd('insertText', $('#r').value);
  find();
};
addEventListener('keydown', e => {
  if (!e.ctrlKey) return;
  const k = e.key.toLowerCase();
  if (k === 's') { e.preventDefault(); saveFile(); }
  if (k === 'f' || k === 'h') { e.preventDefault(); $('#find').hidden = false; $('#q').focus(); }
  if (tab().type === 'excel' && (k === 'z' || k === 'y')) {
    e.preventDefault();
    const from = k === 'z' ? undo : redo, to = k === 'z' ? redo : undo;
    if (from.length) { to.push(JSON.stringify(tab().data)); tab().data = JSON.parse(from.pop()); render(); }
  }
});
if (!tabs.length) tabs.push(blank(mode === 'all' ? 'word' : mode));
render();
