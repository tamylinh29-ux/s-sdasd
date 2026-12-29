const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const fs = require('fs/promises'), path = require('path');
const TYPES = { '.docx':'word','.doc':'word','.txt':'word','.html':'word','.xlsx':'excel','.xls':'excel','.csv':'excel','.upnote':'note','.vhs':'all' };
const fileArg = argv => argv.slice(1).find(a => TYPES[path.extname(a).toLowerCase()]);
const first = fileArg(process.argv);
const flag = process.argv.find(a => a.startsWith('--app='));
const mode = flag ? flag.slice(6) : (first ? TYPES[path.extname(first).toLowerCase()] : 'all');
app.setPath('userData', path.join(app.getPath('appData'), 'Upstair', mode));
let win;

async function read(file) {
  const ext = path.extname(file).toLowerCase(), type = TYPES[ext];
  if (ext === '.vhs') {
    const f = JSON.parse(await fs.readFile(file, 'utf8'));
    if (f.app !== 'upstair' || !['word','excel','note'].includes(f.type)) throw new Error('Tệp .vhs không hợp lệ');
    return { type: f.type, path: file, data: f.data };
  }
  if (type === 'excel') {
    const XLSX = require('xlsx');
    const wb = XLSX.read(await fs.readFile(file), { cellFormula: true });
    const sheets = wb.SheetNames.map(name => {
      const cells = {};
      for (const [k, c] of Object.entries(wb.Sheets[name]))
        if (k[0] !== '!') cells[k] = c.f ? '=' + c.f : String(c.v ?? '');
      return { name, cells };
    });
    return { type, path: file, data: { sheets, cur: 0 } };
  }
  if (ext === '.docx') {
    const r = await require('mammoth').convertToHtml({ path: file });
    return { type, path: file, data: r.value };
  }
  let text = await fs.readFile(file, 'utf8');
  if (ext === '.doc' && !text.trimStart().startsWith('<')) throw new Error('Chưa hỗ trợ .doc nhị phân, hãy đổi sang .docx');
  if (ext === '.txt') text = text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\r?\n/g,'<br>');
  return { type, path: file, data: text };
}

async function save(_, { type, data, raw, text, name }) {
  const exts = { word:['docx','doc','txt','pdf'], excel:['xlsx','xls','csv','pdf'], note:['upnote','pdf'] }[type];
  exts.unshift('vhs');
  const r = await dialog.showSaveDialog(win, { defaultPath: name.replace(/\.\w+$/, '') + '.' + exts[0],
    filters: exts.map(e => ({ name: e.toUpperCase(), extensions: [e] })) });
  if (r.canceled) return null;
  const file = r.filePath, ext = path.extname(file).slice(1).toLowerCase();
  let out = data;
  if (ext === 'vhs') out = JSON.stringify({ app: 'upstair', version: 1, type, data: raw });
  else if (ext === 'pdf') out = await win.webContents.printToPDF({ printBackground: true });
  else if (type === 'excel') {
    const XLSX = require('xlsx'), wb = XLSX.utils.book_new();
    for (const s of data) {
      const ws = {}, range = { s: { r:0, c:0 }, e: { r:0, c:0 } };
      for (const [k, c] of Object.entries(s.cells)) {
        ws[k] = c; const p = XLSX.utils.decode_cell(k);
        range.e.r = Math.max(range.e.r, p.r); range.e.c = Math.max(range.e.c, p.c);
      }
      ws['!ref'] = XLSX.utils.encode_range(range);
      XLSX.utils.book_append_sheet(wb, ws, s.name);
    }
    out = XLSX.write(wb, { type: 'buffer', bookType: ext === 'xls' ? 'biff8' : ext });
  } else if (ext === 'docx') out = await require('html-to-docx')(data);
  else if (ext === 'doc') out = '<html><meta charset="utf-8"><body>' + data + '</body></html>';
  else if (ext === 'txt') out = text;
  await fs.writeFile(file, out);
  return file;
}

const send = async f => {
  try { win.webContents.send('file', await read(f)); }
  catch (e) { dialog.showErrorBox('Không mở được tệp', e.message); }
};

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_, argv) => { win.restore(); win.focus(); const f = fileArg(argv); if (f) send(f); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({ width: 1280, height: 800, webPreferences: { preload: path.join(__dirname, 'preload.js'), devTools: !app.isPackaged } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.loadFile('ui/index.html', { query: { mode } });
    if (first) win.webContents.once('did-finish-load', () => send(first));
    ipcMain.handle('save', save);
    ipcMain.handle('open', async () => {
      const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Upstair', extensions: Object.keys(TYPES).map(e => e.slice(1)) }] });
      if (!r.canceled) await send(r.filePaths[0]);
    });
  });
  app.on('window-all-closed', () => app.quit());
}
