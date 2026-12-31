/* Phase 2: new upgrades, extra synergies, weapon evolutions and archetypes. Loads after builds.js. */
(function (CS) {
  const TAU = Math.PI * 2, W = CS.combat.WEAPONS, rank = (g, id) => g.player.upgrades[id] || 0;
  const add = (id, name, rarity, max, tag, desc, flavor, apply, extra) =>
    CS.upgrades.push(Object.assign({ id, name, rarity, max, tag, desc, flavor, apply: apply || (() => {}) }, extra));

  add('audit', 'Hostile Audit', 'rare', 2, 'finance', 'Criticals explode. Needs Compound Interest.', 'Every line item detonates.', null, { available: g => rank(g, 'interest') > 0 });
  add('overtime', 'Unpaid Overtime', 'rare', 2, 'finance', '+40% damage, but -25 max HP.', 'Sleep is a competitor.', s => { s.damage *= 1.4; s.maxHp = Math.max(20, s.maxHp - 25); });
  add('smoke', 'Smoking Area', 'uncommon', 3, 'facilities', 'Drop a toxic, slowing cloud every 4s.', 'The only meeting room left.');
  add('memo', 'All-Staff Memo', 'rare', 2, 'hr', 'Periodic shockwave knocks enemies back.', 'Reply all.');
  add('hazard', 'Hazard Pay', 'rare', 2, 'safety', 'Getting hurt releases a damaging blast.', 'Paid in shrapnel.');
  add('commute', 'Commute Rage', 'uncommon', 3, 'safety', 'Dashing boosts damage and attack speed.', 'Merging aggressively.');
  add('hotdesk', 'Hot Desking', 'rare', 2, 'facilities', 'Dash recharges 30% faster, but take 10% more damage.', 'Never sit. Never heal.', s => { s.dashCd *= 0.7; s.armor -= 0.1; });
  add('bot', 'Automation Bot', 'rare', 3, 'paper', 'Deploy a stapling turret every 8s.', 'It took your job. Good.');
  add('temps', 'Temp Agency', 'epic', 2, 'hr', 'Periodically summon a temporary ally.', 'No benefits. Some teeth.');
  CS.upgradeById('pingpong').available = g => /stapler|citation/.test(g.player.weapons[0].id);
  CS.upgradeById('pingpong').desc = 'Staples ricochet; citations chain further.';

  CS.tickBuilds = (g, dt) => {
    const p = g.player, t = g.bt || (g.bt = {});
    const every = (id, secs, fn) => { const n = rank(g, id); if (!n) return; t[id] = (t[id] === undefined ? 1 : t[id]) - dt; if (t[id] <= 0) { t[id] = secs(n); fn(n); } };
    every('smoke', () => 4, n => { const big = p.synergies.biohazard ? 1.6 : 1; g.zones.push({ x: p.x, y: p.y, r: (24 + 6 * n) * p.stats.area * big, t: 3 * big, tick: 0, dmg: 4 + 3 * n, slow: 0.35, color: '#8dff3f', source: 'Smoking Area' }); });
    every('memo', n => 7 - n, n => { g.ring(p.x, p.y, 75 * p.stats.area, '#e8ece6'); g.damageRadius(p.x, p.y, 75 * p.stats.area, 14 * n, 'All-Staff Memo', 320); });
    every('temps', n => 11 - 2 * n, () => { CS.enemies.make(g, 'intern', p.x + 16, p.y).ally = p.synergies.rehire ? 16 : 8; });
    every('bot', n => 9 - n, () => g.props.push({ x: p.x, y: p.y, life: 10, cd: 0, draw: (ctx, game, q) => CS.sprites.draw(ctx, 'turret', q.x, q.y) }));
    for (const q of g.props) {
      q.life -= dt; q.cd -= dt;
      const e = q.cd <= 0 && CS.combat.nearest(g, q.x, q.y, 140);
      if (e) { q.cd = 0.6 / p.stats.atkSpeed; const a = Math.atan2(e.y - q.y, e.x - q.x); CS.combat.addProj(g, { kind: 'shard', x: q.x, y: q.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, r: 3, dmg: 9, pierce: 0, bounce: 0, life: 0.6, source: 'Automation Bot' }); }
    }
    g.props = g.props.filter(q => q.life > 0);
  };

  const dash = CS.onDash, strike = CS.onHit;
  CS.onDash = g => { dash(g); const n = rank(g, 'commute'); if (n) g.player.buffs.rage = 0.8 * n; };
  CS.onHit = (g, e, crit, source) => {
    strike(g, e, crit, source);
    const n = rank(g, 'audit');
    if (crit && n && !(g.auditAt > g.time)) { g.auditAt = g.time + 0.3; CS.combat.explode(g, e.x, e.y, 24 + 10 * n, 12 * n, 'Hostile Audit', '#ffd84a'); }
  };
  CS.onHurt = g => { const n = rank(g, 'hazard'), p = g.player; if (n) { g.ring(p.x, p.y, 65, '#d0475a'); g.damageRadius(p.x, p.y, 65, 28 * n, 'Hazard Pay', 300); } };

  const syn = (id, name, need, desc, apply, char) => CS.synergies.push({ id, name, need, desc, apply: apply || (() => {}), char });
  syn('bailout', 'Government Bailout', ['bigfail', 'parachute'], 'One extra revival.', s => { s.revive += 1; });
  syn('career', 'Promotion Track', ['lanyard'], '+1 projectile.', s => { s.projectiles += 1; }, 'intern');
  syn('biohazard', 'Biohazard Crew', ['smoke'], 'Clouds are bigger and linger.', null, 'janitor');
  syn('offshore', 'Offshore Accounts', ['interest'], 'Much harder criticals.', s => { s.critMult += 0.6; }, 'accountant');
  syn('rehire', 'Mass Rehire', ['temps'], 'Allies stay twice as long.', null, 'hr');
  syn('spot', 'Spot Check', ['shoes'], 'Dash recharges 30% faster.', s => { s.dashCd *= 0.7; }, 'inspector');
  const fits = (p, y) => !y.char || y.char === p.char.id;

  /* Evolutions replace the weapon entry; the base attack is reused so upgrades keep applying. */
  const evo = (from, to, need, def) => { W[from].evo = { to, need }; W[to] = def; };
  evo('stapler', 'nailgun', { overclock: 2, pingpong: 1 }, { name: 'Nail Gun Barrage', cd: 0.4, desc: 'Every third shot also bursts 12 nails in all directions.',
    fire(g, w) {
      if (!W.stapler.fire(g)) return false;
      w.n = (w.n || 0) + 1;
      if (w.n % 3 === 0) for (let i = 0; i < 12; i++) CS.combat.addProj(g, { kind: 'shard', x: g.player.x, y: g.player.y, vx: Math.cos(i * TAU / 12) * 260, vy: Math.sin(i * TAU / 12) * 260, r: 3, dmg: 9, pierce: 1, bounce: 0, life: 0.6, source: 'Nail Gun Barrage' });
      return true;
    } });
  evo('mop', 'buffer', { openplan: 2, dental: 1 }, { name: 'Industrial Floor Buffer', cd: 0.75, desc: 'Full-circle sweep that leaves a slowing slick.',
    fire(g) {
      const p = g.player, r = 52 * p.stats.area * p.stats.size;
      if (!CS.combat.nearest(g, p.x, p.y, r + 20)) return false;
      g.ring(p.x, p.y, r, '#4aa8ff'); g.damageRadius(p.x, p.y, r, 26, 'Floor Buffer', 230);
      for (const s of g.shots) if (Math.hypot(s.x - p.x, s.y - p.y) < r) s.life = 0;
      g.zones.push({ x: p.x, y: p.y, r: r * 0.7, t: 1.6, tick: 0, dmg: 5, slow: 0.5, color: '#4aa8ff', source: 'Floor Buffer' });
      return true;
    } });
  const shred = (g, q, e) => { if (g.projs.length < 150) for (let i = 0; i < 3; i++) { const a = g.rng() * TAU; CS.combat.addProj(g, { kind: 'shard', x: e.x, y: e.y, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, r: 3, dmg: 6, pierce: 0, bounce: 0, life: 0.35, source: 'Paper Shredder', hit: new Set([e]) }); } };
  evo('invoice', 'shredder', { interest: 2, clips: 1 }, { name: 'Paper Shredder', cd: 0.95, desc: 'Invoices tear off shards from everything they hit.',
    fire(g) { const n = g.projs.length, ok = W.invoice.fire(g); g.projs.slice(n).forEach(q => { q.onHit = shred; }); return ok; } });
  evo('binders', 'cyclone', { carbon: 1, vest: 2 }, { name: 'Compliance Cyclone', cd: 0, desc: 'A second, wider ring spins the other way and blocks shots.',
    tick(g, w, dt) {
      W.binders.tick(g, w, dt);
      const p = g.player, rad = 74 * p.stats.area * p.stats.size;
      for (let i = 0; i < 5; i++) {
        const a = -w.a * 0.7 + i * TAU / 5, x = p.x + Math.cos(a) * rad, y = p.y + Math.sin(a) * rad;
        w.pts.push([x, y]);
        for (const e of g.enemies) if (!e.dead && !e.ally && !(e.outerT > g.time) && Math.hypot(e.x - x, e.y - y) < e.r + 7) { e.outerT = g.time + 0.45; CS.combat.hit(g, e, 11, 'Compliance Cyclone', { knock: 150 }); }
        for (const s of g.shots) if (Math.hypot(s.x - x, s.y - y) < 9) s.life = 0;
      }
    }, draw: W.binders.draw });
  evo('citation', 'classaction', { clips: 2, shoes: 1 }, { name: 'Class Action', cd: 0.78, desc: 'Every cited target bursts, damaging bystanders.',
    fire(g) {
      const n = g.fx.length, ok = W.citation.fire(g);
      for (const f of g.fx.slice(n).filter(f => f.kind === 'bolt')) { f.color = '#ffd84a'; g.ring(f.x2, f.y2, 24, '#ffd84a'); g.damageRadius(f.x2, f.y2, 24 * g.player.stats.area, 8, 'Class Action', 90); }
      return ok;
    } });
  const BASE = { stapler: 'Rapid single-target staples.', mop: 'Wide swing that swats projectiles.', invoice: 'Piercing boomerang paperwork.', binders: 'Orbiting shields.', citation: 'Lightning that jumps between targets.' };
  for (const k in BASE) W[k].desc = BASE[k];

  CS.evolves = (p, id) => { const e = W[p.weapons[0].id].evo; return !!e && (p.upgrades[id] || 0) < (e.need[id] || 0) && Object.entries(e.need).every(([k, n]) => (p.upgrades[k] || 0) + (k === id ? 1 : 0) >= n); };
  CS.refreshSynergies = g => {
    const p = g.player, w = p.weapons[0], e = W[w.id].evo;
    for (const y of CS.synergies) if (fits(p, y) && !p.synergies[y.id] && y.need.every(id => p.upgrades[id])) {
      p.synergies[y.id] = true; CS.storage.data.stats.synergies[y.id] = 1; CS.storage.save();
      g.banner(y.name.toUpperCase(), y.desc);
    }
    if (e && Object.entries(e.need).every(([k, n]) => (p.upgrades[k] || 0) >= n)) { w.id = e.to; g.banner('WEAPON EVOLVED', W[e.to].name); }
  };
  CS.completesSynergy = (p, id) => CS.synergies.find(y => fits(p, y) && !p.synergies[y.id] && y.need.includes(id) && !p.upgrades[id] && y.need.every(n => n === id || p.upgrades[n]));

  CS.archetypes = [
    { name: 'Critical damage', ids: ['review', 'interest', 'clips', 'audit', 'overtime'], tip: 'Strong burst, fragile. Stack crit chance, then keep your distance.' },
    { name: 'Area control', ids: ['openplan', 'carbon', 'note', 'smoke', 'memo'], tip: 'Clears crowds, weaker on single elites. Lead enemies through clouds.' },
    { name: 'Defensive survival', ids: ['dental', 'vest', 'tears', 'immunity', 'parachute', 'bigfail', 'hazard'], tip: 'Hard to kill, slow to kill. Trade hits on your terms.' },
    { name: 'High mobility', ids: ['shoes', 'excuses', 'commute', 'hotdesk'], tip: 'Dash constantly. Damage and safety both fall off if you stand still.' },
    { name: 'Summoning and automation', ids: ['overclock', 'pingpong', 'bot', 'temps'], tip: 'Helpers pile up over time; slow start. Keep moving between turrets.' }
  ];
  CS.archetype = p => {
    const best = CS.archetypes.map(a => [a.ids.reduce((n, id) => n + (p.upgrades[id] || 0), 0), a]).sort((a, b) => b[0] - a[0])[0];
    return best[0] >= 2 ? best[1] : { name: 'Undecided', tip: 'Take two upgrades that pull the same way.' };
  };
})(window.CS);
