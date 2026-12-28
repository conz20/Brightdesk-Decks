// Ready-made presentations. They are ordinary slides with text, shapes, charts and tables, so everything on them can be changed.
// After a change here, run "npm run templates:pictures": the pictures on the New page have to show what opens.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDecksTemplates = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  /* ---------- things on a slide ---------- */
  const text = (x, y, width, height, words, look = {}) => ({
    type: 'text',
    x,
    y,
    width,
    height,
    text: words,
    size: 18,
    ...look
  });
  const form = (name, x, y, width, height, fill, look = {}) => ({
    type: 'form',
    form: name,
    x,
    y,
    width,
    height,
    fill,
    stroke: fill || '#808080',
    strokeWidth: 0,
    label: look.text || 'Coloured shape',
    ...look
  });
  // A plain box behind other things. Decks measures corners as a share of the shorter side, so this keeps them the same size on every box.
  const box = (x, y, width, height, fill, round = 14) => ({
    type: 'rectangle',
    x,
    y,
    width,
    height,
    fill,
    stroke: fill,
    strokeWidth: 0,
    cornerRadius: Math.min(50, Math.round((round * 100) / Math.min(width, height))),
    label: 'Coloured box'
  });
  const chart = (kind, x, y, width, height, cells, title = '') => ({
    type: 'chart',
    kind,
    x,
    y,
    width,
    height,
    title,
    label: title || 'Chart',
    cells: cells.map(row => row.map(String))
  });
  const table = (x, y, width, height, cells, accent, size = 16) => ({
    type: 'table',
    x,
    y,
    width,
    height,
    cells: cells.map(row => row.map(String)),
    header: true,
    accent,
    size
  });
  const slope = (angle, ...colours) => ({
    gradient: {
      kind: 'linear',
      angle,
      stops: colours.map((colour, at) => [Math.round((at * 100) / (colours.length - 1)), colour])
    }
  });

  // One presentation: its colours, its letters, and how its slides are built.
  function kit(look) {
    const { head = 'Archivo', font = 'Inter', ink, quiet, main, deep, pale, paper = '#FFFFFF', corner = 16, mark = 'bar' } = look;
    const on = { colour: '#FFFFFF' };
    const words = (x, y, width, height, value, more) => text(x, y, width, height, value, { font, colour: ink, ...more });
    const strong = (x, y, width, height, value, more) =>
      text(x, y, width, height, value, {
        font: head,
        bold: true,
        colour: ink,
        ...more
      });
    // The small mark that makes the slides of one presentation belong together.
    const marks = {
      bar: () => [form('Rectangle', 0, 0, 1280, 12, main)],
      side: () => [form('Rectangle', 0, 0, 22, 720, main)],
      dot: () => [form('Oval', 1180, -0, 100, 100, pale), form('Oval', 1216, 36, 28, 28, main)],
      line: () => [form('Rectangle', 80, 136, 64, 6, main)],
      none: () => []
    };
    const slide = (
      title,
      objects,
      { notes = '', backdrop = { colour: paper }, colour = deep, place = [72, 48, 1130, 84], size = 32, hideMark = false } = {}
    ) => ({
      title,
      body: '',
      layout: 'title-only',
      notes,
      backdrop,
      places: {
        title: { x: place[0], y: place[1], width: place[2], height: place[3] }
      },
      textStyle: {
        title: { font: head, size, colour, bold: true, align: 'left' }
      },
      objects: [...(hideMark ? [] : marks[mark]()), ...objects]
    });
    const cover = (title, body, objects, { backdrop, places, colour = '#FFFFFF', bodyColour = '#FFFFFF', size = 54, align = 'left', bodySize = 22 }) => ({
      title,
      body,
      layout: 'title-slide',
      notes: 'Say who you are and why this matters to the people in the room.',
      backdrop,
      places: {
        title: {
          x: places[0],
          y: places[1],
          width: places[2],
          height: places[3]
        },
        body: {
          x: places[0],
          y: places[1] + places[3] + 14,
          width: places[2],
          height: 100
        }
      },
      textStyle: {
        title: { font: head, size, colour, bold: true, align },
        body: { font, size: bodySize, colour: bodyColour, align }
      },
      objects
    });

    return {
      slide,
      cover,
      words,
      strong,
      // Three or four boxes next to each other, each with a heading and a few words.
      cards(title, items, { numbers = true, y = 184, height = 410 } = {}) {
        const gap = 28;
        const width = (1136 - gap * (items.length - 1)) / items.length;
        return slide(
          title,
          items.flatMap(([name, about], at) => {
            const x = 72 + at * (width + gap);
            return [
              box(x, y, width, height, pale, corner),
              numbers &&
                form('Oval', x + 28, y + 30, 62, 62, main, {
                  text: String(at + 1),
                  size: 22,
                  bold: true,
                  colour: '#FFFFFF',
                  font: head
                }),
              strong(x + 22, y + (numbers ? 112 : 30), width - 36, 84, name, { size: 24, colour: deep }),
              words(x + 22, y + (numbers ? 202 : 120), width - 36, height - (numbers ? 214 : 132), about, { size: 20 })
            ].filter(Boolean);
          })
        );
      },
      figures(title, items, note) {
        const gap = 28;
        const width = (1136 - gap * (items.length - 1)) / items.length;
        return slide(title, [
          ...items.flatMap(([value, name], at) => {
            const x = 72 + at * (width + gap);
            const fill = at % 2 ? deep : main;
            return [
              box(x, 200, width, 250, fill, corner),
              strong(x + 10, 248, width - 20, 90, value, {
                ...on,
                size: 46,
                align: 'center'
              }),
              words(x + 16, 350, width - 32, 70, name, {
                ...on,
                size: 18,
                align: 'center'
              })
            ];
          }),
          words(72, 500, 1136, 130, note, { size: 23 })
        ]);
      },
      graph(title, kind, cells, points, about) {
        return slide(title, [
          chart(kind, 72, 176, 700, 460, cells, about),
          box(808, 176, 400, 460, pale, corner),
          strong(832, 200, 352, 50, 'What this tells us', { size: 23, colour: deep }),
          words(832, 268, 352, 350, points.join('\n'), { size: 21, list: 'bullet' })
        ]);
      },
      steps(title, items) {
        const width = 1136 / items.length;
        return slide(
          title,
          items.flatMap(([when, name, about], at) => {
            const x = 72 + at * width;
            return [
              form(at ? 'Chevron' : 'Pointed box', x, 200, width - 2, 96, at % 2 ? deep : main, {
                text: when,
                size: 18,
                bold: true,
                colour: '#FFFFFF',
                font: head
              }),
              box(x, 318, width - 22, 310, pale, corner),
              strong(x + 14, 336, width - 48, 80, name, { size: 23, colour: deep }),
              words(x + 14, 424, width - 48, 190, about, { size: 19 })
            ];
          })
        );
      },
      sheet: (title, cells, note) =>
        slide(title, [table(72, 184, 1136, Math.min(400, 62 * cells.length), cells, deep, 17), words(72, 620, 1136, 60, note, { size: 16, colour: quiet })]),
      people(title, items) {
        const gap = 28;
        const width = (1136 - gap * (items.length - 1)) / items.length;
        return slide(
          title,
          items.flatMap(([name, role, about], at) => {
            const x = 72 + at * (width + gap);
            const signs = name
              .split(' ')
              .map(part => part[0])
              .join('');
            return [
              form('Oval', x + width / 2 - 70, 190, 140, 140, at % 2 ? deep : main, {
                text: signs,
                size: 38,
                bold: true,
                colour: '#FFFFFF',
                font: head
              }),
              strong(x, 348, width, 50, name, { size: 24, align: 'center', colour: deep }),
              words(x, 396, width, 40, role, { size: 18, align: 'center', colour: quiet }),
              words(x + 8, 452, width - 16, 170, about, { size: 20, align: 'center' })
            ];
          })
        );
      },
      quote: (words1, who, backdrop) =>
        slide(
          words1,
          [
            text(90, 70, 220, 190, '“', {
              size: 120,
              bold: true,
              font: head,
              colour: pale
            }),
            form('Rectangle', 122, 560, 70, 6, pale),
            text(112, 576, 900, 50, who, { size: 20, font, colour: '#FFFFFF' })
          ],
          {
            backdrop,
            colour: '#FFFFFF',
            place: [112, 220, 1050, 310],
            size: 38,
            hideMark: true
          }
        ),
      split(title, left, rightSide) {
        const side = ([name, points], x, fill, colour, body) => [
          box(x, 184, 554, 450, fill, corner),
          strong(x + 30, 210, 494, 54, name, { size: 26, colour }),
          words(x + 30, 284, 494, 330, points.join('\n'), { size: 23, list: 'bullet', colour: body })
        ];
        return slide(title, [...side(left, 72, pale, deep, ink), ...side(rightSide, 654, deep, '#FFFFFF', '#FFFFFF')]);
      },
      end: (title, lines, backdrop, objects = []) =>
        slide(
          title,
          [
            ...objects,
            text(112, 372, 900, 150, lines.join('\n'), {
              size: 22,
              font,
              colour: '#FFFFFF'
            })
          ],
          {
            backdrop,
            colour: '#FFFFFF',
            place: [112, 170, 1050, 180],
            size: 50,
            hideMark: true
          }
        )
    };
  }

  /* ---------- the presentations ---------- */
  const LIST = [
    {
      id: 'business-pitch',
      name: 'Business pitch',
      group: 'Business',
      about: 'Tell investors or customers your story in seven slides: the problem, your answer, the market, the plan and what you ask for.',
      inside: ['Problem, answer and market', 'A chart of the market', 'Plan, team and what you need'],
      words: 'investor startup sales',
      slides() {
        const k = kit({
          ink: '#1C2541',
          quiet: '#5B6580',
          main: '#E4572E',
          deep: '#1C2541',
          pale: '#FDEAE4',
          mark: 'side'
        });
        const night = slope(45, '#0B132B', '#1C2541', '#3A506B');
        return [
          k.cover(
            'A better way to\nshare a ride',
            'Your company | [Date]',
            [form('Oval', 860, 60, 360, 360, '#E4572E'), form('Oval', 1010, 300, 240, 240, '#F7A072'), form('Ring', 790, 380, 240, 240, '#5BC0BE')],
            { backdrop: night, places: [80, 220, 700, 200] }
          ),
          k.cards('The problem', [
            ['Too many empty seats', 'Three out of four cars on the road carry only one person.'],
            ['Buses do not go everywhere', 'One in five people lives more than a kilometre from a stop.'],
            ['Sharing is hard', 'People want to share a ride, but they do not know who goes their way.']
          ]),
          k.split(
            'Our answer',
            ['For passengers', ['Find a neighbour who goes your way', 'Know the price before you leave', 'See who is driving']],
            ['For drivers', ['Share the cost of fuel', 'Choose who comes along', 'Get paid at the end of the week']]
          ),
          k.graph(
            'The market is growing',
            'column',
            [
              ['', 'People who share rides, millions'],
              ['2023', 1.2],
              ['2024', 1.9],
              ['2025', 2.8],
              ['2026', 4.1],
              ['2027', 5.6]
            ],
            ['The market has grown every year', 'Most growth is outside the big cities', 'Nobody leads in small towns yet'],
            'People who share rides, millions'
          ),
          k.steps('Our plan for the first year', [
            ['Spring', 'Test', 'Two towns and 500 people who try it first.'],
            ['Summer', 'Improve', 'Fix what does not work and add payments.'],
            ['Autumn', 'Grow', 'Open in ten more towns with local partners.'],
            ['Winter', 'Earn', 'Start a small fee for each ride.']
          ]),
          k.people('The team', [
            ['Ana Ruiz', 'Chief executive', 'Ten years in public transport.'],
            ['Ben Cole', 'Technology', 'Built two products used by a million people.'],
            ['Mei Tan', 'Customers', 'Ran support for a national bus company.']
          ]),
          k.end('We are looking for\n$500,000', ['For twelve months of work, six people and ten towns.', 'ana@example.com | 0400 000 000'], night, [
            form('Oval', 950, 380, 280, 280, '#E4572E')
          ])
        ];
      }
    },
    {
      id: 'quarterly-review',
      name: 'Quarterly review',
      group: 'Business',
      about: 'Show your team or your board how the last three months went, with key figures, charts and a table.',
      inside: ['Four key figures', 'A line chart and a table', 'What went well, what did not, what is next'],
      words: 'report results board kpi',
      slides() {
        const k = kit({
          ink: '#22304A',
          quiet: '#5D6B85',
          main: '#2F6FDE',
          deep: '#173A7A',
          pale: '#E7EFFD',
          mark: 'bar',
          corner: 0
        });
        const sky = slope(0, '#173A7A', '#2F6FDE');
        return [
          k.cover(
            'Quarterly review',
            'Results from January to March',
            [
              form('Rectangle', 820, 0, 460, 720, '#FFFFFF'),
              chart(
                'column',
                850,
                170,
                400,
                380,
                [
                  ['', 'Sales'],
                  ['Oct', 28],
                  ['Nov', 31],
                  ['Dec', 35],
                  ['Jan', 33],
                  ['Feb', 38],
                  ['Mar', 44]
                ],
                'Sales by month'
              )
            ],
            { backdrop: sky, places: [72, 250, 680, 120] }
          ),
          k.figures(
            'The quarter in figures',
            [
              ['$1.15m', 'Sales, 14% more than last year'],
              ['312', 'New customers'],
              ['96%', 'Orders on time'],
              ['4.7', 'Stars from customers, out of 5']
            ],
            'Sales grew every month. The new online shop brought in a third of all new customers.'
          ),
          k.graph(
            'Sales month by month',
            'line',
            [
              ['', 'This year', 'Last year'],
              ['January', 330, 300],
              ['February', 380, 325],
              ['March', 440, 385]
            ],
            ['Every month was better than last year', 'March was the best month ever', 'Online orders made the difference'],
            'Sales in thousands of dollars'
          ),
          k.sheet(
            'Results by region',
            [
              ['Region', 'Sales', 'Plan', 'Difference'],
              ['North', '$310,000', '$290,000', '+7%'],
              ['South', '$355,000', '$340,000', '+4%'],
              ['East', '$270,000', '$275,000', '-2%'],
              ['West', '$215,000', '$180,000', '+19%']
            ],
            'Replace these sample figures with your own.'
          ),
          k.split(
            'What we learned',
            ['What went well', ['The online shop opened on time', 'Faster answers for customers', 'Two large new contracts']],
            ['What we will do better', ['Stock ran out twice in February', 'Training for new staff took too long', 'Too many steps to return an order']]
          ),
          k.steps('The next three months', [
            ['April', 'Better stock planning', 'A weekly check of the fifty best sellers.'],
            ['May', 'Simple returns', 'One form and one free label.'],
            ['June', 'Open in the west', 'A small team of four people.']
          ])
        ];
      }
    },
    {
      id: 'project-kickoff',
      name: 'Project kick-off',
      group: 'Business',
      about: 'Start a project well. Everyone sees the goal, the plan, the people and how you will work together.',
      inside: ['Goal and what success looks like', 'Schedule and people', 'How we work, and the first steps'],
      words: 'start plan team',
      slides() {
        const k = kit({
          ink: '#2C2340',
          quiet: '#6C6383',
          main: '#7B4FC9',
          deep: '#40266E',
          pale: '#F0E9FB',
          mark: 'dot'
        });
        const violet = slope(60, '#40266E', '#7B4FC9', '#C58BE8');
        return [
          k.cover(
            'New website',
            'Project kick-off | [Date]',
            [
              form('Chevron', 760, 180, 200, 360, '#FFFFFF', { clear: 80 }),
              form('Chevron', 900, 180, 200, 360, '#FFFFFF', { clear: 60 }),
              form('Chevron', 1040, 180, 200, 360, '#FFFFFF', { clear: 35 })
            ],
            { backdrop: violet, places: [80, 250, 660, 120], size: 60 }
          ),
          k.slide('Why we are doing this', [
            box(72, 180, 1136, 190, '#40266E'),
            k.strong(112, 214, 1056, 130, 'A website that answers the ten most common questions in under a minute.', { size: 30, colour: '#FFFFFF' }),
            k.words(
              72,
              410,
              1136,
              200,
              'Four out of ten calls are about things people could not find online\nThe site is hard to use on a phone\nChanging one page takes two days',
              { size: 21, list: 'bullet' }
            )
          ]),
          k.cards('What success looks like', [
            ['Fewer calls', 'A third fewer calls about opening times, prices and forms.'],
            ['Faster', 'Every page loads in under two seconds, also on a phone.'],
            ['Easy to change', 'Anyone on the team can change a page in five minutes.']
          ]),
          k.steps('The schedule', [
            ['March', 'Listen', 'Talk to thirty customers and look at the numbers.'],
            ['April', 'Design', 'Two designs, tested with real people.'],
            ['May', 'Build', 'Write, build and test every page.'],
            ['June', 'Open', 'Go live and fix what comes up.']
          ]),
          k.people('Who does what', [
            ['Grace Webb', 'Project lead', 'Plan, budget and decisions'],
            ['Sam Reid', 'Design', 'Layout, pictures and colours'],
            ['Ivy Chen', 'Build', 'Technology and speed'],
            ['Leo Hart', 'Words', 'Clear and friendly text']
          ]),
          k.split(
            'How we work together',
            ['Every week', ['A short meeting on Monday at 10 am', 'One shared list of tasks', 'News for everyone on Friday']],
            ['We promise', ['Say it early when something is late', 'Decide in the meeting, not after it', 'Keep the customer in mind']]
          ),
          k.end('First steps', ['Read the plan by Wednesday', 'Choose three customers to call', 'See you on Monday at 10 am'], violet)
        ];
      }
    },
    {
      id: 'marketing-plan',
      name: 'Marketing plan',
      group: 'Business',
      about: 'Present a campaign: who you want to reach, what you say, where you say it and what it costs.',
      inside: ['Who you want to reach', 'Message, channels and calendar', 'A chart of the budget'],
      words: 'campaign advertising social media',
      slides() {
        const k = kit({
          ink: '#3A1C2E',
          quiet: '#7C5A6C',
          main: '#E0336F',
          deep: '#7A1440',
          pale: '#FDE6EE',
          mark: 'line'
        });
        const rose = slope(30, '#7A1440', '#E0336F', '#FF8A5C');
        return [
          k.cover(
            'Summer campaign',
            'Marketing plan for our new iced tea',
            [
              form('Oval', 780, 110, 500, 500, '#FFFFFF', { clear: 82 }),
              form('Oval', 880, 210, 300, 300, '#FFFFFF', { clear: 60 }),
              form('Sun', 940, 270, 180, 180, '#FFE066')
            ],
            { backdrop: rose, places: [80, 200, 680, 180], size: 58 }
          ),
          k.people('Who we want to reach', [
            ['Busy Parents', '30 to 45', 'Want something without much sugar that children like.'],
            ['Young Adults', '18 to 29', 'Buy with friends and share what they like.'],
            ['Office Workers', '25 to 60', 'Look for a fresh drink in the afternoon.']
          ]),
          k.quote('Real tea, real fruit and half the sugar.', 'The one sentence people should remember', rose),
          k.cards(
            'Where people will see it',
            [
              ['In the shop', 'A cold stand near the checkout and free tasting on Saturdays.'],
              ['Online', 'Short films and recipes, three times a week.'],
              ['Outside', 'Posters at forty bus stops near beaches and parks.'],
              ['In the news', 'A story about the farm that grows our mint.']
            ],
            { height: 380 }
          ),
          k.graph(
            'What it costs',
            'doughnut',
            [
              ['', 'Budget'],
              ['Online', 24000],
              ['Posters', 18000],
              ['Tasting', 12000],
              ['Films', 9000],
              ['Other', 3000]
            ],
            ['$66,000 in total', 'Online is easy to change each week', 'Tasting sells the most bottles'],
            'Budget'
          ),
          k.steps('The calendar', [
            ['October', 'Get ready', 'Films, posters and shop stands.'],
            ['November', 'Start', 'Tasting in twenty shops.'],
            ['December', 'All at once', 'Posters, films and the summer party.'],
            ['January', 'Look back', 'Count, compare and decide what to keep.']
          ])
        ];
      }
    },
    {
      id: 'company-profile',
      name: 'Company profile',
      group: 'Business',
      about: 'Introduce your company: what you do, what you stand for, your history in short, and how to reach you.',
      inside: ['What you do and what you stand for', 'Your story on a line of time', 'Figures and contact details'],
      words: 'about us introduction',
      slides() {
        const k = kit({
          head: 'Playfair Display',
          font: 'Source Sans 3',
          ink: '#33302A',
          quiet: '#7A7263',
          main: '#B08A3E',
          deep: '#2E3B33',
          pale: '#F3EDDF',
          paper: '#FFFDF8',
          mark: 'line',
          corner: 0
        });
        const dark = { colour: '#2E3B33' };
        return [
          k.cover('Hartley & Sons', 'Furniture made to last, since 1974', [form('Rectangle', 50, 50, 1180, 620, null, { stroke: '#B08A3E', strokeWidth: 3 })], {
            backdrop: dark,
            places: [140, 260, 1000, 120],
            align: 'center',
            size: 60
          }),
          k.slide('What we do', [
            k.words(
              72,
              180,
              540,
              420,
              'We build tables, chairs and shelves from local timber in our own workshop.\n\nEvery piece is made by one person from start to finish, and signed on the underside.\n\nWe repair what we sell, for as long as you own it.',
              { size: 22 }
            ),
            form('Rectangle', 668, 176, 540, 450, '#2E3B33'),
            k.strong(708, 216, 460, 60, 'Our promise', {
              size: 28,
              colour: '#E2C581'
            }),
            k.words(708, 290, 460, 300, 'Solid timber, never chipboard\nMade within 50 kilometres\nFree repairs for ten years', {
              size: 22,
              list: 'bullet',
              colour: '#FFFFFF'
            })
          ]),
          k.cards(
            'What we stand for',
            [
              ['Care', 'We take the time that good work needs.'],
              ['Honesty', 'We tell you what it costs and when it is ready.'],
              ['Respect', 'For the timber, the people and the place we live.']
            ],
            { numbers: false, height: 330 }
          ),
          k.steps('Our story', [
            ['1974', 'A shed', 'John Hartley makes his first table.'],
            ['1991', 'A workshop', 'Eight people and a shop in town.'],
            ['2010', 'A school', 'We start to train young makers.'],
            ['Today', '42 people', 'And the third generation in charge.']
          ]),
          k.figures(
            'Hartley in figures',
            [
              ['42', 'People in the workshop'],
              ['2,600', 'Pieces made each year'],
              ['50', 'Years of experience']
            ],
            'Half of our customers have bought from us before.'
          ),
          k.end('Come and visit us', ['12 Example Road, Ballarat', 'Open Tuesday to Saturday, 9 am to 5 pm', 'hello@example.com'], dark, [
            form('Rectangle', 50, 50, 1180, 620, null, { stroke: '#B08A3E', strokeWidth: 3 })
          ])
        ];
      }
    },
    {
      id: 'training-course',
      name: 'Training course',
      group: 'Teaching',
      about: 'Teach a skill step by step, with goals at the start, practice in the middle and questions at the end.',
      inside: ['Goals and program of the day', 'Steps, an exercise and a short test', 'What to remember'],
      words: 'workshop lesson onboarding',
      slides() {
        const k = kit({
          ink: '#163A3A',
          quiet: '#52706F',
          main: '#14938B',
          deep: '#0D4F4C',
          pale: '#DFF4F2',
          mark: 'side'
        });
        const sea = slope(45, '#0D4F4C', '#14938B');
        return [
          k.cover(
            'First aid at work',
            'A course for everyone | Half a day',
            [form('Cross', 860, 190, 300, 300, '#FFFFFF'), form('Ring', 780, 110, 460, 460, '#FFFFFF', { clear: 70 })],
            { backdrop: sea, places: [80, 250, 680, 120], size: 56 }
          ),
          k.cards('What you will learn', [
            ['Stay calm', 'Look first, then act. Keep yourself safe.'],
            ['Call for help', 'Who to call and what to say.'],
            ['Give first aid', 'What to do in the first five minutes.']
          ]),
          k.sheet(
            'Program',
            [
              ['Time', 'Part', 'What we do'],
              ['9:00', 'Welcome', 'Who is here, and what you already know'],
              ['9:20', 'The basics', 'Four steps that always work'],
              ['10:15', 'Practice', 'In pairs, with three short stories'],
              ['11:30', 'Test and questions', 'Five questions, and time for yours']
            ],
            'There is a break with coffee at 11:15.'
          ),
          k.steps('Four steps that always work', [
            ['1', 'Look', 'Is it safe? What has happened?'],
            ['2', 'Ask', 'Talk to the person and listen.'],
            ['3', 'Call', 'Call the emergency number if you are not sure.'],
            ['4', 'Help', 'Stay with them until help arrives.']
          ]),
          k.split(
            'Practice',
            ['The story', ['Someone has fallen from a ladder', 'They are awake but in pain', 'You are the first one there']],
            ['Your task', ['Work in pairs for ten minutes', 'Go through the four steps', 'Tell the group what you did']]
          ),
          k.cards(
            'Test yourself',
            [
              ['Question 1', 'What do you do before you go to the person?'],
              ['Question 2', 'What do you say when you call for help?'],
              ['Question 3', 'When do you leave the person alone?']
            ],
            { numbers: false, height: 300 }
          ),
          k.end('Remember', ['Look, ask, call, help.', 'The first aid box is next to the front door.'], sea, [
            form('Cross', 1000, 440, 180, 180, '#FFFFFF', { clear: 25 })
          ])
        ];
      }
    },
    {
      id: 'science-project',
      name: 'Science project',
      group: 'Teaching',
      about: 'For school and university: your question, what you did, what you found and what it means.',
      inside: ['Question and idea', 'How you tested it, step by step', 'A chart of the results and what they mean'],
      words: 'school student experiment research',
      slides() {
        const k = kit({
          ink: '#1F3320',
          quiet: '#58705A',
          main: '#3F9B46',
          deep: '#1E5A2B',
          pale: '#E6F5E4',
          mark: 'dot'
        });
        const leaf = slope(60, '#1E5A2B', '#3F9B46', '#B5D94C');
        return [
          k.cover(
            'Do plants like music?',
            'A science project by [Your name] | Year 9',
            [
              form('Teardrop', 880, 130, 260, 260, '#FFFFFF', { clear: 25 }),
              form('Teardrop', 780, 320, 200, 200, '#FFFFFF', {
                clear: 50,
                rotation: -60
              }),
              form('Rectangle', 990, 390, 14, 240, '#FFFFFF', { clear: 25 })
            ],
            { backdrop: leaf, places: [80, 220, 680, 170], size: 52 }
          ),
          k.split(
            'My question',
            ['What I wanted to know', ['Do plants grow faster with music?', 'Does it matter which music?']],
            ['What I expected', ['Plants with calm music grow the most', 'Plants with loud music grow the least']]
          ),
          k.steps('How I tested it', [
            ['Day 1', 'Plant', '30 bean seeds in the same soil and pots.'],
            ['Day 2', 'Split', 'Three groups: silence, calm and loud.'],
            ['Day 3 on', 'Care', 'The same water and light for all.'],
            ['Day 21', 'Measure', 'Measure every plant with a ruler.']
          ]),
          k.graph(
            'What I found',
            'column',
            [
              ['', 'Height in centimetres'],
              ['Silence', 14.2],
              ['Calm music', 16.8],
              ['Loud music', 13.9]
            ],
            ['Plants with calm music grew the most', 'Loud music made little difference', 'The plants in one group varied a lot'],
            'Height in centimetres after 21 days'
          ),
          k.cards(
            'What it means',
            [
              ['The answer', 'Calm music may help a little, but the difference is small.'],
              ['What could be wrong', 'Ten plants in a group is not many. One window was warmer.'],
              ['What I would do next', 'Use more plants and test two kinds of plants.']
            ],
            { numbers: false, height: 340 }
          ),
          k.end('Thank you', ['Are there any questions?'], leaf)
        ];
      }
    },
    {
      id: 'team-update',
      name: 'Team update',
      group: 'Simple',
      about: 'A light, calm set of slides for a weekly or monthly meeting. Ready in five minutes.',
      inside: ['Today’s topics', 'Done, doing and next', 'Decisions you need'],
      words: 'meeting weekly status simple',
      slides() {
        const k = kit({
          ink: '#2B2B33',
          quiet: '#74747F',
          main: '#F2A516',
          deep: '#2B2B33',
          pale: '#FFF4DC',
          mark: 'bar'
        });
        return [
          k.cover(
            'Team update',
            'Monday [Date]',
            [form('Rectangle', 0, 0, 40, 720, '#F2A516'), form('Half frame', 1040, 40, 200, 200, '#FFF4DC'), form('Rectangle', 120, 470, 120, 8, '#F2A516')],
            {
              backdrop: { colour: '#FFFFFF' },
              places: [112, 250, 900, 100],
              colour: '#2B2B33',
              bodyColour: '#74747F',
              size: 60
            }
          ),
          k.slide(
            'Today',
            [
              ['1', 'How last week went'],
              ['2', 'What we are working on'],
              ['3', 'Decisions we need'],
              ['4', 'Good news']
            ].flatMap(([number, name], at) => [
              form('Oval', 80, 190 + at * 106, 70, 70, '#F2A516', {
                text: number,
                size: 24,
                bold: true,
                colour: '#2B2B33',
                font: 'Archivo'
              }),
              k.words(180, 202 + at * 106, 1000, 56, name, { size: 27 })
            ])
          ),
          k.slide(
            'Where we are',
            [
              ['Done', ['New price list is online', 'Two people started', 'Old server is off']],
              ['Doing', ['Training for the new till', 'Photos for the catalogue']],
              ['Next', ['Stocktake on Friday', 'Plan the open day']]
            ].flatMap(([name, points], at) => {
              const x = 72 + at * 388;
              const fill = ['#DFF2E2', '#FFF4DC', '#E8EEF9'][at];
              return [
                box(x, 180, 360, 450, fill),
                k.strong(x + 26, 204, 300, 50, name, { size: 24 }),
                k.words(x + 26, 272, 308, 330, points.join('\n'), {
                  size: 19,
                  list: 'bullet'
                })
              ];
            })
          ),
          k.graph(
            'One number to watch',
            'line',
            [
              ['', 'Orders'],
              ['Week 1', 42],
              ['Week 2', 47],
              ['Week 3', 45],
              ['Week 4', 53],
              ['Week 5', 58]
            ],
            ['Orders are going up', 'Week 3 was short because of the holiday'],
            'Orders each week'
          ),
          k.cards(
            'Decisions we need',
            [
              ['The open day', 'Saturday 10 or Saturday 17? We need to book the hall by Thursday.'],
              ['The new till', 'Do we buy one or two? Two cost 15% less each.']
            ],
            { height: 300 }
          ),
          k.slide('Good news', [
            form('Smiling face', 520, 180, 240, 240, '#F2A516', {
              stroke: '#2B2B33',
              strokeWidth: 4
            }),
            k.strong(140, 450, 1000, 120, 'Mei and Oscar finished their training. Well done!', { size: 30, align: 'center' })
          ])
        ];
      }
    },
    {
      id: 'portfolio',
      name: 'Portfolio',
      group: 'Personal',
      about: 'Show your best work. Large, quiet slides with space for your own pictures.',
      inside: ['About you', 'Space for pictures of three projects', 'What you can do and how to reach you'],
      words: 'designer photographer creative work',
      slides() {
        const k = kit({
          ink: '#1A1A1A',
          quiet: '#767676',
          main: '#1A1A1A',
          deep: '#1A1A1A',
          pale: '#EFEFEC',
          paper: '#FAFAF7',
          mark: 'none',
          corner: 0
        });
        const room = (x, y, width, height, words = 'Put your picture here') =>
          form('Rectangle', x, y, width, height, '#DEDED8', {
            text: words,
            size: 16,
            colour: '#6A6A64',
            font: 'Inter'
          });
        const project = (name, year, about, shapes) =>
          k.slide(name, [
            ...shapes,
            k.words(72, 560, 560, 110, about, { size: 18 }),
            k.words(1000, 64, 208, 40, year, {
              size: 18,
              align: 'right',
              colour: '#767676'
            })
          ]);
        return [
          k.cover(
            'Nora\nLindqvist',
            'Designer | Selected work',
            [form('Rectangle', 720, 0, 560, 720, '#1A1A1A'), form('Oval', 820, 180, 360, 360, '#FF5A36')],
            {
              backdrop: { colour: '#FAFAF7' },
              places: [80, 190, 600, 230],
              colour: '#1A1A1A',
              bodyColour: '#767676',
              size: 72
            }
          ),
          k.slide('Hello', [
            room(72, 170, 440, 480, 'A picture of you'),
            k.words(
              570,
              176,
              638,
              300,
              'I design books, posters and signs that are easy to read and hard to forget.\n\nFor eight years I have worked with museums, schools and small companies.',
              { size: 25 }
            ),
            k.words(570, 520, 638, 130, 'Books\nPosters\nSigns and maps', {
              size: 19,
              list: 'bullet',
              colour: '#767676'
            })
          ]),
          project('A museum guide', '2026', 'A map that folds to the size of a ticket. Visitors found their way twice as fast.', [room(72, 160, 1136, 380)]),
          project('Posters for a theatre', '2025', 'Twelve plays, twelve colours and one kind of letter.', [
            room(72, 160, 360, 380),
            room(460, 160, 360, 380),
            room(848, 160, 360, 380)
          ]),
          project('A children’s atlas', '2024', 'Sixty-four pages about rivers, drawn by hand.', [
            room(72, 160, 740, 380),
            room(840, 160, 368, 180),
            room(840, 360, 368, 180)
          ]),
          k.end('Let’s work\ntogether', ['nora@example.com', '0400 000 000', 'example.com/nora'], { colour: '#1A1A1A' }, [
            form('Oval', 900, 200, 300, 300, '#FF5A36')
          ])
        ];
      }
    },
    {
      id: 'celebration',
      name: 'Celebration',
      group: 'Personal',
      about: 'For a birthday, an anniversary or a farewell. Put in your pictures and memories and let it play at the party.',
      inside: ['A festive first slide', 'Space for pictures and memories', 'A line of time and good wishes'],
      words: 'birthday party wedding anniversary farewell',
      slides() {
        const k = kit({
          head: 'Playfair Display',
          font: 'Source Sans 3',
          ink: '#3B2350',
          quiet: '#7D6790',
          main: '#D94F8A',
          deep: '#4B2A6B',
          pale: '#FBE7F1',
          paper: '#FFFAFD',
          mark: 'none'
        });
        const party = slope(45, '#4B2A6B', '#D94F8A', '#FFB86B');
        const dots = [
          [90, 80, 34, '#FFE066'],
          [230, 600, 46, '#7FDBDA'],
          [1110, 90, 52, '#FFE066'],
          [1180, 520, 36, '#FFFFFF'],
          [980, 620, 26, '#7FDBDA'],
          [420, 90, 22, '#FFFFFF'],
          [760, 60, 30, '#7FDBDA'],
          [60, 380, 24, '#FFFFFF'],
          [640, 620, 30, '#FFE066']
        ].map(([x, y, size, fill]) => form('Oval', x, y, size, size, fill));
        const room = (x, y, width, height, turn) => [
          form('Rectangle', x, y, width, height, '#FFFFFF', {
            stroke: '#E6D5E4',
            strokeWidth: 2,
            rotation: turn
          }),
          form('Rectangle', x + 16, y + 16, width - 32, height - 70, '#EBDCEB', {
            text: 'Your picture',
            size: 16,
            colour: '#7D6790',
            font: 'Source Sans 3',
            rotation: turn
          })
        ];
        return [
          k.cover('Happy 60th, Maria!', 'A few pictures and a lot of love', [...dots, form('Heart', 580, 110, 120, 110, '#FFFFFF')], {
            backdrop: party,
            places: [140, 260, 1000, 130],
            align: 'center',
            size: 66,
            bodySize: 26
          }),
          k.slide('How it all began', [...room(80, 190, 340, 400, -4), ...room(470, 180, 340, 400, 3), ...room(860, 190, 340, 400, -2)]),
          k.steps('Sixty years in four steps', [
            ['1967', 'Hello world', 'Born on a rainy Sunday in May.'],
            ['1989', 'On the road', 'A van, a guitar and a map of Spain.'],
            ['1995', 'A full house', 'Three children and one very large dog.'],
            ['Today', 'Still dancing', 'And the first one on the floor.']
          ]),
          k.cards(
            'What we love about you',
            [
              ['Your laugh', 'We can hear it from two rooms away.'],
              ['Your kitchen', 'There is always one more plate.'],
              ['Your advice', 'Short, honest and nearly always right.']
            ],
            { numbers: false, height: 330 }
          ),
          k.quote('You taught us that a table gets better with every person who sits down.', 'From all of us', party),
          k.end('Cheers!', ['Here is to the next sixty years.'], party, dots.slice(2, 7))
        ];
      }
    },
    {
      id: 'annual-report',
      name: 'Annual report',
      group: 'Business',
      about: 'Look back at a whole year in eight slides: the highlights, the figures, the people and the plans.',
      inside: ['Highlights and key figures', 'A chart of five years and a table', 'The year in four steps and what comes next'],
      words: 'yearly results shareholders board company',
      slides() {
        const k = kit({ head: 'Playfair Display', ink: '#26323A', quiet: '#66747D', main: '#C98A1B', deep: '#17424F', pale: '#EEF4F5', mark: 'line', corner: 4 });
        const deep = slope(30, '#0E2C36', '#17424F', '#27667A');
        return [
          k.cover(
            'The year in\nreview',
            'Annual report | Example Company',
            [form('Rectangle', 800, 0, 480, 720, '#C98A1B'), form('Oval', 660, 220, 280, 280, '#F3E3C2'), form('Oval', 730, 290, 140, 140, '#17424F')],
            { backdrop: deep, places: [80, 200, 560, 210], size: 60 }
          ),
          k.cards(
            'What we are proud of',
            [
              ['A new workshop', 'Twice the space, and half the electricity of the old one.'],
              ['Thirty new people', 'Eleven of them are learning a trade with us.'],
              ['Our best rating', 'Nine out of ten customers would choose us again.']
            ],
            { numbers: false, height: 330 }
          ),
          k.figures(
            'The year in figures',
            [
              ['$8.4m', 'Sales, 11% more'],
              ['$940k', 'Profit before tax'],
              ['186', 'People on the team'],
              ['4.8', 'Rating, out of 5']
            ],
            'Growth came from repairs and from customers who returned. New shops made up only a small part.'
          ),
          k.graph(
            'Five years of steady growth',
            'column',
            [
              ['', 'Sales, $ million'],
              ['2022', 5.1],
              ['2023', 5.9],
              ['2024', 6.6],
              ['2025', 7.6],
              ['2026', 8.4]
            ],
            ['Sales have grown every year', 'Repairs are now a quarter of the work', 'No single customer is more than 6%'],
            'Sales, $ million'
          ),
          k.steps('How the year went', [
            ['Summer', 'New workshop', 'We moved in January and lost only four days.'],
            ['Autumn', 'First class', 'Eleven apprentices started together.'],
            ['Winter', 'Online orders', 'One order in three now comes in online.'],
            ['Spring', 'Record month', 'October was the best month we ever had.']
          ]),
          k.sheet(
            'Where the money came from',
            [
              ['', 'Last year', 'This year', 'Change'],
              ['New work', '$4.9m', '$5.2m', '+6%'],
              ['Repairs', '$1.6m', '$2.1m', '+31%'],
              ['Training', '$0.4m', '$0.5m', '+25%'],
              ['Shop', '$0.7m', '$0.6m', '-14%']
            ],
            'All figures are examples for the twelve months to 30 June.'
          ),
          k.split(
            'What comes next',
            ['We will do', ['Open a second workshop', 'Train fifteen more apprentices', 'Use only electric vans']],
            ['We will stop', ['Selling products we cannot repair', 'Printing the catalogue', 'Working on Sundays']]
          ),
          k.end('Thank you', ['To our customers, our neighbours and everyone on the team.', 'hello@example.com'], deep, [form('Ring', 940, 380, 260, 260, '#C98A1B')])
        ];
      }
    },
    {
      id: 'sales-proposal',
      name: 'Sales proposal',
      group: 'Business',
      about: 'Show a customer that you understand their problem, what you suggest, what it costs and when it can start.',
      inside: ['The need and your answer', 'Three packages with prices', 'Timeline, promise and next step'],
      words: 'offer quote customer pitch client',
      slides() {
        const k = kit({ ink: '#1F2A30', quiet: '#5E6E76', main: '#0E9384', deep: '#134E48', pale: '#E3F5F2', mark: 'side', corner: 18 });
        const sea = slope(60, '#0B3B37', '#0E9384');
        return [
          k.cover(
            'A calmer front desk',
            'Proposal for Example Clinic | [Date]',
            [box(800, 120, 400, 480, '#FFFFFF', 28), box(840, 170, 320, 70, '#E3F5F2', 18), box(840, 270, 320, 70, '#0E9384', 18), box(840, 370, 220, 70, '#E3F5F2', 18), box(840, 470, 320, 70, '#134E48', 18)],
            { backdrop: sea, places: [80, 240, 660, 170] }
          ),
          k.split(
            'What we heard from you',
            ['Today', ['The phone rings while people wait', 'Appointments are written down twice', 'One in ten patients forgets to come']],
            ['What you want', ['Time for the person at the desk', 'One calendar for all rooms', 'Reminders that send themselves']]
          ),
          k.cards('What we suggest', [
            ['One calendar', 'All rooms and all doctors on one screen.'],
            ['Book online', 'Patients choose a time, day or night.'],
            ['Reminders', 'A message goes out the day before.']
          ]),
          k.sheet(
            'Three ways to start',
            [
              ['', 'Basic', 'Plus', 'Complete'],
              ['Calendar for all rooms', 'Yes', 'Yes', 'Yes'],
              ['Booking online', 'No', 'Yes', 'Yes'],
              ['Training for the team', '2 hours', '1 day', '2 days'],
              ['Price for the first year', '$3,200', '$5,400', '$7,900']
            ],
            'We recommend Plus for a clinic with four rooms. Example prices, without GST.'
          ),
          k.steps('Ready in six weeks', [
            ['Week 1', 'Plan', 'We sit at your desk for one morning.'],
            ['Week 2 to 3', 'Set up', 'Rooms, people and opening times.'],
            ['Week 4 to 5', 'Practise', 'Training and a trial run.'],
            ['Week 6', 'Start', 'We are with you all day.']
          ]),
          k.quote('The phone is quiet, and we have time to say good morning again.', 'Reception manager at an example clinic', sea),
          k.end('Shall we start\nin March?', ['Say yes by the end of the month, and we hold the date for you.', 'Ben Cole | ben@example.com | 0400 000 000'], sea, [form('Oval', 980, 420, 240, 240, '#7FD6CB')])
        ];
      }
    },
    {
      id: 'workshop',
      name: 'Workshop',
      group: 'Teaching',
      about: 'Lead a lively half day with a group: the plan, the rules, the exercises and what everyone takes home.',
      inside: ['Plan for the day', 'Rules and two exercises', 'What we decided and next steps'],
      words: 'brainstorm facilitation training group team',
      slides() {
        const k = kit({ ink: '#2B2440', quiet: '#6D6685', main: '#F0643C', deep: '#44337A', pale: '#F1EDFB', mark: 'dot', corner: 26 });
        const glow = slope(20, '#44337A', '#7A5BD0');
        return [
          k.cover(
            'Good ideas,\ntogether',
            'Workshop | [Date] | Room 2',
            [
              box(790, 130, 190, 190, '#FFD166', 24),
              box(1000, 180, 190, 190, '#F0643C', 24),
              box(760, 350, 190, 190, '#7FD6CB', 24),
              box(980, 400, 190, 190, '#FFFFFF', 24)
            ],
            { backdrop: glow, places: [80, 220, 640, 200], size: 58 }
          ),
          k.steps('Our half day', [
            ['9:00', 'Arrive', 'Coffee, names and one question each.'],
            ['9:30', 'Collect', 'As many ideas as we can.'],
            ['10:45', 'Choose', 'Three votes for everyone.'],
            ['11:30', 'Plan', 'Who does what by when.']
          ]),
          k.cards('Three simple rules', [
            ['Every idea counts', 'We judge later. Strange ideas are welcome.'],
            ['One voice at a time', 'Write it down, so it is not lost.'],
            ['Phones away', 'There is a break at half past ten.']
          ]),
          k.slide('Exercise 1: ten ideas in ten minutes', [
            box(72, 184, 700, 450, '#F1EDFB', 26),
            k.words(108, 214, 630, 390, 'Work in groups of four\nWrite one idea on each card\nTen cards in ten minutes\nPut them on the wall, without talking', { size: 27, list: 'bullet' }),
            form('Oval', 850, 220, 330, 330, '#F0643C', { text: '10', size: 110, bold: true, colour: '#FFFFFF', font: 'Archivo' }),
            k.words(850, 566, 330, 50, 'minutes', { size: 24, align: 'center' })
          ]),
          k.split(
            'Exercise 2: look closer',
            ['Why it could work', ['Who would be happy with it?', 'What do we have already?', 'What is the smallest first step?']],
            ['Why it could fail', ['What does it cost?', 'Who has to agree?', 'What would stop people?']]
          ),
          k.sheet(
            'What we decided',
            [
              ['Idea', 'Votes', 'Who leads', 'First step by'],
              ['Free coffee before ten', '9', 'Grace', 'Friday'],
              ['A map for visitors', '7', 'Sam', 'Next Wednesday'],
              ['One phone number for everything', '6', 'Ivy', 'End of the month']
            ],
            'Take a photo of this slide before you go.'
          ),
          k.end('Thank you for\nyour ideas', ['Notes and photos arrive tomorrow.', 'Tell us one thing we should do differently next time.'], glow, [box(960, 420, 200, 200, '#FFD166', 24)])
        ];
      }
    },
    {
      id: 'travel-story',
      name: 'Travel story',
      group: 'Personal',
      about: 'Share a trip with family and friends: the route, the best places, your pictures and a few tips.',
      inside: ['Places for your own pictures', 'The route in four steps', 'Tips for the next traveller'],
      words: 'holiday photos trip vacation album',
      slides() {
        const k = kit({ head: 'Playfair Display', ink: '#22333B', quiet: '#6B7B82', main: '#E07A5F', deep: '#1D5C63', pale: '#FBF0E6', paper: '#FFFDF9', mark: 'line', corner: 8 });
        const dusk = slope(90, '#1D5C63', '#417D7A', '#E8A87C');
        const frame = (x, y, width, height, words) => [
          box(x, y, width, height, '#DCE7E6', 8),
          k.words(x, y + height / 2 - 20, width, 40, words, { size: 18, align: 'center', colour: '#5B7573' })
        ];
        return [
          k.cover(
            'Ten days\nin Tasmania',
            'By [Your name], February',
            [form('Oval', 900, 110, 220, 220, '#FFE8C7'), form('Triangle', 700, 330, 420, 390, '#174A50'), form('Triangle', 930, 410, 350, 310, '#0F363B')],
            { backdrop: dusk, places: [80, 170, 600, 210], size: 62 }
          ),
          k.steps('Our route', [
            ['Day 1 to 3', 'Hobart', 'Markets, harbour and a very steep hill.'],
            ['Day 4 to 5', 'Port Arthur', 'Old stones and a wild coast.'],
            ['Day 6 to 8', 'Freycinet', 'White sand and cold water.'],
            ['Day 9 to 10', 'Launceston', 'A gorge in the middle of town.']
          ]),
          k.slide('The best view', [...frame(72, 176, 740, 460, 'Your picture'), k.strong(848, 190, 360, 90, 'Six in the morning', { size: 28, colour: '#1D5C63' }), k.words(848, 290, 360, 320, 'We climbed for an hour in the dark. Then the sun came up over the bay, and nobody said a word.', { size: 23 })]),
          k.slide('Small moments', [...frame(72, 176, 360, 460, 'Your picture'), ...frame(460, 176, 360, 215, 'Your picture'), ...frame(460, 421, 360, 215, 'Your picture'), ...frame(848, 176, 360, 460, 'Your picture')]),
          k.figures(
            'The trip in numbers',
            [
              ['1,140', 'Kilometres by car'],
              ['86', 'Kilometres on foot'],
              ['9', 'Wallabies in the garden'],
              ['1', 'Lost hat']
            ],
            'And eleven scallop pies, which we would all eat again.'
          ),
          k.cards('If you want to go', [
            ['When', 'February and March. Long days, and the sea is almost warm.'],
            ['Bring', 'A rain jacket, a warm jumper and good shoes. Every day.'],
            ['Do not miss', 'The Saturday market. Arrive before nine and hungry.']
          ]),
          k.end('Where next?', ['Ideas are welcome. We have the hats.'], dusk, [form('Oval', 980, 120, 180, 180, '#FFE8C7')])
        ];
      }
    },
    // The next six carry the words of the starters in DeckCraft (MIT, see THIRD_PARTY_NOTICES.md), on slides drawn for Decks.
    {
      id: 'weekly-briefing',
      name: 'Weekly briefing',
      group: 'Simple',
      about: 'A weekly check-in: what changed, what is stuck, and who does the next thing.',
      inside: ['What was done and what is open', 'Done and next, side by side', 'A note for the speaker'],
      words: 'briefing meeting status update artcraft deckcraft',
      slides() {
        const k = kit({ ink: '#1B2B3A', quiet: '#5A6B7B', main: '#1F7A8C', deep: '#12455A', pale: '#E3F1F4', mark: 'side' });
        const sea = slope(60, '#0B2E3F', '#12455A', '#1F7A8C');
        return [
          k.cover('Weekly briefing', 'What changed, what is stuck, and what we do next', [form('Oval', 930, 90, 300, 300, '#2FA4B7'), form('Oval', 830, 330, 170, 170, '#8FD3DC')], {
            backdrop: sea,
            places: [80, 240, 720, 130]
          }),
          k.cards('This week', [
            ['Shipped since last time', 'One concrete change.'],
            ['Still open', 'The decision we need.'],
            ['Next', 'Who does it, and by when.']
          ]),
          k.end('Where we are', ['A short picture before the details'], sea),
          k.split('Done and next', ['Done', ['The change is in the hands of our customers', 'We wrote down what we learned']], ['Next', ['Pick the one risk to retire', 'Say who owns it']]),
          k.end('See you next week', ['Bring one number and one question'], sea, [form('Oval', 980, 420, 200, 200, '#2FA4B7')])
        ];
      }
    },
    {
      id: 'short-lesson',
      name: 'Short lesson',
      group: 'Teaching',
      about: 'A short class that ends with the learner explaining the idea.',
      inside: ['What you can do by the end', 'One idea in three steps', 'Something to try'],
      words: 'lesson class teacher learning artcraft deckcraft',
      slides() {
        const k = kit({ head: 'Playfair Display', ink: '#24352A', quiet: '#617065', main: '#5A9A4A', deep: '#2C5E3B', pale: '#EAF4E4', paper: '#FEFFFC', mark: 'line' });
        const field = slope(90, '#2C5E3B', '#5A9A4A', '#B9D98C');
        return [
          k.cover('How a lock works', 'A short lesson for people new to the idea', [form('Ring', 940, 150, 200, 220, '#F4E3A1'), box(900, 290, 280, 230, '#E9C95B', 24), form('Oval', 1010, 360, 60, 60, '#2C5E3B')], {
            backdrop: field,
            places: [80, 230, 740, 130]
          }),
          k.split('By the end', ['You can say', ['What a lock protects', 'And what it does not']], ['You can draw', ['A lock, in three steps']]),
          k.end('The idea', ['One picture in your head first, then the real thing'], field),
          k.cards('Three steps', [
            ['Name it', 'Name the thing that is being shared.'],
            ['Decide', 'Decide who may change it.'],
            ['Leave it clear', 'Leave it so the next person can tell.']
          ]),
          k.end('Try it', ['Explain a lock to someone who has never seen one'], field)
        ];
      }
    },
    {
      id: 'one-promise',
      name: 'One-promise pitch',
      group: 'Business',
      about: 'A ten-minute conversation about one promise, not a tour of features.',
      inside: ['The trouble people have', 'Today and after, side by side', 'One clear question at the end'],
      words: 'pitch startup sales idea artcraft deckcraft',
      slides() {
        const k = kit({ ink: '#33211B', quiet: '#7B655C', main: '#E2582B', deep: '#7C2413', pale: '#FDEBE2', mark: 'bar' });
        const ember = slope(45, '#3A0F0A', '#7C2413', '#E2582B');
        return [
          k.cover('A quieter inbox', 'Ten minutes. One promise.', [box(860, 200, 320, 220, '#FFD9B8', 18), form('Triangle', 860, 200, 320, 130, '#F29A5B')], { backdrop: ember, places: [80, 240, 720, 130] }),
          k.cards('The mess', [
            ['The one that mattered', 'People miss it. It arrived between newsletters.'],
            ['The morning', 'They spend it sorting, and still feel behind.']
          ], { numbers: false, height: 300 }),
          k.end('A smaller promise', ['Show the one message. Hide the rest until asked.'], ember),
          k.split('Today and after', ['Today', ['The important note is buried', 'Finding it takes a search']], ['After', ['It sits at the top until you deal with it', 'Everything else waits']]),
          k.end('What we ask for', ['Twenty people, two weeks, one question:', 'did the right note come up?'], ember)
        ];
      }
    },
    {
      id: 'field-notes',
      name: 'Field notes',
      group: 'Personal',
      about: 'What an outing set out to see, and what it actually found.',
      inside: ['The plan for the day', 'Expected and found, side by side', 'What to pack next time'],
      words: 'walk hike nature trip club artcraft deckcraft',
      slides() {
        const k = kit({ head: 'Playfair Display', ink: '#2B3440', quiet: '#6A7580', main: '#EF7B6C', deep: '#1E6F78', pale: '#FDEDE9', paper: '#FFFDFB', mark: 'dot' });
        const reef = slope(90, '#1E6F78', '#5FA8A5', '#F6B7A3');
        return [
          k.cover('Saturday on the ridge', 'What we went to see, and what we found', [form('Oval', 960, 110, 180, 180, '#FFE3C9'), form('Triangle', 740, 330, 380, 390, '#17565D'), form('Triangle', 930, 420, 350, 300, '#0F4046')], {
            backdrop: reef,
            places: [80, 200, 640, 210]
          }),
          k.steps('The plan', [
            ['Dawn', 'Leave', 'Cold, clear, little wind.'],
            ['Morning', 'Walk the west path', 'Slowly, with stops to look.'],
            ['Before dusk', 'Be back', 'While we can still see the path.']
          ]),
          k.end('What we saw', ['Notes taken on the spot'], reef),
          k.split('Expected and found', ['Expected', ['A clear view from the ridge', 'The creek on the map']], ['Found', ['Low cloud on the ridge', 'The creek, and a better pencil']]),
          k.cards('Pack list for next time', [
            ['Warmer gloves', 'The wind was colder than it looked.'],
            ['A second pencil', 'The first one is still up there.'],
            ['The right map', 'The one that shows the creek.']
          ])
        ];
      }
    },
    {
      id: 'report-aloud',
      name: 'Report to read aloud',
      group: 'Business',
      about: 'A report for a season or a quarter, meant to be read aloud in half an hour.',
      inside: ['The headlines first', 'What you will stop doing', 'The question you want back'],
      words: 'quarterly report results spring artcraft deckcraft',
      slides() {
        const k = kit({ head: 'Source Serif 4', ink: '#2A2A2A', quiet: '#6F6A60', main: '#A9803F', deep: '#3B3428', pale: '#F5EFE2', paper: '#FFFEFA', mark: 'line', corner: 4 });
        const paper = slope(45, '#3B3428', '#6B5C3F');
        return [
          k.cover('Spring report', 'Read aloud in thirty minutes', [form('Rectangle', 900, 130, 230, 320, '#F5EFE2'), form('Rectangle', 940, 180, 230, 320, '#FFFEFA'), form('Rectangle', 970, 230, 160, 8, '#A9803F'), form('Rectangle', 970, 260, 120, 8, '#D8C8A4')], {
            backdrop: paper,
            places: [80, 240, 720, 130]
          }),
          k.split('Headlines', ['What went well', ['The waiting list got shorter', 'By the amount we promised']], ['What slipped', ['Two things are late', 'Both have a new date']]),
          k.graph('The waiting list', 'column', [['Month', 'People waiting'], ['January', 84], ['February', 71], ['March', 52], ['April', 40]], ['Only the numbers that change a decision', 'Down by more than half since January'], 'People waiting'),
          k.cards('What we will stop', [
            ['The report', 'The one that nobody reads.'],
            ['The meeting', 'The one that repeats the report.']
          ], { numbers: false, height: 280 }),
          k.end('The question we want', ['Where should the next quarter refuse work?'], paper)
        ];
      }
    },
    {
      id: 'evening-talk',
      name: 'Evening talk',
      group: 'Teaching',
      about: 'A public talk that the audience can check on the way home.',
      inside: ['A dark look for a dark room', 'Three things to follow', 'One change that everyone can make'],
      words: 'lecture speech public night artcraft deckcraft',
      slides() {
        const k = kit({ ink: '#E9ECF8', quiet: '#A9B1CF', main: '#F2B84B', deep: '#F7D58B', pale: '#232B4D', paper: '#12172E', mark: 'none' });
        const night = slope(90, '#070A18', '#12172E', '#2A3365');
        const lamp = [form('Oval', 1000, 110, 130, 130, '#F2B84B'), form('Rectangle', 1061, 240, 8, 480, '#3A4477')];
        return [
          k.cover('Lights out', 'A talk about how cities sleep', lamp, { backdrop: night, places: [80, 240, 760, 130] }),
          k.cards('Road map', [
            ['The sky', 'Why it looks orange.'],
            ['The street', 'What a dark street is for.'],
            ['The block', 'One change that every block can make.']
          ], { numbers: false, height: 300 }),
          k.end('Look up', ['The part you can check on the way home'], night, lamp),
          k.cards('One change', [
            ['Shield the lamp', 'Light goes down, not into bedroom windows.'],
            ['Leave a path', 'One that you can still walk at night.']
          ], { numbers: false, height: 280 }),
          k.end('Walk home', ['Count the lamps you can see from your pillow'], night, lamp)
        ];
      }
    },
    {
      id: 'infographic',
      name: 'Infographic',
      group: 'Simple',
      about: 'Explain one subject with large numbers, a chart and simple steps instead of long text.',
      inside: ['Large numbers', 'A chart and what it means', 'Four steps in a row'],
      words: 'poster facts data figures visual',
      slides() {
        const k = kit({ ink: '#20263A', quiet: '#687089', main: '#2D8CFF', deep: '#24307A', pale: '#E9F1FF', mark: 'dot' });
        const sky = slope(45, '#24307A', '#2D8CFF', '#5AD1C8');
        return [
          k.cover('Water at home', 'Where it goes, in five pictures', [form('Oval', 900, 180, 300, 300, '#BDE6FF'), form('Triangle', 940, 60, 220, 210, '#BDE6FF')], { backdrop: sky, places: [80, 240, 720, 130] }),
          k.figures('One person, one day', [['150', 'Litres in all'], ['50', 'Litres in the shower'], ['9', 'Litres for each flush'], ['2', 'Litres to drink']], 'Example numbers. Put in your own before you show this.'),
          k.graph('Where it goes', 'doughnut', [['Place', 'Litres'], ['Shower', 50], ['Toilet', 35], ['Washing', 30], ['Kitchen', 20], ['Garden', 15]], ['The bathroom uses more than half', 'The garden is small, until summer'], 'Litres a day'),
          k.steps('Save a bucket a day', [
            ['1', 'Shorter', 'Two minutes less in the shower.'],
            ['2', 'Fuller', 'Wash only when the machine is full.'],
            ['3', 'Tighter', 'Repair the tap that drips.'],
            ['4', 'Later', 'Water the garden in the evening.']
          ]),
          k.end('Start tonight', ['Pick one step. Tell one person.'], sky)
        ];
      }
    },
    {
      id: 'year-calendar',
      name: 'Year calendar',
      group: 'Simple',
      about: 'The whole year on slides: the big dates of every quarter and one page to plan a month.',
      inside: ['Three months on each slide', 'A month with a box for every day', 'Room for your own dates'],
      words: 'planner months dates schedule events',
      slides() {
        const k = kit({ ink: '#2B2540', quiet: '#756E8C', main: '#8A4FFF', deep: '#3D2A78', pale: '#F1EAFF', mark: 'bar' });
        const plum = slope(45, '#3D2A78', '#8A4FFF', '#F08BC3');
        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        const quarter = (title, ...months) => k.cards(title, months, { numbers: false });
        return [
          k.cover('Our year', '[Year]', [box(880, 180, 300, 300, '#FFFFFF', 24), box(880, 180, 300, 80, '#F08BC3', 24), ...[0, 1, 2].flatMap(row => [0, 1, 2, 3].map(col => box(906 + col * 66, 290 + row * 60, 44, 40, '#E5D9FF', 8)))], {
            backdrop: plum,
            places: [80, 240, 720, 130]
          }),
          quarter('January to March', ['January', 'Plan the year\nTeam day'], ['February', 'Price list goes out'], ['March', 'Open day\nEnd of the quarter']),
          quarter('April to June', ['April', 'Holidays'], ['May', 'Trade fair'], ['June', 'Half-year review']),
          quarter('July to September', ['July', 'Stocktake'], ['August', 'New products'], ['September', 'Training week']),
          quarter('October to December', ['October', 'Budget for next year'], ['November', 'Customer evening'], ['December', 'Party\nClosed from the 24th']),
          k.slide('[Month]', [table(72, 160, 1136, 500, [days, ...[0, 1, 2, 3, 4].map(week => days.map((_, day) => String(week * 7 + day + 1 <= 31 ? week * 7 + day + 1 : '')))], '#3D2A78', 16)])
        ];
      }
    }
  ];

  /* ---------- the dark version ---------- */
  // Every template has a light and a dark version (Connor, 2026-12-23). In dark mode the dark one opens: the same slides
  // with their colours turned for a dark room. A light slide gets a dark background and light words, and its own colours
  // keep their hue so the template is still recognisable. A slide designed dark stays as it is. The version is chosen
  // once, when the presentation is made; after that the presentation keeps its colours in every mode.
  const toLinear = value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const toScreen = value => (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);
  const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  // A colour as lightness (0 black to 1 white), colourfulness and hue, in the OKLab colour space.
  function shadeOf(hex) {
    const [r, g, b] = [1, 3, 5].map(at => toLinear(parseInt(hex.slice(at, at + 2), 16) / 255));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), h: Math.atan2(B, A) };
  }
  function hexOf({ L, C, h }) {
    const rgb = chroma => {
      const [A, B] = [chroma * Math.cos(h), chroma * Math.sin(h)];
      const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
      const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
      const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
      return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
      ];
    };
    // Lose a little colour rather than change the lightness when the screen cannot show the colour.
    let [low, high] = [0, C];
    if (rgb(C).some(value => value < 0 || value > 1)) {
      for (let step = 0; step < 24; step += 1) {
        const middle = (low + high) / 2;
        if (rgb(middle).some(value => value < 0 || value > 1)) high = middle;
        else low = middle;
      }
    } else low = C;
    return `#${rgb(low)
      .map(value => Math.round(Math.min(1, Math.max(0, toScreen(Math.min(1, Math.max(0, value))))) * 255))
      .map(value => value.toString(16).padStart(2, '0').toUpperCase())
      .join('')}`;
  }
  const turn = (colour, change) => (isHex(colour) ? hexOf(change(shadeOf(colour))) : colour);
  // The background of a light slide, a light box on it, and the words.
  const darkPage = ({ L, C, h }) => ({ L: 0.2 + (1 - L) * 0.5, C: Math.min(C, 0.045), h });
  const darkBox = ({ L, C, h }) => ({ L: 0.29 + (1 - L) * 0.5, C: Math.min(C * 1.2, 0.06), h });
  const lightWords = shade => (shade.L >= 0.66 ? shade : { ...shade, L: 0.96 - 0.35 * shade.L });
  // Light boxes turn dark, very dark ones get a little lighter so they still stand out, and bright colours stay.
  const darkFill = shade => (shade.L >= 0.8 ? darkBox(shade) : shade.L < 0.45 ? { ...shade, L: 0.45 } : shade);
  const SLIDE_AREA = 1280 * 720;

  // How light a slide's background is, or null for a picture, which is left as it is.
  function backgroundShade(backdrop) {
    if (backdrop && !backdrop.colour && !backdrop.gradient) return null;
    const colours = backdrop?.gradient ? backdrop.gradient.stops.map(([, colour]) => colour) : [backdrop?.colour || '#FFFFFF'];
    const shades = colours.filter(isHex).map(colour => shadeOf(colour).L);
    return shades.length ? shades.reduce((sum, L) => sum + L, 0) / shades.length : null;
  }
  const turnBackdrop = backdrop =>
    backdrop?.gradient
      ? { ...backdrop, gradient: { ...backdrop.gradient, stops: backdrop.gradient.stops.map(([at, colour]) => [at, turn(colour, darkPage)]) } }
      : { ...backdrop, colour: turn(backdrop?.colour || '#FFFFFF', darkPage) };

  function darkSlide(slide) {
    const L = backgroundShade(slide.backdrop);
    if (L === null) return slide;
    const isLight = L >= 0.7;
    const objects = slide.objects.map(object => {
      const out = { ...object };
      // On a slide designed dark only a large light panel turns, so a chart on it can be read with light words.
      const isPanel = !isLight && isHex(object.fill) && shadeOf(object.fill).L >= 0.8 && object.width * object.height >= SLIDE_AREA / 10;
      if (isLight || isPanel) {
        if ('fill' in out) out.fill = turn(out.fill, darkFill);
        if ('stroke' in out) out.stroke = turn(out.stroke, darkFill);
      }
      if (isLight && 'colour' in out) out.colour = turn(out.colour, lightWords);
      // Tables get dark cells with light words; their header and bands keep the table's colour.
      if (out.type === 'table') out.tone = 'dark';
      return out;
    });
    if (!isLight) return { ...slide, objects };
    const textStyle = Object.fromEntries(
      Object.entries(slide.textStyle || {}).map(([part, look]) => [part, look?.colour ? { ...look, colour: turn(look.colour, lightWords) } : look])
    );
    return { ...slide, backdrop: turnBackdrop(slide.backdrop), textStyle, objects };
  }
  // The dark version of a finished presentation. "midnight" gives new slides and charts light words on dark.
  const darkVersion = deck => ({ ...deck, theme: 'midnight', slides: deck.slides.map(darkSlide) });

  // The finished presentation, in the form that Decks keeps: the light version, or the dark one with { dark: true }.
  function build(id, { dark = false } = {}) {
    const item = LIST.find(other => other.id === id);
    if (!item) throw new Error('This template was not found.');
    const deck = {
      title: item.name,
      theme: 'paper',
      slides: item.slides(),
      current: 0
    };
    return dark ? darkVersion(deck) : deck;
  }
  const items = LIST.map(item => {
    const { id, name, group, about, inside, words } = item;
    const pictures = item.slides().length;
    return {
      id,
      name,
      group,
      about,
      inside: [`${pictures} slides`, ...inside],
      words,
      pictures
    };
  });
  return Object.freeze({ items: Object.freeze(items), build, shadeOf });
});
