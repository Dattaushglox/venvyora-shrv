// Desktop wrapper — only needed if the PS calls for a desktop app.
// One-time:  npm i -D electron
// Run:       npm run dev   (in one terminal)   then   npm run electron
// Packaged:  npm run build, then set ELECTRON_PROD=1 to load client/dist instead of the dev server.
const { app, BrowserWindow, shell } = require('electron')
const path = require('path')

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    backgroundColor: '#dcdce1',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#dcdce1', symbolColor: '#0d0d10', height: 36 },
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  })

  if (process.env.ELECTRON_PROD) win.loadFile(path.join(__dirname, '../client/dist/index.html'))
  else win.loadURL('http://localhost:5173')

  // open external links in the real browser
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' } })
}

app.whenReady().then(createWindow)
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit())
