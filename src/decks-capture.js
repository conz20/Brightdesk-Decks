// The camera in the show, and recording the screen. Both stay blocked until the person asks for them.
'use strict';

const { isExactTrustedLocalDocument } = require('./frame/speech-permissions');

const OPEN_FOR = 10_000;

// The rule for both: the right window, its own page, asked for a moment ago, and nothing more than that.
function isAllowed({ isRightWindow, isMainFrame, armed, requestingUrl, expectedUrl } = {}) {
  return isRightWindow === true && isMainFrame === true && armed === true && isExactTrustedLocalDocument(requestingUrl, expectedUrl);
}
const isOnlyCamera = types => Array.isArray(types) && types.length === 1 && types[0] === 'video';

function createCapture({ electron, getMain, getAudience, hasCamera, now = Date.now }) {
  const { desktopCapturer, dialog, ipcMain, systemPreferences } = electron;
  let cameraUntil = 0;
  let screenUntil = 0;
  let isCameraAllowed = false;
  let sources = [];
  let chosen = null;

  const isFrom = (event, window) =>
    Boolean(window) && !window.isDestroyed() && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame;
  const urlOf = window => (window && !window.isDestroyed() ? window.webContents.getURL() : '');
  function permits(webContents, permission, details) {
    const about = { isMainFrame: details?.isMainFrame === true, requestingUrl: details?.requestingUrl };
    if (permission === 'media') {
      const audience = getAudience();
      const types = details?.mediaTypes || (details?.mediaType ? [details.mediaType] : []);
      return (
        isOnlyCamera(types) &&
        isAllowed({
          ...about,
          isRightWindow: Boolean(audience) && webContents === audience.webContents,
          armed: now() < cameraUntil,
          expectedUrl: urlOf(audience)
        })
      );
    }
    if (permission === 'display-capture') {
      const main = getMain();
      return isAllowed({
        ...about,
        isRightWindow: Boolean(main) && webContents === main.webContents,
        armed: now() < screenUntil && chosen !== null,
        expectedUrl: urlOf(main)
      });
    }
    return false;
  }

  ipcMain.handle('camera:open', async event => {
    const audience = getAudience();
    if (!isFrom(event, audience) || !hasCamera()) return false;
    if (!isCameraAllowed) {
      const { response } = await dialog.showMessageBox(audience, {
        type: 'question',
        title: 'Brightdesk Decks',
        message: 'Show your camera on this slide?',
        detail: 'The people who watch your slides will see it. The picture is not saved, and nothing is sent from this computer.',
        buttons: ['Show the camera', 'Not now'],
        defaultId: 0,
        cancelId: 1
      });
      if (response !== 0) return false;
      isCameraAllowed = true;
    }
    if (process.platform === 'darwin' && !(await systemPreferences.askForMediaAccess('camera'))) return false;
    cameraUntil = now() + OPEN_FOR;
    return true;
  });

  ipcMain.handle('screen:sources', async event => {
    const main = getMain();
    if (!isFrom(event, main)) throw new Error('Invalid sender.');
    const own = main.getMediaSourceId();
    // One after the other: on some computers asking for both at once finds nothing when there are no other windows.
    const found = [];
    for (const type of ['screen', 'window'])
      found.push(...(await desktopCapturer.getSources({ types: [type], thumbnailSize: { width: 320, height: 200 } }).catch(() => [])));
    sources = found.filter(({ id }) => id !== own);
    return sources.map(({ id, name, thumbnail }) => ({
      id,
      name: String(name).slice(0, 120),
      kind: id.startsWith('screen') ? 'screen' : 'window',
      picture: thumbnail.isEmpty() ? null : thumbnail.toDataURL()
    }));
  });
  ipcMain.handle('screen:choose', (event, id) => {
    const main = getMain();
    if (!isFrom(event, main)) throw new Error('Invalid sender.');
    chosen = sources.find(source => source.id === id) || null;
    if (!chosen) throw new Error('This screen or window is not there any more.');
    screenUntil = now() + OPEN_FOR;
    const { session } = main.webContents;
    session.setDisplayMediaRequestHandler((request, answer) => {
      const isRight = chosen !== null && now() < screenUntil && request.frame === getMain()?.webContents.mainFrame;
      const video = chosen;
      chosen = null;
      screenUntil = 0;
      if (isRight) answer({ video });
      else answer({});
    });
  });
  // Decks gets out of the way while the screen is recorded. Opening its window again stops the recording.
  ipcMain.handle('screen:hide', event => {
    const main = getMain();
    if (!isFrom(event, main)) throw new Error('Invalid sender.');
    main.once('restore', () => {
      if (!main.isDestroyed()) main.webContents.send('screen:back');
    });
    main.minimize();
  });

  return { permits };
}

module.exports = { isAllowed, createCapture };
