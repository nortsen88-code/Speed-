/* Boss framework: telegraphed attacks, walls, arena limits, phases, rewards. Add a boss by adding a DEFS entry. */
(function (CS) {
  const TAU = Math.PI * 2, S = CS.sprites.defs;
  S.b_manager = [['......kkkk......', '....kksssskk....', '...kssssssssk...', '...kskksskksk...', '...kssssssssk...', '...kswwwwwwsk...', '....kswwwwsk....', '..kkkwkrrkwkkk..', '.kwwwwkrrkwwwwk.', 'kwwkwwwrrwwwkwwk', 'kssk.wwrrww.kttk', '.kk.kkkkkkkk.kk.', '....kGGkkGGk....', '....kkk..kkk....'], null];
  S.b_shareholder = [['.....kkkkkk.....', '.....kddddk.....', '.....kyyyyk.....', '...kkkkkkkkkk...', '....kssssssk....', '....kskssyyk....', '....kssssyyk....', '....kswwwwsk....', '..kkkkkrrkkkkk..', '.kdddwwrrwwdddk.', 'kyyddwwyywwddyyk', 'kyYddddyyddddYyk', 'kyykddddddddkyyk', '.kk.kddkkddk.kk.', '....kkk..kkk....'], null];

  /* ---------- attack building blocks ---------- */
  const warn = (g, o) => { g.tele.push(Object.assign({ t: 1, delay: 0, dmg: 16, color: '#ff3b5c', flash: 0.18 }, o)); CS.sfx('boss_warn'); };
  const aim = (g, e) => Math.atan2(g.player.y - e.y, g.player.x - e.x);
  const fan = (g, e, n, spread, a, speed, kind, from) => { for (let i = 0; i < n; i++) CS.enemies.shoot(g, e.x, e.y, a + (i - (n - 1) / 2) * spread, speed, { dmg: 11 * g.dmgScale(), kind, from }); };
  const summon = (g, e, type, n) => { for (let i = 0; i < n; i++) CS.enemies.make(g, type, CS.clamp(e.x + Math.cos(i * TAU / n) * 45, 20, g.W - 20), CS.clamp(e.y + Math.sin(i * TAU / n) * 45, 26, g.H - 20)); };
  const charge = (g, e, speed, label) => {
    const a = aim(g, e), len = 260; e.hold = 0.9;
    warn(g, { shape: 'line', x: e.x, y: e.y, a, len, w: e.r * 2, t: 0.9, dmg: 0, label, after: () => { e.charge = { a, speed, t: len / speed }; } });
  };

  const A = {
    circleBack: (g, e) => { for (let i = 0; i < 3; i++) warn(g, { shape: 'circle', x: g.player.x + [0, 55, -55][i], y: g.player.y, r: 34, delay: i * 0.3, label: i ? '' : 'CIRCLE BACK' }); },
    teamBuilding: (g, e) => summon(g, e, 'intern', 5),
    cubicles: (g) => { const gap = (g.rng() * 8) | 0; for (let i = 0; i < 8; i++) if (i !== gap && i !== (gap + 1) % 8) g.walls.push({ x: g.player.x + Math.cos(i * TAU / 8) * 68, y: g.player.y + Math.sin(i * TAU / 8) * 68, r: 17, warn: 1, t: 5 }); },
    sprint: (g, e) => charge(g, e, 330, 'AGILE SPRINT'),

    stamps: g => { for (let i = 0; i < 3; i++) warn(g, { shape: 'rect', x: g.player.x - 123 + i * 82, y: g.player.y - 38, w: 76, h: 76, t: 1.1, delay: i * 0.45, label: 'DENIED' }); },
    forms: (g, e) => { e.turn = !e.turn; fan(g, e, 10, TAU / 10, e.turn ? TAU / 20 : 0, 75, 'paper', 'Form 27-B'); },
    redTape: g => { g.limit = { x: g.player.x, y: g.player.y, r: 115, warn: 1.5, t: 6 }; },
    hold: g => warn(g, { shape: 'circle', x: g.player.x, y: g.player.y, r: 60, t: 1.1, dmg: 6, color: '#a477ff', tape: 2.5, label: 'PENDING: SLOW' }),
    redact: (g, e) => { e.diag = !e.diag; for (let i = 0; i < 4; i++) warn(g, { shape: 'line', x: e.x, y: e.y, a: i * TAU / 4 + (e.diag ? TAU / 8 : 0), len: 420, w: 26, t: 1.2, label: i ? '' : 'REDACTED' }); },

    dividends: (g, e) => fan(g, e, 7, 0.22, aim(g, e), 120, 'coin', 'A dividend'),
    buyout: (g, e) => charge(g, e, 380, 'BUYOUT'),
    crash: g => { for (let i = 0; i < 9; i++) warn(g, { shape: 'circle', x: g.player.x + (i ? (g.rng() - 0.5) * 220 : 0), y: g.player.y + (i ? (g.rng() - 0.5) * 220 : 0), r: 26, delay: i * 0.12, color: '#ffd84a', label: i ? '' : 'MARKET CRASH' }); },
    board: (g, e) => summon(g, e, 'shareholder', 3),
    takeover: (g, e) => { e.alt = !e.alt; const top = g.player.y - 280 + (e.alt ? 70 : 0); for (let i = 0; i < 4; i++) warn(g, { shape: 'rect', x: 0, y: top + i * 140, w: g.W, h: 70, t: 1.5, dmg: 22, label: 'HOSTILE TAKEOVER' }); }
  };

  const P = (title, line, cd, ...attacks) => ({ title, line, cd, attacks });
  const DEFS = {
    manager: { name: 'The Middle Manager', sub: 'Regional Vibes Lead', sprite: 'b_manager', scale: 2.6, hp: 1800, speed: 30, color: '#ff8a2a',
      prize: 'pep', achievement: 'Meeting Adjourned',
      phases: [P('Kick-off', 'Great to see you! Let us take this offline. Permanently.', 2.8, A.circleBack, A.teamBuilding),
        P('Restructure', 'I built you a workspace! You may not leave it.', 2.6, A.cubicles, A.circleBack, A.teamBuilding),
        P('Crunch time', 'We are a family! Family runs at you!', 2.1, A.sprint, A.cubicles, A.sprint, A.circleBack)],
      move(g, e, d, a) { return d > 110 ? a : a + 1.7; } },
    compliance: { name: 'The Compliance Department', sub: 'You are a paperwork error', sprite: 'b_compliance', scale: 2.3, hp: 4200, speed: 0, color: '#d0475a',
      prize: 'redstamp', achievement: 'Properly Filed',
      phases: [P('Intake', 'Your existence was submitted without a signature.', 2.8, A.stamps, A.forms),
        P('Audit', 'Remain inside the approved area.', 3.2, A.redTape, A.forms, A.hold, A.stamps),
        P('Purge', 'This record will now be redacted.', 2.4, A.redact, A.stamps, A.redact, A.forms)],
      /* Stationary, but re-files itself next to anyone who wanders off. */
      move(g, e, d) { if (d > 170) { g.ring(e.x, e.y, 40, e.bd.color); e.x = g.player.x + (g.player.x < g.W / 2 ? 100 : -100); e.y = g.player.y - 50; e.born = 0.8; g.ring(e.x, e.y, 40, e.bd.color); } return null; } },
    shareholder: { name: 'The Shareholder', sub: 'Owns 51% of your lungs', sprite: 'b_shareholder', scale: 2.8, hp: 7500, speed: 52, color: '#ffd84a',
      prize: 'dividend', achievement: 'Activist Investor',
      phases: [P('Opening bell', 'You look undervalued.', 2.4, A.dividends, A.buyout),
        P('Volatility', 'Sell! Sell everything you are standing on!', 2.4, A.crash, A.board, A.dividends, A.buyout),
        P('Hostile takeover', 'If I cannot own it, nobody stands on it.', 2.6, A.takeover, A.dividends, A.takeover, A.buyout)],
      move(g, e, d, a) { return a + Math.sin(g.time * 3) * 0.9; } }
  };
  const ORDER = Object.keys(DEFS);

  function spawn(g, id) {
    const d = DEFS[id], p = g.player, hp = d.hp * (1 + 0.8 * Math.floor(g.run.bosses / 3)) * (1 + 0.3 * g.promotion);
    const e = { type: id, def: { color: d.color }, boss: true, bd: d, name: d.name, x: p.x, y: p.y > 200 ? p.y - 90 : p.y + 90, r: 6 * d.scale, hp, maxHp: hp,
      dmg: 16 * g.dmgScale(), speed: d.speed, mass: 30, kx: 0, ky: 0, flash: 0, slowT: 0, slow: 0, stunT: 0, marked: 0, ally: 0, buffT: 0, born: 1.5, anim: 0, t: 0, phase: 0, i: 0, cd: 2, trans: 0, hold: 0, armor: 0 };
    g.enemies.push(e); g.boss = e; g.bossAlive = true;
    g.banner(d.name.toUpperCase(), d.sub); g.say(d.name, d.phases[0].line); g.shake(5); CS.sfx('boss_intro');
    return e;
  }

  function think(g, e, dt) {
    const d = e.bd, p = g.player, want = e.hp / e.maxHp <= 0.33 ? 2 : e.hp / e.maxHp <= 0.66 ? 1 : 0;
    if (want > e.phase) {
      e.phase = want; e.i = 0; e.cd = 0.4; e.trans = 1.6; e.armor = 0.75; e.charge = null; e.hold = 0;
      g.tele = []; g.walls = []; g.limit = null; g.shots = [];
      g.banner('PHASE ' + (want + 1) + ': ' + d.phases[want].title.toUpperCase(), 'Damage resisted while restructuring');
      g.say(d.name, d.phases[want].line); g.ring(e.x, e.y, 110, d.color); g.shake(7); CS.sfx('boss_phase');
    }
    if (e.trans > 0) { e.trans -= dt; if (e.trans <= 0) e.armor = 0; return; }
    let slow = 1;
    if (e.slowT > 0) { e.slowT -= dt; slow = 1 - e.slow; }
    if (e.charge) {
      const c = e.charge; c.t -= dt; e.x += Math.cos(c.a) * c.speed * dt; e.y += Math.sin(c.a) * c.speed * dt;
      if (c.t <= 0) e.charge = null;
    } else if ((e.hold -= dt) <= 0) {
      const a = d.move(g, e, Math.hypot(p.x - e.x, p.y - e.y), aim(g, e));
      if (a !== null) { e.x += Math.cos(a) * e.speed * slow * dt; e.y += Math.sin(a) * e.speed * slow * dt; }
      e.flip = p.x < e.x;
    }
    e.x = CS.clamp(e.x, 30, g.W - 30); e.y = CS.clamp(e.y, 40, g.H - 30);
    e.cd -= dt * slow;
    const ph = d.phases[e.phase];
    if (e.cd <= 0 && !e.charge && e.hold <= 0) { ph.attacks[e.i++ % ph.attacks.length](g, e); e.cd = ph.cd; }
  }

  const inside = (t, x, y, r) => {
    if (t.shape === 'circle') return Math.hypot(x - t.x, y - t.y) < t.r + r;
    if (t.shape === 'rect') return x + r > t.x && x - r < t.x + t.w && y + r > t.y && y - r < t.y + t.h;
    const dx = x - t.x, dy = y - t.y, along = dx * Math.cos(t.a) + dy * Math.sin(t.a), across = Math.abs(dy * Math.cos(t.a) - dx * Math.sin(t.a));
    return along > 0 && along < t.len && across < t.w / 2 + r;
  };

  function update(g, dt) {
    const p = g.player;
    if (!g.boss && (g.bossT -= dt) <= 0) spawn(g, ORDER[g.run.bosses % 3]);
    for (const t of g.tele) {
      if (t.delay > 0) { t.delay -= dt; continue; }
      if (t.t > 0) {
        t.t -= dt;
        if (t.t <= 0) {
          if (t.dmg && inside(t, p.x, p.y, p.r - 2) && p.takeDamage(t.dmg * g.dmgScale(), g.boss ? g.boss.name : 'A memo') && t.tape) p.buffs.taped = t.tape;
          if (t.after) t.after();
          CS.sfx('boom');
        }
      } else t.flash -= dt;
    }
    g.tele = g.tele.filter(t => t.flash > 0);
    for (const w of g.walls) {
      if (w.warn > 0) { w.warn -= dt; continue; }
      w.t -= dt;
      const dx = p.x - w.x, dy = p.y - w.y, d = Math.hypot(dx, dy) || 1, min = w.r + p.r;
      if (d < min) { p.x = w.x + dx / d * min; p.y = w.y + dy / d * min; }
    }
    g.walls = g.walls.filter(w => w.t > 0);
    const L = g.limit;
    if (L) {
      if (L.warn > 0) L.warn -= dt;
      else { L.t -= dt; if (Math.hypot(p.x - L.x, p.y - L.y) > L.r) p.takeDamage(10 * g.dmgScale(), 'Red tape boundary'); if (L.t <= 0) g.limit = null; }
    }
    if (g.death && (g.death.t -= dt) <= 0) g.death = null;
  }

  function onKill(g, e) {
    const d = e.bd, save = CS.storage.data;
    g.boss = null; g.bossAlive = false; g.bossT = 90;
    g.tele = []; g.walls = []; g.limit = null; g.shots = [];
    g.run.bosses++; g.run.bossKinds.push(e.type);
    const first = !save.stats.bossKinds[e.type];
    save.stats.bosses++; save.stats.bossKinds[e.type] = 1; save.achievements[d.achievement] = true; CS.storage.save();
    g.death = { x: e.x, y: e.y, t: 2, sprite: d.sprite, scale: d.scale, type: e.type };
    const colors = { manager: ['#f4f1ff', '#ff8a2a'], compliance: ['#f4f1ff', '#d0475a'], shareholder: ['#ffd84a', '#a67c12'] }[e.type];
    for (let i = 0; i < 90; i++) { const a = g.rng() * TAU, v = 40 + g.rng() * 180; g.particle(e.x, e.y, colors[i % 2], Math.cos(a) * v, Math.sin(a) * v, 0.6 + g.rng(), 3); }
    g.drop('chest', e.x, e.y, 1); g.drop('pizza', e.x + 24, e.y, 50);
    for (let i = 0; i < 8; i++) g.drop('coin', e.x + Math.cos(i) * 30, e.y + Math.sin(i) * 30, 3);
    g.pendingLevels++; g.shake(9); CS.sfx('boss_down');
    g.banner(d.achievement.toUpperCase(), first ? 'Unlocked for future runs: ' + CS.upgradeById(d.prize).name : 'Bonus promotion awarded');
  }

  function draw(ctx, g, e) {
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + 7 * e.bd.scale, 8 * e.bd.scale, 3 * e.bd.scale, 0, 0, TAU); ctx.fill();
    CS.sprites.draw(ctx, e.bd.sprite, e.x, e.y + (e.bd.speed ? Math.sin(g.time * 8) * 2 : 0), { scale: e.bd.scale * (e.trans > 0 ? 1 + Math.sin(e.trans * 20) * 0.08 : 1), flip: e.flip, flash: e.flash > 0 ? '#ffffff' : null });
  }

  function drawFloor(ctx, g) {
    for (const w of g.walls) {
      ctx.fillStyle = w.warn > 0 ? 'rgba(255,138,42,.25)' : '#4a4660'; ctx.strokeStyle = '#ff8a2a'; ctx.lineWidth = 2;
      ctx.fillRect(w.x - w.r, w.y - w.r, w.r * 2, w.r * 2); ctx.strokeRect(w.x - w.r, w.y - w.r, w.r * 2, w.r * 2);
    }
  }

  function drawTop(ctx, g) {
    for (const t of g.tele) {
      if (t.delay > 0) continue;
      ctx.save();
      ctx.fillStyle = ctx.strokeStyle = t.t > 0 ? t.color : '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (t.shape === 'circle') ctx.arc(t.x, t.y, t.r, 0, TAU);
      else if (t.shape === 'rect') ctx.rect(t.x, t.y, t.w, t.h);
      else { ctx.translate(t.x, t.y); ctx.rotate(t.a); ctx.rect(0, -t.w / 2, t.len, t.w); }
      ctx.globalAlpha = t.t > 0 ? 0.18 + 0.12 * Math.sin(g.time * 18) : 0.6; ctx.fill();
      ctx.globalAlpha = 0.95; ctx.setLineDash([6, 4]); ctx.stroke();
      ctx.restore();
      if (t.label && t.t > 0) CS.pixelText(ctx, t.label, t.shape === 'rect' ? (t.w > 200 ? g.player.x : t.x + t.w / 2) : t.x, t.shape === 'rect' ? t.y + 8 : t.y - 8, '#ffffff');
    }
    const L = g.limit;
    if (L) { ctx.strokeStyle = '#d0475a'; ctx.lineWidth = L.warn > 0 ? 1 : 4; ctx.setLineDash([10, 5]); ctx.beginPath(); ctx.arc(L.x, L.y, L.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]); CS.pixelText(ctx, 'STAY INSIDE', L.x, L.y - L.r + 6, '#ff3b5c'); }
    const k = g.death;
    if (k) {
      const u = 1 - k.t / 2;
      ctx.save(); ctx.globalAlpha = 1 - u; ctx.translate(k.x, k.y);
      if (k.type === 'manager') { ctx.rotate(u * 14); CS.sprites.draw(ctx, k.sprite, 0, 0, { scale: k.scale * (1 - u * 0.8) }); }
      else if (k.type === 'compliance') { const img = CS.sprites.get(k.sprite), s = k.scale; for (let i = 0; i < img.height; i++) ctx.drawImage(img, 0, i, img.width, 1, -img.width * s / 2 + (i % 2 ? 1 : -1) * u * 70, (i - img.height / 2) * s, img.width * s, s); }
      else { ctx.scale(1 + u, Math.max(0.05, 1 - u * 1.4)); CS.sprites.draw(ctx, k.sprite, 0, 0, { scale: k.scale }); }
      ctx.restore();
      CS.pixelText(ctx, { manager: 'CALENDAR CLEARED', compliance: 'VOID', shareholder: 'LIQUIDATED' }[k.type], k.x, k.y - 40 - u * 20, '#ffd84a', 2);
    }
  }

  CS.bosses = { DEFS, spawn, think, update, onKill, draw, drawFloor, drawTop, init(g) { g.tele = []; g.walls = []; g.limit = g.boss = g.death = null; g.bossAlive = false; g.bossT = 90; } };

  /* Trophy upgrades: offered only after the matching boss has been beaten once (saved). */
  const trophy = (boss, id, name, tag, desc, flavor) => CS.upgrades.push({ id, name, rarity: 'epic', max: 1, tag, desc, flavor, apply: () => {}, available: () => !!CS.storage.data.stats.bossKinds[boss] });
  trophy('manager', 'pep', 'Pep Talk', 'hr', 'Every 6s, stun nearby enemies.', 'So inspiring they cannot move.');
  trophy('compliance', 'redstamp', 'Rejection Stamp', 'safety', 'Every 3s, stamp the nearest enemy for area damage.', 'Denied, with force.');
  trophy('shareholder', 'dividend', 'Quarterly Dividend', 'finance', 'Every 10s, heal 5% and gain Hush Money.', 'Money for existing.');
  const tick = CS.tickBuilds;
  CS.tickBuilds = (g, dt) => {
    tick(g, dt);
    const p = g.player, t = g.tt || (g.tt = {});
    const every = (id, s, fn) => { if (p.upgrades[id] && (t[id] = (t[id] || 0) - dt) <= 0) { t[id] = s; fn(); } };
    every('pep', 6, () => { g.ring(p.x, p.y, 80, '#ff8a2a'); for (const e of g.enemies) if (!e.boss && !e.ally && Math.hypot(e.x - p.x, e.y - p.y) < 80) e.stunT = 1.5; });
    every('redstamp', 3, () => { const e = CS.combat.nearest(g, p.x, p.y, 200); if (e) CS.combat.explode(g, e.x, e.y, 34, 40, 'Rejection Stamp', '#d0475a'); else t.redstamp = 0.2; });
    every('dividend', 10, () => { p.heal(p.stats.maxHp * 0.05); g.run.coins += 3; });
  };
})(window.CS);
