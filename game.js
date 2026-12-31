/* One run: the arena, the spawn director, drops, level-ups and world rendering. */
(function (CS) {
  const TAU = Math.PI * 2, CELL = 48;

  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const NEON = ['#7dff5a', '#b45cff', '#ff3b5c'];

  class Game {
    constructor(opts) {
      opts = opts || {};
      this.W = 1200; this.H = 900;
      this.rng = mulberry(opts.seed || (Math.random() * 1e9) | 0);
      this.settings = CS.storage.data.settings;
      this.promotion = opts.promotion || 0;
      this.cosmetics = CS.progression ? CS.progression.equipped() : null;
      this.enemies = []; this.projs = []; this.shots = []; this.zones = []; this.fx = [];
      this.parts = []; this.pickups = []; this.texts = []; this.delayed = []; this.props = [];
      this.grid = new Map();
      this.input = { x: 0, y: 0, aim: null };
      this.run = { kills: 0, bosses: 0, coins: 0, damage: 0, damageBy: {}, taken: 0, dashes: 0, abilities: 0, events: 0, bossKinds: [] };
      this.state = 'running';
      this.time = 0; this.spawnAcc = 0; this.waveT = 32; this.managerT = 95;
      this.pendingLevels = 0; this.pendingChest = 0; this.over = false; this.victory = false; this.overT = 0;
      this.shakeAmt = 0; this.glitch = 0; this.enemySpeed = 1; this.blackout = 0; this.xpMult = 1;
      this.charDef = CS.characterById ? CS.characterById(opts.char) : { id: 'intern', sprite: 'intern', weapon: 'stapler' };
      this.contract = CS.contractById ? CS.contractById(opts.contract) : null;
      this.player = new CS.Player(this, this.charDef, this.contract);
      this.makeLights();
      if (this.contract && this.contract.start) this.contract.start(this);
      if (this.charDef.start) this.charDef.start(this);
      if (CS.events) CS.events.init(this);
      if (CS.bosses) CS.bosses.init(this);
      for (let i = 0; i < 5; i++) this.spawn('intern', 190);
    }

    hpScale() { const m = this.time / 60; return (1 + 0.3 * m + 0.055 * m * m) * (1 + 0.28 * this.promotion); }
    dmgScale() { return (1 + 0.075 * this.time / 60) * (1 + 0.16 * this.promotion); }
    quarter() { return Math.min(4, 1 + Math.floor(this.time / 105)); }

    update(dt, input) {
      if (input) this.input = input;
      if (this.over) {
        this.updateFx(dt);
        this.overT -= dt;
        if (this.overT <= 0 && this.state !== 'done') { this.state = 'done'; if (CS.ui) CS.ui.showEnd(this); }
        return;
      }
      if (this.state !== 'running') return;
      this.time += dt;
      const p = this.player;
      p.update(dt, this.input);
      this.buildGrid();
      CS.combat.updateWeapons(this, dt);
      CS.combat.updateProjectiles(this, dt);
      CS.combat.updateZones(this, dt);
      CS.enemies.update(this, dt);
      if (this.over) return;
      if (CS.tickBuilds) CS.tickBuilds(this, dt);
      if (CS.bosses) CS.bosses.update(this, dt);
      if (CS.events) CS.events.update(this, dt);
      this.direct(dt);
      this.updatePickups(dt);
      this.updateFx(dt);
      for (const d of this.delayed) d.t -= dt;
      const due = this.delayed.filter(d => d.t <= 0);
      this.delayed = this.delayed.filter(d => d.t > 0);
      due.forEach(d => d.fn(this));
      if (CS.progression) CS.progression.tick(this, dt);
      if (!this.over && this.state === 'running' && (this.pendingLevels > 0 || this.pendingChest > 0)) this.openChoice();
    }

    after(t, fn) { this.delayed.push({ t, fn }); }

    direct(dt) {
      const m = this.time / 60;
      const boss = this.enemies.some(e => e.boss);
      const surge = this.ev ? this.ev.spawnMult : 1, held = this.ev && this.ev.hold;
      const rate = (1.25 + m * 1.05) * (1 + 0.1 * this.promotion) * (boss ? 0.3 : 1) * surge;
      const cap = Math.min(150, (36 + m * 22) * Math.max(1, Math.min(1.5, surge)));
      this.spawnAcc += rate * dt;
      while (this.spawnAcc >= 1) {
        this.spawnAcc--;
        if (this.enemies.length < cap) this.spawn(this.pickType());
      }
      if (!held) this.waveT -= dt; /* no scheduled meetings during set-piece events */
      if (this.waveT <= 0 && !boss) {
        this.waveT = 32;
        const type = this.time < 35 ? 'intern' : this.pickType();
        const n = Math.round(Math.min(26, 9 + m * 3) * (type === 'intern' ? 1 : 0.55));
        const off = this.rng() * TAU;
        for (let i = 0; i < n; i++) {
          const a = off + i * TAU / n;
          CS.enemies.make(this, type, CS.clamp(this.player.x + Math.cos(a) * 215, 16, this.W - 16), CS.clamp(this.player.y + Math.sin(a) * 215, 22, this.H - 16));
        }
        this.banner('TEAM MEETING', CS.enemies.TYPES[type].name + 's have been invited. Attendance is you.');
      }
      if (!held) this.managerT -= dt;
      if (this.managerT <= 0 && !boss) { this.managerT = Math.max(28, 55 - m * 4); this.spawn('manager'); }
    }

    pickType() {
      const list = Object.entries(CS.enemies.TYPES).filter(([, d]) => d.weight > 0 && this.time >= d.unlock);
      const w = list.map(([id, d]) => d.weight * (id === 'intern' ? Math.max(0.3, 1 - this.time / 500) : 1));
      let r = this.rng() * w.reduce((a, b) => a + b, 0), i = 0;
      while (i < list.length - 1 && (r -= w[i]) > 0) i++;
      return list[i][0];
    }

    /* Spawn just outside the visible area, never on top of the player. */
    spawn(type, dist) {
      const p = this.player;
      let x, y, tries = 0;
      do {
        const a = this.rng() * TAU, d = (dist || 270) + this.rng() * 60;
        x = CS.clamp(p.x + Math.cos(a) * d, 16, this.W - 16);
        y = CS.clamp(p.y + Math.sin(a) * d, 22, this.H - 16);
      } while (Math.hypot(x - p.x, y - p.y) < 150 && ++tries < 12);
      return CS.enemies.make(this, type, x, y);
    }

    buildGrid() {
      this.grid.clear();
      for (const e of this.enemies) {
        if (e.dead) continue;
        const k = ((e.x / CELL) | 0) * 1000 + ((e.y / CELL) | 0);
        const c = this.grid.get(k);
        if (c) c.push(e); else this.grid.set(k, [e]);
      }
    }
    near(x, y, r) {
      const out = [], x0 = ((x - r) / CELL) | 0, x1 = ((x + r) / CELL) | 0, y0 = ((y - r) / CELL) | 0, y1 = ((y + r) / CELL) | 0;
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const c = this.grid.get(i * 1000 + j); if (c) out.push(...c); }
      /* Bosses are larger than a cell, so they are always candidates. */
      if (this.bossAlive) for (const e of this.enemies) if (e.boss && !out.includes(e)) out.push(e);
      return out;
    }

    damageRadius(x, y, r, base, source, knock) {
      for (const e of this.enemies.slice()) {
        const dx = e.x - x, dy = e.y - y;
        if (Math.hypot(dx, dy) < r + e.r) CS.combat.hit(this, e, base, source, { knock: knock || 100, kx: dx, ky: dy });
      }
    }

    killEnemy(e, source) {
      if (e.dead) return;
      e.dead = true;
      const p = this.player, s = p.stats;
      this.run.kills++;
      for (let i = 0; i < 6; i++) {
        const a = this.rng() * TAU, v = 30 + this.rng() * 80;
        this.particle(e.x, e.y, i % 2 ? e.def.color : '#8a1f35', Math.cos(a) * v, Math.sin(a) * v, 0.4, 2);
      }
      CS.sfx('kill');
      if (e.boss) { CS.bosses.onKill(this, e); return; }
      this.drop('xp', e.x, e.y, e.xp);
      if (e.elite) {
        for (let i = 0; i < 5; i++) this.drop('coin', e.x + (this.rng() - 0.5) * 30, e.y + (this.rng() - 0.5) * 30, 2);
        if (this.rng() < 0.45) this.drop('chest', e.x, e.y, 1);
      } else {
        const r = this.rng();
        if (r < 0.035) this.drop('coin', e.x, e.y, 1);
        else if (r < 0.043) this.drop('pizza', e.x, e.y, 25);
        else if (r < 0.0455) this.drop('magnet', e.x, e.y, 1);
      }
      if (e.def.split) for (let i = 0; i < e.def.split; i++) {
        const c = CS.enemies.make(this, 'mini', e.x + (this.rng() - 0.5) * 14, e.y + (this.rng() - 0.5) * 14);
        c.kx = (this.rng() - 0.5) * 160; c.ky = (this.rng() - 0.5) * 160; c.born = 0.25;
      }
      if (s.healKill && this.rng() < s.healKill) p.heal(2);
      if (CS.onKill) CS.onKill(this, e, source);
    }

    drop(type, x, y, value) {
      if (type === 'xp') {
        const gems = this.pickups.filter(q => q.type === 'xp');
        if (gems.length > 220) {
          /* Too much litter: fold this gem into a distant one. */
          const g = gems[(this.rng() * gems.length) | 0];
          g.value += value; return;
        }
      }
      this.pickups.push({ type, x, y, value, t: 0, pull: 0 });
    }

    updatePickups(dt) {
      const p = this.player, range = p.stats.pickup;
      for (const q of this.pickups) {
        q.t += dt;
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
        if (!q.pull && d < range && (q.type === 'xp' || q.type === 'coin')) q.pull = 60;
        if (q.pull) {
          q.pull += 520 * dt;
          const step = Math.min(d, q.pull * dt);
          q.x += dx / d * step; q.y += dy / d * step;
        }
        if (Math.hypot(p.x - q.x, p.y - q.y) < p.r + 5) this.collect(q);
      }
      this.pickups = this.pickups.filter(q => !q.done);
    }

    collect(q) {
      const p = this.player;
      q.done = true;
      if (q.type === 'xp') { p.gainXp(q.value * this.xpMult); CS.sfx('xp'); }
      else if (q.type === 'coin') { this.run.coins += q.value; CS.sfx('coin'); }
      else if (q.type === 'pizza') { p.heal(q.value); this.text(p.x, p.y - 20, 'PIZZA', '#ffd84a'); CS.sfx('coin'); }
      else if (q.type === 'magnet') { this.pickups.forEach(o => { if (o.type === 'xp' || o.type === 'coin') o.pull = o.pull || 120; }); this.text(p.x, p.y - 20, 'YOINK', '#ff3b5c'); CS.sfx('coin'); }
      else if (q.type === 'chest') { this.pendingChest++; CS.sfx('chest'); }
    }

    openChoice() {
      const chest = this.pendingLevels <= 0;
      const choices = CS.rollUpgrades(this, 3, chest ? 'rare' : null);
      if (!choices.length) {
        if (chest) this.pendingChest--; else this.pendingLevels--;
        this.run.coins += 5; this.player.heal(10);
        return;
      }
      this.state = 'levelup';
      this.choice = { chest, choices };
      CS.sfx('level');
      if (CS.ui) CS.ui.levelUp(this);
    }

    choose(index) {
      if (this.state !== 'levelup' || !this.choice) return false;
      const u = index === -1 ? null : this.choice.choices[index];
      if (index !== -1 && !u) return false;
      if (this.choice.chest) this.pendingChest--; else this.pendingLevels--;
      this.choice = null;
      this.state = 'running';
      if (u) this.player.addUpgrade(u.id);
      else { this.player.heal(this.player.stats.maxHp * 0.15); }
      this.player.invuln = Math.max(this.player.invuln, 0.6);
      if (this.pendingLevels > 0 || this.pendingChest > 0) this.openChoice();
      if (this.state === 'running' && CS.ui) CS.ui.close();
      return true;
    }

    reroll() {
      if (this.state !== 'levelup' || this.rerolls <= 0) return false;
      this.rerolls--;
      this.choice.choices = CS.rollUpgrades(this, 3, this.choice.chest ? 'rare' : null);
      if (CS.ui) CS.ui.levelUp(this);
      return true;
    }

    end(victory) {
      if (this.over) return;
      if (CS.events) CS.events.abort(this);
      this.over = true; this.victory = victory; this.overT = victory ? 2.2 : 1.4;
      this.state = 'running';
      this.shake(8); this.glitch = victory ? 0.4 : 1.2;
      CS.sfx(victory ? 'win' : 'lose');
      if (CS.progression) this.result = CS.progression.recordRun(this, victory ? 'win' : 'death');
    }

    /* ---------- feedback ---------- */
    text(x, y, str, color, life) { this.texts.push({ x, y, str: String(str), color, t: life || 0.8, max: life || 0.8 }); if (this.texts.length > 80) this.texts.shift(); }
    particle(x, y, color, vx, vy, life, size) { if (this.parts.length < 450) this.parts.push({ x, y, vx, vy, t: life, max: life, color, size: size || 2 }); }
    ring(x, y, r, color) { this.fx.push({ kind: 'ring', x, y, r, color, t: 0, dur: 0.35 }); }
    shake(n) { if (this.settings.shake) this.shakeAmt = Math.min(9, Math.max(this.shakeAmt, n)); }
    banner(title, sub) { if (CS.ui) CS.ui.banner(title, sub); }
    say(who, line) { if (CS.ui) CS.ui.say(who, line); }

    updateFx(dt) {
      for (const f of this.fx) f.t += dt;
      this.fx = this.fx.filter(f => f.t < f.dur);
      for (const q of this.parts) { q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; }
      this.parts = this.parts.filter(q => q.t > 0);
      for (const t of this.texts) { t.t -= dt; t.y -= 18 * dt; }
      this.texts = this.texts.filter(t => t.t > 0);
      this.shakeAmt = Math.max(0, this.shakeAmt - 22 * dt);
      this.glitch = Math.max(0, this.glitch - dt);
    }

    /* ---------- rendering ---------- */
    makeLights() {
      this.lights = [];
      let i = 0;
      for (let x = 150; x < this.W; x += 300) for (let y = 130; y < this.H; y += 260)
        this.lights.push({ x: x + ((i * 53) % 70) - 35, y: y + ((i * 31) % 60) - 30, c: NEON[i++ % 3] });
    }

    makeFloor() {
      const cv = document.createElement('canvas'); cv.width = this.W; cv.height = this.H;
      const g = cv.getContext('2d'), r = mulberry(1987);
      const tones = ['#1a1628', '#1c182b', '#181425', '#1d1a2e'];
      for (let x = 0; x < this.W; x += 32) for (let y = 0; y < this.H; y += 32) {
        g.fillStyle = tones[(r() * tones.length) | 0]; g.fillRect(x, y, 32, 32);
        g.fillStyle = '#231e36'; g.fillRect(x, y, 32, 1); g.fillRect(x, y, 1, 32);
        if (r() < 0.06) { g.fillStyle = '#0e0b18'; for (let k = 0; k < 5; k++) g.fillRect(x + 6, y + 6 + k * 4, 20, 2); }
        for (let k = 0; k < 3; k++) if (r() < 0.5) { g.fillStyle = r() < 0.5 ? '#100d1b' : '#2a2540'; g.fillRect(x + (r() * 30 | 0), y + (r() * 30 | 0), 1 + (r() * 2 | 0), 1); }
      }
      /* cubicle carpets, desks and monitors (decoration only) */
      for (let i = 0; i < 34; i++) {
        const x = 50 + r() * (this.W - 140) | 0, y = 60 + r() * (this.H - 140) | 0;
        g.fillStyle = 'rgba(76,36,112,.22)'; g.fillRect(x, y, 56, 40);
        g.strokeStyle = '#3a3058'; g.strokeRect(x + 0.5, y + 0.5, 55, 39);
        g.fillStyle = '#2f2942'; g.fillRect(x + 8, y + 8, 32, 14);
        g.fillStyle = '#0b0812'; g.fillRect(x + 16, y + 9, 13, 9);
        g.fillStyle = r() < 0.5 ? '#2a7a36' : '#23457a'; g.fillRect(x + 17, y + 10, 11, 7);
        g.fillStyle = '#d9d6ea'; if (r() < 0.7) g.fillRect(x + 32, y + 11, 6, 8);
      }
      g.save(); g.globalAlpha = 0.13; g.fillStyle = '#7dff5a'; g.textAlign = 'center';
      g.font = 'bold 60px monospace'; g.fillText('LUNG INC.', this.W / 2, this.H / 2 - 60);
      g.font = 'bold 16px monospace'; g.fillText('BREATHE EASY. WE OWN THE AIR RIGHTS.', this.W / 2, this.H / 2 - 36);
      g.restore();
      /* walls with hazard striping */
      g.fillStyle = '#0a0712'; g.fillRect(0, 0, this.W, 18); g.fillRect(0, this.H - 12, this.W, 12); g.fillRect(0, 0, 12, this.H); g.fillRect(this.W - 12, 0, 12, this.H);
      for (let x = 0; x < this.W; x += 16) { g.fillStyle = '#8a7420'; g.fillRect(x, 16, 8, 3); g.fillRect(x, this.H - 13, 8, 3); }
      for (let y = 0; y < this.H; y += 16) { g.fillStyle = '#8a7420'; g.fillRect(10, y, 3, 8); g.fillRect(this.W - 13, y, 3, 8); }
      for (const l of this.lights) { g.fillStyle = '#0b0812'; g.fillRect(l.x - 9, l.y - 4, 18, 8); g.fillStyle = l.c; g.fillRect(l.x - 7, l.y - 2, 14, 4); }
      this.floor = cv;
    }

    glow(color) {
      this.glows = this.glows || {};
      if (!this.glows[color]) {
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
        this.glows[color] = c;
      }
      return this.glows[color];
    }

    render(ctx, vw, vh) {
      if (!this.floor) this.makeFloor();
      const p = this.player;
      let cx = this.W <= vw ? (this.W - vw) / 2 : CS.clamp(p.x - vw / 2, 0, this.W - vw);
      let cy = this.H <= vh ? (this.H - vh) / 2 : CS.clamp(p.y - vh / 2, -40 - (this.viewPad || 0), this.H - vh + 40 + (this.viewPad || 0));
      if (this.shakeAmt > 0) { cx += (Math.random() - 0.5) * this.shakeAmt; cy += (Math.random() - 0.5) * this.shakeAmt; }
      cx = Math.round(cx); cy = Math.round(cy);
      this.cam = { x: cx, y: cy };
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#05030a'; ctx.fillRect(0, 0, vw, vh);
      ctx.save(); ctx.translate(-cx, -cy);
      ctx.drawImage(this.floor, 0, 0);
      const seen = (x, y, m) => x > cx - m && x < cx + vw + m && y > cy - m && y < cy + vh + m;

      for (const z of this.zones) {
        ctx.globalAlpha = Math.min(0.42, z.t * 0.5);
        ctx.fillStyle = z.color;
        ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.75, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (CS.bosses) CS.bosses.drawFloor(ctx, this);
      if (CS.events) CS.events.drawFloor(ctx, this);

      for (const q of this.pickups) {
        if (!seen(q.x, q.y, 10)) continue;
        const bob = q.pull ? 0 : Math.sin(q.t * 4 + q.x) * 1.5;
        if (q.type === 'xp') {
          const c = q.value >= 15 ? '#ffd84a' : q.value >= 4 ? '#b45cff' : '#7dff5a', x = q.x | 0, y = (q.y + bob) | 0;
          ctx.fillStyle = '#0b0812'; ctx.fillRect(x - 3, y - 2, 6, 4); ctx.fillRect(x - 2, y - 3, 4, 6);
          ctx.fillStyle = c; ctx.fillRect(x - 2, y - 2, 4, 4);
          ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - 1, 1, 1);
        } else {
          CS.sprites.draw(ctx, q.type === 'chest' ? 'memo_chest' : q.type, q.x, q.y + bob);
        }
      }
      for (const w of this.props) if (w.draw) w.draw(ctx, this, w);

      const order = this.enemies.filter(e => seen(e.x, e.y, e.r + 30)).sort((a, b) => a.y - b.y);
      let drawn = false;
      for (const e of order) {
        if (!drawn && e.y > p.y) { p.draw(ctx); drawn = true; }
        CS.enemies.draw(ctx, this, e);
      }
      if (!drawn && !(this.over && !this.victory)) p.draw(ctx);
      if (CS.drawTrail) CS.drawTrail(ctx, this);

      for (const w of p.weapons) { const d = CS.combat.WEAPONS[w.id]; if (d.draw) d.draw(ctx, this, w); }
      CS.combat.drawProjectiles(ctx, this);
      for (const s of this.shots) {
        const x = s.x | 0, y = s.y | 0;
        ctx.fillStyle = '#0b0812'; ctx.fillRect(x - 4, y - 4, 8, 8);
        ctx.fillStyle = s.kind === 'tape' ? '#ff3b5c' : s.kind === 'paper' ? '#f4f1ff' : s.kind === 'form' ? '#c677ff' : '#ffd84a';
        ctx.fillRect(x - 3, y - 3, 6, 6);
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 1, y - 1, 2, 2);
      }
      CS.combat.drawFx(ctx, this);
      for (const q of this.parts) { ctx.globalAlpha = Math.max(0, q.t / q.max); ctx.fillStyle = q.color; ctx.fillRect((q.x - q.size / 2) | 0, (q.y - q.size / 2) | 0, q.size, q.size); }
      ctx.globalAlpha = 1;
      ctx.restore();

      this.renderLight(ctx, vw, vh, cx, cy);

      ctx.save(); ctx.translate(-cx, -cy);
      if (CS.bosses) CS.bosses.drawTop(ctx, this);
      if (CS.events) CS.events.drawTop(ctx, this);
      for (const t of this.texts) { ctx.globalAlpha = Math.min(1, t.t * 3); CS.pixelText(ctx, t.str, t.x, t.y, t.color); }
      ctx.globalAlpha = 1;
      ctx.restore();

      /* arrows toward important things that are off screen */
      const marks = [];
      for (const e of this.enemies) if ((e.elite || e.boss) && !e.ally) marks.push([e.x, e.y, e.boss ? '#ff3b5c' : '#ff8a2a']);
      for (const q of this.pickups) if (q.type === 'chest') marks.push([q.x, q.y, '#ffd84a']);
      if (CS.events) CS.events.marks(this, marks);
      for (const [x, y, c] of marks) {
        const sx = x - cx, sy = y - cy;
        if (sx > 0 && sx < vw && sy > 0 && sy < vh) continue;
        const ax = CS.clamp(sx, 8, vw - 8), ay = CS.clamp(sy, 8, vh - 8), a = Math.atan2(sy - ay, sx - ax);
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.fillStyle = c;
        ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill(); ctx.restore();
      }

      if (p.hurt > 0 || p.hp < p.stats.maxHp * 0.3) {
        const a = p.hurt > 0 ? p.hurt * 1.3 : 0.16 + Math.sin(this.time * 5) * 0.08;
        const gr = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.65);
        gr.addColorStop(0, 'rgba(255,59,92,0)'); gr.addColorStop(1, 'rgba(255,59,92,' + CS.clamp(a, 0, 0.6) + ')');
        ctx.fillStyle = gr; ctx.fillRect(0, 0, vw, vh);
      }
      if (this.glitch > 0 && this.settings.shake) {
        for (let i = 0; i < 4; i++) {
          const y = (Math.random() * vh) | 0, h = 2 + (Math.random() * 8) | 0, dx = ((Math.random() - 0.5) * 22 * Math.min(1, this.glitch * 3)) | 0;
          const k = ctx.canvas.width / vw;
          ctx.drawImage(ctx.canvas, 0, y * k, ctx.canvas.width, h * k, dx, y, vw, h);
        }
      }
    }

    renderLight(ctx, vw, vh, cx, cy) {
      const dk = this.dark || (this.dark = document.createElement('canvas'));
      if (dk.width !== vw || dk.height !== vh) { dk.width = vw; dk.height = vh; }
      const g = dk.getContext('2d');
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, vw, vh);
      g.fillStyle = this.blackout > 0 ? 'rgba(3,1,8,.96)' : 'rgba(5,2,14,.6)';
      g.fillRect(0, 0, vw, vh);
      g.globalCompositeOperation = 'destination-out';
      const punch = this.glow('#000');
      const p = this.player;
      const R = this.blackout > 0 ? 95 : 230;
      g.drawImage(punch, p.x - cx - R, p.y - cy - R, R * 2, R * 2);
      g.drawImage(punch, p.x - cx - R * 0.6, p.y - cy - R * 0.6, R * 1.2, R * 1.2);
      const vis = this.lights.filter(l => l.x > cx - 90 && l.x < cx + vw + 90 && l.y > cy - 90 && l.y < cy + vh + 90);
      if (this.blackout <= 0) for (const l of vis) g.drawImage(punch, l.x - cx - 80, l.y - cy - 80, 160, 160);
      ctx.drawImage(dk, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      if (this.blackout <= 0) {
        ctx.globalAlpha = 0.2 + Math.sin(this.time * 3) * 0.025;
        for (const l of vis) ctx.drawImage(this.glow(l.c), l.x - cx - 55, l.y - cy - 55, 110, 110);
      }
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < this.projs.length && i < 40; i++) {
        const q = this.projs[i];
        ctx.drawImage(this.glow('#2a7a36'), q.x - cx - 12, q.y - cy - 12, 24, 24);
      }
      for (let i = 0; i < this.shots.length && i < 60; i++) {
        const q = this.shots[i];
        ctx.drawImage(this.glow('#ff3b5c'), q.x - cx - 11, q.y - cy - 11, 22, 22);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  CS.Game = Game;
  CS.mulberry = mulberry;
})(window.CS);
