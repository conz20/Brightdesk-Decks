// Live subtitles: what the presenter says is written under the slide. It is heard and written on this computer.
(() => {
  'use strict';

  const { SAMPLE_RATE, createSegmenter, readPhrase } = window.BrightdeskSpeechSegmenter;
  const KEY = 'brightdesk-decks-subtitles';
  const PLACES = [
    ['off', 'Off'],
    ['bottom', 'Below the slide'],
    ['top', 'Above the slide']
  ];
  const frame = () => window.BrightdeskFrame;
  const placeNow = () => {
    const kept = localStorage.getItem(KEY);
    return PLACES.some(([id]) => id === kept) ? kept : 'off';
  };
  let session = null;

  async function hear(current) {
    await window.brightdesk.armSpeechMicrophone();
    try {
      current.sound = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true
        }
      });
    } finally {
      await window.brightdesk.disarmSpeechMicrophone();
    }
    if (current.isOver) return;
    current.context = new AudioContext({ sampleRate: SAMPLE_RATE });
    await current.context.audioWorklet.addModule('frame/speech-capture-worklet.js');
    const capture = new AudioWorkletNode(current.context, 'brightdesk-speech-capture', { numberOfOutputs: 0 });
    capture.port.onmessage = ({ data }) => void current.segmenter.push(data);
    current.context.createMediaStreamSource(current.sound).connect(capture);
    await window.brightdesk.startSpeech();
  }

  // Starts listening with the show. When that does not work, the show goes on without subtitles.
  async function begin() {
    if (placeNow() === 'off' || session) return;
    const current = { isOver: false, writing: Promise.resolve() };
    session = current;
    current.segmenter = createSegmenter({
      onPhrase: samples => {
        current.writing = current.writing
          .then(() => window.brightdesk.recogniseSpeech(samples))
          .then(words => {
            const { text } = readPhrase(words);
            if (text && !current.isOver) window.brightdesk.sayInPresentation({ text, place: placeNow() });
          })
          .catch(error => console.warn('A subtitle could not be written.', error));
      }
    });
    try {
      await hear(current);
    } catch (error) {
      console.warn('Subtitles could not start.', error);
      const why = error?.name === 'NotFoundError' ? 'No microphone was found' : 'The microphone or the speech files cannot be used';
      window.brightdesk.sayInPresentation({
        text: `${why}, so there are no subtitles.`,
        place: placeNow()
      });
      await end();
    }
  }
  async function end() {
    const current = session;
    if (!current || current.isOver) return;
    current.isOver = true;
    current.sound?.getTracks().forEach(track => track.stop());
    await current.writing;
    await current.context?.close();
    await window.brightdesk.stopSpeech();
    session = null;
  }

  function addTool(place) {
    const now = placeNow();
    frame().large(
      place,
      'subtitles',
      'Subtitles',
      button =>
        frame().menu(
          button,
          'Subtitles',
          PLACES.map(([id, caption]) => ({
            caption,
            current: id === now,
            pick: () => {
              localStorage.setItem(KEY, id);
              window.renderToolbar?.();
              frame().showMessage(
                id === 'off' ? 'Subtitles are off' : 'What you say is written on the screen while you present, in English and only on this computer'
              );
            }
          }))
        ),
      {
        menu: true,
        pressed: now !== 'off',
        hint: 'Write what you say under the slide while you present, without the internet'
      }
    );
  }

  window.BrightdeskDeckSubtitles = Object.freeze({ begin, end, addTool });
})();
