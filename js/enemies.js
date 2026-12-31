/* Enemy roster and behaviour. */
(function (CS) {
  const TAU = Math.PI * 2;
  const T = (name, o) => Object.assign({ name, hp: 20, speed: 40, dmg: 8, r: 6, xp: 1, mass: 1, ai: 'chase', color: '#d9d6ea', unlock: 0, weight: 10 }, o);
  const TYPES = {
    intern: T('Unpaid Intern', { sprite: 'e_intern', hp: 20, speed: 46, dmg: 8, color: '#d9d6ea', weight: 30 }),
    customer: T('Loyal Customer', { sprite: 'e_customer', hp: 72, speed: 28, dmg: 14, r: 7, xp: 3, mass: 2.6, unlock: 35, weight: 9, color: '#c9a46a' }),
    focus: T('Focus Group', { sprite: 'e_focus', hp: 34, speed: 38, dmg: 9, r: 7, xp: 2, unlock: 65, weight: 7, color: '#4aa8ff', split: 3 }),
    mini: T('Focus Group Member', { sprite: 'e_intern', hp: 9, speed: 66, dmg: 6, r: 4, xp: 1, mass: 0.6, unlock: 9999, weight: 0, scale: 0.72 }),
    influencer: T('Brand Influencer', { sprite: 'e_influencer', hp: 24, speed: 68, dmg: 20, xp: 2, ai: 'exploder', unlock: 100, weight: 6, color: '#ff6ad5' }),
    shareholder: T('The Shareholder', { sprite: 'e_shareholder', hp: 44, speed: 34, dmg: 10, xp: 4, ai: 'ranged', unlock: 140, weight: 5, color: '#ffd84a' }),
    brand: T('Brand Ambassador', { sprite: 'e_brand', hp: 62, speed: 36, dmg: 17, r: 7, xp: 4, mass: 2, ai: 'charger', unlock: 180, weight: 5, color: '#ff3b5c' }),
    compliance: T('Compliance Officer', { sprite: 'e_compliance', hp: 56, speed: 32, dmg: 9, xp: 4, ai: 'tape', unlock: 230, weight: 4, color: '#ff3b5c' }),
    printer: T('Possessed Printer', { sprite: 'e_printer', hp: 110, speed: 18, dmg: 12, r: 8, xp: 6, mass: 5, ai: 'printer', unlock: 260, weight: 3, color: '#8a86a0' }),
    consultant: T('External Consultant', { sprite: 'e_consultant', hp: 66, speed: 40, dmg: 13, xp: 5, ai: 'consultant', unlock: 300, weight: 4, color: '#b45cff' }),
    lawyer: T('Retained Counsel', { sprite: 'e_lawyer', hp: 90, speed: 62, dmg: 16, xp: 5, ai: 'lawyer', unlock: 340, weight: 4, color: '#4aa8ff' }),
    manager: T('Middle Manager', { sprite: 'e_manager', hp: 190, speed: 30, dmg: 14, r: 8, xp: 18, mass: 4, ai: 'manager', unlock: 9999, weight: 0, color: '#ff8a2a', scale: 1.25, elite: true })
  };

  function make(g, type, x, y) {
    const d = TYPES[type];
    const e = {
      type, def: d, name: d.name, x, y, r: d.r, hp: d.hp * g.hpScale(), dmg: d.dmg * g.dmgScale(),
      speed: d.speed * (0.9 + g.rng() * 0.2), mass: d.mass, xp: d.xp, elite: !!d.elite,
      kx: 0, ky: 0, flash: 0, slowT: 0, slow: 0, stunT: 0, marked: 0, ally: 0, buffT: 0,
      t: g.rng() * 2 + 1, state: 0, st: 0, flip: false, dead: false, anim: g.rng() * 4, born: 0.3
    };
    e.maxHp = e.hp;
    g.enemies.push(e);
    return e;
  }

  function shoot(g, x, y, a, speed, o) {
    g.shots.push(Object.assign({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 3, dmg: 9 * g.dmgScale(), life: 4, kind: 'coin', from: 'A hostile memo' }, o));
  }

  function move(e, dx, dy, speed, dt) {
    const d = Math.hypot(dx, dy) || 1;
    e.x += dx / d * speed * dt; e.y += dy / d * speed * dt;
    if (Math.abs(dx) > 2) e.flip = dx < 0;
  }

  /* Temps and converted staff fight for the player until their contract ends. */
  function allyThink(g, e, dt) {
    e.ally -= dt;
    if (e.ally <= 0) { e.dead = true; g.ring(e.x, e.y, 10, '#8a86a0'); return; }
    const t = CS.combat.nearest(g, e.x, e.y, 220);
    if (!t) { const p = g.player; if (Math.hypot(p.x - e.x, p.y - e.y) > 40) move(e, p.x - e.x, p.y - e.y, e.speed * 1.3, dt); return; }
    move(e, t.x - e.x, t.y - e.y, e.speed * 1.5, dt);
    e.t -= dt;
    if (e.t <= 0 && Math.hypot(t.x - e.x, t.y - e.y) < t.r + e.r + 3) {
      e.t = 0.5;
      CS.combat.hit(g, t, 8 + e.maxHp * 0.08, 'Temporary Staff', { knock: 80, kx: t.x - e.x, ky: t.y - e.y });
    }
  }

  function think(g, e, dt) {
    const p = g.player;
    e.flash = Math.max(0, e.flash - dt);
    e.marked = Math.max(0, e.marked - dt);
    e.born = Math.max(0, e.born - dt);
    e.x += e.kx * dt; e.y += e.ky * dt;
    const damp = Math.pow(0.002, dt);
    e.kx *= damp; e.ky *= damp;
    if (e.boss) { CS.bosses.think(g, e, dt); return; }
    if (e.stunT > 0) { e.stunT -= dt; return; }
    if (e.ally > 0) { allyThink(g, e, dt); return; }

    let slow = 1;
    if (e.slowT > 0) { e.slowT -= dt; slow = 1 - e.slow; }
    if (e.buffT > 0) { e.buffT -= dt; slow *= 1.35; }
    const sp = e.speed * slow * g.enemySpeed;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    e.anim += dt * sp * 0.12;
    e.t -= dt * slow;

    switch (e.def.ai) {
      case 'ranged':
      case 'tape': {
        const want = e.def.ai === 'ranged' ? 125 : 100;
        if (d > want + 20) move(e, dx, dy, sp, dt);
        else if (d < want - 25) move(e, -dx, -dy, sp * 0.8, dt);
        else e.flip = dx < 0;
        if (e.t <= 0 && d < 230) {
          if (e.def.ai === 'ranged') { e.t = 2.4; shoot(g, e.x, e.y, Math.atan2(dy, dx), 105, { dmg: e.dmg, from: 'A shareholder dividend' }); }
          else { e.t = 3; shoot(g, e.x, e.y, Math.atan2(dy, dx), 130, { dmg: e.dmg, kind: 'tape', r: 4, tape: 1.6, from: 'Red tape' }); }
        }
        break;
      }
      case 'exploder':
        if (e.state === 0) {
          move(e, dx, dy, sp, dt);
          if (d < 30) { e.state = 1; e.st = 0.7; }
        } else {
          e.st -= dt;
          e.flash = ((e.st * 12) | 0) % 2 ? 0.05 : 0;
          if (e.st <= 0) {
            g.ring(e.x, e.y, 44, '#ff6ad5');
            CS.sfx('boom');
            if (d < 44 + p.r) p.takeDamage(e.dmg, 'A sponsored explosion');
            for (const o of g.near(e.x, e.y, 50)) if (o !== e && !o.boss && !o.dead && Math.hypot(o.x - e.x, o.y - e.y) < 44) CS.combat.hit(g, o, 20, 'Viral Fallout', { noCrit: true });
            e.dead = true;
          }
        }
        break;
      case 'charger':
        if (e.state === 0) {
          move(e, dx, dy, sp, dt);
          if (d < 140 && e.t <= 0) { e.state = 1; e.st = 0.75; e.ca = Math.atan2(dy, dx); }
        } else if (e.state === 1) {
          e.st -= dt;
          if (e.st <= 0) { e.state = 2; e.st = 0.55; }
        } else {
          e.st -= dt;
          e.x += Math.cos(e.ca) * 250 * slow * dt; e.y += Math.sin(e.ca) * 250 * slow * dt;
          if (e.st <= 0) { e.state = 0; e.t = 2.5; }
        }
        break;
      case 'printer':
        move(e, dx, dy, sp, dt);
        if (e.t <= 0 && d < 260) {
          e.t = 3.4; e.state = (e.state + 1) % 2;
          for (let i = 0; i < 8; i++) shoot(g, e.x, e.y, i * TAU / 8 + e.state * TAU / 16, 80, { dmg: e.dmg * 0.8, kind: 'paper', from: 'PC LOAD LETTER' });
        }
        break;
      case 'consultant':
        if (e.state === 0) {
          move(e, dx, dy, sp, dt);
          if (e.t <= 0) {
            const a = g.rng() * TAU;
            e.tx = CS.clamp(p.x + Math.cos(a) * 75, 20, g.W - 20); e.ty = CS.clamp(p.y + Math.sin(a) * 75, 26, g.H - 20);
            e.state = 1; e.st = 0.8;
          }
        } else {
          e.st -= dt;
          if (e.st <= 0) {
            g.ring(e.x, e.y, 14, '#b45cff'); e.x = e.tx; e.y = e.ty; g.ring(e.x, e.y, 14, '#b45cff');
            shoot(g, e.x, e.y, Math.atan2(p.y - e.y, p.x - e.x), 115, { dmg: e.dmg, from: 'A consulting fee' });
            e.state = 0; e.t = 4;
          }
        }
        break;
      case 'lawyer':
        if (e.state === 0) {
          if (d > 100) move(e, dx, dy, sp, dt);
          else move(e, -dy + dx * 0.15, dx + dy * 0.15, sp, dt);
          if (e.t <= 0 && d < 120) { e.state = 1; e.st = 0.45; e.ca = Math.atan2(dy, dx); }
        } else {
          e.st -= dt;
          e.x += Math.cos(e.ca) * 210 * slow * dt; e.y += Math.sin(e.ca) * 210 * slow * dt;
          if (e.st <= 0) { e.state = 0; e.t = 2.8; }
        }
        break;
      case 'manager':
        if (d > 115) move(e, dx, dy, sp, dt); else if (d < 80) move(e, -dx, -dy, sp * 0.7, dt);
        if (e.t <= 0) {
          e.t = 3;
          g.ring(e.x, e.y, 90, '#ff8a2a');
          for (const o of g.near(e.x, e.y, 95)) if (o !== e && !o.ally) o.buffT = 2.5;
          g.text(e.x, e.y - 16, 'QUICK SYNC!', '#ff8a2a', 0.9);
        }
        break;
      default:
        move(e, dx, dy, sp, dt);
    }
  }

  function update(g, dt) {
    const p = g.player;
    for (const e of g.enemies) if (!e.dead) think(g, e, dt);

    /* Soft separation keeps crowds from collapsing into one pixel. */
    g.buildGrid();
    for (const e of g.enemies) {
      if (e.dead || e.boss) continue;
      for (const o of g.near(e.x, e.y, e.r * 2)) {
        if (o === e || o.dead) continue;
        const dx = e.x - o.x, dy = e.y - o.y, min = (e.r + o.r) * 0.85, d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01, push = (min - d) * 0.5 * (o.boss ? 2 : Math.min(1, o.mass / e.mass));
        e.x += (d2 ? dx / d : g.rng() - 0.5) * push; e.y += (d2 ? dy / d : g.rng() - 0.5) * push;
      }
      e.x = CS.clamp(e.x, 12, g.W - 12); e.y = CS.clamp(e.y, 18, g.H - 12);
    }

    /* Contact damage, and body-checking for those who are Too Big To Fail. */
    for (const e of g.enemies) {
      if (e.dead || e.ally > 0 || e.born > 0) continue;
      const dx = e.x - p.x, dy = e.y - p.y, rr = e.r + p.r - 1;
      if (dx * dx + dy * dy >= rr * rr) continue;
      if (p.stats.ram && !(e.ramT > g.time)) {
        e.ramT = g.time + 0.4;
        CS.combat.hit(g, e, p.stats.ram, 'Sheer Size', { knock: 260 });
        if (e.dead) continue;
      }
      if (e.stunT <= 0 && !p.stats.ram) p.takeDamage(e.dmg, e.name);
      else if (e.stunT <= 0) p.takeDamage(e.dmg * 0.5, e.name);
    }

    for (const s of g.shots) {
      s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life > 0 && Math.hypot(s.x - p.x, s.y - p.y) < s.r + p.r - 1) {
        if (p.dashT <= 0) {
          if (p.takeDamage(s.dmg, s.from) && s.tape) p.buffs.taped = s.tape;
          s.life = 0;
        }
      }
    }
    g.shots = g.shots.filter(s => s.life > 0 && s.x > 0 && s.y > 0 && s.x < g.W && s.y < g.H);
    g.enemies = g.enemies.filter(e => !e.dead);
  }

  function draw(ctx, g, e) {
    if (e.boss) { CS.bosses.draw(ctx, g, e); return; }
    const sc = e.def.scale || 1;
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 7 * sc, 6 * sc, 2 * sc, 0, 0, TAU); ctx.fill();
    if (e.state === 1 && (e.def.ai === 'charger' || e.def.ai === 'lawyer')) {
      ctx.strokeStyle = 'rgba(255,59,92,.6)'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.ca) * 120, e.y + Math.sin(e.ca) * 120); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (e.state === 1 && e.def.ai === 'consultant') {
      ctx.strokeStyle = '#b45cff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(e.tx, e.ty, 4 + e.st * 12, 0, TAU); ctx.stroke();
    }
    if (e.state === 1 && e.def.ai === 'exploder') {
      ctx.strokeStyle = 'rgba(255,106,213,.7)'; ctx.fillStyle = 'rgba(255,106,213,.15)';
      ctx.beginPath(); ctx.arc(e.x, e.y, 44, 0, TAU); ctx.fill(); ctx.stroke();
    }
    if (e.ally > 0) { ctx.strokeStyle = '#7dff5a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(e.x, e.y + 7, 8, 3, 0, 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1 - e.born * 2.5;
    CS.sprites.draw(ctx, e.def.sprite, e.x, e.y, { frame: (e.anim | 0) % 2, flip: e.flip, flash: e.flash > 0 ? '#ffffff' : null, scale: sc });
    ctx.globalAlpha = 1;
    if (e.elite && e.hp < e.maxHp) {
      ctx.fillStyle = '#0b0812'; ctx.fillRect(e.x - 11, e.y - 15, 22, 4);
      ctx.fillStyle = '#ff8a2a'; ctx.fillRect(e.x - 10, e.y - 14, 20 * Math.max(0, e.hp / e.maxHp), 2);
    }
    if (e.stunT > 0) CS.pixelText(ctx, 'Z', e.x + 6, e.y - 14, '#4aa8ff');
  }

  CS.enemies = { TYPES, make, shoot, update, draw };
})(window.CS);
