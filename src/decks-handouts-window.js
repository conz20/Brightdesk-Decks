// Asks how the handouts should look, draws every slide as a picture, and saves them as a Word document.
(() => {
  'use strict';

  const LAYOUTS = [
    ['notes-beside', 'Notes next to slides'],
    ['lines-beside', 'Blank lines next to slides'],
    ['notes-below', 'Notes below slides'],
    ['lines-below', 'Blank lines below slides'],
    ['outline', 'Outline only']
  ];
  const WIDTH = 1280;

  // The slides are drawn from the same paper the Print page shows, so both always look the same.
  async function drawSlides(chooseLayout) {
    const { DEFAULTS } = window.BrightdeskPrintSettings;
    const tools = await import('./frame/pdfjs/pdf.min.mjs');
    tools.GlobalWorkerOptions.workerSrc = new URL('frame/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
    let data;
    try {
      chooseLayout('full', []);
      data = await window.brightdesk.printPreview({
        ...DEFAULTS,
        landscape: true,
        ownPages: true
      });
    } finally {
      chooseLayout(null, []);
    }
    const file = await tools.getDocument({
      data: new Uint8Array(data),
      isEvalSupported: false
    }).promise;
    try {
      const pictures = [];
      for (let number = 1; number <= file.numPages; number += 1) {
        const page = await file.getPage(number);
        const viewport = page.getViewport({
          scale: WIDTH / page.getViewport({ scale: 1 }).width
        });
        const paper = Object.assign(document.createElement('canvas'), {
          width: Math.ceil(viewport.width),
          height: Math.ceil(viewport.height)
        });
        await page.render({ canvas: paper, viewport }).promise;
        // The slide sits in the middle of the paper.
        const height = Math.round((WIDTH * 9) / 16);
        const slide = Object.assign(document.createElement('canvas'), {
          width: WIDTH,
          height
        });
        slide.getContext('2d').drawImage(paper, 0, Math.round((paper.height * 0.996 - height) / 2), WIDTH, height, 0, 0, WIDTH, height);
        const picture = await new Promise(resolve => slide.toBlob(resolve, 'image/png'));
        pictures.push(new Uint8Array(await picture.arrayBuffer()));
      }
      return pictures;
    } finally {
      await file.loadingTask.destroy();
    }
  }

  function ask(frame) {
    return new Promise(resolve => {
      let answer = null;
      const choices = LAYOUTS.map(([id, caption], index) => {
        const input = frame.make('input', {
          type: 'radio',
          name: 'handout-layout',
          value: id,
          checked: index === 0
        });
        Object.assign(input.style, {
          display: 'inline-block',
          width: '16px',
          height: '16px',
          margin: '0 9px 0 0',
          verticalAlign: 'middle'
        });
        return frame.make('label', {}, [input, caption]);
      });
      const box = frame.dialog({
        title: 'Create handouts',
        content: [
          frame.make('p', {
            text: 'Makes a Word document you can change and print.'
          }),
          ...choices
        ],
        action: 'Create',
        onAction: () => {
          answer = box.querySelector('input:checked').value;
        }
      });
      box.addEventListener('close', () => resolve(answer));
    });
  }

  async function create({ frame, title, slides, chooseLayout }) {
    const layout = await ask(frame);
    if (!layout) return;
    try {
      const pictures = layout === 'outline' ? [] : await drawSlides(chooseLayout);
      const { canceled } = await window.brightdesk.saveHandouts({
        title,
        layout,
        slides: slides.map((slide, index) => ({
          title: slide.title || '',
          body: slide.body || '',
          notes: slide.notes || '',
          image: pictures[index]
        }))
      });
      if (!canceled) frame.showMessage('Handouts saved');
    } catch (error) {
      console.error('The handouts could not be saved.', error);
      frame.showMessage('The handouts could not be saved. Choose another place and try again.');
    }
  }

  async function savePictures({ frame, title, chooseLayout }) {
    try {
      const { canceled, count } = await window.brightdesk.savePictures({ title, images: await drawSlides(chooseLayout) });
      if (!canceled) frame.showMessage(`Saved ${count} ${count === 1 ? 'picture' : 'pictures'}`);
    } catch (error) {
      console.error('The pictures could not be saved.', error);
      frame.showMessage('The pictures could not be saved. Choose another folder and try again.');
    }
  }

  window.BrightdeskDecksHandouts = Object.freeze({ create, savePictures, drawSlides });
})();
