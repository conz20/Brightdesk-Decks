# Brightdesk Decks

> **Portfolio contract:** This repository follows the [Brightdesk Portfolio Charter](https://github.com/conz20/Brightdesk-suite/blob/main/docs/architecture/BRIGHTDESK_PORTFOLIO_CHARTER.md) alongside its repository-specific requirements.


<p align="center"><img src="src/branding/mark.svg" alt="Brightdesk brand mark" width="82" height="82"><br><strong>brightdesk</strong></p>
<p align="center"><img src="src/branding/icons/decks.svg" alt="Brightdesk Decks application icon" width="112" height="112"></p>
<p align="center"><sub>This original Brightdesk product icon is used by the standalone desktop application and its Windows, macOS and Linux installers. The application can be opened directly or launched from Brightdesk Office Suite.</sub></p>

<p align="center"><strong>Build, design and present slide decks.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Decks/main/src/branding/previews/slides.svg"><img src="src/branding/previews/slides.svg" alt="Brightdesk Decks window with sample content" width="100%"></a></p>

<p align="center"><sub>Select the picture to open it full size.</sub></p>

> **Drawn from the real product.** This is a vector drawing of the Brightdesk Decks window as it was on 21 December 2026, running from source on Linux with made-up sample content. It is not a verified screenshot of an installed copy.

Brightdesk Decks is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Decks.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode opens separate local Presenter View and audience windows with synchronised slide navigation.

## Slide animation groundwork

A renderer-independent scalar curve helper is available in [Brightdesk Common-Libs](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/MOTION_CURVES_API.md). It provides step, linear and cubic-Bezier interpolation for numeric properties. This is shared mathematical infrastructure for scalar interpolation, exact cubic-Bezier subdivision and normalized curve-handle data conversion only. A small, local DeckCraft-derived PowerPoint-style easing helper is also loaded for future animation work; it provides bounded acceleration, deceleration and bounce interpolation, but is not yet connected to slide playback. Decks does **not** yet implement slide-object keyframes, an animation timeline, animation controls, animated playback or animated export. See [the motion curves integration note](docs/MOTION_CURVES_INTEGRATION.md) and [the DeckCraft source integration record](docs/DECKCRAFT_SOURCE_INTEGRATION.md).

## Editable slide shapes

Insert rectangles, ellipses, triangles, stars and straight connector lines from the Insert ribbon. Select shapes with a pointer or keyboard, drag to move, use eight on-canvas handles to resize, and use the round handle to rotate. Select multiple objects to group them; grouped objects move together and can be ungrouped without deleting them. Connector lines can be moved or edited at either endpoint. Exact position, size, rotation, connector endpoints, fill and outline are also available in the Shape formatting panel. Shapes stay with their slides, appear in thumbnails and both presentation windows, and export to PowerPoint as editable preset shapes where available; connector lines export as native PowerPoint lines, and custom polygon/star variants are embedded as SVG. Brightdesk group membership is retained in `.bdesk` projects; PowerPoint export keeps grouped members individually editable rather than creating a native PowerPoint group. PPTX import now reconstructs common editable preset shapes and straight connectors. Pictures, freeforms and grouped shape trees are reported as import warnings and are not yet reconstructed. Text-bearing shapes are not reconstructed as objects; their text remains in the slide text content. See [the shape integration note](docs/SHAPE_GEOMETRY_INTEGRATION.md).

## CSS gradient parsing groundwork

Common-Libs provides a local-only parser and serializer for CSS linear, radial and conic gradients. This is AST/data support only; Decks still owns gradient fill controls, rendering, colour policies and slide persistence. See [the gradient integration note](docs/CSS_GRADIENT_INTEGRATION.md).

## Shared pixel aspect-ratio helper

Brightdesk Common-Libs provides a pixel-dimension ratio formatter for media metadata. It only formats the ratio and does not resize or crop media. See [the aspect-ratio API](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/ASPECT_RATIO_API.md).

## Local audio waveform groundwork

Brightdesk Common-Libs now has a local-only waveform geometry helper for already-decoded audio peak data. This is a reusable rendering primitive only; Decks does not yet claim audio file import, audio playback, an audio timeline or presentation audio export. See [the local waveform integration note](docs/AUDIO_WAVEFORM_INTEGRATION.md).

## Shared motion foundation

This product bundles the canonical Brightdesk motion stylesheet locally at `src/motion.css`, loaded after `src/design-system.css`. Existing product controls use the shared fast timing and standard easing tokens (120 ms); the shared scale also defines 180 ms and 260 ms transitions. Reusable surface, interactive-control, overlay, progress and loading-indicator primitives are available for product-owned components.

The stylesheet is packaged with the desktop product and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting disables the shared transitions and spinner animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Languages

The Decks window, with its ribbon, menus, panes, bottom bar and File area, can be shown in 60 languages. The nine kinds of English differ only in spelling. Arabic, Hebrew, Persian and Urdu are shown right to left.

| No. | Language | No. | Language | No. | Language |
| ---: | --- | ---: | --- | ---: | --- |
| 1 | English (Australia) | 21 | French (France): Français (France) | 41 | Persian: فارسی |
| 2 | English (United States) | 22 | German (Germany): Deutsch (Deutschland) | 42 | Polish: Polski |
| 3 | English (United Kingdom) | 23 | Greek: Ελληνικά | 43 | Portuguese (Brazil): Português (Brasil) |
| 4 | English (Canada) | 24 | Gujarati: ગુજરાતી | 44 | Punjabi: ਪੰਜਾਬੀ |
| 5 | English (New Zealand) | 25 | Hausa | 45 | Romanian: Română |
| 6 | English (Ireland) | 26 | Hebrew: עברית | 46 | Russian: Русский |
| 7 | English (South Africa) | 27 | Hindi: हिन्दी | 47 | Sinhala: සිංහල |
| 8 | English (India) | 28 | Hungarian: Magyar | 48 | Slovak: Slovenčina |
| 9 | English (Singapore) | 29 | Igbo: Asụsụ Igbo | 49 | Spanish (Spain): Español (España) |
| 10 | Amharic: አማርኛ | 30 | Indonesian: Bahasa Indonesia | 50 | Swahili: Kiswahili |
| 11 | Arabic: العربية | 31 | Italian: Italiano | 51 | Swedish: Svenska |
| 12 | Bengali: বাংলা | 32 | Japanese: 日本語 | 52 | Tamil: தமிழ் |
| 13 | Burmese: မြန်မာ | 33 | Kannada: ಕನ್ನಡ | 53 | Telugu: తెలుగు |
| 14 | Chinese (Simplified): 简体中文 | 34 | Khmer: ខ្មែរ | 54 | Thai: ไทย |
| 15 | Chinese (Traditional): 繁體中文 | 35 | Korean: 한국어 | 55 | Turkish: Türkçe |
| 16 | Czech: Čeština | 36 | Malay: Bahasa Melayu | 56 | Ukrainian: Українська |
| 17 | Danish: Dansk | 37 | Malayalam: മലയാളം | 57 | Urdu: اردو |
| 18 | Dutch: Nederlands | 38 | Marathi: मराठी | 58 | Vietnamese: Tiếng Việt |
| 19 | Filipino | 39 | Nepali: नेपाली | 59 | Yoruba: Yorùbá |
| 20 | Finnish: Suomi | 40 | Norwegian: Norsk bokmål | 60 | Zulu: isiZulu |

- **Follows this computer the first time it opens.** Decks reads the computer's own language and region (never the internet, an address or any online service) and sets four things: the menu language, the spelling language, the dictation language and a typing font for that language's writing system. Each can be changed under Help, Languages, and a choice the person makes is kept: detection never changes it again. **Use this computer's language** on the same page follows the computer once more. Somebody who already used Decks before keeps their settings.
- When the computer's language has no menus yet, the menus are in English and the language page says so. Spelling, dictation and the font are still set where this copy has them. Dictate has offline speech files for 19 languages (English, Bahasa Indonesia, Bahasa Melayu, Deutsch, Español, Français, Italiano, Nederlands, Polski, Português, Svenska, Tiếng Việt, Türkçe, Русский, Українська, ไทย, 中文, 日本語, 한국어). For any other language, dictation types English and the language page says dictation in that language is not available offline yet.
- The typing font is chosen only from fonts already on this computer, such as Noto Sans Thai, Noto Sans Arabic or Noto Sans JP. A free font that needs a download is only suggested by name; it is downloaded from the Brightdesk-Fonts catalogue only if the person chooses it.
- `src/language-catalogue.json` lists 108 languages: the ones offered by [Microsoft 365 Apps](https://learn.microsoft.com/en-us/microsoft-365-apps/deploy/overview-deploying-languages-microsoft-365-apps) (all 95) and by [Google](https://support.google.com/accounts/answer/32047?hl=en) ([Docs](https://support.google.com/docs/answer/187189?hl=en)), plus Amharic, Burmese, Khmer and seven more kinds of English, which Brightdesk added, with the writing systems a font needs for each. Menus are shown in 65 of them so far (56 translated, such as Portuguese (Portugal) using the Brazilian wording, and 9 kinds of English); the other 43 show English menus until their translations are added. The catalogue marks each translated menu as machine-made and not yet checked by a native speaker. `src/language-detection.js` makes the choices and is tested in `tests/language-detection.test.js` and, in the real window, `tests/language-detection.e2e.test.js`.
- Slides, notes, comments and file names stay as you typed them. A word on a slide such as "Layout" also stays the same when a menu or pane lists it.
- Command search finds a command by its name in the chosen language and by its English name. Keyboard shortcuts are the same in every language.
- When a file cannot be opened, a plain reason is shown in the chosen language, such as that the file is damaged or incomplete.
- Each button's tip shows its keyboard shortcut once. Tips that already named their keys used to show them twice (`tests/shortcut-tips-once.test.js`).
- **Not yet read by native speakers.** The translations were written by an AI assistant. Corrections are welcome.
- Messages are translated too: the notes at the bottom of the window, update messages and the questions and notes Decks shows in a small window, such as "Export failed". A name inside a message, such as a presentation, a colour or an error from the computer, stays as it was written.
- Hover tips are translated too, including the longer button tips, the drawing, recording and picture tools and the version line under Help. A keyboard shortcut in a tip stays as it is, such as (Ctrl+Alt+M).
- The start page is translated too: every template's name, group, description and list of what is inside. The words inside presentations made from a template stay as they are.
- **Menus in every language:** the Share menu's save items are translated too.
- **Template search in every language:** a template is found by the words shown in the chosen language, and by its English name.
- **Clearer wording:** the label Colour now names a colour to choose in the eight languages where it meant “in colour”, and the start page calls New by its own name in Greek, Tamil and Urdu. The message about a new icon calls the Shape Format tab by its own name in French, Hindi and Traditional Chinese.
- The Print page with its slide layouts, the other File pages, the names of all ready-made shapes and the Fonts window are translated too. A shape is found by its name in the chosen language and by its English name. Names of fonts and of their styles stay as they are.
- The font list, the size lists and the Fonts window now open in every language. Before, they appeared only in English.
- The windows of the Insert, Design, Animations and Slide Show tabs are translated too, with their messages: pictures, links, comments, sections, recording, the slide master, custom shows, saving as a video, comparing presentations and the accessibility checker.
- **Still in English:** the names of the single icons, the captions that viewers see for what you say, and rare error messages about damaged files.
- In Arabic the window runs from right to left.

The words are in `src/window-words/`, one file for each language, and `src/window-words.js` shows them. The tests fail when a word, or a blank such as `{count}`, is missing.

Brightdesk Decks is connected to [Brightdesk-Localization](https://github.com/conz20/Brightdesk-Localization), which holds the wording of every Brightdesk product. New words added here reach it each day by themselves. Corrections from translators come back with `npm run words:update`, which changes only `src/window-words/`; run `npm test` afterwards and open a pull request. This is a developer step: the installed product already contains its words and needs no internet for them.

## Fonts and text sizes

The Font and Font size boxes are drop-down lists you can scroll through or type in. Click in the title or text and choose its font and size from the Home ribbon, or choose a font with nothing selected to use it for the whole slide. With the cursor in the title, text or a text box you are typing in and no words chosen, a font, a text size or bold works as in PowerPoint: with the cursor inside a word, that word changes; with the cursor between words, the look waits there for the words you type next, and goes if you move the cursor first. A text box chosen but not being typed in still changes as a whole. Presentation mode and PowerPoint files use them. Opening a PowerPoint file keeps the fonts of its titles, text and text boxes, whether they were chosen there or come from its theme, slide master or layout. A text box keeps words with different fonts, sizes, bold, italics and colours when a PowerPoint file is opened, edited and saved. Choose some words while typing in a text box, and the font, size, bold, italics, underline and colour tools change only those words. Ctrl+B, Ctrl+I and Ctrl+U (Cmd on a Mac) switch bold, italics and underline for the chosen words. Find and replace keeps those looks, and new words take the look of the words they replace. The slide title and text work the same way: their words keep different looks from a PowerPoint file, while typing and when saved, bullets included, and choosing some of their words changes only those words. Find and replace and the outline keep their looks too. A slide made only of free text boxes, as LibreOffice and some other programs save them, keeps each box in its place and font.

- The list holds about 2,070 free fonts: Google Fonts, Microsoft's open fonts, and fonts from SIL Global, Noto and other publishers. Fonts already on the computer appear too, including Aptos and other Microsoft fonts. Brightdesk never copies or supplies Microsoft's proprietary fonts. When a file asks for Calibri, Cambria, Arial, Times New Roman, Courier New, Georgia or Aptos and the computer does not have it, a built-in free font is drawn instead and the file keeps the name.
- Type the name of a language, in English or as its speakers write it, to see the fonts that suit it. More than 120 languages are listed.
- 160 font families are built in and work offline straight away, with at least one for every language in the list. They include free fonts with the same letter widths as Calibri, Cambria, Arial, Times New Roman, Courier New and Georgia.
- A cloud with a down arrow marks a font that is online. Choose its name to use it straight away while connected; it takes a moment to load each time. Click the cloud to download it: the cloud goes, and the font then also works offline in every Brightdesk product.
- **More fonts…** opens a larger view to preview, compare and install fonts.
- Windows that ask for a name or an answer have their normal size and spacing again. The font window no longer changes them.

The shared code in `src/vendor/brightdesk-fonts` and `src/vendor/brightdesk-type-preview` is copied from those repositories. `src/vendor/fonts-vendored.json` records the exact versions. Change it there, not here.

## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions. The font tests run on Windows, macOS and Linux for every change to the source or tests (`.github/workflows/font-checks.yml`), and each pull request shows their results. When a document names a Windows or Office font the computer does not have, such as Verdana, Segoe UI, Consolas or Meiryo, a built-in free look-alike is drawn in its place and the document keeps the name. Segoe UI is drawn with Microsoft's own open-licence Selawik, which is built in. Inconsolata, Chakra Petch, Ubuntu Sans, Ubuntu Sans Mono and the Tibetan fonts Jomolhari and Uchen from Google Fonts can now be downloaded as well. Seven more Google Fonts families can be downloaded too: Cal Sans Text UI, Google Sans Gurage, Google Sans Khmer Loopless, Google Sans Lao Loopless, Google Sans Thai Loopless, Metropolitan Line and Sistype. When no font matches what you type in the font box, it says so straight under the box. The full font browser says so too. Typing a size that is not in the size list now says so too.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

- The Linux installer build installs the ALSA sound headers (`libasound2-dev`) first, because the dictation part is compiled against them.

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.

**Terms and first launch:** You agree to the Brightdesk Terms and Conditions once. On Windows and macOS the installer shows them, so the product opens straight away afterwards. On Linux `installer/install-linux.sh` shows them, so the product opens straight away afterwards too. A Linux package installed without that script shows them the first time the product opens. The installer check in `scripts/verify-installer.js` follows the same rule. Accept continues; declining or closing the window exits the product.

**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed. When official update delivery is configured, Brightdesk never downloads or installs updates in the background: customers choose **Download update** and then **Install update** themselves.

## The Decks window

- Work in the Decks window: File, Home, Insert, Design, Slide Show, Review, View and Help tabs, a Shape Format tab while a shape is chosen, the slide pane, a large slide with notes below it, the slide sorter, and a bottom bar with the slide number and zoom.
- Chosen words stay easy to read in dark mode: they show white on a deep orange highlight instead of a pale one.
- Opening a PowerPoint file keeps its sections, and a slide with grouped shapes keeps its title, in the installed program too. `tests/deckcraft-keeps-content.test.js` checks this.
- Choose words with the mouse and a small formatting bar appears by the mouse, as in PowerPoint: larger and smaller text, bold, italic, underline and text colour, with bullets and numbering in the title and text. It uses the same commands as the Home ribbon and goes away when you type or click elsewhere.
- Right-click chosen words and the same formatting bar shows just above the menu, as PowerPoint does.
- Click in the title or the text of a slide, then choose its size, bold, italic, underline, colour, bullets, numbering and alignment on the Home tab. The choice covers the whole title or the whole text box. The slide show, PDF and PowerPoint file look the same as the slide on screen.
- **Pictures** from a file, the clipboard or dragged in. Large photos are made smaller, a corner keeps the shape, and you can describe a picture for people who cannot see it. Pictures are saved inside the presentation.
- **Text boxes** you type in on the slide, with size, bold, italic, underline, colours, bullets, numbering and alignment. Double-click to type again.
- **Tables** you type in on the slide. Tab goes to the next cell, and makes a new row at the end. Add and delete rows and columns, and choose the colour, text size and header row.
- **Charts**: column, stacked column, bar, line, area, pie, doughnut and scatter, with their own small table of numbers. Cells copied from a spreadsheet can be pasted in.
- **Videos** (MP4 and WebM, up to 24 MB) that play when their slide is shown.
- **Find and replace** in titles, text, notes, text boxes, tables and charts, and two more slide layouts: Title only and Blank.
- **More than 150 shapes** with words inside, in a gallery with a search box: arrows, flowchart shapes, stars, banners, callouts and more. Change one shape into another and keep its words and colours.
- **Lines that stay joined**: straight, elbow and curved lines with arrows at either end. Drag an end onto the side of something and the line follows when you move it.
- **Crop pictures** by dragging, to fixed proportions, or into any shape. Nothing is thrown away, so you can bring the rest back.
- **Links** on anything you can choose: click it in the slide show to go to another slide, end the show, or show a web or email address with a button to copy it. PowerPoint files keep the links. Decks itself does not go online.
- **Comments** on slides, with answers and Resolve. The audience never sees them.
- **Sections** for long presentations: name them, close them, move them, or delete them with their slides.
- **Transitions**: Morph, Fade, Push, Wipe, Split, Cover, Uncover and Zoom, with their own time and a preview. Morph moves the things a slide shares with the slide before. Duplicate a slide and move things on the copy.
- **Animations**: things come in on a click with Appear, Fade, Fly in, Wipe or Zoom, stand out with Pulse, Spin, Grow, Teeter or see-through, move along a line, arc or circle, and go out again, in the order you choose. One thing can do all four. Drag the end of a path to change it. The Animation pane lists every effect and plays it, and a small number on the slide shows the order. People who ask their computer for less movement see no movement.
- **Sounds**: put an MP3, M4A, WAV or OGG file on a slide, or record one. It starts with its slide or when you click it, and can play again and again, go on over the next slides, or stay out of sight.
- **Rehearse and record**: rehearse writes down how long each slide and effect takes, and record adds your voice. The show then goes on by itself, and a click still moves it on. Presenter View shows the time on this slide and in all.
- **Save as a video**: an MP4 in HD, Full HD or 4K with your transitions, animations, videos, voice and sounds. It is made on this computer.
- **Diagrams**: process, chevron steps, timeline, block list, headings with details, cycle, organisation chart, pyramid, funnel, overlapping circles and four fields. Write one line for each box, and Decks draws the rest.
- **Merge shapes**: choose two or more shapes and make one of them with Union, Combine, Fragment, Intersect or Subtract.
- **Draw** on the slide by hand with a pen, thin pen, marker or highlighter, in any colour and thickness. The eraser rubs a whole line out. A line that closes becomes a shape you can fill.
- **Gradients, see-through fills, shadow and glow** for shapes, from ready-made choices. The slide show, PDF, video and PowerPoint file show them too.
- **Smart guides**: things you drag snap to the edges, middles and gaps of the others. Hold Alt to move freely, or turn them off in the View tab.
- **Selection pane**: see everything on the slide in order, name it, hide it, lock it, or move it forward and back. A locked thing cannot be moved or deleted by accident. Arrange also has Bring to front and Send to back.
- **Action buttons**: next, back, first, last, home, end and more, already joined to what they do.
- **Format Painter** copies the colours, outline, effects and letters of one thing to another, and **Animation Painter** copies its animations. Double-click to use them many times.
- **Layout ideas**: up to seven other ways to show what is on a slide, such as a round picture, a coloured side, boxes, steps or a timeline. They are worked out on this computer.
- **Your own slide layouts**: move the title and text of a slide, choose a background, add shapes or a logo, and save it as a layout for new slides.
- **A background for one slide**: a colour, or colours that go over into each other. PowerPoint files keep it, and the places of the title and text.
- **A file with a password**: lock a PowerPoint or Brightdesk file the way Office does (AES-256). Locked PowerPoint files from other programs open too, after the password.
- **Reuse slides** from another presentation: choose them by their pictures, and they take the design of yours.
- **Compare** with another presentation: every changed, new, missing or moved slide side by side. Tick what you want to take over.
- **Trim** a sound or video: choose where it starts and ends. The show, videos you make and PowerPoint files play only that part.
- **Record the screen** or one window, with your voice if you like, as a video on the slide. The recording stays on this computer.
- **Your camera on a slide**, live in the show, round or square. Decks asks first, saves nothing, and turns the camera off on slides without it. PowerPoint files leave it out.
- **Photo album**: choose many pictures and get slides with one, two, four or six on each, with their names below.
- **Remove the background** of a picture, on this computer. Rub over a part to keep it or take it away. It works best when the background has other colours than the rest.
- **Accessibility checker**: finds slides without a title, pictures without a description, words that are small or hard to see, and tables without a header row. It shows where they are and puts most of them right.
- **WordArt**: large words in twelve ready-made looks, with colours, edges, shadow and glow, straight or bent as an arch, circle, wave or slope. PowerPoint files keep them as real WordArt.
- **Equations**: write maths the way you say it, such as x = (-b ± sqrt(b^2 - 4ac))/(2a), and see it at once. Alt+= opens it. In PowerPoint it is a real equation that can be changed there.
- **More than 5,000 icons**, with a search box and filled ones too. They work offline, and each is an ordinary drawing that can be coloured, resized and merged. They come from Tabler Icons, under the MIT licence.
- **Any colour**: every list of colours has More colours, and an eyedropper that picks a colour from anywhere on the screen.
- **Slide Zoom**: put small pictures of other slides on a slide. A click in the show goes into the slide, and afterwards the show comes back. It can also make a slide with a list of contents. In PowerPoint the pictures are links to the slides.
- **Laser pointer, pens and eraser during the show**, on the big screen and in Presenter View. Both show the same. Use the bar that appears when the mouse moves, or Ctrl+L, Ctrl+P, Ctrl+I, Ctrl+E and Ctrl+A. When the show ends you can keep what you drew as drawings on the slides.
- **Live subtitles**: what you say is written over the show, in English. It is heard and written on this computer, without the internet, and not stored.
- **Set up slide show**: let the show start again by itself until Esc is pressed, show it in a window, or show it without movement. PowerPoint files keep these choices.
- **Reading view** plays the slides in an ordinary window for one person. **Outline view** lists the words of every slide, and what you type there is on the slide at once.
- **Custom shows**: play only some slides, in the order you choose, without changing the presentation. PowerPoint files keep them.
- **Save as an animated GIF** with your transitions and animations, in three sizes.
- **Old PowerPoint files** (.ppt and .pps, from PowerPoint 97 to 2003) open with their words, looks, shapes, lines, drawings, pictures and notes. Words in a title, text or text box that have a different font, size, bold, italics or underline from the words around them keep that look too. Decks tells you what it could not bring across, such as old animations. Save them as a new .pptx file.
- **Slide master**: one background, title colour, text colour, font, footer, date, slide number and logo for every slide.
- **Templates with real pictures**: 22 ready-made presentations (among them a pitch, a quarterly review, a project start, a marketing plan, a company profile, a course, a science project, a team update, a portfolio and a celebration), each with its own look, on the Home and New pages. Search or choose a group, look at every slide in a large picture, then press Create. The pictures are taken from Brightdesk Decks itself, so they show what opens. They come with the product and work offline. Some carry words or figures from ArtCraft's open-source DeckCraft, under the MIT licence; `THIRD_PARTY_NOTICES.md` has the credit.
- **Opens on Home, like Word**: the window starts on the Home page, with a blank file, the template pictures and recent work. Back or Esc goes straight to your work, and File > Options > Start up turns this off. The Save button on the Save as page looks the same before and after Print was opened. `tests/start-on-home.test.js` and `tests/save-button-look.test.js` cover it.
- **The empty file on top, with a real picture**: like Word, the empty file sits on its own "Start new" row above the templates on Home and New, as a large card with a picture of what opens, taken from the product itself in light and dark. `npm run templates:pictures blank` takes it again.
- **Light pictures, templates that follow your mode**: the template pictures you click on are always the light version, in light and dark mode alike. Once opened, a template follows your mode, so in dark mode it shows dark.
- **Your own templates**: import a template downloaded from Microsoft, Google, Canva or any other site (.pptx, .potx, .pptm or .potm). It is checked first: the file must really be what its name says, nothing inside may try to escape the file or swell to a huge size, and files holding programs are refused. Macros, ActiveX controls and objects from other programs are removed, and links that would fetch something are dropped. The computer's own virus scanner checks it too where one can be used (Microsoft Defender on Windows, ClamAV on Linux; macOS has none a program can call). A file that fails is moved to a quarantine folder and never opened. Imported templates appear under **Your templates** on the New page with a preview, open as new work and can be removed. They are kept in this product's user-data folder (`Templates/Imported`), apart from the built-in templates, so updates and reinstalling leave them in place, and they work offline. **Find templates online** opens template websites in your web browser; Brightdesk downloads nothing itself. Every installer build checks that an imported template is still there after installing again, after uninstalling and after installing fresh, on Windows, macOS and Linux. The reasons for refusing or changing a template are shown in every language Brightdesk speaks.
- **Options** (Ctrl+comma, or Command+comma on a Mac) is a tab of File that is the same on Windows, macOS and Linux, in light and in dark. It opens with every page as a picture, in groups, and the same pages are in a list on the left, in the order of Word. **Back**, **Forward** and **Show all** are at the top with a search over all the settings. A change is seen at once: **OK** keeps it and **Cancel** puts everything back. **General options** can leave out the tips of buttons, and **Accessibility** can leave keyboard shortcuts out of them, stop animations and play a quiet sound when a button is pressed.
- **Ribbon and toolbar**: under File, Options, **Customise the ribbon** has two lists, as in Word. **Choose commands from** has every button, with the same picture as on the ribbon, and **Your ribbon** has the tabs. A tick shows or hides a tab (Home always stays), the arrows change the order, and **New tab**, **New group**, **Add**, **Remove** and **Rename** make up to 10 tabs of your own. A button on your own tab presses the real one, even when its usual tab is hidden (`tests/own-ribbon.test.js`, `tests/own-ribbon.e2e.test.js`). **Quick Access Toolbar** has two lists, as in Word: **Add** puts a button in the title bar, **Remove** takes it away and the arrows change the order, with room for 20. **Show below the ribbon** moves the toolbar there. **Import/Export** keeps it in a file, and **Reset** brings Save, Undo and Redo back. The three dots next to the toolbar go straight there. The choices are kept on this computer (`tests/two-lists.test.js`, `tests/ribbon-page.test.js`).
- **Macros**: The macro buttons are on the **Developer** tab. It is hidden until **Developer** is ticked under File, Options, Customise the ribbon or Macros, and then stays on the ribbon until the tick is taken away. Choose **Record macro**, do the steps once, then choose **Stop recording**. **Pause recording** leaves out what you do until you choose **Resume recording**. **Macros** (Alt+F8) runs, changes and deletes them: every step can be moved or removed, and a macro can have a shortcut from Alt+Shift+1 to Alt+Shift+9. It records the title, text and notes of a slide, text boxes and shapes with words, which slide and which things are chosen, ribbon buttons and menus. Undo takes a whole macro back at once. Dragging things with the mouse, words typed in a table on a slide, and which words are chosen inside a text box are not recorded. A macro is a list of steps, never a program, so it can do nothing that somebody could not do by hand. Macros are kept on this computer and work in every file, and never use the internet. They are not saved in files, and macros inside Office files (VBA) are never run. A step that opens a window waits until the window is closed: what is filled in there is not recorded.
- **Every template in light and dark.** Each template has a light and a dark version. In dark mode, Create makes the dark one: light slides get a dark background and light words, the template's own colours keep their hue, and slides designed dark stay as they are. In light mode you get the light one, and a blank presentation follows your mode too. Once made, a presentation keeps the colours it was saved with in either mode, so the file, presenting, printing and PDFs never change with the mode. Tables in a dark presentation have dark cells with light words, and their header and bands keep the table's colour. A new table you insert into a dark presentation starts dark, and PowerPoint files keep the same colours. Tables in light presentations, and in presentations made before this, look as they always have.
- **Dark slides while editing (optional).** In dark mode, View > Dark slides while editing shows slides with a light background dark on screen while you edit, with pictures and videos in their own colours. It is off until you turn it on, and the choice is remembered on this device. Slides that are already dark and presentations with the Midnight theme are left as they are, and the saved file, the slide show, printing, PDFs, pictures and PowerPoint files keep the slides' own colours.
- Save every slide as a PNG picture from File, then Export.
- PowerPoint files keep all of these as real PowerPoint pictures, shapes, joined lines, text boxes, tables, charts, diagrams, videos, sounds, links, comments, sections, transitions, timings, animations and slide master, and Decks reads them back. A diagram is a group of ordinary shapes in PowerPoint. Recordings are turned into WAV sounds, because PowerPoint does not play the smaller kind Decks keeps. The title and text of a slide made in PowerPoint keep their size, colour and alignment.
- See rulers in centimetres along the top and left of the slide. Turn them on or off in the View tab.
- Right-click the bottom bar to choose what it shows. Tick or untick slide number, word count, Caps Lock, Num Lock, Notes, view shortcuts and zoom. The choice is remembered on this device.
- Words sit in the same place and at the same size on the screen, in a PDF and in the PowerPoint file. A PDF has one slide on each page.
- Drag slides to change their order. The chosen theme is now kept with the presentation.
- Turn AutoSave on or off at the top left. When it is off, changes wait for Save, the title bar shows "Not saved", and closing asks whether to save.
- Undo and Redo take back any change, one step at a time.
- Dictate in 19 languages into any text box, and choose the language in the dictation bar. Speech becomes text on this computer, with no internet, and no sound is kept. Accuracy differs between languages. If unclear sound makes the speech files repeat themselves, the repeat is typed once.
- Open a PPTX, PPT, PPS or BDESK file from the computer: double-click it, or right-click it and choose Open with. The presentation you had is put aside first, and Recent brings it back. A program you already use for these files stays the one that opens them.
- Use File for New, Open, Info, Save, Save as, Print, Share, Export and Options. New and Open put the document you had aside, and Recent brings it back. The newest 50 are kept on this computer.
- Print from File or with Ctrl+P. Choose the printer, copies, pages, one or both sides, collating, direction, paper size, margins, pages per sheet and colour, with a preview of the real paper. Choose Save as PDF instead of a printer to keep a file.
- **Help with printing**, next to the Print button, explains the Print page and what to do when a printer is paused, offline or not taking jobs. It works offline and in every language of the window. A PDF that is saved from the Print page replaces an older one only when it is complete.
- The Print page starts with the default printer of the computer and says when a printer is paused or offline. It leaves out colour or two-sided printing when the printer has said it cannot do them, takes margins of your own in centimetres, and opens the printer settings of the computer to add a printer. What comes out of the printer is the same paper as the preview.
- The preview can also fit its width. A printer that refuses jobs is named, nothing is said to be sent to it, and a job for a paused or offline printer is said to wait. The state under the printer's name follows the printer after each job, and a printer that is gone says "Not found".
- **Keyboard shortcuts** for slides, text, shapes and views, with the whole list under F1. **In a slide show**: type a slide number and Enter, Home and End, a black or white screen, and hide the pointer.
- **Letters for every ribbon button** on Windows and Linux: press Alt to see a letter over each tab, then press the letters shown to use a button without the mouse. Esc goes back a step and Alt puts them away.
- **More keyboard shortcuts**: Alt and a letter opens a tab, Tab goes round the things on a slide, zoom in and out and email the slides, F12 for Save as or export, Ctrl+W to close, and Alt+` to start dictation.
- Print full page slides, notes pages with the slide above its notes, an outline, or handouts with 1, 2, 3, 4, 6 or 9 slides. The 3 slide handout has lines to write on. Full page slides stay 6.4 mm from the edges of the paper, because most home printers cannot print right up to them. Take the tick off Scale to fit paper, in the list of print layouts, to fill the whole width of the paper.
- Create handouts from File, then Export. They are saved as a Word document with notes or blank lines, next to or below each slide, or as an outline.
- Email your work as text, or save a PDF to attach. Decks opens your own email program; you choose who it goes to and press Send.
- Choose Light, Dark or Use system setting. The same design is used on Windows, macOS and Linux. The font boxes change with the rest of the window.

The print preview uses PDF.js 6.5.438 from Mozilla (Apache License 2.0), kept in `src/frame/pdfjs/` with its licence. The Print page is the shared one of [Brightdesk-Printing](https://github.com/conz20/Brightdesk-Printing/blob/main/docs/print-page.md), copied into `src/vendor/brightdesk-printing/` and never edited here. On 22 December 2026 real jobs were printed through a Linux print queue and the finished pages were compared with the preview. It has not been tried on Windows or macOS or on a physical printer yet.

`src/frame/` holds the window shared by the Brightdesk products, and `src/decks-window.js` holds the parts that belong to Decks. Dictation uses `sherpa-onnx` 2.0.4 and the Moonshine Tiny English model, a Thai Zipformer model for Thai, and the multilingual Whisper base model for 17 other languages, which `scripts/prepare-speech-model.js` fetches and checks when Decks is packaged; Decks itself never downloads them. On the three real Thai recordings supplied with the Thai model, it got 14% of characters wrong and Whisper base got 78% wrong. That is a small test, and those recordings may favour the Thai model. Dictation has been checked on Linux only, with a recording played through a pretend microphone. Real microphones, Windows, macOS and Australian accents are still to be tested. Recording and saving videos have been checked the same way, on Linux only. The sound of a video is AAC where the computer can make it, and Opus on Linux, which a few older players cannot play.

If Decks' own speech files cannot start, Brightdesk Voice takes over for English. It runs the Moonshine model in its own native host, which the installer carries in `native-host/dictation`, and hears the microphone itself, on this computer. `src/frame/speech-backup.js` decides when Voice may help: only for English, and not when the microphone is missing or not allowed. Copies without that folder, such as Intel Macs, keep Decks' own dictation only. Voice dictation was checked in Brightdesk Voice's own CI on Linux, Windows x64 and Apple Silicon macOS with synthetic speech; it has not been tried inside an installed Decks yet.

## Keyboard shortcuts

Press F1 (Fn+F1 on a Mac) to see this list while you work.

| What it does | Mac | Windows | Linux |
| --- | --- | --- | --- |
| **Slides** |  |  |  |
| New slide | Cmd+M | Ctrl+M | Ctrl+M |
| Copy this slide | Cmd+Shift+D | Ctrl+Shift+D | Ctrl+Shift+D |
| Next slide | Fn+Down | Page Down | Page Down |
| Previous slide | Fn+Up | Page Up | Page Up |
| Move this slide up | Cmd+Up | Ctrl+Up | Ctrl+Up |
| Move this slide down | Cmd+Down | Ctrl+Down | Ctrl+Down |
| Move this slide to the start | Cmd+Shift+Up | Ctrl+Shift+Up | Ctrl+Shift+Up |
| Move this slide to the end | Cmd+Shift+Down | Ctrl+Shift+Down | Ctrl+Shift+Down |
| **Text** |  |  |  |
| Bold | Cmd+B | Ctrl+B | Ctrl+B |
| Italic | Cmd+I | Ctrl+I | Ctrl+I |
| Underline | Cmd+U | Ctrl+U | Ctrl+U |
| Larger text | Cmd+Shift+. or Cmd+\] | Ctrl+Shift+. or Ctrl+\] | Ctrl+Shift+. or Ctrl+\] |
| Smaller text | Cmd+Shift+, or Cmd+\[ | Ctrl+Shift+, or Ctrl+\[ | Ctrl+Shift+, or Ctrl+\[ |
| Align left | Cmd+L | Ctrl+L | Ctrl+L |
| Centre | Cmd+E | Ctrl+E | Ctrl+E |
| Align right | Cmd+R | Ctrl+R | Ctrl+R |
| **Shapes and pictures** |  |  |  |
| Group | Cmd+G | Ctrl+G | Ctrl+G |
| Ungroup | Cmd+Shift+G | Ctrl+Shift+G | Ctrl+Shift+G |
| Bring forward | Cmd+Shift+\] | Ctrl+Shift+\] | Ctrl+Shift+\] |
| Send backward | Cmd+Shift+\[ | Ctrl+Shift+\[ | Ctrl+Shift+\[ |
| Choose everything on the slide | Cmd+A | Ctrl+A | Ctrl+A |
| Choose the next thing on the slide | Tab | Tab | Tab |
| Choose the thing before | Shift+Tab | Shift+Tab | Shift+Tab |
| Move what is chosen | Up or Down or Left or Right | Up or Down or Left or Right | Up or Down or Left or Right |
| Delete what is chosen | Fn+Delete | Delete | Delete |
| Selection pane | Option+Fn+F10 | Alt+F10 | Alt+F10 |
| Format Painter | Cmd+Shift+C | Ctrl+Shift+C | Ctrl+Shift+C |
| Animation Painter | Option+Shift+C | Alt+Shift+C | Alt+Shift+C |
| Equation | Option+= | Alt+= | Alt+= |
| Link what is chosen | Cmd+K | Ctrl+K | Ctrl+K |
| **Present** |  |  |  |
| From beginning | Fn+F5 | F5 | F5 |
| From this slide | Shift+Fn+F5 | Shift+F5 | Shift+F5 |
| With your notes in front of you | Option+Fn+F5 | Alt+F5 | Alt+F5 |
| Reading view | Option+Shift+Fn+F5 | Alt+Shift+F5 | Alt+Shift+F5 |
| Rehearse timings | Cmd+Shift+Fn+F5 | Ctrl+Shift+F5 | Ctrl+Shift+F5 |
| **While presenting** |  |  |  |
| Next slide | Right or Space or N or Return | Right or Space or N or Enter | Right or Space or N or Enter |
| Previous slide | Left or Delete or P | Left or Backspace or P | Left or Backspace or P |
| First slide | Fn+Left | Home | Home |
| Last slide | Fn+Right | End | End |
| Black screen | B or . | B or . | B or . |
| White screen | W or , | W or , | W or , |
| Type a slide number, then Enter to go there | Return | Enter | Enter |
| Hide or show the pointer | Cmd+H | Ctrl+H | Ctrl+H |
| Laser pointer | Cmd+L | Ctrl+L | Ctrl+L |
| Pen | Cmd+P | Ctrl+P | Ctrl+P |
| Highlighter | Cmd+I | Ctrl+I | Ctrl+I |
| Eraser | Cmd+E | Ctrl+E | Ctrl+E |
| Arrow again | Cmd+A | Ctrl+A | Ctrl+A |
| Rub out everything on the slide | E | E | E |
| End the show | Esc | Esc | Esc |
| **View and find** |  |  |  |
| Find | Cmd+F | Ctrl+F | Ctrl+F |
| Find and replace | Cmd+H | Ctrl+H | Ctrl+H |
| Spelling | Fn+F7 | F7 | F7 |
| Check accessibility | Option+Fn+F7 | Alt+F7 | Alt+F7 |
| New comment | Cmd+Option+M | Ctrl+Alt+M | Ctrl+Alt+M |
| Ruler | Shift+Fn+F9 | Shift+F9 | Shift+F9 |
| Smart guides | Option+Fn+F9 | Alt+F9 | Alt+F9 |
| Outline of every slide | Cmd+Shift+Tab | Ctrl+Shift+Tab | Ctrl+Shift+Tab |
| Fit the slide to the window | Cmd+Option+O | Ctrl+Alt+O | Ctrl+Alt+O |
| Zoom in | Cmd++ or Cmd+= | Ctrl++ or Ctrl+= | Ctrl++ or Ctrl+= |
| Zoom out | Cmd+- | Ctrl+- | Ctrl+- |
| Macros | Option+Fn+F8 | Alt+F8 | Alt+F8 |
| Email as text | Cmd+Shift+E | Ctrl+Shift+E | Ctrl+Shift+E |
| **Everywhere** |  |  |  |
| Save | Cmd+S | Ctrl+S | Ctrl+S |
| Open a file | Cmd+O | Ctrl+O | Ctrl+O |
| Print | Cmd+P | Ctrl+P | Ctrl+P |
| Options | Cmd+, | Ctrl+, | Ctrl+, |
| Undo | Cmd+Z | Ctrl+Z | Ctrl+Z |
| Redo | Cmd+Y | Ctrl+Y | Ctrl+Y |
| Cut | Cmd+X | Ctrl+X | Ctrl+X |
| Copy | Cmd+C | Ctrl+C | Ctrl+C |
| Paste | Cmd+V | Ctrl+V | Ctrl+V |
| Search for a command | Option+Q | Alt+Q | Alt+Q |
| Show or hide the ribbon | Cmd+Fn+F1 | Ctrl+F1 | Ctrl+F1 |
| Move to the next part of the window | Fn+F6 | F6 | F6 |
| Move to the previous part of the window | Shift+Fn+F6 | Shift+F6 | Shift+F6 |
| Save as, or export | Fn+F12 | F12 | F12 |
| Close the window | Cmd+W | Ctrl+W | Ctrl+W |
| Start or stop dictation | Option+\` | Alt+\` | Alt+\` |
| Show this list | Fn+F1 | F1 | F1 |
| Open a tab | No shortcut | Alt and the letter of the tab | Alt and the letter of the tab |

Some Linux desktops also keep a few Alt and Ctrl+Alt keys for themselves. You can change those in the settings of the desktop.

## Current first-use workflows

- Create a presentation and edit slide titles and body text. Choose a font family for each slide from the Home ribbon; the choice is saved with that slide and used in presentation mode and PPTX export. Aptos is a local-system reference only and is never bundled by Brightdesk.
- The ribbon always fits the window: when it is narrow, small buttons keep only their icons (their names stay as tips), then whole groups fold into one button that opens them. It does this as soon as the ribbon is drawn, so the page under it stays still and a click lands where it was aimed.
- The ribbon can be collapsed to its tabs and shown again, with the button at the end of the tab row, Ctrl+F1, or by double-clicking a tab. While collapsed, clicking a tab opens its commands over the page until one is used. The choice is remembered.
- Add, duplicate and delete slides. Select slides from the left-hand thumbnail navigator and move them earlier or later with accessible controls; slide identities remain stable as the deck is rearranged. Choose Title Slide, Title and Content or Section Header from the Home ribbon; the selected layout is saved with the slide and used by the editor, Presenter View, audience display and PowerPoint export. Add per-slide speaker notes below the canvas; notes stay with their slide and are preserved in Brightdesk projects and supported PowerPoint files.
- Choose from the included basic slide themes.
- Start Presenter View from the Slide Show ribbon. Presenter View shows the current and next slide plus private speaker notes; the separate audience window shows only the current slide. Use the arrow keys or navigation buttons to move through the deck and Esc to end the show.
- Import and export supported PowerPoint files; unsupported advanced objects and formatting may not be preserved.

**Known boundaries:** Speaker notes are plain text at this stage; rich note formatting and presenter annotations are not yet included.  Decks remains an early slide-editor foundation: grouped shapes from PowerPoint files, cropped pictures, other PowerPoint animations and full PowerPoint round-trip fidelity are not promised.
## Desktop installers

| Platform | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) and archive (.zip) |
| Linux | x64 AppImage and Debian package (.deb) |

Installers are built and verified by this repository's release workflow. Publishing a GitHub Release is a separate manual choice and is disabled by default.

The complete ten-product desktop suite remains available from [Brightdesk-suite](https://github.com/conz20/Brightdesk-suite).

### Brightdesk Decks on a Mac

The Mac installers are offered to customers once Apple has approved them and one has opened with no warning on a real Mac. Nobody is asked to change a security setting. macOS asks once for the microphone the first time you dictate. The last screen of the Mac installer appears in the language your Mac uses; any language Brightdesk Decks does not offer shows English.

A check for updates sends nothing about you, your work or your computer: `tests/update-privacy.test.js` checks this.

## Run from source

Use Node.js **26.15.1**.

The desktop shell uses Electron **45.8.3**. Run `npm ci` to install the exact dependency versions recorded in the lockfile. Word import previews use Mammoth **1.13.1**. Word export uses the docx library **9.18.0**.

    npm ci
    npm start

To build and verify an installer on its native operating system:

    npm run dist:product:mac
    npm run verify:product:mac

Use win on Windows or linux on Linux instead of mac.

## Project structure

- src/ — Brightdesk desktop renderer and product modules.
- `src/branding/icons/decks.svg` — original Brightdesk Decks application icon.
- `src/branding/previews/slides.svg` — vector drawing of the real window.
- scripts/ — build and release verification tools.
- tests/ — automated product and shared-engine tests.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings all ten approved Brightdesk products together in one desktop installer.

## Project identity

Brightdesk is independent and is not affiliated with Microsoft. It uses original product names, code, interface design and artwork.

## CI and installer build cadence

Pull requests and pushes to `main` run the product validation job. Markdown-only changes are excluded from this test workflow because they do not change executable product code; the README freshness check remains responsible for documentation changes.

A scheduled maintenance validation runs every **Tuesday at 04:29 UTC**. The scheduled run performs product validation on Brightdesk's private macOS ARM64 runner, including release preflight and dependency audit; it does not create desktop installers.

The Windows, macOS and Linux installer matrix remains available through a manual workflow dispatch with `build_installers: true`. Publishing remains a separate opt-in action with `publish_release: true`. This keeps routine checks lighter without removing any operating-system build target or reducing cross-platform release coverage.

The macOS installer is universal: it runs on Apple-chip and Intel Macs. After the installer matrix, a GitHub-hosted Intel Mac (`macos-15-intel`) takes the same macOS installer, checks that its DeckCraft Rust engine opens and saves a presentation there, and installs it, uses it without internet, installs it again and uninstalls it. Each installer also gets a SHA-256 checksum: it is written and checked on the machine that built it, checked again on the Intel Mac, and checked once more before an approved release, which then attaches only the installers and one `SHA256SUMS.txt` file.

## Documentation freshness

The root README is maintained alongside the product, not as an end-of-project task. Every pull request that changes application code, tests, UI, design assets, screenshots, icons, configuration, dependencies, packaging, or build/release workflows must also update this README in the same pull request. Keep feature status, screenshots and visual references, application icons, setup/build instructions, platform compatibility, and repository links aligned with the latest verified implementation. Describe planned or untested functionality as planned, never as completed. The **README freshness** GitHub Actions check requires a root `README.md` update whenever a pull request or direct push to `main` changes a non-Markdown file; a passing check confirms inclusion, while reviewers remain responsible for checking factual accuracy and current visuals. Dependabot pull requests that only change dependency and workflow files (`package.json`, `package-lock.json`, `Cargo.toml`, `Cargo.lock` and `.github/workflows`) are let through, because Dependabot cannot edit this README; anything else added to them still needs a README update.


## Customer network policy

Once installed, this product uses the internet for two things: to check for, download and install official Brightdesk updates, and to load or download a free font marked with a cloud and arrow when you choose it or open your own work that uses it. Fonts come from the publisher's public files, no account is needed, and nothing you write is sent. The product does not provide separate in-product installer downloads, customer accounts, passwords, profiles, subscriptions, cloud storage or online services. Normal product work remains local and available offline. Initial installer distribution takes place outside the running product. Spelling checks run locally. Already-installed, integrity-verified dictionaries remain available offline. Entries that are not included in this build are catalogue information only and cannot be downloaded in-product. Future dictionary pack discovery, download and updates must use verified official Brightdesk resources; automatic hybrid fallback and the complete pack catalogue are still pending for this product.

## Shared local JSON storage

The renderer uses the Brightdesk Common-Libs JSON storage helper from a checked-in local copy at `src/vendor/brightdesk-common-libs/json-storage.js`. The helper is loaded before `app.js`, is included in the normal packaged source tree, and makes no network request. Its exact upstream commit and Git blob SHA are recorded in `src/vendor/brightdesk-common-libs/UPSTREAM.json`.

The migration keeps the existing `brightdesk-docs-v3`, legacy `brightdesk-docs-v2` and `brightdesk-app-setup-v1` storage keys. Existing local data is not moved or deleted. The consumer contract tests verify the vendor pin, provenance, script order, compatibility with legacy documents and preservation of malformed stored data for recovery.

## Private CI runner

Pull-request product tests and README checks run on Brightdesk's private macOS ARM64 runner. Routine pull-request verification does not use GitHub-hosted paid runners. Installer matrix builds and release publishing are separate manual workflow actions and are not run by pull-request checks.

## Application identity

The Electron main process validates the configured product ID against the shared ten-product catalogue exported by `src/standalone-downloads.js`. The startup import is covered by `tests/main-product-catalog.test.js`, which guards the approved product list so unsupported IDs cannot enter the product launch path.

## Test discovery

`npm test` uses Node.js 26's built-in automatic test discovery (`node --test`). It runs discovered test files under `tests/`, including newly added regression tests, without maintaining a manually curated file list. Platform-specific installer acceptance must still be run on the relevant native operating system; a macOS test run does not verify Windows or Linux installer behaviour.


## Local image preview fallbacks

App Centre preview cards now use a shared Brightdesk placeholder when a local preview image cannot be loaded. The browser component, stylesheet and eight original SVG placeholder files are bundled locally under `src/vendor/brightdesk-design-system/`; they do not use a CDN, remote image service or runtime network request. The `UPSTREAM.json` file records the exact Design System source commit and file hashes. The fallback is for unavailable preview media and is not a verified product screenshot.


## Current development runtime

The Brightdesk Decks development and release-check runtime is **Node.js 26.15.1 LTS**, aligned across the package, lockfile, runtime setup and GitHub Actions. Customers do not need Node.js installed to use the desktop application.


## DeckCraft reference audit

## DeckCraft native presentation adapter

The Rust/Node-API adapter under [`native/deckcraft-adapter/`](native/deckcraft-adapter/) is integrated into Decks' local PPTX open/save flow. It uses DeckCraft 0.20.0 at pinned commit `720c81d951b5e74f4c3d547334a27fc89d952405` and six hash-verified, MIT-licensed Craft support crates copied from `storytold/craft-libs` commit `82ae5969349f2f70175011e01983eea32e4ae905`. Native CI tests, builds and loads the `.node` bridge on Linux, Windows and universal macOS. Brightdesk maps imported text and speaker notes into editable slides while retaining its shape importer. Only complete, warning-free imports are eligible for DeckCraft re-export; partial imports and edited decks use Brightdesk's compatibility exporter with warnings surfaced. The bridge processes files locally and makes no runtime network requests. Standalone installers are still built only through the explicit product-release workflow.

A separate source reference snapshot of DeckCraft's presentation model, geometry, colour, animation and PPTX crates is preserved in [`vendor/deckcraft-source/`](vendor/deckcraft-source/) with its MIT licence and source-integrity test. The snapshot is kept for review and reuse; the native build resolves its DeckCraft model/PPTX crates from the pinned upstream commit and uses the locally vendored Craft support crates. No DeckCraft UI, updater, CLI, MCP server, PDF crate, logos or artwork are included.

The [DeckCraft reference audit and implementation plan](docs/DECKCRAFT_PARITY_AUDIT.md) compares the public product guides with the current Brightdesk Decks baseline and defines a Brightdesk-native implementation order. It separates draft branch proposals from features actually present on `main`.

The DeckCraft native presentation adapter is wired into local PowerPoint `.pptx` import and export. Imported slide titles, body text and speaker notes feed the Brightdesk editor; the complete native presentation model is retained in the local project. When the slide content is unchanged, Decks can re-export that native model for a higher-fidelity round trip. When slides are edited or newly created, Decks uses its existing Brightdesk exporter. The native module is built as part of the Decks installer workflow (including a universal macOS binary); development runs without the module continue to use the existing local JavaScript importer/exporter. No DeckCraft application branding or PDF functionality is included.

## Installer release approval

Installer builds are disabled by default. A build can be started only by the repository owner through an explicit GitHub Actions request from `main`. Publishing a customer release requires the separate release approval option and successful Windows, macOS and Linux build and verification jobs. Pull requests, ordinary pushes and scheduled checks cannot start builds or publish releases through this workflow.

The test and build jobs use read-only checkout credentials. The release job receives `contents: write` only after the owner-approved release conditions are satisfied.



## Imported Microsoft source code

This repository preserves selected original source files from Microsoft's MIT-licensed Fluent UI Web Components library under `src/vendor/microsoft/fluentui-web-components/`. They are being held for engineering review and are not yet loaded by the Brightdesk runtime. Before use, the complete FAST and Fluent UI dependency set must be bundled locally, Brightdesk styling and accessibility reviewed, and product tests passed. See [the Microsoft source import map](docs/MICROSOFT_SOURCE_IMPORT_MAP.md).

For Decks, selected C# package classes from Microsoft's MIT-licensed Open XML SDK are also preserved under `src/vendor/microsoft/open-xml-sdk/` with the upstream `LICENSE` and `NOTICE`. These are not compiled or integrated into the Electron runtime; the full upstream SDK and its .NET dependencies are larger than the selected source files.

Brightdesk is an independent product; these source imports do not imply Microsoft affiliation.


## Offline font families

Brightdesk Decks keeps eight of its offline font families in its own files: Inter, Roboto, Open Sans, IBM Plex Sans, Playfair Display, Carter One, Archivo and Geist Mono. Original font files and full OFL 1.1 notices are stored under `src/assets/fonts/` and `src/licenses/fonts/`. Shared `src/fonts.css` exposes local family variables and utility classes. Aptos is a local-system reference only; Brightdesk does not redistribute or bundle Aptos font files.

## Brightdesk Suite launch registration

The standalone installer uses the native identifiers expected by Brightdesk Suite: macOS bundle ID: `org.brightdesk.slides`, Windows Start Menu shortcut `Programs/Brightdesk/Brightdesk Decks.lnk`, and Linux desktop entry `org.brightdesk.slides.desktop`. Native installation and open/close verification is still required on each operating system; configuration alone does not prove an installed application is registered correctly.

## Installer build script

`scripts/build-app.js` starts electron-builder's own CLI with the running Node.js binary rather than `npx` through a shell, so installer builds on Windows also work from folders whose paths contain spaces or shell characters. `tests/build-app-invocation.test.js` covers this.

The installer builder uses `tar` 8.2.3, which fixes the high-severity `tar` notices of December 2026, including those published late in the month. `tar` is a build tool only and is not part of the installed app.

Saving and exporting never write into the old file. `src/safe-save.js` writes a complete new file beside it, flushes it to the disk and only then gives it the old file's name, so a save that stops half-way leaves the last saved file whole.

## Offline acceptance

`tests/offline-acceptance.e2e.test.js` opens the real Decks three times with the network turned off, using a new, empty profile each time. `tests/offline/network-recorder.js` blocks every connection that the main process or any window tries to make, and writes each attempt down. Brightdesk Notes, Pages and Sheets use the same recorder. The Decks-specific steps are in `tests/offline/product-steps.js`: typing on the current slide, and Find. The test checks that:

- the first-start agreement, slide text and installing a bundled language pack all work without a connection;
- typing still saves while an update check fails, and the check can be tried again without restarting;
- after closing and reopening, all the slide text is still there and Find locates it;
- no request carries the presentation, and nothing tries to reach anywhere except the official update locations. In the current run, Decks made no network attempts at all.

It needs a display, so `npm test` skips it. Run it with `BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline` on Windows or macOS; on Linux, put `xvfb-run -a` in front. Set `BRIGHTDESK_OFFLINE_REPORT` to a folder to keep the evidence files. `.github/workflows/offline-acceptance.yml` runs the test on Windows, macOS and Linux for every change to Decks, and keeps the evidence for 30 days.

This test runs Decks from source.

### Offline acceptance on the installed program

`scripts/verify-installed-acceptance.js` runs the cases of the Brightdesk offline-first test matrix on the program the installer puts in place. `scripts/verify-installer.js` calls it for every installed form (Windows installer, macOS disk image and package, Linux deb package and AppImage), and the installer workflow keeps a report of every case for 30 days (the `Brightdesk-Decks-offline-evidence-<platform>` files of each run). The internet is replaced by a stand-in that refuses requests, or later lets a secure connection begin and hangs up, and keeps the first bytes of each request. It checks:

- OF-003: a presentation is named, two slides get words, one changes its layout, speaker notes and the Midnight theme are added, and a PNG picture made on the computer is inserted through Insert > Pictures > From this computer and drawn on the slide; Find goes to the slide with the notes; the slide show opens from the beginning, shows the first slide and ends with Esc; File > New puts the presentation aside and File > Home opens it again with everything in it;
- OF-002: after the program is stopped without warning and opened again, the presentation, its picture and the list of recent presentations are all there;
- dictation: the bundled speech model starts, processes one second of generated sound and stops without any network request. Generated sound gives no words, so speech recognition itself is not verified (the test computers have no microphone);
- OF-004: a PowerPoint file made with Decks' own PowerPoint writer is kept as one of the customer's templates with Decks' own import code; in the installed program File > New lists it, Create turns it into slides with their words and notes, and Find finds them. The check keeps every message the status line shows after Find is pressed and reads Find's result from those, because AutoSave writes its save state to the same line and can replace "Found on slide N" straight away. File > Export saves the presentation as a PowerPoint file and as a PDF through the system's Save window, and File > Open > This computer opens that PowerPoint file again through the system's Open window, with its slides, words and notes. The check answers those windows with files it chose, inside the program's main process (reached with `--inspect`), because an unattended test cannot click them; nothing in Decks is changed for it. File > New > Import a template imports a PowerPoint file made by the check through the system's Open window, and Decks' own checks keep it under Your templates with its words ("OF-004 template import through the Open window"). File > Export > Pictures of the slides saves one PNG picture per slide into a folder the check chooses through the system's folder window, and the check reads them back ("OF-004 pictures of the slides"). File > Export > Video makes a 720p MP4 at one second a slide and saves it through the system's Save window, and the check reads the start of the file to see that it is an MP4 ("OF-004 video"). Where the computer cannot make H.264 video, that case is **not run**;
- OF-005: a template import stopped before its final step and a template rename stopped half way leave the last complete template listed and opening, and a new rename then works. Presentations themselves live in Chromium's local storage, whose own journal cannot be stopped at a chosen byte from outside; the sudden stop after saving is covered by OF-002;
- OF-007 and OF-008: an optional font download and the update check fail cleanly offline while typing on the slide still saves; after reconnecting, nothing is repeated by itself and asking for new fonts works again without a restart. Decks offers no online language-resource download, so that part is **not run**;
- OF-010: unique marker words in slides, notes, file names and folders appear in no request, and only the update and Brightdesk-Fonts addresses are asked for;
- OF-011: bundled fonts and language packs work offline and a language that is not provided gives only its own message. A wrong word typed in a text box gets a correction from the right-click menu;
- OF-012: a presentation in the earlier storage format and slide model becomes the current one offline and is saved in the current format. A migration stopped half way is **not run**: the move happens in memory and is written only by the next save.

`tests/installed-acceptance.test.js` proves the stand-in internet catches customer words in an address, a header or the start of a secure connection, that the made-up picture is a real PNG file, and that the template leftovers this check makes leave the complete template as it was. The update check is not yet configured in these builds, so a real update feed failing has not been tested, and the offline-first status stays **In progress**.

The check ends the program at once, like a power cut, and waits until it has really ended. Windows can report an error when a part of the program has just closed by itself; that alone no longer fails the check. `tests/installed-check-clean-up.test.js` proves this, and that a program still running after 15 seconds does fail it.

## Local dependency folder

The `.gitignore` file keeps the locally installed `node_modules/` folder out of the repository, so dependency installs never show up as untracked changes.

### Windows uninstaller patch

`scripts/patch-electron-builder-nsis.js` now expects electron-builder 26.18.1, the version that this repository installs. It previously expected 26.18.0 and stopped the Docker installer build. `tests/nsis-uninstaller-patch.test.js` fails if the two versions differ again.

### Page start-up check

The window stopped loading part-way because several page scripts declared the same names in one shared scope, and part of the Forms markup was missing. Each shared script now keeps its names to itself. `tests/page-startup.test.js` loads every page script from `src/index.html` together, the way the window does, and fails if one script stops another, if a script looks up an element the page lacks, or if the Forms markup is left unclosed. Focus mode no longer stops with an error.

Every label that the window asks for now has English text. Some ribbon labels showed their internal code before, and the start-up test fails if that happens again.

### Spelling dictionaries and the network

On Windows and Linux, Electron's built-in spell checker used to download dictionaries from a Google server when the program opened. `src/spellcheck-network.js` stops that. English word lists (Australia, Canada, United Kingdom and United States) come with Brightdesk Decks in `src/spelling/` instead, and `src/bundled-spelling.js` puts them where the checker looks. Spelling follows the English of the computer. Windows uses its own list where it has one. macOS uses its own spell checker.

Wrong words are underlined in red while somebody types. A right click in a text box offers up to five corrections, with Cut, Copy and Paste (`src/spelling-menu.js`). There is no "add to dictionary" yet. There are also lists for French, German, Spanish, Italian, Russian, Turkish, Dutch, Swedish, Greek, Persian, Hebrew, Romanian, Danish, Czech, Indonesian, Korean, Norwegian, Polish, Brazilian Portuguese, Slovak, Ukrainian and Vietnamese. Windows checks other languages where it has them. Linux does not. `tests/spelling.e2e.test.js` checks this in the real program, with the offline checks.

The word lists are the files Electron publishes with version 45.8.3 (`src/spelling/files.json` has their SHA-256). The English ones are made from SCOWL. Their licences are beside them.

The lists for French, Italian, Russian, Dutch, Swedish, Persian and Romanian are also the files Electron publishes. Those for German, Spanish, Turkish, Greek, Hebrew and Danish are made from the makers' own files with Chromium's converter, and so are those for Czech, Indonesian, Korean, Norwegian, Polish, Brazilian Portuguese, Slovak, Ukrainian and Vietnamese, from the packages of Ubuntu 24.04. `src/spelling/more-languages.json` has their SHA-256 and licences, `README-more-languages.txt` has the notes of their makers, and the source files are in Brightdesk-Localization. `src/more-spelling.js` puts a list where the checker looks when its language is chosen.

Arabic, Filipino, Finnish, Hungarian, Malay and Urdu are checked by `src/own-spelling.js` on Windows and Linux, because the built-in checker has no good list for them. It runs Hunspell, the engine LibreOffice and Firefox use, in a thread of its own on this computer. `src/own-spelling/` has the engine, the lists and their licences, and each file's SHA-256 is checked before use. With these, 37 of the 60 languages have spelling.

### Saved work after a sudden stop

`src/storage-durability.js` writes saved work to disk every second. Before this, work shown as saved could be lost if the program was forced to stop within a few seconds. Changes from the last second or so can still be lost.

### A window that stops

If the Decks window stops working, `src/frame/window-recovery.js` says so and offers **Restart** and **Close**. Before this, the window stayed blank without a word. Restart opens the window again with the saved work. Changes that had not been saved, with AutoSave off, may be lost, and the message says so. After three stops within two minutes, it also says what else to try. The message is in the language chosen for the menus, and in English if those words cannot be read. Nothing is sent anywhere.

`tests/window-recovery.e2e.test.js` stops the real window by force and looks for the saved work afterwards. It runs with the offline acceptance tests.

When a save fails, closing the window says so and keeps it open until the work is saved or the person chooses otherwise. The question is in the language chosen for the menus.

Saved work that cannot be read is never written over. Brightdesk Decks keeps the damaged copy on this computer, starts without it, says so in the chosen language and offers to save the copy as a file. The next damaged copy takes its place.

### Language files after an update

The program used to refuse to start when the language file on the computer differed from its own, which every update with new wording would have caused. `src/language-pack-store.js` now replaces that file with the copy inside the program. A changed file is never used.

### Mac install window and Linux software centres

The `.dmg` opens a window in the colours of the Brightdesk Decks icon. `scripts/make-mac-window.js` draws only the background, from `installer/mac-window/layout.js`; the icon in the window is the product's own. The window still needs to be looked at on a real Mac.

`installer/linux/org.brightdesk.slides.metainfo.xml` is what Linux software centres show about Brightdesk Decks. The `.deb` puts it in place. Screenshots and the release date are added when the first version is published.

### Installer icon

The Windows, macOS and Linux installers use the icon files in `installer/icons/`, made from `src/branding/icons/decks.svg`. Sizes up to 48 pixels use a simpler drawing, so the icon stays clear on a taskbar. The finished installers still need to be looked at on a real Windows, macOS and Linux computer. The small Brightdesk logo, `src/branding/mark.svg`, matches the new Brightdesk Office Suite icon: the same four panels on a deep ink tile. The 16 and 32 pixel Mac icons are stored in macOS's classic colour and mask form, because macOS can misread PNG pictures at those sizes. `tests/installer-icon.test.js` checks this, and the daily Mac job asks macOS itself to open every size.

### Files opened from the computer

`src/open-from-computer.js` lists the kinds of file Brightdesk Decks offers to open, and keeps the file that was asked for until the window is ready. Windows and Linux name the file when the program starts; macOS sends it to the program. While Brightdesk Decks is open, a second file goes to the open window. The window is told only that a file is waiting, so it cannot ask for a file by name.

The installers offer Brightdesk Decks under Open with and never take a kind of file away from another program: `installer/file-types.nsh` does this on Windows, and `electron-builder.app.config.js` on macOS and Linux. This was tried with the installed program on Linux, from the `.deb` and the AppImage. `scripts/verify-open-file.js` tries it again in the installer checks on Windows, macOS and Linux.

### Recent work

The Files page of the Brightdesk Suite lists what was worked on last. For that, `src/recent-work.js` keeps the title and the time of up to 20 changed pieces of work in the folder `Brightdesk Recent Work`, beside this program's own data folder. The work itself is not copied and nothing leaves the computer. Deleted work is taken off the list.

Opening the program while it is already open now shows the open window. Two copies at once could not both save their work.

## Local Rust engine

PowerPoint files are opened and saved on this computer by the DeckCraft Rust engine, with the JavaScript importer and exporter as the fallback. Every installer build starts the packaged program and checks that Rust opens and saves a presentation inside it, on Windows, macOS and Linux. Rust works only on this computer and has no network access. If the Rust engine fails while opening or saving a presentation, the JavaScript importer or exporter handles that same presentation instead. The customer sees no technical warning; the reason is written only to the local program log. When the engine cannot take in every part of a presentation, Decks shows one plain notice that some parts may change when it is saved; the technical details are written only to the local program log.

### Words in every language

The messages about saving, the keyboard shortcuts and dictation are shown in every menu language. They were written by an AI assistant and have not been checked by native speakers. `tests/shared-phrases.test.js` checks that no language lacks one.

### Tabs in a narrow window

Tab names are longer in many languages. In a narrow window the tabs sit closer together and a name may use two lines, so every tab stays in view. `tests/tabs-stay-in-view.test.js` checks this.

### Readable text

The hint in an empty box and a button that is switched on have colours chosen for this: all can be read in light and dark mode (a contrast of at least 4.5 to 1). `tests/readable-text.test.js` checks this.

### Mac microphone and camera permission

A signed Mac build blocks the microphone and camera unless the installer declares them. `installer/entitlements.mac.plist` now does, so dictation and local voice conversion can ask for permission once the installers are signed. This has not been tested in a signed build, because signing credentials are not set up yet.

## Local voice conversion

Brightdesk Decks opens the shared Brightdesk Voice conversion manager from its own Electron shell. The manager imports compatible local VFRM model packages, records the user's licence and source-voice permission confirmations on this device, selects input/output devices, and starts or stops the native local conversion session. Dictation remains a separate speech-to-text feature.

The installer builds the pinned local RVC CPU host and matching oneDNN THREADPOOL runtime and packages them as native resources. No model weights or voice samples are bundled. Imported model assets have their own licences and consent requirements.

**Rollout status:** part of the current source, not yet in a released installer. Automated checks build the installers with the Voice engine inside on Windows x64, macOS universal and Linux x64. Converting a real voice with a licensed model, microphone and speakers has not been tested yet.

## The former Suite

Brightdesk Decks is a product of its own. The former Suite's welcome page, product list and product centre have been removed. If saved settings cannot be read, Decks still opens.

## While the window opens

Nothing is drawn until the Brightdesk Decks window has started. Before this, the page the window is built from showed for a moment each time the window opened.

## When the Mac checks run

## When the checks run

Every check runs on every change to Brightdesk Decks, on Windows, on macOS (Apple silicon and an Intel Mac) and on Linux: the tests, and the installers, which are built, installed and used offline, with their voice parts. The same checks also run once a day, early in the morning Sydney time, and in runs started by hand. A release builds and checks its own installers and their voice parts before anything is published. The owner asked for no check to be skipped, so a change can wait longer for GitHub's machines.

### Dependency security note

The build-time `js-yaml` dependency is locked to patched version `4.3.3` to address GHSA-2xrw-5p2q-h55j. Electron Builder remains pinned at `26.18.1`. This is a dependency and lockfile security update only; it does not change the product UI, customer data formats or application workflows.

