// نافذة تطبيق وميض (Electron): تشغّل خادم الواجهة محلياً وتعرضه في نافذة مستقلة
const {app, BrowserWindow, shell} = require('electron');
const net = require('net');
const path = require('path');

if (!app.requestSingleInstanceLock()) { app.quit(); }

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

async function start() {
  const port = await freePort();
  process.env.PORT = String(port);
  process.env.WAMEED_NO_OPEN = '1';
  if (app.isPackaged) {
    // مجلد البرنامج للقراءة فقط: البيانات في مجلد المستخدم والفيديوهات في Videos
    process.env.WAMEED_HOME = app.getPath('userData');
    process.env.QURAN_VIDEOS_DIR = process.env.QURAN_VIDEOS_DIR || path.join(app.getPath('videos'), 'Wameed');
  }
  const server = require(path.join(__dirname, '..', 'ui.js'));
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));

  const win = new BrowserWindow({
    width: 880, height: 960, minWidth: 560, minHeight: 600,
    title: 'وميض — صانع الفيديو',
    icon: path.join(__dirname, '..', 'icon.png'),
    backgroundColor: '#070b16',
    autoHideMenuBar: true,
  });
  win.setMenu(null);
  win.loadURL(`http://127.0.0.1:${port}/`);
  win.webContents.setWindowOpenHandler(({url}) => { shell.openExternal(url); return {action: 'deny'}; });
}

app.whenReady().then(start);
app.on('window-all-closed', () => app.quit());
