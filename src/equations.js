// Equations written the way people say them, such as x = (-b ± sqrt(b^2 - 4ac))/(2a). The same rules as in Brightdesk Pages.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskEquations = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const GREEK = Object.freeze({
    ...{
      alpha: 'α',
      beta: 'β',
      gamma: 'γ',
      delta: 'δ',
      epsilon: 'ε',
      zeta: 'ζ',
      eta: 'η',
      theta: 'θ',
      kappa: 'κ',
      lambda: 'λ',
      mu: 'μ',
      nu: 'ν'
    },
    ...{
      xi: 'ξ',
      pi: 'π',
      rho: 'ρ',
      sigma: 'σ',
      tau: 'τ',
      phi: 'φ',
      chi: 'χ',
      psi: 'ψ',
      omega: 'ω'
    },
    ...{
      Gamma: 'Γ',
      Delta: 'Δ',
      Theta: 'Θ',
      Lambda: 'Λ',
      Xi: 'Ξ',
      Pi: 'Π',
      Sigma: 'Σ',
      Phi: 'Φ',
      Psi: 'Ψ',
      Omega: 'Ω'
    }
  });
  const BIG = { sum: '∑', prod: '∏', int: '∫', '∑': '∑', '∏': '∏', '∫': '∫' };
  const FUNCTIONS = ['sin', 'cos', 'tan', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'exp', 'lim', 'max', 'min'];
  const WORDS = {
    ...{
      infinity: '∞',
      inf: '∞',
      times: '×',
      cdot: '⋅',
      div: '÷',
      pm: '±',
      in: '∈',
      notin: '∉',
      forall: '∀',
      exists: '∃',
      partial: '∂',
      nabla: '∇'
    },
    ...{
      approx: '≈',
      neq: '≠',
      leq: '≤',
      geq: '≥',
      to: '→',
      and: '∧',
      or: '∨',
      cup: '∪',
      cap: '∩',
      subset: '⊂',
      degree: '°'
    }
  };
  const SIGNS = Object.entries({
    '<=': '≤',
    '>=': '≥',
    '!=': '≠',
    '->': '→',
    '=>': '⇒',
    '+-': '±',
    '...': '…',
    '-': '−',
    '*': '⋅'
  });
  const CLOSES = { '(': ')', '[': ']', '{': '}' };

  function readWord(word) {
    if (Object.hasOwn(BIG, word)) return ['big', BIG[word]];
    if (word === 'sqrt' || word === 'root') return [word, word];
    if (FUNCTIONS.includes(word)) return ['function', word];
    if (Object.hasOwn(GREEK, word)) return ['letter', GREEK[word]];
    return Object.hasOwn(WORDS, word) ? ['sign', WORDS[word]] : null;
  }
  function nextToken(rest) {
    const said = /^"([^"]*)"/.exec(rest);
    if (said) return ['text', said[1], said[0].length];
    const number = /^\d+(?:[.,]\d+)*/.exec(rest);
    if (number) return ['number', number[0], number[0].length];
    const name = /^\\?([A-Za-z]+)/.exec(rest);
    if (name) {
      const known = readWord(name[1]);
      // Letters side by side are values that are multiplied, as in 4ac.
      return known ? [...known, name[0].length] : ['letter', name[1][0], rest[0] === '\\' ? 2 : 1];
    }
    const sign = SIGNS.find(([typed]) => rest.startsWith(typed));
    if (sign) return ['sign', sign[1], sign[0].length];
    if ('^_/()[]{}√'.includes(rest[0])) return [rest[0], rest[0], 1];
    if (Object.hasOwn(BIG, rest[0])) return ['big', BIG[rest[0]], 1];
    const one = String.fromCodePoint(rest.codePointAt(0));
    return [/^\p{L}/u.test(one) ? 'letter' : 'sign', one, one.length];
  }
  function tokens(words) {
    const found = [];
    let rest = words.trimStart();
    while (rest) {
      const [type, value, length] = nextToken(rest);
      found.push({ type, value });
      rest = rest.slice(length).trimStart();
    }
    return found;
  }

  // Answers the parts of an equation, or an error that says what is missing.
  function readEquation(words) {
    const list = tokens(words);
    let at = 0;
    const bare = part => (part.type === 'group' && part.open !== '[' ? { type: 'row', parts: part.parts } : part);
    const need = what => {
      if (at >= list.length) throw new Error(`Something is missing after “${what}”.`);
    };
    function readRoot() {
      const { parts = [] } = atom();
      const comma = parts.findIndex(item => item.type === 'sign' && item.value === ',');
      if (comma < 1 || comma === parts.length - 1) throw new Error('Write a root as root(3, x): first which root, then what it is of.');
      return {
        type: 'root',
        which: { type: 'row', parts: parts.slice(0, comma) },
        of: { type: 'row', parts: parts.slice(comma + 1) }
      };
    }
    function atom() {
      const { type, value } = list[at];
      at += 1;
      if (['number', 'letter', 'sign', 'text', 'function', 'big'].includes(type)) return { type, value };
      if (['sqrt', '√', 'root'].includes(type)) {
        need(value);
        return type === 'root' ? readRoot() : { type: 'sqrt', of: bare(atom()) };
      }
      if (Object.hasOwn(CLOSES, type)) {
        const close = CLOSES[type];
        const parts = row(close);
        if (list[at]?.type !== close) throw new Error(`A “${type}” has no “${close}”.`);
        at += 1;
        return { type: 'group', open: type, close, parts };
      }
      if (')]}'.includes(type)) throw new Error(`A “${type}” has no opening one.`);
      throw new Error(`“${type}” needs something in front of it.`);
    }
    // What stands high or low. A minus sign goes along with what follows it, as in x^-1.
    function script(mark) {
      need(mark);
      if (list[at].value !== '−') return bare(atom());
      at += 1;
      need(mark);
      return {
        type: 'row',
        parts: [{ type: 'sign', value: '−' }, bare(atom())]
      };
    }
    function scripted() {
      const part = atom();
      const places = { below: null, above: null };
      while (list[at]?.type === '^' || list[at]?.type === '_') {
        const mark = list[at].type;
        at += 1;
        places[mark === '^' ? 'above' : 'below'] = script(mark);
      }
      if (part.type === 'big') return { ...part, ...places };
      return places.below || places.above ? { type: 'script', of: part, ...places } : part;
    }
    function row(end) {
      const parts = [];
      while (at < list.length && list[at].type !== end) {
        if (list[at].type === '/') {
          if (!parts.length || parts.at(-1).type === 'sign') throw new Error('A “/” needs something in front of it.');
          at += 1;
          need('/');
          parts.push({
            type: 'fraction',
            top: bare(parts.pop()),
            bottom: bare(scripted())
          });
        } else parts.push(scripted());
      }
      return parts;
    }
    const parts = row(null);
    if (!parts.length) throw new Error('Write an equation first.');
    return parts;
  }

  const safe = words => String(words).replace(/[&<>]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign]);
  // Puts limits or scripts on something. The three names are for below, above and both.
  function withScripts(of, { below, above }, [low, high, both]) {
    if (below && above) return `<${both}>${of}${mathml(below)}${mathml(above)}</${both}>`;
    if (below) return `<${low}>${of}${mathml(below)}</${low}>`;
    return above ? `<${high}>${of}${mathml(above)}</${high}>` : of;
  }
  const BESIDE = ['msub', 'msup', 'msubsup'];
  const UNDER = ['munder', 'mover', 'munderover'];
  const upright = value => `<mi mathvariant="normal">${safe(value)}</mi>`;
  const MATHML = {
    number: part => `<mn>${safe(part.value)}</mn>`,
    letter: part => `<mi>${safe(part.value)}</mi>`,
    function: part => `${upright(part.value)}<mspace width="0.17em"/>`,
    text: part => `<mtext>${safe(part.value)}</mtext>`,
    sign: part => `<mo>${safe(part.value)}</mo>`,
    row: part => `<mrow>${part.parts.map(mathml).join('')}</mrow>`,
    group: part => `<mrow><mo>${part.open}</mo>${part.parts.map(mathml).join('')}<mo>${part.close}</mo></mrow>`,
    sqrt: part => `<msqrt>${mathml(part.of)}</msqrt>`,
    root: part => `<mroot>${mathml(part.of)}${mathml(part.which)}</mroot>`,
    fraction: part => `<mfrac>${mathml(part.top)}${mathml(part.bottom)}</mfrac>`,
    big: part => withScripts(`<mo>${part.value}</mo>`, part, part.value === '∫' ? BESIDE : UNDER),
    script(part) {
      const name = part.of.type === 'function' ? part.of.value : '';
      return withScripts(name ? upright(name) : mathml(part.of), part, ['lim', 'max', 'min'].includes(name) ? UNDER : BESIDE);
    }
  };
  function mathml(part) {
    return MATHML[part.type](part);
  }
  const toMathml = words => `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">${readEquation(words).map(mathml).join('')}</math>`;

  /* ---------- for PowerPoint, where it stays an equation that can be changed ---------- */
  const run = (value, isUpright = false) =>
    `<m:r>${isUpright ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<a:rPr lang="en-AU" i="${isUpright ? 0 : 1}"><a:latin typeface="Cambria Math"/></a:rPr><m:t>${safe(value)}</m:t></m:r>`;
  const inside = (tag, part) => `<m:${tag}>${part ? ommlOf([part]) : ''}</m:${tag}>`;
  const limit = (part, sign, { below, above }) => {
    let made = sign;
    if (below) made = `<m:limLow><m:e>${made}</m:e>${inside('lim', below)}</m:limLow>`;
    return above ? `<m:limUpp><m:e>${made}</m:e>${inside('lim', above)}</m:limUpp>` : made;
  };
  const OMML = {
    function: part => run(part.value, true),
    text: part => run(part.value, true),
    row: part => ommlOf(part.parts),
    group: part => `<m:d><m:dPr><m:begChr m:val="${part.open}"/><m:endChr m:val="${part.close}"/></m:dPr><m:e>${ommlOf(part.parts)}</m:e></m:d>`,
    sqrt: part => `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${inside('e', part.of)}</m:rad>`,
    root: part => `<m:rad>${inside('deg', part.which)}${inside('e', part.of)}</m:rad>`,
    fraction: part => `<m:f>${inside('num', part.top)}${inside('den', part.bottom)}</m:f>`,
    script(part) {
      const { of, below, above } = part;
      if (of.type === 'function' && ['lim', 'max', 'min'].includes(of.value)) return limit(part, run(of.value, true), part);
      if (below && above) return `<m:sSubSup>${inside('e', of)}${inside('sub', below)}${inside('sup', above)}</m:sSubSup>`;
      return below ? `<m:sSub>${inside('e', of)}${inside('sub', below)}</m:sSub>` : `<m:sSup>${inside('e', of)}${inside('sup', above)}</m:sSup>`;
    }
  };
  function ommlOf(parts) {
    let out = '';
    for (let at = 0; at < parts.length; at += 1) {
      const part = parts[at];
      if (part.type !== 'big') out += OMML[part.type] ? OMML[part.type](part) : run(part.value);
      else {
        // PowerPoint keeps what is added up inside the sum.
        at += 1;
        const place = part.value === '∫' ? 'subSup' : 'undOvr';
        const hide = `${part.below ? '' : '<m:subHide m:val="1"/>'}${part.above ? '' : '<m:supHide m:val="1"/>'}`;
        out += `<m:nary><m:naryPr><m:chr m:val="${part.value}"/><m:limLoc m:val="${place}"/>${hide}</m:naryPr>${inside('sub', part.below)}${inside('sup', part.above)}${inside('e', parts[at])}</m:nary>`;
      }
    }
    return out;
  }
  const toOmml = words =>
    `<m:oMathPara xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:oMath>${ommlOf(readEquation(words))}</m:oMath></m:oMathPara>`;

  const isGood = words => {
    if (typeof words !== 'string' || words.length > 1000) return false;
    try {
      return readEquation(words).length > 0;
    } catch {
      return false;
    }
  };
  const PARTS = Object.freeze([
    ['a/b', 'Fraction', '(a)/(b)'],
    ['xⁿ', 'Power', 'x^n'],
    ['xₙ', 'Low letter', 'x_n'],
    ['√', 'Square root', 'sqrt(x)'],
    ['∛', 'Other root', 'root(3, x)'],
    ['∑', 'Sum', 'sum_(i=1)^n x_i'],
    ['∏', 'Product of the numbers', 'prod_(i=1)^n x_i'],
    ['∫', 'Integral', 'int_0^1 f(x) dx'],
    ['lim', 'Limit', 'lim_(x -> 0) f(x)'],
    ...[...'±×÷≠≤≥≈∞→∈∂αβγδθλμπσφωΔΣΩ'].map(sign => [sign, sign, sign])
  ]);
  const KNOWN = Object.freeze([
    ['Quadratic formula', 'x = (-b ± sqrt(b^2 - 4ac))/(2a)'],
    ['Pythagoras', 'a^2 + b^2 = c^2'],
    ['Area of a circle', 'A = πr^2'],
    ['Compound interest', 'A = P(1 + r/n)^(nt)'],
    ['Average', 'm = (1/n) sum_(i=1)^n x_i'],
    ['Sine and cosine', 'sin^2(θ) + cos^2(θ) = 1']
  ]);

  return Object.freeze({ readEquation, toMathml, toOmml, isGood, PARTS, KNOWN });
});
