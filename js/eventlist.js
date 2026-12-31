/* Phase 4: the 18 events. Add one by calling CS.events.add({...}); see HANDOFF.md for the shape. */
(function (CS) {
  const E = CS.events, give = E.give, TAU = Math.PI * 2, clamp = CS.clamp;
  const temp = (g, label, fx, good) => E.addMod(g, 'ev_now', { label, fx, good, own: true });
  const linger = (g, id, label, secs, fx, good) => E.addMod(g, id, { label, t: secs, fx, good });
  const run = (g, id, label, fx, cap, good) => E.addMod(g, id, { label, fx, cap: cap || 1, good: good !== false });
  const out = (title, line, ...lines) => ({ title, line, lines });
  const taken = (g, id) => E.stacks(g, id) > 0 ? 'Already signed this run' : null;
  const left = a => Math.ceil(a.left) + 's left';
  const hit = (g, dmg, from) => g.player.takeDamage(dmg * g.dmgScale(), from);
  /* A point inside the arena, at least `min` from the player where space allows. */
  function spot(g, min, max, margin) {
    const p = g.player, m = margin || 40;
    let x = p.x, y = p.y;
    for (let i = 0; i < 24; i++) {
      const a = g.rng() * TAU, d = min + g.rng() * (max - min);
      x = clamp(p.x + Math.cos(a) * d, m, g.W - m); y = clamp(p.y + Math.sin(a) * d, m + 8, g.H - m);
      if (Math.hypot(x - p.x, y - p.y) >= min) break;
    }
    return { x, y };
  }
  function disc(ctx, x, y, r, color, alpha, dashed) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fill();
    ctx.globalAlpha = 0.95; ctx.strokeStyle = color; ctx.lineWidth = 2; if (dashed) ctx.setLineDash([6, 4]); ctx.stroke();
    ctx.restore();
  }
  function bar(ctx, e, color) {
    const y = e.y - 9 * (e.def.scale || 1) - 6;
    ctx.fillStyle = '#0b0812'; ctx.fillRect(e.x - 12, y, 24, 4);
    ctx.fillStyle = color; ctx.fillRect(e.x - 11, y + 1, 22 * Math.max(0, e.hp / e.maxHp), 2);
  }

  /* ================= A. CORPORATE ================= */
  E.add({
    id: 'teambuilding', cat: 'corporate', name: 'Mandatory Team Building', rarity: 'common', cooldown: 180, minTime: 25, duration: 22, span: 26,
    who: 'Management', desc: ['Management believes morale is low. Management has therefore introduced additional enemies.',
      'Today we build trust. You will fall backwards. Nobody has agreed to catch you.'],
    notice: 'Participation is voluntary in the sense that the doors are locked.',
    terms: () => ({ effect: 'Enemies 30% faster, hit 15% harder and arrive 25% more often.', reward: 'Survive: upgrade memo, $15 and a collectible.' }),
    start: g => temp(g, 'Trust falls: enemies faster, stronger', { enemySpeed: 1.3, hurt: 1.15, spawn: 1.25 }),
    objective: (g, a) => 'Survive the exercise',
    reward: g => out('Employee of the Month: Nobody Else Survived', 'The plaque has a photo of someone else.', give.memo(g), give.coins(g, 15), give.hat(g, 'hat_party'))
  });

  E.add({
    id: 'review', cat: 'corporate', name: 'Surprise Performance Review', rarity: 'common', cooldown: 190, minTime: 40, duration: 30, span: 34,
    who: 'Your Reviewer', desc: ['Your review is now. Your goals were set retroactively.',
      'We measure what matters. Today, what matters is a number we just made up.'],
    notice: 'The target is benchmarked against your own average, which is the cruellest available method.',
    setup: (g, a) => { a.data.target = Math.max(10, Math.round(g.run.kills / Math.max(1, g.time) * 30)); },
    terms: (g, a) => ({ effect: 'Eliminate ' + a.data.target + ' staff in 30s. Extra staff are provided.',
      reward: '125%: upgrade memo and $15. 100%: XP and $12. 60%: $6. Below 60%: -10% damage for 20s.' }),
    start: g => temp(g, 'Under review', { spawn: 1.3 }),
    objective: (g, a) => 'KPI ' + (g.run.kills - a.kills0) + ' / ' + a.data.target,
    timeout: (g, a) => (g.run.kills - a.kills0) >= a.data.target * 0.6 ? 'win' : 'fail',
    reward(g, a) {
      const r = (g.run.kills - a.kills0) / a.data.target;
      if (r >= 1.25) return out('Rating: Exceeds Expectations', 'Your reward for excellence is higher expectations.', give.memo(g), give.coins(g, 15));
      if (r >= 1) return out('Rating: Meets Expectations', 'Adequate. We will be having it framed.', give.xp(g, 0.75), give.coins(g, 12));
      return out('Rating: Partially Meets', 'There is room for growth. There is no budget for it.', give.coins(g, 6));
    },
    fail(g) {
      linger(g, 'pip', 'Improvement plan: -10% damage', 20, { damage: 0.9 });
      return out('Rating: Needs Improvement', 'You have been enrolled in a Performance Improvement Plan.', '-10% damage for 20s');
    }
  });

  const CUTS = [
    { id: 'stationery', name: 'stationery', cut: { atkSpeed: 0.75 }, cutText: '-25% attack speed', back: { atkSpeed: 1.08 }, backText: '+8% attack speed' },
    { id: 'travel', name: 'travel', cut: { dashCd: 1.7 }, cutText: 'dash recharges 70% slower', back: { dashCd: 0.92 }, backText: '8% faster dash recharge' },
    { id: 'space', name: 'office space', cut: { area: 0.75 }, cutText: '-25% attack area', back: { area: 1.08 }, backText: '+8% attack area' },
    { id: 'mail', name: 'mail room', cut: { pickup: 0.4 }, cutText: '-60% pickup range', back: { pickup: 1.25 }, backText: '+25% pickup range' }
  ];
  const canBack = (g, c) => E.stacks(g, 'back_' + c.id) < 2;
  E.add({
    id: 'budget', cat: 'corporate', name: 'Budget Cuts', rarity: 'common', cooldown: 170, minTime: 25, duration: 22, span: 26,
    who: 'Finance', desc: ['We have found savings. They were attached to you.',
      'To protect jobs, we are cutting everything that helps you do yours.'],
    notice: 'Executive bonuses are unaffected, as a matter of principle.',
    setup: (g, a) => { a.data.c = E.pickLine(g, CUTS); },
    terms: (g, a) => ({ effect: 'The ' + a.data.c.name + ' budget is cut: ' + a.data.c.cutText + '.',
      reward: 'Survive: ' + (canBack(g, a.data.c) ? 'permanent ' + a.data.c.backText : '$15 (back pay already maxed)') + ' and XP.' }),
    start: (g, a) => temp(g, 'Budget cut: ' + a.data.c.cutText, a.data.c.cut),
    objective: () => 'Survive the fiscal period',
    reward(g, a) {
      const c = a.data.c;
      let comp;
      if (canBack(g, c)) { run(g, 'back_' + c.id, 'Back pay: ' + c.backText, c.back, 2); comp = 'Permanent this run: ' + c.backText; }
      else comp = give.coins(g, 15);
      return out('Severance Without The Severing', 'A portion of what we took has been returned as a gift.', comp, give.xp(g, 0.5));
    }
  });

  E.add({
    id: 'overtime', cat: 'corporate', name: 'Mandatory Overtime', rarity: 'common', cooldown: 180, minTime: 45, duration: 28, span: 32,
    who: 'Your Manager', desc: ['Nobody goes home until the work is done. The work is them.',
      'Great news: your evening has been acquired.'],
    notice: 'Overtime is paid in exposure. Specifically, exposure to the staff.',
    terms: () => ({ effect: 'Staff arrive 70% more often. XP is worth 50% more while it lasts.', reward: 'Survive: $10, plus $1 per 5 kills, and heal 25%.' }),
    start: g => temp(g, 'Overtime: more staff, +50% XP', { spawn: 1.7, xp: 1.5 }),
    objective: (g, a) => 'Overtime kills: ' + (g.run.kills - a.kills0),
    reward: (g, a) => out('Time and a Half, Minus the Time', 'Your timesheet has been rounded down to zero.', give.coins(g, 10 + Math.floor((g.run.kills - a.kills0) / 5)), give.heal(g, 0.25))
  });

  const SHUFFLES = [
    { good: '+35% damage', bad: '-15% move speed', fx: { damage: 1.35, speed: 0.85 } },
    { good: '+25% move speed', bad: '-15% damage', fx: { speed: 1.25, damage: 0.85 } },
    { good: '+40% attack area', bad: '-20% attack speed', fx: { area: 1.4, atkSpeed: 0.8 } },
    { good: '+1 projectile, swing or orbiter', bad: '-25% damage', fx: { projectiles: 1, damage: 0.75 } }
  ];
  E.add({
    id: 'restructure', cat: 'corporate', name: 'Corporate Restructuring', rarity: 'uncommon', cooldown: 210, minTime: 35, duration: 28, span: 32,
    who: 'A Consultant', desc: ['Your role has changed. Your desk has not. Your desk is gone.',
      'We have moved some boxes on the org chart. You were in one of them.'],
    notice: 'All changes are temporary, like your colleagues.',
    setup: (g, a) => { a.data.s = E.pickLine(g, SHUFFLES); },
    terms: (g, a) => ({ effect: a.data.s.good + ', but ' + a.data.s.bad + '.', reward: 'Survive: XP and $8.' }),
    start: (g, a) => temp(g, a.data.s.good + ' / ' + a.data.s.bad, a.data.s.fx),
    objective: () => 'Adapt to your new role',
    reward: g => out('Change Champion (Unpaid)', 'The old structure returns. It was consultants all along.', give.xp(g, 0.6), give.coins(g, 8))
  });

  /* ================= B. ENCOUNTERS (choices) ================= */
  E.add({
    id: 'accountant', cat: 'encounter', name: 'The Suspicious Accountant', rarity: 'uncommon', cooldown: 200, minTime: 45, span: 0,
    who: 'Suspicious Accountant', desc: ['"I can move some numbers around. Some of the numbers are your organs."',
      '"This conversation is off the books. So is my licence."'],
    notice: 'Past performance does not guarantee you will keep your kneecaps.',
    choices: () => [
      { label: 'Sell him some lung', gain: 'Upgrade memo and $20.', cost: '-20 max HP for this run.',
        blocked: g => taken(g, 'soldlung') || (g.player.stats.maxHp <= 50 ? 'Not enough lung left' : null),
        line: '"Pleasure. Do not ask where it is going."',
        run: g => { run(g, 'soldlung', 'Sold some lung: -20 max HP', { maxHp: -20 }, 1, false); return [give.memo(g), give.coins(g, 20), '-20 max HP']; } },
      { label: 'Buy a tax shelter ($30)', gain: '+10% critical chance for this run.', cost: '$30 Hush Money.',
        blocked: g => taken(g, 'shelter') || (g.run.coins < 30 ? 'Needs $30' : null),
        line: '"It is a shelter in the sense that you can hide in it."',
        run: g => { E.money(g, 30); run(g, 'shelter', 'Tax shelter: +10% critical chance', { crit: 0.1 }); return ['-$30 Hush Money', '+10% critical chance']; } },
      { label: 'Report him', gain: '$8 finder\'s fee.', cost: 'He audits you: -50% pickup range for 20s.',
        line: '"Fine. Let us look at YOUR receipts."',
        run: g => { linger(g, 'audited', 'Being audited: -50% pickup range', 20, { pickup: 0.5 }); return [give.coins(g, 8), '-50% pickup range for 20s']; } }
    ]
  });

  E.add({
    id: 'hr', cat: 'encounter', name: 'The HR Representative', rarity: 'common', cooldown: 190, minTime: 30, span: 0,
    who: 'HR Representative', desc: ['"Just a tiny contract. The font is small because the consequences are large."',
      '"We care about your wellbeing. Please sign here to waive it."'],
    notice: 'By reading this sentence you have agreed to the previous sentence.',
    choices: () => [
      { label: 'Sign the Wellness Waiver', gain: '+20% damage for this run.', cost: 'Take 15% more damage for this run.',
        blocked: g => taken(g, 'waiver'), line: '"Wonderful. Your wellness is now legally somebody else."',
        run: g => { run(g, 'waiver', 'Wellness Waiver: +20% damage, take +15%', { damage: 1.2, hurt: 1.15 }); return ['+20% damage', 'You take 15% more damage']; } },
      { label: 'Sign in disappearing ink', gain: '30s: +30% move speed, faster dash.', cost: '30s: -30% experience.',
        line: '"I will pretend I did not see that. Briefly."',
        run: g => { linger(g, 'ink', 'Disappearing ink: faster, -30% XP', 30, { speed: 1.3, dashCd: 0.65, xpGain: 0.7 }, true); return ['+30% move speed and faster dash for 30s', '-30% experience for 30s']; } },
      { label: 'Refuse to sign', gain: 'XP worth 60% of a level.', cost: 'Staff move 20% faster for 20s.',
        line: '"That is going in your file. Your file is now sentient."',
        run: g => { linger(g, 'attitude', 'Bad attitude: staff 20% faster', 20, { enemySpeed: 1.2 }); return [give.xp(g, 0.6), 'Staff 20% faster for 20s']; } }
    ]
  });

  E.add({
    id: 'intern', cat: 'encounter', name: 'The Intern', rarity: 'common', cooldown: 200, minTime: 30, span: 24,
    who: 'The Intern', desc: ['"So... I replied-all. To the building. With a calendar invite."',
      '"I pressed the red button because nobody told me not to press the red button."'],
    notice: 'The intern is not insured. Neither is anything near the intern.',
    choices: () => [
      { label: 'Help him clean it up', gain: 'Upgrade memo, heal 20% and a collectible.', cost: '14 invitees arrive now. Survive 20s.',
        run(g, a) {
          E.challenge(g, a, {
            duration: 20,
            start(x) {
              const p = x.player;
              for (let i = 0; i < 14; i++) CS.enemies.make(x, i % 4 === 3 ? x.pickType() : 'intern', clamp(p.x + Math.cos(i * TAU / 14) * 190, 16, x.W - 16), clamp(p.y + Math.sin(i * TAU / 14) * 190, 24, x.H - 16));
            },
            objective: () => 'Survive the invitees',
            reward: x => out('Mentor of the Year (Nominee)', '"You are the first person to help me. I will ruin your life again soon."', give.memo(x), give.heal(x, 0.2), give.hat(x, 'hat_cone'))
          });
        } },
      { label: 'Take credit for his work', gain: '+1 level now.', cost: 'The printer he broke comes for you.',
        line: '"Oh. Okay. That is also what my last supervisor did."',
        run(g) {
          const s = spot(g, 140, 180), e = CS.enemies.make(g, 'printer', s.x, s.y);
          e.hp *= 2; e.maxHp = e.hp; e.elite = true;
          return [give.level(g), 'A double-strength Possessed Printer has arrived'];
        } }
    ]
  });

  E.add({
    id: 'assistant', cat: 'encounter', name: "The CEO's Assistant", rarity: 'uncommon', cooldown: 210, minTime: 50, span: 0,
    who: "CEO's Assistant", desc: ['"He has noticed you. I am so sorry."',
      '"I have an opportunity. I am contractually unable to say what kind."'],
    notice: 'This offer expires when you do.',
    choices: () => [
      { label: 'Attend the Leadership Seminar', gain: 'After it: +15% attack speed for this run.', cost: 'For 25s: -35% attack speed.',
        blocked: g => taken(g, 'seminar') || (g.ev.mods.seminar_now ? 'Already attending' : null),
        run(g, a) {
          E.challenge(g, a, {
            duration: 25,
            start: x => temp(x, 'Leadership Seminar: -35% attack speed', { atkSpeed: 0.65 }),
            objective: (x, b) => 'Sit through it: ' + left(b),
            reward: x => { run(x, 'seminar', 'Certified Leader: +15% attack speed', { atkSpeed: 1.15 }); return out('Certificate of Attendance', 'You learned that leadership is a journey. Mostly to the exit.', '+15% attack speed for this run'); }
          });
        } },
      { label: 'Accept the express promotion', gain: '+1 level now.', cost: '-15 max HP for this run.',
        blocked: g => E.stacks(g, 'promoted') >= 2 ? 'No higher rung available' : g.player.stats.maxHp <= 45 ? 'You would not survive it' : null,
        line: '"Congratulations. Your salary remains a rumour."',
        run: g => { run(g, 'promoted', 'Express promotion: -15 max HP', { maxHp: -15 }, 2, false); return [give.level(g), '-15 max HP']; } },
      { label: 'Decline with a thank-you card', gain: '$12 gift card from petty cash.', cost: 'She remembers: take 10% more damage for 20s.',
        line: '"How thoughtful. I will file it under Enemies."',
        run: g => { linger(g, 'snubbed', 'Snubbed the office: take +10% damage', 20, { hurt: 1.1 }); return [give.coins(g, 12), 'Take 10% more damage for 20s']; } }
    ]
  });

  /* ================= C. ARENA ================= */
  E.add({
    id: 'outage', cat: 'arena', name: 'Power Outage', rarity: 'uncommon', cooldown: 190, minTime: 40, duration: 20, span: 24,
    who: 'Facilities', desc: ['The electricity bill has been restructured.',
      'To save power, we have removed all of it.'],
    notice: 'Please continue to fight responsibly in the dark.',
    terms: () => ({ effect: 'The lights go out. You see only what is close. XP is worth 75% more.', reward: 'Survive: $15 and XP.' }),
    start: g => temp(g, 'Lights out: +75% XP', { xp: 1.75 }),
    tick: g => { g.blackout = 1; },
    objective: () => 'Wait for the lights',
    drawTop(ctx, g) {
      /* Watching eyes keep the darkness readable. */
      const p = g.player;
      for (const e of g.enemies) if (!e.dead && !e.ally && Math.hypot(e.x - p.x, e.y - p.y) > 70) {
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect((e.x - 3) | 0, (e.y - 4) | 0, 2, 2); ctx.fillRect((e.x + 1) | 0, (e.y - 4) | 0, 2, 2);
      }
    },
    reward: g => out('Night Shift Allowance', 'The lights return. You liked it better before.', give.coins(g, 15), give.xp(g, 0.5))
  });

  E.add({
    id: 'evac', cat: 'arena', name: 'Emergency Evacuation', rarity: 'uncommon', cooldown: 180, minTime: 30, duration: 16, span: 20,
    who: 'Fire Warden', desc: ['This is not a drill. It was budgeted as a drill, which is worse.',
      'Proceed calmly to the exit. Running is permitted if it looks calm.'],
    notice: 'The assembly point is a concept.',
    setup: (g, a) => { a.data.exit = spot(g, 230, 300, 60); a.data.stay = 0; },
    terms: () => ({ effect: 'Reach the green EXIT and stand in it for 1.5s, within 16s.', reward: 'Make it: $20, XP and a collectible. Miss it: lose 25% of max HP.' }),
    tick(g, a, dt) {
      const p = g.player, x = a.data.exit;
      a.data.stay = Math.hypot(p.x - x.x, p.y - x.y) < 34 ? a.data.stay + dt : 0;
      return a.data.stay >= 1.5 ? 'win' : null;
    },
    timeout: () => 'fail',
    objective: (g, a) => a.data.stay > 0 ? 'Hold the exit...' : 'Get to the EXIT',
    marks: (g, a, m) => m.push([a.data.exit.x, a.data.exit.y, '#7dff5a']),
    drawFloor: (ctx, g, a) => disc(ctx, a.data.exit.x, a.data.exit.y, 34, '#7dff5a', 0.22 + a.data.stay * 0.3),
    drawTop(ctx, g, a) {
      const x = a.data.exit;
      disc(ctx, x.x, x.y, 34, '#7dff5a', 0.05, true);
      CS.pixelText(ctx, 'EXIT', x.x, x.y - 48, '#7dff5a', 2);
    },
    reward: g => out('Fire Safety Champion', 'There was no fire. There is a hat.', give.coins(g, 20), give.xp(g, 0.5), give.hat(g, 'hat_hard')),
    fail(g) {
      g.player.invuln = 0;
      const landed = g.player.takeDamage(g.player.stats.maxHp * 0.25, 'Failure to evacuate');
      return out('Unaccounted For', 'Your absence from the assembly point has been noted.', landed ? 'Took a hit worth 25% of max HP' : 'Your defences absorbed the penalty');
    }
  });

  E.add({
    id: 'lockdown', cat: 'arena', name: 'Security Lockdown', rarity: 'uncommon', cooldown: 200, minTime: 45, duration: 20, span: 24, hold: true,
    who: 'Security', desc: ['A threat has been detected inside the building. It is you.',
      'Nobody in or out. The staff have badges. You do not.'],
    notice: 'Lasers are calibrated to stop employees and permit managers.',
    terms: () => ({ effect: 'Laser walls box you in for 20s. Staff walk straight through.', reward: 'Survive: upgrade memo and $10.' }),
    start(g, a) {
      const p = g.player, w = 320, h = 270;
      a.data.box = { x: clamp(p.x - w / 2, 14, g.W - 14 - w), y: clamp(p.y - h / 2, 22, g.H - 14 - h), w, h };
      temp(g, 'Lockdown: no leaving', { spawn: 1.15 });
    },
    tick(g, a) {
      const p = g.player, b = a.data.box;
      p.x = clamp(p.x, b.x + p.r, b.x + b.w - p.r); p.y = clamp(p.y, b.y + p.r, b.y + b.h - p.r);
    },
    objective: () => 'Survive inside the box',
    drawTop(ctx, g, a) {
      const b = a.data.box;
      ctx.save(); ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 3; ctx.setLineDash([12, 4]); ctx.lineDashOffset = -g.time * 30;
      ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.restore();
    },
    reward: g => out('Cleared By Security', 'You have been searched and found to contain nothing of value.', give.memo(g), give.coins(g, 10))
  });

  E.add({
    id: 'vent', cat: 'arena', name: 'Broken Ventilation', rarity: 'common', cooldown: 180, minTime: 30, duration: 22, span: 26,
    who: 'Facilities', desc: ['The air is now opinionated.',
      'Ventilation is down. Please breathe on your own time.'],
    notice: 'Lung Inc. reserves all rights to the gas and may bill you for it.',
    terms: () => ({ effect: 'Toxic clouds form near you after a warning ring. They poison you AND staff.', reward: 'Survive: XP and $8. Lure staff in for easy kills.' }),
    setup: (g, a) => { a.data.gas = []; a.data.t = 0; },
    tick(g, a, dt) {
      const p = g.player;
      if ((a.data.t -= dt) <= 0) {
        a.data.t = 1.6;
        a.data.gas.push({ x: clamp(p.x + (g.rng() - 0.5) * 150, 40, g.W - 40), y: clamp(p.y + (g.rng() - 0.5) * 150, 50, g.H - 40), r: 36, warn: 1.1, t: 5, tick: 0 });
      }
      for (const c of a.data.gas) {
        if (c.warn > 0) { c.warn -= dt; continue; }
        c.t -= dt;
        if (Math.hypot(p.x - c.x, p.y - c.y) < c.r) hit(g, 7, 'Office air');
        if ((c.tick -= dt) <= 0) {
          c.tick = 0.5;
          for (const e of g.enemies.slice()) if (!e.dead && !e.ally && Math.hypot(e.x - c.x, e.y - c.y) < c.r + e.r) CS.combat.hit(g, e, 9, 'Broken Ventilation', { quiet: true, noCrit: true });
        }
      }
      a.data.gas = a.data.gas.filter(c => c.t > 0);
    },
    objective: () => 'Do not inhale',
    drawFloor(ctx, g, a) { for (const c of a.data.gas) if (c.warn <= 0) disc(ctx, c.x, c.y, c.r, '#b5d943', Math.min(0.45, c.t * 0.4)); },
    drawTop(ctx, g, a) { for (const c of a.data.gas) disc(ctx, c.x, c.y, c.r, c.warn > 0 ? '#ffffff' : '#b5d943', c.warn > 0 ? 0.12 : 0.06, c.warn > 0); },
    reward: g => out('Certificate of Continued Breathing', 'Air quality has returned to merely illegal.', give.xp(g, 0.6), give.coins(g, 8))
  });

  E.add({
    id: 'inspection', cat: 'arena', name: 'Corporate Inspection', rarity: 'uncommon', cooldown: 200, minTime: 40, duration: 22, span: 26,
    who: 'Inspector', desc: ['Head office is visiting. Try to look like someone who works here.',
      'An inspector has arrived with a clipboard and a moving spotlight. Only one is standard.'],
    notice: 'Being seen working counts. Working does not.',
    setup(g, a) { const p = g.player; a.data = { x: p.x, y: p.y, a: g.rng() * TAU, ox: p.x, oy: p.y, seen: 0, total: 0 }; },
    terms: () => ({ effect: 'Stay in the moving spotlight for at least half of the 22s.',
      reward: 'Pass: $20, XP and a collectible. Fail: lose 30% of your Hush Money and 10% damage for 20s.' }),
    tick(g, a, dt) {
      const d = a.data, p = g.player;
      d.x += Math.cos(d.a) * 34 * dt; d.y += Math.sin(d.a) * 34 * dt;
      if (Math.hypot(d.x - d.ox, d.y - d.oy) > 130) d.a = Math.atan2(d.oy - d.y, d.ox - d.x) + (g.rng() - 0.5) * 1.6;
      d.x = clamp(d.x, 80, g.W - 80); d.y = clamp(d.y, 90, g.H - 80);
      d.total += dt; d.inside = Math.hypot(p.x - d.x, p.y - d.y) < 66; if (d.inside) d.seen += dt;
    },
    timeout: (g, a) => a.data.seen >= a.run.duration * 0.5 ? 'win' : 'fail',
    objective: (g, a) => 'Seen working: ' + Math.min(100, Math.round(a.data.seen / (a.run.duration * 0.5) * 100)) + '% of quota',
    marks: (g, a, m) => m.push([a.data.x, a.data.y, '#ffd84a']),
    drawFloor: (ctx, g, a) => disc(ctx, a.data.x, a.data.y, 66, '#ffd84a', 0.16),
    drawTop: (ctx, g, a) => disc(ctx, a.data.x, a.data.y, 66, a.data.inside ? '#ffd84a' : '#ffffff', 0.05, true),
    reward: g => out('Inspection Passed', 'The inspector saw what he wanted to see, which was nothing.', give.coins(g, 20), give.xp(g, 0.4), give.hat(g, 'hat_visor')),
    fail(g) {
      linger(g, 'cited', 'Failed inspection: -10% damage', 20, { damage: 0.9 });
      return out('Inspection Failed', 'You were not visibly productive. The fine is visibly productive.', E.fine(g, 0.3), '-10% damage for 20s');
    }
  });

  E.add({
    id: 'malfunction', cat: 'arena', name: 'Equipment Malfunction', rarity: 'uncommon', cooldown: 180, minTime: 35, span: 34,
    who: 'IT Support', desc: ['Your weapon is making a noise it was not designed to make.',
      '"Have you tried turning it off and never turning it on again?"'],
    notice: 'Your ticket number is 1 of 1. Estimated response: never.',
    choices: () => [
      { label: 'Kick it until it works harder', gain: '30s: +1 projectile and +35% attack speed. Then $20.', cost: 'Sparks erupt under your feet. Move or be shocked.',
        run(g, a) {
          E.challenge(g, a, {
            duration: 30,
            start(x, b) { b.data = { sparks: [], t: 2 }; temp(x, 'Overclocked: +1 projectile, +35% attack speed', { projectiles: 1, atkSpeed: 1.35 }, true); },
            tick(x, b, dt) {
              const p = x.player;
              if ((b.data.t -= dt) <= 0) { b.data.t = 3; b.data.sparks.push({ x: p.x, y: p.y, warn: 1 }); }
              for (const s of b.data.sparks) if ((s.warn -= dt) <= 0) {
                x.ring(s.x, s.y, 34, '#4aa8ff'); CS.sfx('zap');
                if (Math.hypot(p.x - s.x, p.y - s.y) < 34) hit(x, 14, 'A faulty appliance');
              }
              b.data.sparks = b.data.sparks.filter(s => s.warn > 0);
            },
            objective: () => 'Do not stand in the sparks',
            drawTop: (ctx, x, b) => b.data.sparks.forEach(s => disc(ctx, s.x, s.y, 34, '#4aa8ff', 0.25 + 0.15 * Math.sin(x.time * 20), true)),
            reward: x => out('Percussive Maintenance Bonus', 'It has stopped smoking. You should too.', give.coins(x, 20))
          });
        } },
      { label: 'File a support ticket', gain: 'Heal 25% HP while you wait.', cost: '-20% attack speed for 15s.',
        line: '"Your call is important to us. Your call is not being answered."',
        run: g => { linger(g, 'ticket', 'Waiting on IT: -20% attack speed', 15, { atkSpeed: 0.8 }); return [give.heal(g, 0.25), '-20% attack speed for 15s']; } }
    ]
  });

  /* ================= D. HIGH RISK ================= */
  /* A boss-grade visitor that is not a boss: its own enemy type, with attacks driven by the event. */
  CS.sprites.defs.e_executive = [['..kdk..kdk..', '..kkk..kkk..'], ['...kdk.kdk..', '..kkk...kkk.']].map(legs => [
    '....kkkk....', '...kggggk...', '..kggggggk..', '..kgsssssk..', '..kkkkskkk..', '..kssssssk..', '...kswwsk...',
    '..kddwywddk.', '.kdddwywdddk', '.kdkddyddkdk', '.kskddyddkyk', '..kkddkddkyy', '...kddddk...'].concat(legs));
  CS.enemies.TYPES.executive = { name: 'Executive Vice President', sprite: 'e_executive', hp: 520, speed: 34, dmg: 15, r: 10, xp: 30, mass: 8, ai: 'event', color: '#ffd84a', unlock: 9999, weight: 0, scale: 1.7 };

  const clearOut = (g, list) => { for (const e of list) if (e && !e.dead) { e.dead = true; g.ring(e.x, e.y, 22, '#8a86a0'); } };

  E.add({
    id: 'takeover', cat: 'risk', name: 'Hostile Takeover', rarity: 'rare', cooldown: 420, minTime: 150, span: 45,
    who: 'Acquisition Team', desc: ['A rival firm has acquired the floor. You are listed under furniture.',
      '"We love what you have built. We are going to hit it."'],
    notice: 'HIGH RISK. Five elite enemies. Losing is expensive.',
    choices: () => [
      { label: 'Fight the takeover', gain: 'Defeat all 5: two upgrade memos, $50 and a collectible.', cost: '45s limit. Fail: they leave with 50% of your Hush Money.',
        run(g, a) {
          E.challenge(g, a, {
            duration: 45, hold: true,
            start(x, b) {
              const turn = x.rng() * TAU;
              b.data.squad = ['brand', 'lawyer', 'manager', 'lawyer', 'brand'].map((type, i) => {
                const e = CS.enemies.make(x, type, clamp(x.player.x + Math.cos(turn + i * TAU / 5) * 200, 24, x.W - 24), clamp(x.player.y + Math.sin(turn + i * TAU / 5) * 200, 30, x.H - 24));
                e.hp *= 1.3; e.maxHp = e.hp; e.born = 1; e.elite = false; e.squad = true;
                return e;
              });
            },
            tick: (x, b) => b.data.squad.every(e => e.dead) ? 'win' : null,
            timeout: () => 'fail',
            objective: (x, b) => 'Acquirers left: ' + b.data.squad.filter(e => !e.dead).length,
            end: (x, b) => clearOut(x, b.data.squad),
            marks: (x, b, m) => b.data.squad.forEach(e => { if (!e.dead) m.push([e.x, e.y, '#ff3b5c']); }),
            drawTop: (ctx, x, b) => b.data.squad.forEach(e => { if (!e.dead) bar(ctx, e, '#ff3b5c'); }),
            reward: x => out('Poison Pill, Extra Strength', 'The acquisition has been declined with prejudice.', give.memo(x, 2), give.coins(x, 50), give.hat(x, 'hat_top')),
            fail: x => out('Acquired', 'They have taken the assets and left the liabilities. You are a liability.', E.fine(x, 0.5))
          });
        } },
      { label: 'Surrender some shares', gain: 'No squad.', cost: 'Lose 30% of your Hush Money and 15% damage for 20s.',
        line: '"Smart. Cowardly, but smart."',
        run: g => { linger(g, 'diluted', 'Diluted: -15% damage', 20, { damage: 0.85 }); return [E.fine(g, 0.3), '-15% damage for 20s']; } }
    ]
  });

  E.add({
    id: 'earnings', cat: 'risk', name: 'Quarterly Earnings Crisis', rarity: 'rare', cooldown: 480, minTime: 165, span: 40,
    who: 'The Board', desc: ['We missed the quarter by one cent. Everyone must now be punished.',
      '"Analysts expect you to die. Let us surprise the market."'],
    notice: 'HIGH RISK. The heaviest staffing surge in the company.',
    when: g => E.stacks(g, 'earnings') === 0,
    choices: () => [
      { label: 'Hit the target', gain: 'Survive: +15% damage and +25 max HP for this run, $40 and a collectible.', cost: '40s: staff arrive 120% more often and move 15% faster.',
        run(g, a) {
          E.challenge(g, a, {
            duration: 40,
            start: x => temp(x, 'Earnings crunch: staff surge', { spawn: 2.2, enemySpeed: 1.15 }),
            objective: (x, b) => 'Survive the quarter: ' + left(b),
            reward(x) {
              run(x, 'earnings', 'Record Quarter: +15% damage, +25 max HP', { damage: 1.15, maxHp: 25 });
              return out('Record Quarter (Restated)', 'The board is thrilled and will be taking the credit.', '+15% damage and +25 max HP for this run', give.coins(x, 40), give.hat(x, 'hat_crown'));
            }
          });
        } },
      { label: 'Issue a profit warning', gain: 'No surge.', cost: 'Lose 25% of your Hush Money; take 15% more damage for 20s.',
        line: '"The share price has reacted. It reacted at you."',
        run: g => { linger(g, 'warned', 'Profit warning: take +15% damage', 20, { hurt: 1.15 }); return [E.fine(g, 0.25), 'Take 15% more damage for 20s']; } }
    ]
  });

  E.add({
    id: 'executive', cat: 'risk', name: 'Executive Intervention', rarity: 'rare', cooldown: 420, minTime: 150, span: 45,
    who: 'Executive Vice President', desc: ['"I flew in personally. You will be expensed."',
      '"I have five minutes. I intend to use one of them on you."'],
    notice: 'HIGH RISK. A special executive with ranged memos and reinforcements.',
    choices: () => [
      { label: 'Take the meeting', gain: 'Defeat him: upgrade memo, +8% armor this run, $30 and a collectible.', cost: '45s limit. Fail: lose 40% of your Hush Money.',
        run(g, a) {
          E.challenge(g, a, {
            duration: 45, hold: true,
            start(x, b) {
              const s = spot(x, 170, 210), e = CS.enemies.make(x, 'executive', s.x, s.y);
              e.born = 1.2; e.squad = true;
              b.data = { boss: e, shot: 2.5, call: 6 };
            },
            tick(x, b, dt) {
              const e = b.data.boss, p = x.player;
              if (e.dead) return 'win';
              if ((b.data.shot -= dt) <= 0 && e.stunT <= 0) {
                b.data.shot = 2.6;
                const at = Math.atan2(p.y - e.y, p.x - e.x);
                for (let i = -2; i <= 2; i++) CS.enemies.shoot(x, e.x, e.y, at + i * 0.24, 100, { dmg: e.dmg * 0.8, kind: 'form', from: 'An executive memo' });
              }
              if ((b.data.call -= dt) <= 0) {
                b.data.call = 8; x.text(e.x, e.y - 24, 'DELEGATE!', '#ffd84a', 1);
                for (let i = 0; i < 3; i++) CS.enemies.make(x, 'intern', e.x + (i - 1) * 20, e.y + 16);
              }
              return null;
            },
            timeout: () => 'fail',
            objective: (x, b) => 'Executive HP: ' + Math.max(0, Math.ceil(b.data.boss.hp / b.data.boss.maxHp * 100)) + '%',
            end: (x, b) => clearOut(x, [b.data.boss]),
            marks: (x, b, m) => { if (!b.data.boss.dead) m.push([b.data.boss.x, b.data.boss.y, '#ffd84a']); },
            drawTop: (ctx, x, b) => { if (!b.data.boss.dead) bar(ctx, b.data.boss, '#ffd84a'); },
            reward(x) {
              run(x, 'mentored', 'Executive exposure: +8% armor', { armor: 0.08 }, 2);
              return out('Golden Handshake', '"Impressive. I will be claiming this was my idea."', give.memo(x), '+8% armor for this run', give.coins(x, 30), give.hat(x, 'hat_shades'));
            },
            fail: x => out('Action Items Assigned', '"Let us circle back." He circles back to your wallet.', E.fine(x, 0.4))
          });
        } },
      { label: 'Send him to voicemail', gain: 'No executive.', cost: 'He sends people: 40% more staff for 20s.',
        line: '"Voicemail? Then you can meet my voicemail."',
        run: g => { linger(g, 'voicemail', 'Voicemail: +40% staff', 20, { spawn: 1.4 }); return ['40% more staff for 20s']; } }
    ]
  });
})(window.CS);
