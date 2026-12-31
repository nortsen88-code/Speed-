/* Phase 4: event engine. Scheduling, modifiers, rewards and cleanup. Event definitions live in eventlist.js.
   All state is on game.ev, so a new run starts clean and nothing survives death or restart. */
(function (CS) {
  const INTRO = 3.5;                         /* warning time before an automatic event starts */
  const TIERS = { common: 60, uncommon: 30, rare: 10 };
  const FIRST = [28, 10], GAP = [28, 16];    /* [minimum, random extra] seconds */
  const RECENT = 4;                          /* an event cannot return within this many events */
  const RISK_GAP = 200;                      /* minimum seconds between two high-risk events */

  /* Modifier keys. Multiplied into player stats, added to player stats, or multiplied into world values. */
  const MUL = ['damage', 'atkSpeed', 'speed', 'area', 'pickup', 'dashCd', 'xpGain'];
  const ADD = ['projectiles', 'crit', 'armor', 'maxHp', 'healKill'];
  const WORLD = ['enemySpeed', 'spawn', 'hurt', 'xp'];

  const E = CS.events = { list: [], TIERS, INTRO };
  E.add = def => E.list.push(def);
  E.byId = id => E.list.find(d => d.id === id);
  const pick = (g, a) => a[(g.rng() * a.length) | 0];
  E.pickLine = pick;

  E.init = g => {
    g.ev = {
      next: FIRST[0] + g.rng() * FIRST[1], active: null, mods: {}, cd: {}, recent: [], lastCat: null, riskAt: 0,
      note: null, spawnMult: 1, hurtMult: 1, hold: false, base: { enemySpeed: g.enemySpeed, xp: g.xpMult }
    };
    g.run.spent = 0;
    /* Collectible hats. Uses the existing owned/equipped save fields; a future progression module can take over. */
    if (!CS.progression) {
      const hat = CS.hats && CS.hats[CS.storage.data.equipped.hat];
      g.cosmetics = hat ? { hat } : null;
    }
  };

  /* ---------- modifiers ---------- */
  /* One entry per id. Re-adding refreshes it; only mods with a `cap` can gain stacks. */
  E.addMod = (g, id, o) => {
    const old = g.ev.mods[id];
    g.ev.mods[id] = { id, label: o.label, good: !!o.good, t: o.t || Infinity, fx: o.fx, own: !!o.own, n: old ? Math.min(o.cap || 1, old.n + 1) : 1 };
    E.refresh(g);
  };
  E.stacks = (g, id) => g.ev.mods[id] ? g.ev.mods[id].n : 0;

  /* Called from Player.recompute, so expiring a modifier restores stats exactly. */
  E.applyStats = (g, s) => {
    if (!g.ev) return;
    for (const m of Object.values(g.ev.mods)) for (let i = 0; i < m.n; i++) {
      for (const k of MUL) if (m.fx[k] !== undefined) s[k] *= m.fx[k];
      for (const k of ADD) if (m.fx[k] !== undefined) s[k] += m.fx[k];
    }
    s.maxHp = Math.max(20, s.maxHp);
  };

  E.refresh = g => {
    const w = { enemySpeed: 1, spawn: 1, hurt: 1, xp: 1 };
    for (const m of Object.values(g.ev.mods)) for (let i = 0; i < m.n; i++) for (const k of WORLD) if (m.fx[k] !== undefined) w[k] *= m.fx[k];
    g.enemySpeed = g.ev.base.enemySpeed * w.enemySpeed;
    g.xpMult = g.ev.base.xp * w.xp;
    g.ev.spawnMult = w.spawn;
    g.ev.hurtMult = w.hurt;
    g.player.recompute();
  };

  function tickMods(g, dt) {
    let changed = false;
    for (const m of Object.values(g.ev.mods)) {
      if (m.t !== Infinity && (m.t -= dt) <= 0) { delete g.ev.mods[m.id]; changed = true; }
    }
    if (changed) E.refresh(g);
  }

  /* ---------- rewards and penalties: each returns the line shown to the player ---------- */
  E.give = {
    coins(g, n) { n = Math.round(n * g.player.stats.coinGain); g.run.coins += n; return '+$' + n + ' Hush Money'; },
    xp(g, frac) {
      const p = g.player;
      p.gainXp(p.xpNext * frac / p.stats.xpGain);
      return '+' + Math.round(frac * 100) + '% of a level in XP';
    },
    level(g) { const p = g.player; p.gainXp((p.xpNext - p.xp) / p.stats.xpGain + 0.001); return '+1 level'; },
    heal(g, frac) { g.player.heal(g.player.stats.maxHp * frac); return 'Healed ' + Math.round(frac * 100) + '% HP'; },
    /* A rare-or-better upgrade choice, opened shortly after so the announcement can be read first. */
    memo(g, n) { n = n || 1; g.after(1.2, x => { x.pendingChest += n; }); return n > 1 ? n + ' confidential memos (upgrade picks)' : 'Confidential memo (upgrade pick)'; },
    hat(g, id) {
      const save = CS.storage.data, hat = CS.hats[id];
      if (save.owned.includes(id)) return null;
      save.owned.push(id);
      if (save.equipped.hat === 'hat_none') { save.equipped.hat = id; if (!CS.progression) g.cosmetics = { hat }; }
      CS.storage.save();
      return 'Collectible: ' + hat.name;
    }
  };
  E.money = (g, n) => { n = Math.min(g.run.coins, Math.max(0, Math.round(n))); g.run.coins -= n; g.run.spent += n; return n; };
  E.fine = (g, frac) => '-$' + E.money(g, g.run.coins * frac) + ' Hush Money';

  /* ---------- scheduling ---------- */
  const bossWindow = (g, span) => !g.boss && (g.bossT === undefined || g.bossT > span + 5);

  E.eligible = g => {
    const ev = g.ev;
    return E.list.filter(d => g.time >= (d.minTime || 0) && !(ev.cd[d.id] > g.time) && !ev.recent.includes(d.id) &&
      d.cat !== ev.lastCat && !(d.cat === 'risk' && g.time < ev.riskAt) && bossWindow(g, d.span) && (!d.when || d.when(g)));
  };
  /* Rarity decides the tier's odds; events in the same tier share them equally. */
  E.pick = (g, pool) => {
    pool = pool || E.eligible(g);
    if (!pool.length) return null;
    const count = {};
    pool.forEach(d => { count[d.rarity] = (count[d.rarity] || 0) + 1; });
    const w = pool.map(d => TIERS[d.rarity] / count[d.rarity]);
    let r = g.rng() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < pool.length - 1 && (r -= w[i]) > 0) i++;
    return pool[i];
  };

  E.trigger = (g, id) => {
    const ev = g.ev, def = E.byId(id);
    if (!def || ev.active || g.over || g.state !== 'running') return false;
    ev.cd[id] = g.time + def.cooldown;
    ev.recent.push(id); if (ev.recent.length > RECENT) ev.recent.shift();
    ev.lastCat = def.cat;
    if (def.cat === 'risk') ev.riskAt = g.time + RISK_GAP;
    ev.note = null;
    const a = ev.active = { id, def, run: def, phase: def.choices ? 'choice' : 'intro', t: def.choices ? 0 : INTRO, dur: 0, left: 0, data: {}, desc: pick(g, def.desc), kills0: 0, objective: '' };
    if (def.setup) def.setup(g, a);
    CS.sfx('event');
    if (def.choices) {
      g.state = 'event';
      a.options = def.choices(g, a);
      if (CS.ui) CS.ui.eventChoice(g);
    } else if (CS.ui) CS.ui.eventIntro(g);
    return true;
  };

  function begin(g, a, duration) {
    a.phase = 'active'; a.dur = a.left = duration; a.kills0 = g.run.kills;
    if (a.run.hold) g.ev.hold = true;
    if (a.run.start) a.run.start(g, a);
    if (a.run.objective) a.objective = a.run.objective(g, a);
  }

  /* A choice option may turn into a timed challenge: { duration, start, tick, end, reward, fail, ... }. */
  E.challenge = (g, a, run) => { a.run = run; begin(g, a, run.duration); };

  E.choose = (g, index) => {
    const a = g.ev.active;
    if (g.state !== 'event' || !a || a.phase !== 'choice') return false;
    const o = a.options[index];
    if (!o || (o.blocked && o.blocked(g))) return false;
    g.state = 'running';
    g.player.invuln = Math.max(g.player.invuln, 1);
    if (CS.ui) CS.ui.close();
    const lines = o.run(g, a);
    if (a.phase !== 'active') {
      g.run.events++;
      finishNote(g, a, o.title || 'Decision recorded', o.line, (lines || []).filter(Boolean), true);
      clear(g);
    } else a.picked = o.label;
    return true;
  };

  function finishNote(g, a, title, line, lines, good) {
    g.ev.note = { event: a.def.name, title, line: line || '', lines, good, t: 5 };
    if (CS.ui) CS.ui.eventNote(g);
  }

  /* Everything an event owns is removed here, whatever the outcome. */
  function cleanup(g, a, result) {
    if (a.run.end) a.run.end(g, a, result);
    for (const m of Object.values(g.ev.mods)) if (m.own) delete g.ev.mods[m.id];
    g.blackout = 0;
    g.ev.hold = false;
    E.refresh(g);
  }
  function clear(g) {
    g.ev.active = null;
    g.ev.next = GAP[0] + g.rng() * GAP[1];
  }

  E.finish = (g, result) => {
    const a = g.ev.active;
    if (!a) return;
    const run = a.run;
    cleanup(g, a, result);
    if (result === 'win') {
      g.run.events++;
      const r = run.reward(g, a);
      finishNote(g, a, r.title, r.line, r.lines.filter(Boolean), true);
      CS.sfx('event_win');
    } else if (result === 'fail') {
      const r = run.fail(g, a);
      finishNote(g, a, r.title, r.line, r.lines.filter(Boolean), false);
      CS.sfx('event_fail');
    } else finishNote(g, a, 'Event postponed', 'Management has been interrupted by more senior management.', ['No reward and no penalty'], false);
    clear(g);
  };

  /* Death: drop the event without rewards or penalties. */
  E.abort = g => {
    if (!g.ev) return;
    const a = g.ev.active;
    if (a) cleanup(g, a, 'abort');
    g.ev.active = null; g.ev.note = null; g.ev.mods = {};
    g.blackout = 0;
    E.refresh(g);
    if (g.state === 'event') { g.state = 'running'; if (CS.ui) CS.ui.close(); }
  };

  E.update = (g, dt) => {
    const ev = g.ev;
    if (g.over) return;
    tickMods(g, dt);
    if (ev.note && (ev.note.t -= dt) <= 0) ev.note = null;
    const a = ev.active;
    if (!a) {
      if (g.boss) { ev.next = Math.max(ev.next, 10); return; }
      if ((ev.next -= dt) > 0) return;
      if (g.pendingLevels > 0 || g.pendingChest > 0 || g.state !== 'running') return;
      const def = E.pick(g);
      if (def) E.trigger(g, def.id); else ev.next = 4;
      return;
    }
    if (g.boss) { E.finish(g, 'interrupted'); return; }
    if (a.phase === 'intro') {
      if ((a.t -= dt) <= 0) begin(g, a, a.run.duration);
      return;
    }
    if (a.phase !== 'active') return;
    a.left -= dt;
    let result = a.run.tick ? a.run.tick(g, a, dt) : null;
    if (g.over) return;
    if (a.run.objective) a.objective = a.run.objective(g, a);
    if (!result && a.left <= 0) result = a.run.timeout ? a.run.timeout(g, a) : 'win';
    if (result) E.finish(g, result);
  };

  /* ---------- world drawing, delegated to the active event ---------- */
  const draw = key => (ctx, g) => { const a = g.ev && g.ev.active; if (a && a.phase === 'active' && a.run[key]) a.run[key](ctx, g, a); };
  E.drawFloor = draw('drawFloor');
  E.drawTop = draw('drawTop');
  E.marks = (g, out) => { const a = g.ev && g.ev.active; if (a && a.phase === 'active' && a.run.marks) a.run.marks(g, a, out); };
})(window.CS);
