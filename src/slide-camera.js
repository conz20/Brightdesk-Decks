// The live picture of the camera on a slide, only in the show. It is never kept or sent.
(() => {
  'use strict';

  let stream = null;
  let opening = null;
  // Counts up whenever the camera is put away, so a camera that opens too late is closed at once.
  let turn = 0;

  async function open() {
    const mine = turn;
    if (!(await window.brightdeskAudience?.openCamera?.())) return null;
    const found = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (mine !== turn) {
      found.getTracks().forEach(track => track.stop());
      return null;
    }
    stream = found;
    return stream;
  }
  function show(player) {
    opening ||= open().catch(error => {
      console.warn('The camera could not be opened.', error.name);
      return null;
    });
    void opening.then(found => {
      if (found) {
        player.srcObject = found;
        player.play().catch(() => {});
      } else player.dataset.state = 'off';
    });
  }
  // The light of the camera goes out on slides without it.
  function close() {
    turn += 1;
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    opening = null;
  }
  const keepFor = slide => {
    if (!slide.objects?.some(item => item.type === 'camera')) close();
  };

  window.BrightdeskSlideCamera = Object.freeze({ show, close, keepFor });
})();
