/* Upgrade catalogue, rarity tiers and the level-up roller. */
(function (CS) {
  CS.RARITY = {
    common: { name: 'Common', weight: 60, color: '#b9b5cf' },
    uncommon: { name: 'Uncommon', weight: 40, color: '#7dff5a' },
    rare: { name: 'Rare', weight: 28, color: '#4aa8ff' },
    epic: { name: 'Epic', weight: 10, color: '#c677ff' },
    legendary: { name: 'Legendary', weight: 2.5, color: '#ffc53d' }
  };

  const U = (id, name, rarity, max, tag, desc, flavor, apply, extra) =>
    Object.assign({ id, name, rarity, max, tag, desc, flavor, apply: apply || function () {} }, extra);

  CS.upgrades = [
    U('overclock', 'Overclocked Stapler', 'common', 5, 'paper', '+16% attack speed.',
      'The warranty is now a historical document.', s => { s.atkSpeed *= 1.16; }),
    U('review', 'Performance Review', 'common', 5, 'finance', '+16% damage.',
      '"Exceeds expectations" (of violence).', s => { s.damage *= 1.16; }),
    U('shoes', 'Ergonomic Shoes', 'common', 4, 'safety', '+9% movement speed.',
      'Approved for fleeing.', s => { s.speed *= 1.09; }),
    U('dental', 'Dental Plan', 'common', 5, 'safety', '+20 max HP and heal 30.',
      'Covers exactly one tooth.', s => { s.maxHp += 20; }, { onPick: g => g.player.heal(30) }),
    U('vest', 'Business Casual Armor', 'common', 4, 'safety', 'Take 8% less damage.',
      'It is a fleece vest. It believes in itself.', s => { s.armor += 0.08; }),
    U('openplan', 'Open Floor Plan', 'common', 4, 'facilities', '+18% attack area and reach.',
      'No walls. No privacy. No escape.', s => { s.area *= 1.18; }),
    U('expense', 'Expense Account', 'common', 3, 'finance', '+35% pickup range, +12% Hush Money.',
      'Lunch with "a client" (a mirror).', s => { s.pickup *= 1.35; s.coinGain *= 1.12; }),
    U('lanyard', 'Synergy Lanyard', 'common', 3, 'hr', '+14% experience.',
      'Now you look like you know things.', s => { s.xpGain *= 1.14; }),

    U('carbon', 'Carbon Copy', 'rare', 3, 'paper', '+1 projectile, swing or orbiter.',
      'Everyone is CC\'d. Everyone.', s => { s.projectiles += 1; }),
    U('clips', 'Sharpened Paperclips', 'rare', 3, 'paper', '+1 pierce or chain jump. +6% damage.',
      'It looks like you are trying to stab. Need help?', s => { s.pierce += 1; s.damage *= 1.06; }),
    U('tears', 'Shareholder Tears', 'rare', 3, 'finance', 'Kills have a 7% chance to heal 2 HP.',
      'Ethically sourced from a bad quarter.', s => { s.healKill += 0.07; }),
    U('excuses', 'Premium Excuses', 'rare', 3, 'hr', '9% chance to ignore any hit entirely.',
      '"My grandma is having my car."', s => { s.dodge += 0.09; }),
    U('interest', 'Compound Interest', 'rare', 4, 'finance', '+10% critical hit chance.',
      'Albert Einstein never said this.', s => { s.crit += 0.1; }),
    U('note', 'Passive-Aggressive Note', 'rare', 2, 'hr', 'Hits slow enemies. Stacks slow harder.',
      '"Per my last stab..."', s => { s.slowHit += 0.25; }),
    U('pingpong', 'Internal Bounce', 'rare', 2, 'paper', 'Projectiles ricochet to another enemy.',
      'Forwarded, forwarded, forwarded.', s => { s.bounce += 1; }),

    U('plan', 'Five-Year Plan', 'epic', 1, 'finance', '+5% damage every 20 seconds, for the rest of the run.',
      'Year one: survive. Years two to five: TBD.', s => { s.plan = 1; }),
    U('immunity', 'Corporate Immunity', 'epic', 2, 'safety', 'A shield blocks one hit. Recharges every 14s (9s at rank 2).',
      'Legally, that punch happened to a subsidiary.', s => { s.shield += 1; }),
    U('parachute', 'Golden Parachute', 'epic', 1, 'finance', 'Once per run, return from death at 50% HP.',
      'Failing upward, literally.', s => { s.revive += 1; }),

    U('bigfail', 'Too Big To Fail', 'legendary', 1, 'finance', 'Grow huge. +80 max HP, and your body crushes anything it touches.',
      'The government will bail you out personally.', s => { s.size *= 1.45; s.maxHp += 80; s.ram += 45; },
      { onPick: g => g.player.heal(80) })
  ];

  CS.upgradeById = id => CS.upgrades.find(u => u.id === id);

  /* Weighted pick without replacement. "luck" nudges the higher tiers upward as the run goes on. */
  CS.rollUpgrades = function (game, count, minRarity) {
    const p = game.player;
    const order = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
    const floor = minRarity ? order.indexOf(minRarity) : 0;
    let pool = CS.upgrades.filter(u => (p.upgrades[u.id] || 0) < u.max && (!u.available || u.available(game)));
    const strong = pool.filter(u => order.indexOf(u.rarity) >= floor);
    if (strong.length >= count) pool = strong;
    const out = [];
    const luck = 1 + Math.min(1.5, p.level / 20);
    while (out.length < count && pool.length) {
      const present = {};
      pool.forEach(u => { present[u.rarity] = (present[u.rarity] || 0) + 1; });
      const weights = pool.map(u => {
        const boost = u.rarity === 'epic' || u.rarity === 'legendary' ? luck : 1;
        let w = CS.RARITY[u.rarity].weight * boost / present[u.rarity];
        if (CS.completesSynergy && CS.completesSynergy(p, u.id)) w *= 1.8;
        return w;
      });
      let r = game.rng() * weights.reduce((a, b) => a + b, 0), i = 0;
      while (i < pool.length - 1 && (r -= weights[i]) > 0) i++;
      out.push(pool[i]);
      pool.splice(i, 1);
    }
    return out;
  };
})(window.CS);
