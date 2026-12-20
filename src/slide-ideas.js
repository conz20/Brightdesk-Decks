// Layout ideas: other ways to lay out what is already on a slide. They are worked out here, on this computer.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideIdeas = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const box = (x, y, width, height) => ({ x, y, width, height });
  const copy = value => JSON.parse(JSON.stringify(value));
  const isDark = colour => [1, 3, 5].reduce((sum, at, index) => sum + parseInt(colour.slice(at, at + 2), 16) * [0.299, 0.587, 0.114][index], 0) < 140;
  const inkOn = colour => (isDark(colour) ? '#FFFFFF' : '#1F1F24');
  // A background in two parts, with a sharp edge between them.
  const split = (angle, at, first, second) => ({
    gradient: {
      kind: 'linear',
      angle,
      stops: [
        [0, first],
        [at, first],
        [at, second],
        [100, second]
      ]
    }
  });

  // Fills a place with a picture. What does not fit is cut off at the sides, and can be brought back.
  function fill(item, place, mask) {
    const { left, top, right, bottom } = item.crop || {
      left: 0,
      top: 0,
      right: 0,
      bottom: 0
    };
    const natural = item.width / (1 - left - right) / (item.height / (1 - top - bottom));
    const wanted = place.width / place.height;
    const spare = natural > wanted ? 1 - wanted / natural : 1 - natural / wanted;
    const side = Math.round(Math.min(0.96, spare) * 5000) / 10000;
    const crop = natural > wanted ? { left: side, top: 0, right: side, bottom: 0 } : { left: 0, top: side, right: 0, bottom: side };
    const made = { ...item, ...place, rotation: 0 };
    if (side > 0.002) made.crop = crop;
    else delete made.crop;
    if (mask) made.mask = mask;
    else delete made.mask;
    return made;
  }
  const grid = (count, area, gap) => {
    const across = count <= 3 ? 1 : 2;
    const down = Math.ceil(count / across);
    const [width, height] = [(area.width - gap * (across - 1)) / across, (area.height - gap * (down - 1)) / down];
    return Array.from({ length: count }, (_, index) => {
      const isWide = index === count - 1 && count % across === 1 && across > 1;
      return box(area.x + (index % across) * (width + gap), area.y + Math.floor(index / across) * (height + gap), isWide ? area.width : width, height);
    });
  };

  const words = (size, more = {}) => ({ size, ...more });
  function lay(slide, { layout = 'title-and-content', places, backdrop, title = {}, body = {}, move = [], add = [] }) {
    const made = copy(slide);
    made.layout = layout;
    if (places) made.places = places;
    else delete made.places;
    if (backdrop) made.backdrop = backdrop;
    else delete made.backdrop;
    const style = {
      title: { ...slide.textStyle?.title, ...title },
      body: { ...slide.textStyle?.body, ...body }
    };
    made.textStyle = Object.fromEntries(
      Object.entries(style).map(([part, look]) => [part, Object.fromEntries(Object.entries(look).filter(([, value]) => value !== null))])
    );
    const moved = new Map(move.map(item => [item.id, item]));
    made.objects = (made.objects || []).map(item => moved.get(item.id) || item);
    made.added = add;
    return made;
  }

  // Answers with slides laid out in other ways, each with a name. The slide itself is not changed.
  function ideasFor(slide, { accent = '#B24A00', paper = '#FFFFFF' } = {}) {
    const objects = slide.objects || [];
    const pictures = objects.filter(item => item.type === 'picture' && !item.locked && !item.link?.zoom);
    const others = objects.length - pictures.length;
    const lines = (slide.body || '').split('\n').filter(line => line.trim());
    const ink = inkOn(accent);
    const soft = isDark(paper) ? '#3A3D5C' : '#F6EDE6';
    const plain = { colour: null };
    const ideas = [];
    const add = (name, how) => ideas.push({ name, slide: lay(slide, how) });

    if (pictures.length === 1 && !others) {
      const [picture] = pictures;
      const beside = x => ({
        title: box(x, 90, 540, 170),
        body: box(x, 290, 540, 350)
      });
      add('Picture on the right', {
        places: beside(60),
        title: plain,
        body: plain,
        move: [fill(picture, box(660, 0, 620, 720))]
      });
      add('Picture on the left', {
        places: beside(680),
        title: plain,
        body: plain,
        move: [fill(picture, box(0, 0, 620, 720))]
      });
      add('Picture above the words', {
        places: {
          title: box(60, 400, 1160, 110),
          body: box(60, 520, 1160, 170)
        },
        title: words(34, plain),
        body: plain,
        move: [fill(picture, box(0, 0, 1280, 380))]
      });
      add('Round picture', {
        places: beside(60),
        backdrop: { colour: soft },
        title: plain,
        body: plain,
        move: [fill(picture, box(720, 120, 480, 480), 'Oval')]
      });
      add('Picture on a coloured side', {
        places: beside(60),
        backdrop: split(0, 50, paper, accent),
        title: plain,
        body: plain,
        move: [fill(picture, box(700, 120, 520, 480))]
      });
      add('Picture in a frame of colour', {
        places: {
          title: box(700, 110, 500, 180),
          body: box(700, 310, 500, 310)
        },
        backdrop: { colour: accent },
        title: { colour: ink },
        body: { colour: ink },
        move: [fill(picture, box(50, 50, 590, 620))]
      });
    }
    if (pictures.length >= 2 && pictures.length <= 8 && !others) {
      const side = grid(pictures.length, box(640, 40, 600, 640), 16);
      add('Pictures on the right', {
        places: { title: box(50, 90, 540, 170), body: box(50, 290, 540, 350) },
        title: plain,
        body: plain,
        move: pictures.map((item, index) => fill(item, side[index]))
      });
      const gap = 20;
      const width = (1180 - gap * (pictures.length - 1)) / pictures.length;
      const high = lines.length ? 300 : 440;
      add('Pictures in a row', {
        places: {
          title: box(50, 40, 1180, 120),
          body: box(50, 500, 1180, 190)
        },
        title: plain,
        body: plain,
        move: pictures.map((item, index) => fill(item, box(50 + index * (width + gap), 180, width, high)))
      });
      const [first, ...rest] = pictures;
      const small = grid(rest.length, box(860, 180, 370, 500), 16);
      add('One large, the others small', {
        layout: 'title-only',
        places: { title: box(50, 40, 1180, 120) },
        title: plain,
        move: [fill(first, box(50, 180, 790, 500)), ...rest.map((item, index) => fill(item, small[index]))]
      });
    }
    if (!objects.length && lines.length) {
      add('Title on a coloured side', {
        places: { title: box(40, 140, 370, 440), body: box(490, 90, 740, 540) },
        backdrop: split(0, 35, accent, paper),
        title: words(32, { colour: ink }),
        body: words(22, plain)
      });
      add('Title on a coloured band', {
        places: {
          title: box(60, 40, 1160, 120),
          body: box(60, 250, 1160, 420)
        },
        backdrop: split(90, 28, accent, paper),
        title: words(34, { colour: ink }),
        body: words(22, plain)
      });
      add('On a soft background', {
        places: {
          title: box(100, 90, 1080, 130),
          body: box(100, 250, 1080, 400)
        },
        backdrop: { colour: soft },
        title: words(36, { colour: accent }),
        body: words(22, plain)
      });
    }
    if (!objects.length && lines.length >= 2 && lines.length <= 6 && lines.every(line => line.length <= 90)) {
      const text = lines.map(line => line.trim()).join('\n');
      for (const [name, kind, height] of [
        ['As boxes', 'blocks', 440],
        ['As steps', 'chevrons', 300],
        ['As a timeline', 'timeline', 380],
        ['As a cycle', 'cycle', 470]
      ])
        add(name, {
          layout: 'title-only',
          title: plain,
          add: [
            {
              type: 'diagram',
              kind,
              text,
              accent,
              colours: 'one',
              x: 90,
              y: 190 + (470 - height) / 2,
              width: 1100,
              height,
              label: 'Diagram'
            }
          ]
        });
    }
    if (!objects.length && !lines.length) {
      add('Large, on colour', {
        layout: 'title-slide',
        places: { title: box(100, 210, 1080, 300) },
        backdrop: { colour: accent },
        title: words(60, { colour: ink })
      });
      add('Large, with a coloured side', {
        layout: 'title-slide',
        places: { title: box(480, 180, 720, 360) },
        backdrop: split(0, 32, accent, paper),
        title: words(54, { align: 'left', colour: null })
      });
      add('From one colour to another', {
        layout: 'title-slide',
        places: { title: box(100, 210, 1080, 300) },
        backdrop: {
          gradient: {
            kind: 'linear',
            angle: 45,
            stops: [
              [0, '#F2994A'],
              [100, '#8E1B5A']
            ]
          }
        },
        title: words(60, { colour: '#FFFFFF' })
      });
    }
    return ideas;
  }

  return Object.freeze({ ideasFor, fill });
});
