// Cut-paper portraits: flat shapes, no outlines. Each is a 120 x 120 picture.
const INK = '#1c1514', PAPER = '#fbf1ee', PINK = '#f3b8bd', TOMATO = '#e8502f', OX = '#5c1a24', GOLD = '#f2b33d', SKY = '#9cc9c3', BAIZE = '#1b5b4e';
const poly = (pts, fill, extra = '') => `<polygon points="${pts}" fill="${fill}" ${extra}/>`;
const dot = (x, y, r, fill = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const path_ = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line_ = (d, c = INK, w = 3) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const eyes = (y = 58, gap = 11, x = 60, r = 2.6) => dot(x - gap, y, r) + dot(x + gap, y, r);
const coat = (c, c2) => poly('14,120 24,96 46,86 74,85 97,97 108,120', c) + (c2 ? poly('47,86 60,106 74,85', c2) : '');

const FACES = {
  crumb: [SKY, () => coat(OX, PAPER) + poly('60,6 74,10 77,24 62,30 46,24 48,10', '#d9d2cf') + poly('36,38 48,24 74,23 86,38 84,72 72,90 52,91 38,74', GOLD) + poly('34,50 38,28 60,20 84,28 88,50 78,36 60,32 44,37', '#d9d2cf')
    + eyes(56) + line_('M40 57a9 9 0 0 0 18 0ZM63 57a9 9 0 0 0 18 0ZM58 58h5', OX, 2.5) + poly('60,58 66,71 58,72', TOMATO) + line_('M51 79q10 5 19-1', OX, 3)],
  stitch: [TOMATO, () => coat(BAIZE, GOLD) + poly('37,42 50,32 75,33 85,46 81,74 70,87 52,87 40,75', PINK) + poly('33,44 38,20 60,10 82,19 88,44 60,38', INK) + poly('32,42 89,42 88,51 33,50', GOLD)
    + eyes(62) + line_('M51 76q10 7 20 0', OX, 3) + poly('28,52 38,50 38,72 28,70', INK) + poly('83,50 93,52 93,70 83,72', INK) + poly('61,62 65,70 58,70', TOMATO)],
  barnaby: [GOLD, () => coat(SKY, INK) + poly('30,46 44,30 78,30 91,47 90,74 76,92 45,92 31,75', '#e98a6b') + poly('28,42 36,20 62,12 86,20 93,42 60,36', OX) + poly('24,44 96,44 92,38 28,38', INK)
    + poly('35,48 57,47 58,63 38,64', PAPER) + poly('63,47 86,48 83,64 62,63', PAPER) + eyes(56, 12) + poly('60,60 68,72 53,72', TOMATO) + poly('36,80 48,71 60,75 73,71 86,80 72,84 60,80 48,84', INK)],
  pinch: [PINK, () => coat(INK, PAPER) + poly('57,92 64,92 67,112 60,119 54,112', TOMATO) + poly('43,30 60,20 78,29 82,60 70,92 52,92 40,62', PAPER) + poly('40,42 42,20 66,12 84,24 82,44 74,30 50,30', INK)
    + eyes(52, 10) + line_('M62 52a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M79 57l6 22', GOLD, 2.5) + poly('60,50 74,70 58,70', PINK) + line_('M50 82l20-3', OX, 3) + line_('M43 45l12 3M65 45l13-5', INK, 3)],
  dot: [GOLD, () => coat(TOMATO, PAPER) + [[38, 34, 14], [54, 24, 15], [72, 25, 14], [84, 38, 13], [34, 52, 12], [88, 55, 12]].map((c) => dot(...c, OX)).join('') + poly('41,40 58,32 79,40 82,66 70,87 52,87 40,68', PINK) + eyes(57) + line_('M50 71q11 9 21 0', OX, 3) + poly('78,30 98,18 100,22 81,35', GOLD) + poly('98,18 104,15 100,22', INK) + dot(46, 68, 4, TOMATO) + dot(76, 68, 4, TOMATO)],
  dennis: [SKY, () => coat(GOLD, PAPER) + poly('41,36 60,30 80,37 82,68 70,88 52,88 39,68', '#e9c7a8') + poly('34,42 32,26 44,28 46,14 58,22 68,10 74,24 90,20 86,42 72,34 52,36', TOMATO) + eyes(56) + line_('M42 49l12-3M68 46l12 3', INK, 2.5) + line_('M53 74h14', OX, 3) + line_('M46 88l14 24 14-25', BAIZE, 3) + poly('52,108 68,108 68,120 52,120', PAPER)],
  ohara: [OX, () => coat(SKY, PAPER) + dot(60, 60, 31, '#e6e1dd') + poly('42,46 60,38 79,46 81,68 69,86 52,86 40,68', PINK) + poly('24,42 38,36 40,20 62,13 82,20 84,36 97,41 60,36', GOLD) + dot(80, 28, 7, TOMATO) + dot(80, 28, 2.5, PAPER) + eyes(58) + line_('M41 58a8 8 0 1 0 16 0a8 8 0 1 0-16 0M64 58a8 8 0 1 0 16 0a8 8 0 1 0-16 0M57 58h7', INK, 2) + line_('M51 74q10 7 19 0', OX, 3)],
  wendell: [BAIZE, () => coat(PAPER, SKY) + poly('34,46 46,34 76,34 88,47 86,76 74,91 47,91 35,76', '#e98a6b') + dot(44, 22, 13, PAPER) + dot(61, 16, 15, PAPER) + dot(77, 23, 13, PAPER) + poly('38,26 84,26 83,44 39,44', PAPER) + eyes(58) + poly('61,60 67,70 56,70', TOMATO) + line_('M48 77q13 9 26 0', OX, 3)],
  ines: [PAPER, () => coat(BAIZE, TOMATO) + poly('36,48 44,36 78,36 86,50 90,88 78,80 44,80 32,90', INK) + poly('42,42 60,36 79,42 81,66 70,86 52,86 41,66', '#d98d5f') + poly('32,34 40,16 80,15 90,34 62,28', PAPER) + poly('32,40 90,40 90,32 32,32', '#23415c') + poly('56,18 64,18 67,28 60,31 53,28', GOLD) + eyes(56) + line_('M52 73q10 4 18-3', OX, 3)],
  tarquin: [GOLD, () => coat('#4b3f77', PINK) + poly('30,84 44,74 50,96 34,104', '#4b3f77') + poly('90,84 76,74 70,96 86,104', '#4b3f77') + poly('43,34 60,26 78,33 81,62 69,88 52,88 41,62', PAPER) + poly('38,44 38,22 58,8 92,14 84,24 86,42 70,28', '#c98a2b') + eyes(54, 10) + line_('M45 46h9M66 44l10-3', INK, 2.5) + line_('M52 74q12 6 18-4', OX, 3) + poly('60,56 67,68 58,68', PINK)],
  duchess: [TOMATO, () => coat('#4b3f77', PAPER) + dot(60, 26, 20, '#e6e1dd') + dot(38, 44, 12, '#e6e1dd') + dot(82, 44, 12, '#e6e1dd') + poly('42,42 60,34 79,42 80,64 69,88 53,88 41,64', PINK) + poly('38,34 44,14 52,26 60,8 68,26 77,14 83,34', GOLD) + line_('M45 56q5-4 10 0M66 56q5-4 10 0', INK, 3) + line_('M54 76h12', OX, 4) + [42, 48, 55, 62, 69, 76].map((x, i) => dot(x + 1, 93 + [0, 4, 6, 6, 4, 0][i], 3.6, PAPER)).join('')],
  magpie: ['#c9d8dc', () => poly('10,120 22,84 48,70 78,72 100,88 112,120', INK) + poly('34,120 44,88 62,84 80,92 86,120', PAPER) + poly('32,56 40,30 62,20 80,30 86,54 74,78 46,78', INK) + poly('78,42 116,54 78,64', GOLD) + dot(66, 46, 6, PAPER) + dot(68, 46, 3) + poly('16,100 30,90 32,120 10,120', '#2f6f9e')],
  jackdaw: [PINK, () => poly('10,120 24,86 50,72 80,74 100,90 110,120', '#2b2a33') + poly('30,56 40,28 64,20 82,32 86,56 74,80 44,80', '#2b2a33') + poly('28,54 38,34 52,40 50,82 38,78', '#8d93a3') + poly('80,44 106,56 78,64', INK) + dot(66, 47, 7, PAPER) + dot(67, 47, 3) + poly('54,24 60,8 66,22', '#2b2a33')],
  shrike: [GOLD, () => poly('10,120 24,86 50,72 80,74 100,90 110,120', '#6f7785') + poly('38,120 48,90 64,86 82,94 84,120', PAPER) + poly('30,56 40,28 64,20 82,32 86,56 74,80 44,80', '#aab2bd') + poly('28,50 50,40 88,40 88,54 50,56', INK) + poly('82,42 104,46 108,62 98,57 80,62', INK) + dot(66, 47, 4.5, TOMATO) + dot(67, 47, 2)],
};
const portrait = (who) => {
  const [bg, draw] = FACES[who];
  return `<svg class="portrait" viewBox="0 0 120 120" aria-hidden="true">${poly('3,5 116,2 119,117 1,119', bg)}<g clip-path="inset(0)">${draw()}</g></svg>`;
};

// The night scene on the front page. A torch beam follows the pointer; everything else is in the dark.
function nightScene() {
  const win = (x, y, lit) => poly(`${x},${y} ${x + 34},${y - 1} ${x + 35},${y + 48} ${x - 1},${y + 47}`, lit ? GOLD : '#7a2a36');
  const col = (x) => poly(`${x},238 ${x + 26},236 ${x + 24},424 ${x + 3},424`, PAPER);
  const scene = `
  <rect width="1200" height="520" fill="#2a7566"/>
  ${dot(1050, 96, 46, PAPER)}${dot(1068, 84, 40, '#2a7566')}
  ${[[90, 60], [210, 110], [420, 50], [700, 40], [905, 120], [1140, 200], [560, 100]].map(([x, y]) => poly(`${x},${y - 7} ${x + 3},${y - 2} ${x + 8},${y} ${x + 3},${y + 3} ${x},${y + 8} ${x - 3},${y + 3} ${x - 8},${y} ${x - 3},${y - 2}`, GOLD)).join('')}
  ${poly('0,430 1200,418 1200,520 0,520', '#15463c')}
  <!-- the baths -->
  <g transform="translate(1036 168) scale(.62 .6)">
  ${poly('20,250 236,244 240,436 22,440', SKY)}${poly('8,252 128,170 250,244', TOMATO)}
  ${poly('56,268 206,264 206,300 58,303', PAPER)}<text x="131" y="293" text-anchor="middle" font-family="'Londrina Solid', Impact, sans-serif" font-size="29" fill="${OX}">THE BATHS</text>
  ${poly('106,340 152,338 154,437 106,438', OX)}${dot(144, 390, 3.5, GOLD)}${poly('44,330 86,328 87,372 45,374', GOLD)}${poly('172,328 216,326 217,370 173,372', GOLD)}
  </g>
  <!-- the bank -->
  ${poly('560,232 1000,226 1004,424 562,428', PINK)}${poly('536,236 780,130 1026,228', OX)}${poly('604,222 780,150 958,218', PINK)}
  <text x="780" y="210" text-anchor="middle" font-family="'Londrina Solid', Impact, sans-serif" font-size="29" fill="${OX}">PELICAN MUTUAL</text>
  ${win(616, 270, false)}${win(694, 268, false)}${win(836, 266, true)}${win(914, 265, false)}
  ${col(584)}${col(660)}${col(738)}${col(800)}${col(880)}${col(956)}
  ${poly('764,310 800,309 801,426 764,427', INK)}
  ${poly('544,424 1020,418 1034,440 530,446', PAPER)}
  <g transform="translate(838 268) scale(.27)"><g clip-path="inset(0 0 0 0)">${FACES.pinch[1]()}</g></g>
  <!-- weathervane -->
  ${poly('778,132 783,132 782,84 779,84', INK)}${path_('M752 84l24-14 10-20 18-2 34 12-30 6 2 14 26 2-34 12z', PAPER)}${poly('800,52 842,60 806,66', GOLD)}${dot(797, 54, 2.5)}
  <!-- the Nightjars on the roof -->
  <g transform="translate(636 150) scale(.42)">${FACES.magpie[1]()}</g><g transform="translate(872 142) scale(.42)">${FACES.jackdaw[1]()}</g>
  <!-- flowerpots -->
  <g transform="translate(0 52)">${[62, 100, 138].map((x, i) => poly(`${x},404 ${x + 26},403 ${x + 21},428 ${x + 5},428`, TOMATO) + dot(x + 13, 394, 9, [GOLD, PINK, PAPER][i])).join('')}</g>
  <!-- the crew and the tandem -->
  <g fill="none" stroke="${INK}" stroke-width="5"><circle cx="312" cy="452" r="27"/><circle cx="472" cy="450" r="27"/><path d="M312 452l34-46 46 44 34-44 46 44M346 406h80M392 450h-80M338 396h18M468 398l-12 2 16 50"/></g>
  <g transform="translate(300 296) scale(.62)">${FACES.barnaby[1]()}</g><g transform="translate(384 300) scale(.62)">${FACES.stitch[1]()}</g>
  <g transform="translate(470 330) scale(.8)">${FACES.crumb[1]()}</g>`;
  return `<svg class="scene" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><mask id="torch"><rect width="1200" height="520" fill="#fff"/><g id="beam" transform="translate(520 330)"><polygon points="-118,-34 -74,-96 6,-122 88,-88 124,-14 98,72 26,120 -66,106 -114,46" fill="#000"/></g></mask></defs>
    ${scene}<rect width="1200" height="520" fill="#08241f" opacity=".87" mask="url(#torch)"/></svg>`;
}
