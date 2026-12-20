// Saves a presentation as an MP4 video. A window nobody sees draws the slides, exactly as the slide show does.
'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');

// The slides are always 1280 by 720. A larger video draws them with more dots.
const SIZES = Object.freeze({ 720: 1, 1080: 1.5, 2160: 3 });
// A GIF is far larger than a video of the same size, so it is smaller. Its pictures are drawn large and made smaller.
const GIF_HEIGHTS = Object.freeze([360, 540, 720]);

function readChoices(given) {
  const isGif = given?.kind === 'gif';
  const wanted = Number(given?.height);
  const height = isGif ? (GIF_HEIGHTS.includes(wanted) ? wanted : 540) : SIZES[wanted] ? wanted : 1080;
  const usual = Number(given?.usual);
  return {
    ...(isGif ? { kind: 'gif' } : {}),
    width: (height * 16) / 9,
    height,
    usual: Number.isFinite(usual) ? Math.min(60, Math.max(1, usual)) : 5,
    useTimings: given?.useTimings !== false
  };
}

// The file appears under its name only when it is whole.
async function writeWhole(filePath, data) {
  const unfinished = `${filePath}.${process.pid}.part`;
  try {
    await fs.writeFile(unfinished, data);
    await fs.rename(unfinished, filePath);
  } catch (error) {
    await fs.rm(unfinished, { force: true }).catch(() => {});
    throw error;
  }
}

function createVideoService({ BrowserWindow, ipcMain }) {
  let job = null;
  const isMaker = event => job !== null && event.sender === job.window.webContents && event.senderFrame === job.window.webContents.mainFrame;
  const finish = (how, value) => {
    const done = job;
    if (!done) return;
    job = null;
    if (!done.window.isDestroyed()) done.window.destroy();
    done[how](value);
  };

  ipcMain.handle('video:frame', async event => {
    if (!isMaker(event)) throw new Error('Invalid sender.');
    const { window, choices } = job;
    let image = await window.webContents.capturePage(undefined, {
      stayHidden: true
    });
    const size = image.getSize();
    if (size.width !== choices.width || size.height !== choices.height)
      image = image.resize({
        width: choices.width,
        height: choices.height,
        quality: 'best'
      });
    return image.toBitmap();
  });
  ipcMain.on('video:progress', (event, part) => {
    if (isMaker(event) && Number.isFinite(part)) job.tell(Math.min(1, Math.max(0, part)));
  });
  ipcMain.on('video:done', (event, data) => {
    if (isMaker(event)) finish('resolve', Buffer.from(data));
  });
  ipcMain.on('video:failed', (event, words) => {
    if (isMaker(event)) finish('reject', new Error(String(words).slice(0, 300)));
  });

  return Object.freeze({
    isBusy: () => job !== null,
    cancel: () => finish('resolve', null),
    // Answers with the finished file, or null when the person cancelled.
    make(show, given, tell = () => {}) {
      if (job) throw new Error('Another video is being made. Wait until it is finished.');
      const choices = readChoices(given);
      return new Promise((resolve, reject) => {
        const window = new BrowserWindow({
          show: false,
          width: 1280,
          height: 720,
          useContentSize: true,
          frame: false,
          webPreferences: {
            preload: path.join(__dirname, 'video-maker-preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            backgroundThrottling: false,
            offscreen: { deviceScaleFactor: SIZES[choices.height] || 1 }
          }
        });
        job = { window, choices, resolve, reject, tell };
        window.webContents.setAudioMuted(true);
        window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        window.webContents.on('will-navigate', event => event.preventDefault());
        window.webContents.on('render-process-gone', () =>
          finish('reject', new Error('The video could not be finished. Choose a smaller size and try again.'))
        );
        window
          .loadFile(path.join(__dirname, 'video-maker.html'))
          .then(() => {
            if (job?.window === window) window.webContents.send('video:start', { show, choices });
          })
          .catch(error => finish('reject', error));
      });
    }
  });
}

module.exports = { SIZES, readChoices, writeWhole, createVideoService };
