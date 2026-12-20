const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const content = require('../src/slide-content.js');
const motion = require('../src/slide-motion.js');
const objects = require('../src/slide-objects-service.js');
const session = require('../src/presentation-session.js');
const slides = require('../src/slides-service.js');
const timing = require('../src/show-timing.js');
const soundFile = require('../src/sound-file.js');
const video = require('../src/video-file.js');
const { readChoices, writeWhole } = require('../src/video-service.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');

const ID = letter => `pic-${letter.repeat(32)}`;
const WAV = `data:audio/wav;base64,${Buffer.from('RIFF----WAVEfmt ').toString('base64')}`;
const MP3 = `data:audio/mpeg;base64,${Buffer.from('ID3-a-small-sound').toString('base64')}`;
const twoSteps = () => {
  const slide = slides.createSlide({ title: 'One' });
  for (const type of ['rectangle', 'ellipse']) motion.setEffect(slide, objects.createSlideObject(slide, type, {}).id, 'fade');
  return slide;
};

test('a sound can be put on a slide, with how it plays', () => {
  const slide = slides.createSlide({ title: 'One' });
  const sound = objects.createSlideObject(slide, 'sound', { sound: ID('a') });
  assert.deepEqual([sound.auto, sound.loop, sound.across, sound.hide], [true, false, false, false]);
  objects.updateSlideObject(slide, sound.id, {
    auto: false,
    loop: true,
    across: true,
    hide: true
  });
  assert.throws(() => objects.updateSlideObject(slide, sound.id, { loop: 'yes' }), /loop/);
  assert.throws(() => objects.createSlideObject(slide, 'sound', {}), /complete/);
  slide.voice = ID('b');
  assert.deepEqual(content.picturesOf([slide]).sort(), [ID('a'), ID('b')]);
  content.checkPictures({ [ID('a')]: WAV, [ID('b')]: MP3 });
  assert.throws(() => content.checkPictures({ [ID('a')]: 'data:audio/x-script;base64,AAAA' }));
});

test('rehearsing writes down how long each slide and effect took', () => {
  let now = 0;
  const clock = timing.createClock(() => now);
  const at = (time, ...place) => {
    now = time * 1000;
    clock.show(...place);
  };
  at(0, 0);
  at(1.5, 0, 1);
  at(3, 0, 2);
  at(4, 1);
  assert.equal(clock.secondsHere(), 0);
  at(10, 2);
  at(10.1, 1);
  now = 12_100;
  assert.deepEqual(clock.finish(), [
    { index: 0, timing: { seconds: 4, clicks: [1.5, 3] } },
    { index: 1, timing: { seconds: 2 } },
    { index: 2, timing: { seconds: 0.5 } }
  ]);
});

test('the show goes on by itself at the right moments, and waits for a click without a timing', () => {
  const slide = twoSteps();
  assert.equal(timing.waitFor(slide, 0, 0), null);
  slide.timing = { seconds: 6, clicks: [1, 2.5] };
  assert.deepEqual([timing.waitFor(slide, 0, 0), timing.waitFor(slide, 1, 1), timing.waitFor(slide, 2, 3), timing.waitFor(slide, 2, 9)], [1, 1.5, 3, 0]);
  slide.timing = { seconds: 6 };
  assert.deepEqual(timing.clicksOf(slide), [2, 4], 'effects without a moment are spread over the time');
});

test('a video has a place in time for every slide and effect', () => {
  const list = [
    twoSteps(),
    slides.createSlide({
      title: 'Two',
      transition: { kind: 'push', seconds: 1 }
    }),
    slides.createSlide({ title: 'Three', voice: ID('a') })
  ];
  list[0].timing = { seconds: 8, clicks: [2, 3] };
  const lengthOf = slide => (slide.voice ? 12.5 : 0);
  assert.deepEqual(timing.plan(list, { usual: 5, lengthOf }), [
    { index: 0, start: 0, seconds: 8, clicks: [2, 3] },
    { index: 1, start: 8, seconds: 5, clicks: [] },
    { index: 2, start: 13, seconds: 12.5, clicks: [] }
  ]);
  const plain = timing.plan(list, { usual: 2, useTimings: false, lengthOf });
  assert.deepEqual(
    plain.map(item => item.seconds),
    [4.5, 2.5, 2]
  );
});

test('wrong timings and recordings are refused', () => {
  const make = more => () => slides.createSlide({ title: 'x', ...more });
  assert.doesNotThrow(make({ timing: { seconds: 5, clicks: [1, 1, 4] }, voice: ID('c') }));
  const wrongs = [{ seconds: 0 }, { seconds: 1e9 }, { clicks: [] }, { seconds: 5, clicks: [3, 1] }, { seconds: 5, clicks: [9] }, null, 'soon'];
  for (const wrong of wrongs) assert.throws(make({ timing: wrong }), /timing/);
  assert.throws(make({ voice: 'https://example.com/a.mp3' }), /recording/);
});

test('the slide show is given timings and recordings', () => {
  const slide = slides.createSlide({
    title: 'One',
    timing: { seconds: 5 },
    voice: ID('a')
  });
  objects.createSlideObject(slide, 'sound', {
    sound: ID('b'),
    label: 'secret.mp3'
  });
  const show = session.preparePresentation({
    slides: [slide],
    pictures: { [ID('a')]: WAV, [ID('b')]: MP3 }
  });
  assert.deepEqual(show.slides[0].timing, { seconds: 5 });
  const audience = session.prepareAudiencePresentation(show);
  assert.equal(audience.slides[0].voice, ID('a'));
  assert.equal(audience.slides[0].objects[0].sound, ID('b'));
  assert.equal(audience.slides[0].objects[0].label, undefined);
});

test('sounds, recordings and timings are real ones in a PowerPoint file, and come back', async () => {
  const first = slides.createSlide({
    title: 'One',
    timing: { seconds: 7 },
    voice: ID('a')
  });
  objects.createSlideObject(first, 'sound', {
    sound: ID('b'),
    across: true,
    loop: true,
    hide: true
  });
  const second = twoSteps();
  objects.createSlideObject(second, 'sound', { sound: ID('b'), auto: false });
  second.transition = { kind: 'push', seconds: 0.5 };
  second.timing = { seconds: 12 };
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-media-'));
  try {
    const file = path.join(folder, 'deck.pptx');
    await exportOfficeFile(
      {
        kind: 'slides',
        title: 'Deck',
        theme: 'paper',
        slides: [first, second],
        pictures: { [ID('a')]: WAV, [ID('b')]: MP3 }
      },
      file
    );
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const xml = await zip.file('ppt/slides/slide1.xml').async('string');
    for (const part of ['advTm="7000"', '<a:audioFile', 'isNarration="1"', 'cmd="playFrom(0.0)"', 'repeatCount="indefinite"', 'numSld="999"'])
      assert.ok(xml.includes(part), part);
    const ids = [...xml.matchAll(/<p:cTn id="(\d+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(!xml.includes('presetClass="entr"'), 'nothing waits for a click');
    const types = await zip.file('[Content_Types].xml').async('string');
    assert.match(types, /Extension="mp3" ContentType="audio\/mpeg"/);
    const back = await openOfficeFile(file);
    const [one, two] = back.slides;
    assert.deepEqual([one.timing, two.timing, two.transition], [{ seconds: 7 }, { seconds: 12 }, { kind: 'push', seconds: 0.5 }]);
    assert.equal(back.pictures[one.voice], WAV);
    assert.equal(one.objects.length, 1);
    const [sound] = one.objects;
    assert.deepEqual([sound.type, sound.auto, sound.loop, sound.across, sound.hide], ['sound', true, true, true, true]);
    assert.equal(back.pictures[sound.sound], MP3);
    const other = two.objects.find(item => item.type === 'sound');
    assert.deepEqual([other.auto, other.loop, other.across, other.hide], [false, false, false, false]);
    assert.equal(motion.stepsOf(two), 2);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('an MP4 file says exactly where each picture and sound is', () => {
  const sample = (time, words, isWhole) => ({
    time,
    data: Buffer.from(words),
    isWhole
  });
  const made = Buffer.from(
    video.write({
      seconds: 2.5,
      video: {
        width: 1280,
        height: 720,
        description: Uint8Array.of(1, 2, 3),
        samples: [sample(0, 'WHOLE', true), sample(0.5, 'part1'), sample(1.2, 'part2-longer')]
      },
      audio: {
        codec: 'opus',
        channels: 2,
        rate: 48000,
        samples: [sample(0, 'sound-a'), sample(1, 'sound-b')]
      }
    })
  );
  assert.equal(made.toString('latin1', 4, 8), 'ftyp');
  const places = [];
  for (let at = made.indexOf('stco'); at > 0; at = made.indexOf('stco', at + 1))
    for (let n = 0; n < made.readUInt32BE(at + 8); n += 1) places.push(made.readUInt32BE(at + 12 + n * 4));
  assert.deepEqual(
    places.map(at => made.toString('latin1', at, at + 5)),
    ['WHOLE', 'part2', 'sound', 'sound']
  );
  assert.throws(() => video.write({ seconds: 1, video: { samples: [] } }), /no pictures/);
});

test('a show with timings runs by itself to the last slide, and a click still moves it on', () => {
  const list = [twoSteps(), slides.createSlide({ title: 'End', timing: { seconds: 3 } })];
  list[0].timing = { seconds: 6, clicks: [1, 2.5] };
  let now = 0;
  let waiting = null;
  const place = { current: 0, step: 0 };
  const start = useTimings =>
    timing.createPace({
      slides: list,
      useTimings,
      now: () => now,
      wait: (action, time) => (waiting = { action, time }),
      stopWaiting: () => (waiting = null),
      goOn: () => Object.assign(place, motion.advance(place, list, { action: 'next' }))
    });
  const pace = start(true);
  const times = [];
  pace.at(place);
  while (waiting) {
    times.push(waiting.time);
    now += waiting.time;
    const { action } = waiting;
    waiting = null;
    action();
    pace.at(place);
  }
  assert.deepEqual(times, [1000, 1500, 3500]);
  assert.deepEqual(place, { current: 1, step: 0 }, 'the last slide stays');
  const still = start(false);
  still.at({ current: 0, step: 0 });
  assert.equal(waiting, null, 'a rehearsal waits for the person');
  now += 2000;
  assert.deepEqual(still.finish(), [{ index: 0, timing: { seconds: 2 } }]);
});

test('only kinds of sound Brightdesk knows are taken, and recordings become small WAV files', () => {
  assert.equal(soundFile.tidy('data:audio/webm;codecs=opus;base64,AAAA'), 'data:audio/webm;base64,AAAA');
  assert.equal(soundFile.tidy('data:audio/x-m4a;base64,AAAA'), 'data:audio/mp4;base64,AAAA');
  for (const wrong of ['data:text/html;base64,AAAA', 'data:audio/midi;base64,AAAA', 'data:audio/wav,plain', 'https://example.com/a.mp3'])
    assert.equal(soundFile.tidy(wrong), null);
  const wav = Buffer.from(soundFile.writeWav(Float32Array.of(0, 1, -1, 5), 16_000));
  assert.deepEqual(
    [wav.toString('latin1', 0, 4), wav.readUInt32LE(24), wav.length, wav.readInt16LE(46), wav.readInt16LE(50)],
    ['RIFF', 16_000, 52, 32767, 32767]
  );
  assert.deepEqual([soundFile.chooseRate(10, 1e6), soundFile.chooseRate(20, 1e6), soundFile.chooseRate(900, 1e6)], [24_000, 16_000, null]);
});

test('a video is saved whole or not at all, in a size that is known', async () => {
  assert.deepEqual(readChoices({ height: 720, usual: 3, useTimings: false }), { width: 1280, height: 720, usual: 3, useTimings: false });
  assert.deepEqual(readChoices({ height: 99, usual: 'x' }), { width: 1920, height: 1080, usual: 5, useTimings: true });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-video-'));
  try {
    await writeWhole(path.join(folder, 'a.mp4'), Buffer.from('film'));
    fs.mkdirSync(path.join(folder, 'taken.mp4'));
    await assert.rejects(writeWhole(path.join(folder, 'taken.mp4'), Buffer.from('film')));
    assert.deepEqual(fs.readdirSync(folder), ['a.mp4', 'taken.mp4'], 'nothing half finished is left');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('the window that makes videos cannot go online', () => {
  const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
  const page = read('video-maker.html');
  assert.match(page, /default-src 'self'/);
  assert.match(page, /connect-src 'none'/);
  assert.doesNotMatch(
    page + read('video-maker.js') + read('video-service.js') + read('slide-sounds.js') + read('deck-media-window.js'),
    /https?:\/\/|fetch\(|XMLHttpRequest|WebSocket/
  );
  const service = read('video-service.js');
  assert.match(service, /contextIsolation: true/);
  assert.match(service, /sandbox: true/);
  assert.match(service, /will-navigate/);
});
