/* Original procedural pixel art. Each sprite is a tiny string grid, baked to a canvas once. */
(function (CS) {
  const PAL = {
    k: '#0b0812', s: '#f2c09a', S: '#c47f62', w: '#f4f1ff', g: '#8a86a0', G: '#4a4660', d: '#2a2638',
    r: '#ff3b5c', R: '#8a1f35', n: '#7dff5a', N: '#2a7a36', p: '#b45cff', P: '#4c2470', y: '#ffd84a',
    Y: '#a67c12', o: '#ff8a2a', b: '#4aa8ff', B: '#23457a', h: '#5a3420', t: '#c9a46a', m: '#ff6ad5',
    c: '#d9d6ea', C: '#9d99b8'
  };

  const HUMAN = [
    '....kkkk....',
    '...khhhhk...',
    '..khhhhhhk..',
    '..khsssshk..',
    '..kskssksk..',
    '..kssssssk..',
    '...ksSSsk...',
    '..kccwrwcck.',
    '.kcccwrwccck',
    '.kcCccrccCck',
    '.kskccrccksk',
    '..kkccCcckk.'
  ];
  const LEGS = [
    ['...kGGGGk...', '...kGk.kGk..', '..kkk..kkk..'],
    ['...kGGGGk...', '..kGk..kGk..', '..kkk...kkk.']
  ];
  /* Recolour rows of the base human to make distinct people. */
  function human(map, patch) {
    const body = HUMAN.map(r => r.replace(/[hcCwrsS]/g, ch => map[ch] || ch));
    if (patch) for (const i in patch) body[i] = patch[i];
    return LEGS.map(l => body.concat(l));
  }

  const DEFS = {
    /* playable staff */
    intern: human({}),
    janitor: human({ h: 'B', c: 'b', C: 'B', w: 'b', r: 'B' }, { 0: '...kkkkk....', 1: '..kBBBBBk...', 2: '..kBBBBBBBk.' }),
    accountant: human({ h: 'y', c: 'N', C: 'd', w: 'w', r: 'n' }, { 2: '.knnnnnnnnk.', 4: '..kwkwwkwk..' }),
    hr: human({ h: 'P', c: 'p', C: 'P', w: 'w', r: 'm' }, { 0: '.....kk.....', 1: '...kPPPPk...' }),
    inspector: human({ h: 'h', c: 'y', C: 'Y', w: 'o', r: 'o' }, { 0: '....kkkk....', 1: '...kwwwwk...', 2: '.kwwwwwwwwk.' }),
    /* enemies */
    e_intern: human({ h: 'o', c: 'C', C: 'g', w: 'w', r: 'b', s: 's' }),
    e_customer: human({ h: 'G', c: 't', C: 'Y', w: 'y', r: 'r', s: 's' }, {
      8: 'kcyccrrccyck', 9: 'kccyccccyccc', 10: 'kskccyyccksk' }),
    e_influencer: human({ h: 'm', c: 'm', C: 'p', w: 'w', r: 'w' }, { 4: '..kkkkkkkk..', 10: '.kskccwccbbk' }),
    e_shareholder: human({ h: 'k', c: 'd', C: 'k', w: 'w', r: 'y' }, {
      0: '...kkkkkk...', 1: '...kddddk...', 2: '.kkkyyyykkk.', 4: '..kskssyyk..' }),
    e_brand: human({ h: 'r', c: 'r', C: 'R', w: 'y', r: 'y' }, { 7: '..kyccccccy.', 8: '.kccyccccccw', 9: '.kcCccycccww' }),
    e_compliance: human({ h: 'g', c: 'G', C: 'd', w: 'r', r: 'r' }, { 4: '..kkwkkwkk..', 9: '.krrrrrrrrrk' }),
    e_consultant: human({ h: 'h', c: 'k', C: 'd', w: 'd', r: 'd' }, { 4: '..kkkkskkk..', 6: '...kddddk...' }),
    e_lawyer: human({ h: 'g', c: 'B', C: 'd', w: 'w', r: 'R' }, { 10: '.kskccrcttth', 11: '..kkccCcttt.' }),
    e_manager: human({ h: 's', c: 'w', C: 'C', w: 'w', r: 'r' }, {
      1: '...ksssssk..', 4: '..kkkkskkk..', 10: '.kskccrcwwwk' }),
    e_focus: [
      ['....kkkk....', '...ksssskk..', '.kkksksskhk.', 'khhkkssskssk', 'ksskbbbbkksk', 'kkkkbbbbkkkk', '.kppkbbkyyk.', '.kppkkkkyyk.', '..kk....kk..'],
      ['....kkkk....', '...ksssskk..', '.kkksksskhk.', 'khhkkssskssk', 'ksskbbbbkksk', 'kkkkbbbbkkkk', '.kppkbbkyyk.', '..kk.kk..kk.', '............']
    ],
    e_printer: [
      ['....wwwwww....', '....wggggw....', '..kkwwwwwwkk..', '.kggggggggggk.', 'kgrkGGGGGGkngk', 'kggkkkkkkkkggk', 'kGGwwwwwwwwGGk', 'kGGwkkkkkkwGGk', 'kdddwwwwwwdddk', '.kk........kk.'],
      ['.....wwww.....', '....wwwwww....', '..kkwggggwkk..', '.kggggggggggk.', 'kgnkGGGGGGkrgk', 'kggkkkkkkkkggk', 'kGGkwwwwwwkGGk', 'kGGwwkkkkwwGGk', 'kddwwwwwwwwddk', '.kk........kk.']
    ],
    /* bosses */
    b_compliance: [
      ['..kkkkkkkkkkkkkkkk..', '.kggggggggggggggggk.', '.kgwwwwgrrrrgwwwwgk.', '.kgwrkwgggggggwkrwk.', '.kgwwwwggkkggwwwwgk.', '.kggggggggggggggggk.', '.krrrrrrrrrrrrrrrrk.', '.kGGGGGGGGGGGGGGGGk.', '.kGGGkkkkkkkkkkGGGk.', 'kkGGkwkwkwkwkwkkGGkk', 'kwkGkkkkkkkkkkkkGkwk', 'kkkGGwkwkwkwkwkGGkkk', '.kGGGkkkkkkkkkkGGGk.', '.krrrrrrrrrrrrrrrrk.', '.kggggggkkkkggggggk.', '.kgggggggggggggggGk.', '.kddddddddddddddddk.', '..kkkk........kkkk..'],
      null
    ],
    b_report: [
      ['..kkkkkkkkkkkkkk....', '..kwwwwwwwwwwwwkk...', '..kwkkkkkkkkwwwkwk..', '..kwwwwwwwwwwwwkkkk.', '..kwkkkkkwwwwwwwwwk.', '..kwwrrwwwwwwrrwwwk.', '..kwwkrkwwwwkrkwwwk.', '..kwwwwwwwwwwwwwwwk.', '..kwkkkkkkkkkkkkkwk.', '..kwkrwrwrwrwrwrkwk.', '..kwwkkkkkkkkkkkwwk.', '..kwwwwwwwwwwwwwwwk.', '..kwwwwwwwwwwwwrwwk.', '..kwwwwwwwwwwwrwwwk.', '..kwnwwwwwwnwrwwwwk.', '..kwnwwnwwwnwnwwwwk.', '..kwnwwnwnwnwnwwwwk.', '..kwkkkkkkkkkkkkkwk.', '..kwwwwwwwwwwwwwwwk.', '..kkkkkkkkkkkkkkkkk.'],
      null
    ],
    /* pickups and props */
    coin: [['.kkk.', 'kyyyk', 'kyYyk', 'kyyyk', '.kkk.'], null],
    pizza: [['kkkkkkkk', 'ktttttk.', '.kyryyk.', '.kyyyrk.', '..kryk..', '..kyyk..', '...kk...'], null],
    magnet: [['.kkkkkk.', 'krrrrrrk', 'krrkkrrk', 'krrk.krrk', 'krrk.krrk', 'kwwk.kwwk', 'kkkk.kkkk'], null],
    memo_chest: [['.kkkkkkkkkk.', 'kttttttttttk', 'ktyttttttytk', 'kkkkkyykkkkk', 'kYYYkyykYYYk', 'kYYYYkkYYYYk', 'kYYYYYYYYYYk', '.kkkkkkkkkk.'], null],
    turret: [['..kwwk..', '..kwwk..', 'kkkkkkkk', 'kggggnrk', 'kgGGGGgk', 'kkkkkkkk', '.k....k.'], null]
  };

  const cache = new Map();
  function bake(rows, colors, flip, flash) {
    const w = Math.max(...rows.map(r => r.length)), h = rows.length;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        g.fillStyle = flash || (colors && colors[ch]) || PAL[ch] || '#f0f';
        g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
      }
    });
    return cv;
  }

  CS.PAL = PAL;
  CS.sprites = {
    defs: DEFS,
    get(name, frame, flip, flash, skin) {
      const key = name + '|' + (frame || 0) + (flip ? 'f' : '') + (flash || '') + (skin ? skin.id : '');
      let c = cache.get(key);
      if (!c) {
        const d = DEFS[name];
        c = bake(d[frame || 0] || d[0], skin && skin.colors, flip, flash);
        cache.set(key, c);
      }
      return c;
    },
    draw(ctx, name, x, y, o) {
      o = o || {};
      const img = this.get(name, o.frame, o.flip, o.flash, o.skin);
      const s = o.scale || 1;
      ctx.drawImage(img, Math.round(x - img.width * s / 2), Math.round(y - img.height * s / 2), img.width * s, img.height * s);
    }
  };

  /* 3x5 pixel font for in-world text. */
  const G = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
    F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
    K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
    P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
    Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
    4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111',
    9: '111101111001110', '!': '010010010000010', '?': '110001010000010', '+': '000010111010000',
    '-': '000000111000000', '.': '000000000000010', '$': '011110010011110', '%': '101001010100101',
    "'": '010010000000000', ':': '000010000010000', '/': '001001010100100'
  };
  CS.pixelText = function (ctx, text, x, y, color, scale) {
    const s = scale || 1, str = String(text).toUpperCase();
    let cx = Math.round(x - (str.length * 4 - 1) * s / 2);
    const cy = Math.round(y);
    for (const pass of [['#0b0812', s], [color, 0]]) {
      ctx.fillStyle = pass[0];
      let px = cx + pass[1];
      for (const ch of str) {
        const g = G[ch];
        if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(px + (i % 3) * s, cy + pass[1] + ((i / 3) | 0) * s, s, s);
        px += 4 * s;
      }
    }
  };
})(window.CS);
