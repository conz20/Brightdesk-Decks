// Transitions, effects and the slide master in PowerPoint files, written and read back.
'use strict';

const path = require('node:path');
const content = require('./slide-content.js');
const master = require('./slide-master.js');
const motion = require('./slide-motion.js');
const textStyle = require('./slide-text-style.js');

const hex = colour => colour.slice(1);
const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const P14 = 'http://schemas.microsoft.com/office/powerpoint/2010/main';
const P159 = 'http://schemas.microsoft.com/office/powerpoint/2015/09/main';

/* ---------- transitions ---------- */
const TAGS = {
  fade: '<p:fade/>',
  push: '<p:push dir="l"/>',
  wipe: '<p:wipe dir="l"/>',
  split: '<p:split orient="vert" dir="out"/>',
  cover: '<p:cover dir="l"/>',
  uncover: '<p:pull dir="l"/>',
  zoom: '<p:zoom dir="in"/>'
};
function writeTransition(transition) {
  if (!transition) return '';
  const { kind, seconds } = transition;
  const speed = seconds <= 0.5 ? 'fast' : seconds <= 1 ? 'med' : 'slow';
  const exact = `xmlns:p14="${P14}" p14:dur="${Math.round(seconds * 1000)}"`;
  const [needs, inside] =
    kind === 'morph' ? [`xmlns:p159="${P159}" Requires="p159"`, '<p159:morph option="byObject"/>'] : [`xmlns:p14="${P14}" Requires="p14"`, TAGS[kind]];
  const plain = TAGS[kind] || TAGS.fade;
  return `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice ${needs}><p:transition spd="${speed}" ${exact}>${inside}</p:transition></mc:Choice><mc:Fallback><p:transition spd="${speed}">${plain}</p:transition></mc:Fallback></mc:AlternateContent>`;
}
function readTransition(xml) {
  const found = /<p:transition\b([^>]*)>([^]*?)<\/p:transition>/.exec(xml);
  if (!found) return undefined;
  const [, about, inside] = found;
  const tag = /<(p\d*:\w+)/.exec(inside)?.[1];
  if (!tag) return undefined;
  const known = Object.entries({ ...TAGS, morph: '<p159:morph ' }).find(([, text]) => text.startsWith(`<${tag}`) && /[\s/]/.test(text[tag.length + 1]));
  const exact = Number(/p14:dur="(\d+)"/.exec(about)?.[1]);
  const usual = { fast: 0.5, med: 1, slow: 1.5 }[/spd="(\w+)"/.exec(about)?.[1]] || 0.7;
  return {
    kind: known?.[0] || 'fade',
    seconds: Math.min(5, Math.max(0.1, exact ? exact / 1000 : usual))
  };
}

/* ---------- effects ---------- */
// PowerPoint's own numbers for these effects.
const PRESETS = {
  appear: [1, 0],
  fly: [2, 4],
  fade: [10, 0],
  wipe: [22, 8],
  zoom: [23, 16]
};
function writeEffects(slide, idOf) {
  const steps = motion.stepsOf(slide);
  if (!steps) return '';
  let last = 2;
  const id = () => (last += 1);
  const target = spid => `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`;
  const start = delay => `<p:stCondLst><p:cond delay="${delay}"/></p:stCondLst>`;
  const par = (more, delay, inside) => `<p:par><p:cTn id="${id()}" ${more}fill="hold">${start(delay)}<p:childTnLst>${inside()}</p:childTnLst></p:cTn></p:par>`;
  const grow = (spid, name, from, to) =>
    `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="${id()}" dur="500" fill="hold"/>${target(spid)}<p:attrNameLst><p:attrName>${name}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val>${from}</p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`;
  const filter = (spid, name) =>
    `<p:animEffect transition="in" filter="${name}"><p:cBhvr><p:cTn id="${id()}" dur="500"/>${target(spid)}</p:cBhvr></p:animEffect>`;
  const LOOKS = {
    appear: () => '',
    fade: spid => filter(spid, 'fade'),
    wipe: spid => filter(spid, 'wipe(left)'),
    fly: spid => grow(spid, 'ppt_x', '<p:strVal val="#ppt_x"/>', '#ppt_x') + grow(spid, 'ppt_y', '<p:strVal val="1+#ppt_h/2"/>', '#ppt_y'),
    zoom: spid => grow(spid, 'ppt_w', '<p:fltVal val="0"/>', '#ppt_w') + grow(spid, 'ppt_h', '<p:fltVal val="0"/>', '#ppt_h')
  };
  const one = (item, index) => {
    const spid = idOf(item);
    const { kind } = item.animate;
    const [preset, subtype] = PRESETS[kind];
    return par(
      `presetID="${preset}" presetClass="entr" presetSubtype="${subtype}" nodeType="${index ? 'withEffect' : 'clickEffect'}" `,
      0,
      () =>
        `<p:set><p:cBhvr><p:cTn id="${id()}" dur="1" fill="hold">${start(0)}</p:cTn>${target(spid)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>${LOOKS[kind](spid)}`
    );
  };
  const clicks = Array.from({ length: steps }, (_, index) => slide.objects.filter(item => motion.stepOf(slide, item) === index + 1 && idOf(item)));
  const inside = clicks
    .filter(items => items.length)
    .map(items => par('', 'indefinite', () => par('', 0, () => items.map(one).join(''))))
    .join('');
  if (!inside) return '';
  const when = (name, event) => `<p:${name}><p:cond evt="${event}" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:${name}>`;
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${inside}</p:childTnLst></p:cTn>${when('prevCondLst', 'onPrev')}${when('nextCondLst', 'onNext')}</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
}
// Answers with the effect of each thing, by the number PowerPoint gave it.
function readEffects(xml) {
  const effects = new Map();
  const timing = /<p:timing>[^]*<\/p:timing>/.exec(xml)?.[0] || '';
  let order = 0;
  for (const part of timing.split(/(?=<p:cTn [^>]*presetID=)/).slice(1)) {
    const about = /^<p:cTn [^>]*>/.exec(part)[0];
    const preset = Number(/presetID="(\d+)"/.exec(about)[1]);
    const spid = /spid="(\d+)"/.exec(part)?.[1];
    if (/nodeType="clickEffect"/.test(about) || !order) order += 1;
    if (!/presetClass="entr"/.test(about) || !spid || effects.has(spid)) continue;
    effects.set(spid, {
      kind: Object.keys(PRESETS).find(kind => PRESETS[kind][0] === preset) || 'fade',
      order
    });
  }
  return effects;
}

// Adds both to a finished slide. Every thing gets a number of its own, because the effects point at them.
function finishSlide(xml, slide, firstObject, written) {
  let count = 0;
  const numbered = xml.replace(/<p:cNvPr id="\d*"/g, () => `<p:cNvPr id="${(count += 1)}"`);
  const idOf = item => {
    const index = written.indexOf(item.id);
    return index < 0 ? null : firstObject + index;
  };
  return numbered.replace('</p:sld>', `${writeTransition(slide.transition)}${writeEffects(slide, idOf)}</p:sld>`);
}

/* ---------- the slide master ---------- */
const FOOT = { y: 6.92, h: 0.32 };
const NAMES = {
  date: 'Brightdesk date',
  footer: 'Brightdesk footer',
  logo: 'Brightdesk logo'
};

// The size of a PNG, GIF or JPEG picture, so a logo keeps its shape.
function sizeOf(data) {
  const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47) return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  if (bytes.length > 10 && bytes.toString('latin1', 0, 3) === 'GIF') return [bytes.readUInt16LE(6), bytes.readUInt16LE(8)];
  for (let at = 2; at + 9 < bytes.length && bytes[at] === 0xff; at += 2 + bytes.readUInt16BE(at + 2)) {
    if (bytes[at + 1] >= 0xc0 && bytes[at + 1] <= 0xc3) return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
  }
  return [1, 1];
}

// Makes real slide layouts with the colours, footer, date, number and logo. The name carries the choices back to Brightdesk.
function defineMasters(pptx, { master: given, theme, pictures }) {
  const { background, ink } = master.lookOf(given, theme);
  const about = [
    'Brightdesk',
    theme,
    given?.background || '-',
    given?.titleColour || '-',
    given?.colour || '-',
    given?.font || '-',
    given?.skipTitle ? 'skip' : '-'
  ].join(' | ');
  const font = given?.font || 'Inter';
  const base = {
    fontFace: font,
    fontSize: 12,
    color: hex(ink),
    margin: 0,
    valign: 'mid',
    ...FOOT
  };
  const names = {};
  for (const isBare of given?.skipTitle ? [false, true] : [false]) {
    const objects = [];
    if (given && !isBare) {
      const today = new Date().toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      if (given.date)
        objects.push({
          text: {
            text: today,
            options: {
              ...base,
              x: 0.8,
              w: 4,
              align: 'left',
              objectName: NAMES.date
            }
          }
        });
      if (given.footer)
        objects.push({
          text: {
            text: given.footer,
            options: {
              ...base,
              x: 4.667,
              w: 4,
              align: 'center',
              objectName: NAMES.footer
            }
          }
        });
      const logo = given.logo && pictures[given.logo];
      if (logo) {
        const [wide, high] = sizeOf(logo);
        const scale = Math.min(1.6 / wide, 0.9 / high);
        objects.push({
          image: {
            data: logo,
            x: 12.933 - wide * scale,
            y: 0.3,
            w: wide * scale,
            h: high * scale,
            objectName: NAMES.logo,
            altText: NAMES.logo
          }
        });
      }
    }
    const title = isBare ? `${about} | bare` : about;
    pptx.defineSlideMaster({
      title,
      background: { color: hex(background) },
      objects,
      ...(given?.number && !isBare
        ? {
            slideNumber: {
              x: 11.533,
              w: 1,
              align: 'right',
              fontFace: font,
              fontSize: 12,
              color: hex(ink),
              ...FOOT
            }
          }
        : {})
    });
    names[isBare] = title;
  }
  return slide => names[master.isBare(given, slide)] || names[false];
}

const brightness = colour => [1, 3, 5].reduce((total, at, index) => total + parseInt(colour.slice(at, at + 2), 16) * [0.299, 0.587, 0.114][index], 0);
const canBeRead = (words, background) => Math.abs(brightness(words) - brightness(background)) > 60;

// Answers with the theme and master of a file, and the colours its words have when nothing else was chosen.
async function readDesign({ zip, names, readLinks, readMedia, parse, linesOf, pictures }) {
  const first = names[0];
  const plain = { theme: 'paper', master: undefined };
  if (!first) return plain;
  const own = new Map();
  for (const name of names) {
    const layout = [...(await readLinks(zip, name)).values()].find(part => /slideLayouts\/slideLayout\d+\.xml$/.test(part));
    if (layout && !own.has(layout) && zip.file(layout)) own.set(layout, await zip.file(layout).async('string'));
  }
  const layouts = [...own].map(([part, xml]) => ({
    part,
    xml,
    name: parse(xml)?.['p:sldLayout']?.['p:cSld']?.['@_name'] || ''
  }));
  const ours = layouts.find(item => /^Brightdesk \| /.test(item.name));
  if (ours) {
    const full = layouts.find(item => /^Brightdesk \| /.test(item.name) && !item.name.endsWith('| bare')) || ours;
    const [, theme, background, titleColour, colour, font, skip] = full.name.split(' | ');
    const found = {};
    if (background !== '-') found.background = background;
    if (titleColour !== '-') found.titleColour = titleColour;
    if (colour !== '-') found.colour = colour;
    if (font !== '-') found.font = font;
    const tree = parse(full.xml)['p:sldLayout']['p:cSld']['p:spTree'];
    for (const shape of tree['p:sp'] || []) {
      const name = shape['p:nvSpPr']?.['p:cNvPr']?.['@_name'];
      if (name === NAMES.footer) found.footer = linesOf(shape['p:txBody']).slice(0, 200);
      if (name === NAMES.date) found.date = true;
      if (shape['p:nvSpPr']?.['p:nvPr']?.['p:ph']?.['@_type'] === 'sldNum') found.number = true;
    }
    const links = await readLinks(zip, full.part);
    for (const item of tree['p:pic'] || []) {
      const logo = await readMedia(zip, links.get(item['p:blipFill']?.['a:blip']?.['@_r:embed']), pictures);
      if (logo) found.logo = logo;
    }
    if (skip === 'skip') found.skipTitle = true;
    try {
      master.check(found);
      return {
        theme: textStyle.THEMES[theme] ? theme : 'paper',
        master: Object.keys(found).length ? found : undefined
      };
    } catch {
      return plain;
    }
  }
  // A file from another program: its background decides.
  const value = /<p:bg>[^]*?<a:srgbClr val="([0-9a-f]{6})"/i.exec(await zip.file(first).async('string'))?.[1];
  if (!value) return plain;
  const background = `#${value.toUpperCase()}`;
  const theme = Object.keys(textStyle.THEMES).find(name => textStyle.THEMES[name].background === background);
  if (theme) return { theme, master: undefined };
  return {
    theme: 'paper',
    master: {
      background,
      ...(brightness(background) < 128 ? { colour: '#FFFFFF' } : {})
    }
  };
}

// Keeps only pictures that are used by the slides or the master.
const picturesUsed = (slides, given) => [...content.picturesOf(slides), given?.logo].filter(Boolean);
const slideNumber = name => Number(/slide(\d+)\.xml$/.exec(path.posix.basename(name))?.[1]);

module.exports = {
  readTransition,
  readEffects,
  finishSlide,
  defineMasters,
  readDesign,
  canBeRead,
  picturesUsed,
  slideNumber
};
