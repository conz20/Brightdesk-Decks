const electron = require('electron');
const { installFonts } = require('./vendor/brightdesk-type-preview/electron/fonts.cjs');
const { app, BrowserWindow, Menu, ipcMain, dialog, screen } = electron;
installFonts(electron);
const { createDesktopFrame } = require('./frame/desktop-frame');
const { blockSpellCheckDownloads } = require('./spellcheck-network');
const { SPELLING_LANGUAGES, chooseSpellingLanguage, connectSpellingMenu, placeDictionaries } = require('./bundled-spelling');
const { OWN_SPELLING_LANGUAGES, connectOwnSpelling, useOwnSpelling } = require('./own-spelling');
const { keepOfficialLanguageCopy } = require('./language-pack-store');
const { keepSavedWorkOnDisk } = require('./storage-durability');
const { keepRecentWork, openOnlyOnce } = require('./recent-work');
const { createWaitingFile } = require('./open-from-computer');

blockSpellCheckDownloads(app);
if (process.platform !== 'darwin') placeDictionaries(app.getPath('userData'));
keepSavedWorkOnDisk(app);
const packageConfig = require('../package.json');
const waitingFile = createWaitingFile();
openOnlyOnce(app, BrowserWindow, waitingFile);
keepRecentWork(app, ipcMain, packageConfig.brightdeskAppId);
const { APP_SLUGS } = require('./standalone-downloads');
const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const { openOfficeFile, exportOfficeFile, cleanFileName, ensureExtension } = require('./file-service');
const { fileProblem } = require('./file-problem');
const { writeFileSafely } = require('./safe-save');
const { BUILTIN_LANGUAGES, validateLanguagePack, validateWindowWords, getBuiltinLanguage } = require('./language-service');
const { readComputerLanguages, languageCatalogue } = require('./computer-language');
const { DictionaryService } = require('./dictionary-service');
const { createVoiceManagerHost } = require('@brightdesk/voice/electron/voice-manager');
const { getUpdaterPreferences } = require('./update-policy');
const { preparePresentation, prepareAudiencePresentation } = require('./presentation-session');
const { advance: advanceShow, follow: followLink } = require('./show-path');
const showInk = require('./show-ink');
const { createPace } = require('./show-timing');
const { createVideoService, writeWhole } = require('./video-service');
const { createCapture } = require('./decks-capture');
let mainWindow;
let agreementWindow;
let presenterWindow;
let audienceWindow;
let presentationState = null;
let presentationPace = null;
let presentationSessionId = 0;
let closingPresentation = false;
const { shouldRequireFirstLaunchTerms } = require('./installer-terms-policy');
let termsAccepted = false;
let autoUpdater;
const updatePublishingConfigured = Array.isArray(packageConfig.build?.publish) && packageConfig.build.publish.some(item => item?.provider === 'github' && item?.owner && item.owner !== 'YOUR_GITHUB_ACCOUNT');
let updateCheckInProgress = false;
let lastUpdateCheckAt = 0;
let dictionaryService;
let voiceManagerHost;
const standaloneAppNames = {
  pages: 'Pages', sheets: 'Sheets', slides: 'Decks', notes: 'Notes',
  database: 'Database', forms: 'Forms', lists: 'Lists', planner: 'Planner',
  todo: 'To Do', loop: 'Workspace'
};
const supportedStandaloneApps = new Set(Object.keys(APP_SLUGS));
const standaloneAppId = packageConfig.brightdeskAppId || null;
if (standaloneAppId && !supportedStandaloneApps.has(standaloneAppId)) {
  throw new Error(`Unsupported Brightdesk standalone app: ${standaloneAppId}`);
}

function sendUpdateState(state) { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('updates:state', state); }
// The camera is only for the slide show, and only while the slide that is shown has one.
const capture = standaloneAppId === 'slides' ? createCapture({
  electron,
  getMain: () => mainWindow,
  getAudience: () => audienceWindow,
  hasCamera: () => Boolean(presentationState?.slides[presentationState.current]?.objects?.some(item => item.type === 'camera'))
}) : null;
const desktopFrame = standaloneAppId === 'slides' ? createDesktopFrame({ electron, productName: 'Brightdesk Decks', accent: '#b24a00', also: capture.permits }) : null;
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 980, minHeight: 680,
    title: standaloneAppId ? `Brightdesk ${standaloneAppNames[standaloneAppId]}` : 'Brightdesk', backgroundColor: '#f5f6fa', ...desktopFrame?.options,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, additionalArguments: standaloneAppId ? [`--brightdesk-app=${standaloneAppId}`] : [] }
  });
  desktopFrame?.attach(mainWindow);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  connectOwnSpelling({ ipcMain, senderIsMain });
  connectSpellingMenu({ ipcMain, contents: mainWindow.webContents, senderIsMain });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', event => event.preventDefault());
  mainWindow.on('focus', () => { if (autoUpdater) checkForUpdates({ quiet: true }); });
}
function senderIsMain(event) { return mainWindow && event.sender === mainWindow.webContents; }
function isPresentationSender(event) {
  return Boolean(
    (presenterWindow && event.sender === presenterWindow.webContents)
    || (audienceWindow && event.sender === audienceWindow.webContents)
  );
}

function broadcastPresentation() {
  if (!presentationState) return;
  // The windows keep the pictures they were given at the start.
  const { pictures: _pictures, ink: _ink, ...state } = presentationState;
  const snapshot = structuredClone(state);
  if (presenterWindow && !presenterWindow.isDestroyed()) {
    presenterWindow.webContents.send('presentation:update', snapshot);
  }
  if (audienceWindow && !audienceWindow.isDestroyed()) {
    audienceWindow.webContents.send('presentation:update', prepareAudiencePresentation(snapshot));
  }
}

// Gives both windows, or only the other one, what is drawn or said right now.
function sendPart(part, { except } = {}) {
  for (const window of [presenterWindow, audienceWindow]) {
    if (window && !window.isDestroyed() && window.webContents !== except) window.webContents.send('presentation:part', part);
  }
}
const sendInk = () => sendPart({ strokes: presentationState.ink?.[presentationState.current] || [] });

// The show is at a new slide or effect. Timings are written down, and the next step is planned.
function notePresentationPlace() {
  presentationPace?.at(presentationState);
  if (presentationState.mode === 'record' && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('presentation:moved', { index: presentationState.current });
}
function movePresentation(control) {
  if (!presentationState) return;
  goInPresentation(advanceShow(presentationState, presentationState.slides, control, { loop: presentationState.setup?.loop }));
}
function goInPresentation(place) {
  const was = presentationState.current;
  Object.assign(presentationState, place);
  broadcastPresentation();
  if (was !== presentationState.current) sendInk();
  notePresentationPlace();
}

function endPresentation() {
  if (closingPresentation || !presentationState) return;
  closingPresentation = true;
  const { current: finalIndex, mode, ink = {}, slides } = presentationState;
  const drawn = Object.entries(ink).filter(([, strokes]) => strokes.length).map(([index, strokes]) => ({ slide: slides[index].id, strokes }));
  const timings = presentationPace?.finish() || [];
  presentationPace = null;
  presentationState = null;
  presentationSessionId += 1;
  const presenter = presenterWindow;
  const audience = audienceWindow;
  presenterWindow = null;
  audienceWindow = null;

  for (const window of [presenter, audience]) {
    if (window && !window.isDestroyed()) window.close();
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('presentation:ended', { current: finalIndex, mode, timings, drawn });
  }
}

function attachPresentationWindowLifecycle(window, sessionId) {
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.on('closed', () => {
    if (presenterWindow === window) presenterWindow = null;
    if (audienceWindow === window) audienceWindow = null;
    if (presentationSessionId === sessionId && !closingPresentation && presentationState) endPresentation();
  });
}

async function createPresentationWindows(snapshot, sessionId) {
  const primary = screen.getPrimaryDisplay();
  const displays = screen.getAllDisplays();
  const audienceDisplay = displays.find(display => display.id !== primary.id) || null;
  let presenterBounds;
  let audienceBounds;

  if (audienceDisplay) {
    const p = primary.bounds;
    const a = audienceDisplay.bounds;
    const presenterWidth = Math.min(1100, Math.max(620, Math.round(p.width * 0.78)));
    const presenterHeight = Math.min(900, Math.max(560, Math.round(p.height * 0.88)));
    presenterBounds = {
      x: p.x + Math.round((p.width - presenterWidth) / 2),
      y: p.y + Math.round((p.height - presenterHeight) / 2),
      width: presenterWidth,
      height: presenterHeight
    };
    audienceBounds = { x: a.x, y: a.y, width: a.width, height: a.height };
  } else {
    const p = primary.bounds;
    const split = Math.floor(p.width / 2);
    presenterBounds = { x: p.x, y: p.y, width: split, height: p.height };
    audienceBounds = { x: p.x + split, y: p.y, width: p.width - split, height: p.height };
  }

  // Reading view is one ordinary window, with the slide as large as the window allows.
  const isReading = snapshot.setup?.reading === true;
  if (isReading) {
    const { workArea } = primary;
    const width = Math.min(1180, Math.round(workArea.width * 0.8));
    const height = Math.min(workArea.height, Math.round((width * 9) / 16) + 80);
    audienceBounds = { x: workArea.x + Math.round((workArea.width - width) / 2), y: workArea.y + Math.round((workArea.height - height) / 2), width, height };
  }

  presenterWindow = isReading ? null : new BrowserWindow({
    x: presenterBounds.x, y: presenterBounds.y,
    width: presenterBounds.width, height: presenterBounds.height,
    minWidth: 440, minHeight: 520,
    title: 'Brightdesk Decks — Presenter View',
    backgroundColor: '#171923',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'presenter-preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  audienceWindow = new BrowserWindow({
    x: audienceBounds.x, y: audienceBounds.y,
    width: audienceBounds.width, height: audienceBounds.height,
    minWidth: 360, minHeight: 260,
    title: isReading ? `${snapshot.title} — Brightdesk Decks` : 'Brightdesk Decks — Slide Show',
    backgroundColor: '#0b0c13',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'audience-preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });

  const presenter = presenterWindow;
  const audience = audienceWindow;
  if (presenter) attachPresentationWindowLifecycle(presenter, sessionId);
  attachPresentationWindowLifecycle(audience, sessionId);
  await Promise.all([
    presenter?.loadFile(path.join(__dirname, 'presenter.html')),
    audience.loadFile(path.join(__dirname, 'audience.html'))
  ]);
  if (!presentationState || presenter?.isDestroyed() || audience.isDestroyed()) {
    throw new Error('The presentation windows could not be started.');
  }

  presenter?.webContents.send('presentation:init', structuredClone(snapshot));
  audience.webContents.send('presentation:init', prepareAudiencePresentation(snapshot));
  presenter?.show();
  audience.show();
  if (audienceDisplay && !isReading) audience.setFullScreen(true);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
  (presenter || audience).focus();

  return { ok: true, displayMode: audienceDisplay ? 'extended-display' : 'side-by-side' };
}

ipcMain.handle('presentation:start', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const mode = ['rehearse', 'record'].includes(payload?.mode) ? payload.mode : 'show';
  const snapshot = { ...preparePresentation(payload), mode };
  if (presentationState) {
    return { ok: true, alreadyRunning: true, displayMode: audienceWindow && audienceWindow.isFullScreen() ? 'extended-display' : 'side-by-side' };
  }
  closingPresentation = false;
  const sessionId = ++presentationSessionId;
  presentationState = snapshot;
  try {
    const started = await createPresentationWindows(snapshot, sessionId);
    if (started.ok && presentationState) {
      presentationPace = createPace({ slides: snapshot.slides, useTimings: mode === 'show', loop: snapshot.setup?.loop, goOn: () => movePresentation({ action: 'next' }) });
      notePresentationPlace();
    }
    return started;
  } catch (error) {
    if (presentationSessionId === sessionId) endPresentation();
    throw error;
  }
});

ipcMain.on('presentation:control', (event, control) => {
  if (!isPresentationSender(event) || !presentationState) return;
  try {
    if (control?.action === 'link') {
      const does = followLink(presentationState, presentationState.slides, control.index);
      // Decks does not go online by itself, so the address is shown to copy.
      if (does?.open) event.sender.send('presentation:address', does.open);
      if (does?.end) endPresentation();
      if (!does?.place) return;
      goInPresentation(does.place);
      return;
    }
    if (control?.action === 'ink') {
      presentationState.ink = showInk.change(presentationState.ink || {}, presentationState.current, control);
      const strokes = presentationState.ink[presentationState.current];
      sendPart({ strokes }, { except: event.sender });
      return;
    }
    if (control?.action === 'laser') {
      sendPart({ laser: showInk.readLaser(control.at) }, { except: event.sender });
      return;
    }
    movePresentation(control);
  } catch {
    // Ignore malformed presentation controls from an isolated renderer.
  }
});

// Subtitles come from the main window, where the words are written down.
ipcMain.on('presentation:say', (event, words) => {
  if (!senderIsMain(event) || !presentationState || typeof words?.text !== 'string') return;
  sendPart({ words: { text: words.text.slice(0, 500), place: words.place === 'top' ? 'top' : 'bottom' } });
});

ipcMain.on('presentation:end', event => {
  if (!isPresentationSender(event)) return;
  endPresentation();
});


function termsFilePath() { return path.join(app.getAppPath(), 'TERMS_AND_CONDITIONS.txt'); }
async function readTerms() { return fs.readFile(termsFilePath(), 'utf8'); }
async function hasCurrentTermsAcceptance() {
  try {
    const [terms, record] = await Promise.all([
      readTerms(),
      fs.readFile(path.join(app.getPath('userData'), 'terms-acceptance.json'), 'utf8').then(JSON.parse)
    ]);
    const digest = crypto.createHash('sha256').update(terms).digest('hex');
    return record?.termsSha256 === digest && record?.accepted === true;
  } catch { return false; }
}
function createAgreementWindow() {
  agreementWindow = new BrowserWindow({
    width: 780, height: 820, minWidth: 620, minHeight: 620,
    title: 'Brightdesk Terms and Conditions',
    resizable: true, minimizable: false, maximizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'terms-preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  agreementWindow.loadFile(path.join(__dirname, 'terms.html'));
  agreementWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  agreementWindow.webContents.on('will-navigate', event => event.preventDefault());
  agreementWindow.on('closed', () => {
    agreementWindow = null;
    if (!termsAccepted) app.quit();
  });
}
function acceptTermsAndContinue() {
  if (!agreementWindow) return;
  termsAccepted = true;
  agreementWindow.close();
  createWindow();
  initUpdater();
}
ipcMain.handle('terms:get-text', async event => {
  if (!agreementWindow || event.sender !== agreementWindow.webContents) throw new Error('Invalid terms window.');
  return readTerms();
});
ipcMain.handle('terms:accept', async event => {
  if (!agreementWindow || event.sender !== agreementWindow.webContents) throw new Error('Invalid terms window.');
  const terms = await readTerms();
  const termsSha256 = crypto.createHash('sha256').update(terms).digest('hex');
  const record = { accepted: true, termsVersion: '1.0', termsSha256, acceptedAt: new Date().toISOString(), appVersion: app.getVersion() };
  await fs.mkdir(app.getPath('userData'), { recursive: true });
  await fs.writeFile(path.join(app.getPath('userData'), 'terms-acceptance.json'), `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  acceptTermsAndContinue();
  return { ok: true };
});
ipcMain.handle('terms:decline', event => {
  if (!agreementWindow || event.sender !== agreementWindow.webContents) throw new Error('Invalid terms window.');
  termsAccepted = false;
  app.quit();
  return { ok: true };
});
ipcMain.handle('app:version', event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); return app.getVersion(); });


function languagePackDirectory() {
  return path.join(app.getPath('userData'), 'language-packs');
}

async function readBundledLanguagePack(code) {
  const metadata = getBuiltinLanguage(code);
  if (!metadata) throw new Error('That language is not in the protected Brightdesk language catalogue.');
  const source = path.join(__dirname, 'languages', metadata.file);
  const pack = validateLanguagePack(JSON.parse(await fs.readFile(source, 'utf8')));
  if (pack.code !== metadata.code) throw new Error('The bundled language pack does not match its protected catalogue entry.');
  return { pack, bytes: await fs.readFile(source) };
}

// The words of the Decks window. They come with the program, so an update can change them.
async function readWindowWords(code) {
  if (code === 'en-AU') return {};
  return validateWindowWords(JSON.parse(await fs.readFile(path.join(__dirname, 'window-words', getBuiltinLanguage(code).file), 'utf8')));
}

async function ensureLanguagePackDirectory() {
  const directory = languagePackDirectory();
  await fs.mkdir(directory, { recursive: true });
  const defaultPath = path.join(directory, 'en-AU.json');
  const { pack, bytes } = await readBundledLanguagePack('en-AU');
  await keepOfficialLanguageCopy(defaultPath, bytes);
  await fs.chmod(defaultPath, 0o444).catch(() => {});
  return directory;
}

async function readInstalledLanguagePacks() {
  const directory = await ensureLanguagePackDirectory();
  const packs = [];
  for (const metadata of BUILTIN_LANGUAGES) {
    const filename = `${metadata.code}.json`;
    const target = path.join(directory, filename);
    try {
      await fs.access(target);
      const bundled = await readBundledLanguagePack(metadata.code);
      await keepOfficialLanguageCopy(target, bundled.bytes);
      packs.push(bundled.pack);
      await fs.chmod(target, 0o444).catch(() => {});
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn(`Skipping language pack ${metadata.code}: ${error.message}`);
    }
  }
  if (!packs.some(pack => pack.code === 'en-AU')) throw new Error('The protected default English language pack is missing or has been modified.');
  return packs;
}

ipcMain.handle('languages:list', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const packs = await readInstalledLanguagePacks();
  const installed = await Promise.all(packs.map(async pack => ({ ...pack, windowWords: await readWindowWords(pack.code) })));
  const builtIn = BUILTIN_LANGUAGES.map(({ code, name, nativeName, proofingCode, isDefault }) => ({ code, name, nativeName, proofingCode, isDefault }));
  const session = mainWindow.webContents.session;
  return {
    available: builtIn,
    installed,
    spellCheckerLanguages: process.platform === 'darwin' ? [] : process.platform === 'win32' ? [...(session.availableSpellCheckerLanguages || []), ...OWN_SPELLING_LANGUAGES] : [...SPELLING_LANGUAGES, ...OWN_SPELLING_LANGUAGES],
    usesNativeMacSpellChecker: process.platform === 'darwin',
    // Read from this computer's own settings, so the first start can follow its language and region.
    computer: readComputerLanguages(app),
    catalogue: languageCatalogue()
  };
});

ipcMain.handle('languages:install', async (event, code) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const metadata = getBuiltinLanguage(code);
  if (!metadata) throw new Error('That language is not in the protected Brightdesk language catalogue.');
  const { pack, bytes } = await readBundledLanguagePack(code);
  const directory = await ensureLanguagePackDirectory();
  const destination = path.join(directory, `${pack.code}.json`);
  try {
    const existing = await fs.readFile(destination);
    const existingHash = crypto.createHash('sha256').update(existing).digest();
    const bundledHash = crypto.createHash('sha256').update(bytes).digest();
    if (!crypto.timingSafeEqual(existingHash, bundledHash)) throw new Error('An installed language pack has been modified. Brightdesk will not overwrite it. Reinstall the official application package to restore the protected resource.');
    return { ok: true, code: pack.code, alreadyInstalled: true };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await fs.writeFile(destination, bytes, { flag: 'wx', mode: 0o444 });
  await fs.chmod(destination, 0o444).catch(() => {});
  return { ok: true, code: pack.code };
});

ipcMain.handle('languages:set-proofing', async (event, code) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const packs = await readInstalledLanguagePacks();
  const pack = packs.find(item => item.code === code || (item.proofingCode && item.proofingCode === code));
  if (!pack) throw new Error('Install this language pack before selecting it for proofing.');
  if (process.platform === 'darwin') return { ok: true, usesNativeMacSpellChecker: true, supported: true };
  const proofingCode = pack.proofingCode || pack.code;
  // Some languages are checked by src/own-spelling.js.
  const language = (await useOwnSpelling(mainWindow.webContents, proofingCode)) || chooseSpellingLanguage({ userData: app.getPath('userData'), session: mainWindow.webContents.session, proofingCode, computerLanguages: app.getPreferredSystemLanguages() });
  if (!language) return { ok: false, supported: false, available: [...SPELLING_LANGUAGES, ...OWN_SPELLING_LANGUAGES] };
  return { ok: true, supported: true, code: language };
});

ipcMain.handle('dictionaries:list', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  return dictionaryService.installed();
});

ipcMain.handle('dictionaries:catalog', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const [installed, catalogue] = await Promise.all([dictionaryService.installed(), Promise.resolve(dictionaryService.catalogue())]);
  const installedCodes = new Set(installed.map(item => item.locale.toLowerCase()));
  return catalogue.map(item => ({ ...item, installed: installedCodes.has(item.locale.toLowerCase()) }));
});


ipcMain.handle('dictionaries:check', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!payload || typeof payload.locale !== 'string' || typeof payload.text !== 'string') throw new Error('A dictionary language and document text are required.');
  return dictionaryService.checkText(payload.locale, payload.text);
});

async function checkForUpdates({ quiet = false, force = false } = {}) {
  if (!updatePublishingConfigured) return { ok: false, message: 'Automatic updates will be available after the Brightdesk GitHub release repository is configured.' };
  if (!autoUpdater) return { ok: false, message: 'The update service is not configured for this build yet.' };
  const now = Date.now();
  if (updateCheckInProgress) return { ok: true, message: 'An update check is already running.' };
  if (!force && now - lastUpdateCheckAt < 5 * 60 * 1000) return { ok: true, message: 'The update service checked recently.' };
  updateCheckInProgress = true; lastUpdateCheckAt = now;
  try { await autoUpdater.checkForUpdates(); return { ok: true }; }
  catch (error) {
    if (!quiet) sendUpdateState({ status: 'error', message: error.message || 'Could not check for updates.' });
    return { ok: false, message: error.message || 'Could not check for updates.' };
  } finally { updateCheckInProgress = false; }
}
function initUpdater() {
  if (!app.isPackaged) return;
  if (!updatePublishingConfigured) {
    sendUpdateState({ status: 'unavailable', message: 'Automatic updates are not configured for this build yet.' });
    return;
  }
  if (process.platform === 'linux' && !process.env.APPIMAGE) {
    sendUpdateState({ status: 'external', message: 'For .deb installs, update Brightdesk with your Linux package manager or install the latest .deb.' });
    return;
  }
  try {
    ({ autoUpdater } = require('electron-updater'));
    Object.assign(autoUpdater, getUpdaterPreferences());

    autoUpdater.allowUnverifiedLinuxPackages = false;
    autoUpdater.on('checking-for-update', () => sendUpdateState({ status: 'checking', message: 'Checking for updates…' }));
    autoUpdater.on('update-available', info => sendUpdateState({ status: 'available', message: `Brightdesk ${info.version} is available. Download it when you are ready.` }));
    autoUpdater.on('update-not-available', () => sendUpdateState({ status: 'current', message: 'Brightdesk is up to date.' }));
    autoUpdater.on('download-progress', p => sendUpdateState({ status: 'downloading', message: `Downloading update: ${Math.round(p.percent)}%` }));
    autoUpdater.on('update-downloaded', info => sendUpdateState({ status: 'downloaded', message: `Brightdesk ${info.version} and its updated app modules are ready. Restart to apply the update.` }));
    autoUpdater.on('error', err => sendUpdateState({ status: 'error', message: err.message || 'Update check failed.' }));
    /* The suite installer contains the app modules. A suite release updates the shell and every changed module together. */
    setTimeout(() => checkForUpdates({ quiet: true, force: true }), 12000);
    setInterval(() => checkForUpdates({ quiet: true, force: true }), 6 * 60 * 60 * 1000);
  } catch (error) { sendUpdateState({ status: 'unavailable', message: 'Update service is not configured in this build.' }); }
}

// Templates someone imports: checked, cleaned and kept in this product's user-data folder (see template-library.js).
require('./template-ipc').registerTemplateHandlers({
  ipcMain, dialog, shell: require('electron').shell,
  userData: () => app.getPath('userData'),
  families: ['slides'],
  isMainSender: senderIsMain,
  getWindow: () => mainWindow,
  open: file => openChosen(file),
  preview: file => openOfficeFile(file, {}).then(opened => require('./template-preview').slidePreview(opened))
});
ipcMain.handle('file:open', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Office files', extensions: ['docx','xlsx','xlsm','csv','tsv','pptx','ppt','pps','txt','md','html','bdesk'] }, { name: 'All files', extensions: ['*'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  return openChosen(result.filePaths[0]);
});
// The window is only told that a file is waiting. It cannot name a file itself.
ipcMain.handle('file:is-waiting', event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  return standaloneAppId === 'slides' && waitingFile.isWaiting();
});
ipcMain.handle('file:open-waiting', event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const filePath = waitingFile.take();
  return filePath ? openChosen(filePath) : null;
});
ipcMain.handle('file:forget-waiting', event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  waitingFile.take();
});
// A file with a password stays chosen until the right password is given, or another file is opened.
let lockedFile = null;
async function openChosen(filePath, password) {
  lockedFile = null;
  try {
    return await openOfficeFile(filePath, { password });
  } catch (error) {
    if (!['NEEDS_PASSWORD', 'WRONG_PASSWORD'].includes(error.code)) {
      console.error('A file could not be opened.', error);
      throw new Error(fileProblem(error));
    }
    lockedFile = filePath;
    return { locked: true, name: path.basename(filePath), wrong: error.code === 'WRONG_PASSWORD' };
  }
}
ipcMain.handle('file:unlock', (event, password) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!lockedFile) throw new Error('Choose the file again.');
  return openChosen(lockedFile, String(password ?? ''));
});
const readPassword = value => (typeof value === 'string' && value ? { password: value } : {});
ipcMain.handle('file:export', async (event, payload, password) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!payload || !['pages','sheets','slides','notes'].includes(payload.kind)) throw new Error('Unsupported export request.');
  const filters = {
    pages: [{ name: 'DOCX document', extensions: ['docx'] }, { name: 'HTML', extensions: ['html'] }],
    sheets: [{ name: 'XLSX workbook', extensions: ['xlsx'] }, { name: 'CSV', extensions: ['csv'] }],
    slides: [{ name: 'PPTX presentation', extensions: ['pptx'] }],
    notes: [{ name: 'Markdown', extensions: ['md'] }, { name: 'Text', extensions: ['txt'] }]
  }[payload.kind];
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(payload.title), filters });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, filters[0]?.extensions?.[0]);
  await exportOfficeFile(payload, filePath, readPassword(password));
  return { canceled: false, filePath };
});
ipcMain.handle('decks:handouts', async (event, handouts) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (standaloneAppId !== 'slides') throw new Error('Handouts are made only in Brightdesk Decks.');
  const { makeHandouts } = require('./decks-handouts');
  const data = await makeHandouts({ title: handouts?.title, layout: handouts?.layout, slides: handouts?.slides });
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: `${cleanFileName(handouts.title || 'Presentation')} handouts.docx`, filters: [{ name: 'Word document', extensions: ['docx'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  await writeFileSafely(ensureExtension(result.filePath, 'docx'), data);
  return { canceled: false };
});
ipcMain.handle('decks:pictures', async (event, given) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (standaloneAppId !== 'slides') throw new Error('Slides are saved as pictures only in Brightdesk Decks.');
  const { savePictures } = require('./decks-handouts');
  const result = await dialog.showOpenDialog(mainWindow, { title: 'Choose a folder for the pictures', properties: ['openDirectory', 'createDirectory'] });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return { canceled: false, count: await savePictures(result.filePaths[0], cleanFileName(given?.title || 'Presentation'), given?.images) };
});
const videoService = standaloneAppId === 'slides' ? createVideoService({ BrowserWindow, ipcMain }) : null;
ipcMain.handle('decks:video', async (event, payload, choices) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  if (!videoService) throw new Error('Videos are made only in Brightdesk Decks.');
  if (videoService.isBusy()) throw new Error('Another video is being made. Wait until it is finished.');
  const show = prepareAudiencePresentation(preparePresentation(payload));
  const kind = choices?.kind === 'gif' ? 'gif' : 'mp4';
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: `${cleanFileName(payload?.title || 'Presentation')}.${kind}`, filters: [{ name: kind === 'gif' ? 'Animated GIF' : 'MP4 video', extensions: [kind] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  const tell = part => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('decks:video-progress', part); };
  tell(0);
  const data = await videoService.make(show, choices, tell);
  if (!data) return { canceled: true };
  await writeWhole(ensureExtension(result.filePath, kind), data);
  return { canceled: false };
});
ipcMain.handle('decks:video-cancel', event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  videoService?.cancel();
});
ipcMain.handle('project:save', async (event, project, password) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(project?.title || 'Brightdesk project') + '.bdesk', filters: [{ name: 'Brightdesk project', extensions: ['bdesk'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, 'bdesk');
  await exportOfficeFile({ project }, filePath, readPassword(password)); return { canceled: false, filePath };
});
ipcMain.handle('project:open', async event => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Brightdesk project', extensions: ['bdesk'] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  return openChosen(result.filePaths[0]);
});
ipcMain.handle('file:pdf', async (event, payload) => {
  if (!senderIsMain(event)) throw new Error('Invalid sender.');
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath: cleanFileName(payload?.title || 'Brightdesk document') + '.pdf', filters: [{ name: 'PDF document', extensions: ['pdf'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = ensureExtension(result.filePath, 'pdf');
  const pdf = await mainWindow.webContents.printToPDF({ printBackground: true, preferCSSPageSize: standaloneAppId === 'slides', pageSize: 'A4', margins: { top: 0.55, bottom: 0.55, left: 0.6, right: 0.6 } });
  await writeFileSafely(filePath, pdf); desktopFrame?.rememberPdf(filePath); return { canceled: false, filePath };
});
ipcMain.handle('updates:check', async event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); return checkForUpdates({ force: true }); });
ipcMain.handle('updates:download', async event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); if (!autoUpdater) return { ok: false }; await autoUpdater.downloadUpdate(); return { ok: true }; });
ipcMain.handle('updates:install', async event => { if (!senderIsMain(event)) throw new Error('Invalid sender.'); if (!autoUpdater) return { ok: false }; autoUpdater.quitAndInstall(); return { ok: true }; });

app.whenReady().then(async () => { app.setName(packageConfig.productName || 'Brightdesk'); dictionaryService = new DictionaryService(app.getPath('userData')); voiceManagerHost = createVoiceManagerHost({
  electron,
  productName: 'Brightdesk Decks',
  getMainWindow: () => mainWindow
});
Menu.setApplicationMenu(null); termsAccepted = !shouldRequireFirstLaunchTerms({ platform: process.platform, isPackaged: app.isPackaged }) || await hasCurrentTermsAcceptance(); if (termsAccepted) { createWindow(); initUpdater(); } else { createAgreementWindow(); } app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) { if (termsAccepted) createWindow(); else createAgreementWindow(); } }); });
app.on('before-quit', () => { void voiceManagerHost?.dispose(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
