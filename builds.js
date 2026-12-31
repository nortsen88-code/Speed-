/* Characters, their passives, and upgrade synergies. Plugs into the hooks the core already calls. */
(function (CS) {
  const stats = () => CS.storage.data.stats;

  CS.characters = [
    { id: 'intern', name: 'Unpaid Intern', sprite: 'intern', weapon: 'stapler',
      blurb: 'Stapler. Balanced.', passive: 'Eager to Please: +20% experience.',
      apply: s => { s.xpGain *= 1.2; } },
    { id: 'janitor', name: 'Night Janitor', sprite: 'janitor', weapon: 'mop',
      blurb: 'Mop. Tough and slow.', passive: 'Wet Floor: dashing leaves a slowing puddle.',
      need: 'Get 100 total kills', unlocked: () => stats().kills >= 100,
      apply: s => { s.maxHp += 35; s.armor += 0.08; s.speed *= 0.92; },
      onDash: g => g.zones.push({ x: g.player.x, y: g.player.y, r: 34 * g.player.stats.area, t: 3, tick: 0, dmg: 6, slow: 0.55, color: '#4aa8ff', source: 'Wet Floor' }) },
    { id: 'accountant', name: 'Creative Accountant', sprite: 'accountant', weapon: 'invoice',
      blurb: 'Returning invoices. Fragile, lands criticals.', passive: 'Kickbacks: criticals sometimes shake out Hush Money.',
      need: 'Survive 3 minutes', unlocked: () => stats().bestTime >= 180,
      apply: s => { s.crit += 0.15; s.maxHp -= 20; },
      onHit: (g, e, crit) => { if (crit && g.rng() < 0.12) g.drop('coin', e.x, e.y, 1); } },
    { id: 'hr', name: 'HR Manager', sprite: 'hr', weapon: 'binders',
      blurb: 'Orbiting binders. Builds a workforce.', passive: 'Rehire: every 12th kill returns as a temporary ally.',
      need: 'Reach level 8', unlocked: () => stats().bestLevel >= 8,
      apply: s => { s.maxHp -= 10; },
      onKill: (g, e) => {
        g.hired = (g.hired || 0) + 1;
        if (g.hired % 12 === 0) { CS.enemies.make(g, 'intern', e.x, e.y).ally = g.player.synergies.rehire ? 16 : 8; g.text(e.x, e.y - 14, 'REHIRED', '#7dff5a'); }
      } },
    { id: 'inspector', name: 'Safety Inspector', sprite: 'inspector', weapon: 'citation',
      blurb: 'Chaining citations. Quick, hits lighter.', passive: 'Surprise Visit: dashing stuns nearby enemies.',
      need: 'Get 500 total kills', unlocked: () => stats().kills >= 500,
      apply: s => { s.speed *= 1.12; s.dashCd *= 0.75; s.damage *= 0.9; },
      onDash: g => {
        const p = g.player;
        for (const e of g.enemies) if (!e.boss && !e.ally && Math.hypot(e.x - p.x, e.y - p.y) < 60) e.stunT = 1;
        g.ring(p.x, p.y, 60, '#ffd84a');
      } }
  ];
  CS.characterById = id => CS.characters.find(c => c.id === id) || CS.characters[0];
  CS.isUnlocked = c => !c.unlocked || c.unlocked();

  const hook = name => (g, ...a) => { const fn = g.player.char[name]; if (fn) fn(g, ...a); };
  CS.onDash = hook('onDash'); CS.onKill = hook('onKill'); CS.onHit = hook('onHit');

  CS.synergies = [
    { id: 'books', name: 'Cooked Books', need: ['interest', 'review'], desc: 'Criticals hit far harder.', apply: s => { s.critMult += 0.75; } },
    { id: 'toxic', name: 'Toxic Workplace', need: ['openplan', 'carbon'], desc: '+30% area.', apply: s => { s.area *= 1.3; } },
    { id: 'untouchable', name: 'Untouchable', need: ['vest', 'immunity'], desc: '15% more armor.', apply: s => { s.armor += 0.15; } },
    { id: 'flight', name: 'Flight Risk', need: ['shoes', 'excuses'], desc: 'Dash recharges much faster.', apply: s => { s.dashCd *= 0.55; s.speed *= 1.1; } },
    { id: 'automation', name: 'Full Automation', need: ['overclock', 'pingpong'], desc: 'Faster attacks, one extra ricochet.', apply: s => { s.atkSpeed *= 1.25; s.bounce += 1; } }
  ];
  CS.refreshSynergies = g => {
    const p = g.player;
    for (const y of CS.synergies) if (!p.synergies[y.id] && y.need.every(id => p.upgrades[id])) {
      p.synergies[y.id] = true;
      g.banner(y.name.toUpperCase(), y.desc);
    }
  };
  CS.applySynergyStats = (p, s) => { for (const y of CS.synergies) if (p.synergies[y.id]) y.apply(s); };
  CS.completesSynergy = (p, id) => CS.synergies.find(y => !p.synergies[y.id] && y.need.includes(id) && !p.upgrades[id] && y.need.every(n => n === id || p.upgrades[n]));
})(window.CS);
