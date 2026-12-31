/* DOM layer: HUD, overlays and messages. The simulation calls banner/say/levelUp/close/showEnd. */
(function (CS) {
  const $ = id => document.getElementById(id);
  const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const timers = {};

  /* 8x8 upgrade icons, one byte per row, keyed by upgrade tag. */
  const ICONS = { paper: '7c465f415d415d7f', finance: '183e583c1a7c1800', safety: '7effe7c3e77e3c18', hr: '3c3c3c187effffff', facilities: 'ff9999ff9999ff00' };
  function icon(tag) {
    let d = '';
    (ICONS[tag] || ICONS.paper).match(/../g).forEach((row, y) => { for (let x = 0; x < 8; x++) if (parseInt(row, 16) & (128 >> x)) d += 'M' + x + ' ' + y + 'h1v1h-1z'; });
    return '<svg class="icon" viewBox="0 0 8 8" aria-hidden="true"><path d="' + d + '"/></svg>';
  }
  /* Headline lettering uses the game's own 3x5 pixel font. */
  function pix(text, color) {
    const c = document.createElement('canvas'); c.width = text.length * 4 + 1; c.height = 6;
    CS.pixelText(c.getContext('2d'), text, c.width / 2 - 0.5, 0, color);
    return '<img alt="' + text + '" style="--cols:' + c.width + '" src="' + c.toDataURL() + '">';
  }
  function flash(id, html, ms) {
    const el = $(id);
    el.innerHTML = html; el.classList.add('on');
    clearTimeout(timers[id]);
    timers[id] = setTimeout(() => el.classList.remove('on'), ms);
  }
  function open(title, body, kind) {
    const o = $('overlay');
    o.innerHTML = '<div class="win ' + (kind || '') + '" role="dialog" aria-label="' + title + '"><h2>' + title + '</h2><div class="body">' + body + '</div></div>';
    o.className = 'open'; o.scrollTop = 0;
    CS.ui.openedAt = performance.now();
  }
  const btn = (act, label, cls) => '<button data-act="' + act + '" class="' + (cls || '') + '">' + label + '</button>';
  const table = rows => '<dl>' + rows.map(r => '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>').join('') + '</dl>';
  const focusMain = () => { const b = document.querySelector('#overlay .primary'); if (b && !CS.touch.active) b.focus(); };

  CS.ui = {
    openedAt: 0,
    close() { $('overlay').className = ''; $('overlay').innerHTML = ''; if (document.activeElement) document.activeElement.blur(); },
    reset() { this.close(); for (const id of ['banner', 'say']) $(id).classList.remove('on'); this.eventClear(); },

    menu() {
      this.reset(); $('hud').hidden = true; $('boss').hidden = true; document.body.classList.remove('boss');
      open('LUNG.OS terminal',
        '<h1>' + pix('CANCER', '#e8ece6') + pix('SPEEDRUN', '#8dff3f') + '</h1>' +
        '<p>Lung Inc. welcomes its newest unpaid asset. Your onboarding is a fight for your life.</p>' +
        btn('chars', 'Start shift', 'primary big') +
        '<div class="row">' + btn('records', 'Records') + btn('drawer', 'Desk drawer') + btn('settings', 'Settings') + '</div>' +
        '<p class="mute">' + (CS.touch.active ? 'Drag on the lower left to move. Tap Dash on the right. Weapons fire on their own.'
          : 'Move with WASD, ZQSD or arrows. Dash with Space or Shift. Hold the mouse to aim. Pause with Esc.') + '</p>', 'menu');
      focusMain();
    },

    characters() {
      const cards = CS.characters.map(c => {
        const ok = CS.isUnlocked(c);
        return '<button class="card" data-act="char:' + c.id + '" style="--rar:' + (ok ? '#8dff3f' : '#9aa398') + '"' + (ok ? '' : ' disabled') + '><img alt="" src="' + CS.sprites.get(c.sprite).toDataURL() + '">' +
          '<span><strong>' + c.name + '</strong><small>' + (ok ? c.blurb : 'Locked: ' + c.need) + '</small><span>' + c.passive + '</span></span></button>';
      }).join('');
      open('Choose your employee', '<div class="cards">' + cards + '</div>' + btn('back', 'Back', 'quiet'), 'wide');
    },

    records() {
      const s = CS.storage.data.stats;
      open('Personnel file', (s.runs ? table([['Shifts worked', s.runs], ['Longest survival', clock(s.bestTime)], ['Best level', s.bestLevel],
        ['Most kills in a shift', s.bestKills], ['Total kills', s.kills], ['Time on the clock', clock(s.time)], ['Hush money earned', '$' + s.coins], ['Dashes', s.dashes], ['Events handled', s.events]])
        : '<p>No shifts on record. Finish one and HR will start a file on you.</p>') +
        '<h3>Achievements</h3><p class="mute">' + (Object.keys(CS.storage.data.achievements).join('<br>') || 'Defeat a boss to earn one.') + '</p>' +
        (CS.storage.available ? '' : '<p class="warn">This browser is blocking saves.</p>') + btn('back', 'Back', 'primary'));
      focusMain();
    },

    settings() {
      const o = CS.storage.data.settings;
      const toggle = (k, label) => '<button data-act="set:' + k + '" class="toggle" aria-pressed="' + !!o[k] + '">' + label + '<b>' + (o[k] ? 'On' : 'Off') + '</b></button>';
      open('Workstation settings', toggle('shake', 'Screen shake and glitch') + toggle('crt', 'CRT scanlines') + toggle('numbers', 'Damage numbers') + btn('back', 'Back', 'primary'));
    },

    hud(g) {
      const b = g.boss, el = $('boss');
      el.hidden = !b; document.body.classList.toggle('boss', !!b);
      if (b) { el.querySelector('b').textContent = b.name + ', phase ' + (b.phase + 1) + ' of 3'; el.querySelector('i').style.width = 100 * Math.max(0, b.hp / b.maxHp) + '%'; }
      const p = g.player, s = p.stats, plan = Math.floor((p.planT || 0) / 20) * 5;
      $('hud').hidden = false;
      $('hud').classList.toggle('low', p.hp < s.maxHp * 0.3);
      $('hpFill').style.width = 100 * p.hp / s.maxHp + '%';
      $('hpText').textContent = Math.ceil(p.hp) + ' / ' + Math.round(s.maxHp) + ' HP';
      $('xpFill').style.width = 100 * p.xp / p.xpNext + '%';
      $('xpText').textContent = 'Level ' + p.level + (CS.touch.active ? '' : p.dashCd > 0 ? ', dash ' + p.dashCd.toFixed(1) + 's' : ', dash ready');
      $('timer').textContent = clock(g.time);
      $('stats').textContent = 'Q' + g.quarter() + '  ' + g.run.kills + ' kills  $' + g.run.coins + (s.plan ? '  +' + plan + '%' : '');
      $('dashBtn').style.setProperty('--cd', p.dashCd / s.dashCd);
      this.eventHud(g);
    },

    levelUp(g) {
      const cards = g.choice.choices.map((u, i) => {
        const r = CS.RARITY[u.rarity], rank = (g.player.upgrades[u.id] || 0) + 1;
        return '<button class="card" data-act="pick:' + i + '" style="--rar:' + r.color + '">' + icon(u.tag) + '<span><strong>' + u.name + '</strong>' +
          '<small>' + r.name + ', rank ' + rank + ' of ' + u.max + (CS.completesSynergy(g.player, u.id) ? '. Completes ' + CS.completesSynergy(g.player, u.id).name : '') + (CS.evolves(g.player, u.id) ? '. Evolves your weapon' : '') + '</small><span>' + u.desc + '</span><em>' + u.flavor + '</em></span></button>';
      }).join('');
      open(g.choice.chest ? 'Confidential memo' : 'Promoted to level ' + g.player.level, '<div class="cards">' + cards + '</div>' + btn('pick:-1', 'Skip and heal 15%', 'quiet'), 'wide');
    },

    pause(g) {
      const owned = Object.entries(g.player.upgrades).map(([id, n]) => CS.upgradeById(id).name + (n > 1 ? ' x' + n : '')).join(', ');
      open('Unapproved break', '<p>The game is paused. Your debt is not.</p><p class="mute">Upgrades: ' + (owned || 'none yet') + '</p><p class="mute">Synergies: ' + (CS.synergies.filter(y => g.player.synergies[y.id]).map(y => y.name).join(', ') || 'none yet') + '</p>' +
        btn('resume', 'Resume', 'primary big') + btn('build', 'Inspect build') + '<div class="row">' + btn('start', 'Restart') + btn('settings', 'Settings') + btn('menu', 'Quit', 'danger') + '</div>');
      focusMain();
    },

    build(g) {
      const p = g.player, s = p.stats, a = CS.archetype(p), pc = v => Math.round(v * 100) + '%';
      const list = x => '<p class="mute">' + (x.join('<br>') || 'None yet') + '</p>';
      const weapons = p.weapons.map(w => { const d = CS.combat.WEAPONS[w.id], e = d.evo;
        return d.name + ': ' + d.desc + (e ? '<br>Evolves into ' + CS.combat.WEAPONS[e.to].name + ' with ' + Object.entries(e.need).map(([k, n]) => CS.upgradeById(k).name + ' ' + (p.upgrades[k] || 0) + '/' + n).join(', ') : ''); });
      const known = CS.synergies.filter(y => CS.storage.data.stats.synergies[y.id]).map(y => y.name);
      const dmg = Object.entries(g.run.damageBy).sort((x, y) => y[1] - x[1]).slice(0, 4).map(x => [x[0], Math.round(x[1])]);
      open('Build file', '<p><b>' + p.char.name + '</b><br>' + p.char.passive + '</p><p><b>' + a.name + '</b><br>' + a.tip + '</p>' +
        '<h3>Contracts and modifiers</h3>' + list(Object.values(g.ev.mods).map(m => m.label + (m.n > 1 ? ' x' + m.n : '') + (m.t === Infinity ? '' : ' (' + Math.ceil(m.t) + 's)'))) +
        '<h3>Weapon</h3>' + list(weapons) + '<h3>Upgrades</h3>' + list(Object.entries(p.upgrades).map(([id, n]) => CS.upgradeById(id).name + ' x' + n)) +
        '<h3>Active synergies</h3>' + list(CS.synergies.filter(y => p.synergies[y.id]).map(y => y.name + ': ' + y.desc)) +
        '<h3>Discovered, ' + known.length + ' of ' + CS.synergies.length + '</h3>' + list(known) +
        '<h3>Combat</h3>' + table([['Max HP', Math.round(s.maxHp)], ['Damage', pc(s.damage)], ['Attack speed', pc(s.atkSpeed)], ['Critical chance', pc(Math.min(1, s.crit))], ['Critical multiplier', 'x' + s.critMult.toFixed(2)],
          ['Area', pc(s.area)], ['Armor', pc(s.armor)], ['Dodge', pc(s.dodge)], ['Move speed', Math.round(s.speed)], ['Dash recharge', s.dashCd.toFixed(2) + 's']]) +
        (dmg.length ? '<h3>Damage by source</h3>' + table(dmg) : '') + btn('back', 'Back', 'primary'));
    },

    showEnd(g) {
      const s = CS.storage.data.stats, r = g.run, record = g.time > s.bestTime;
      const locked = CS.characters.filter(c => !CS.isUnlocked(c));
      s.runs++; s.kills += r.kills; s.time += g.time; s.coins += r.coins + (r.spent || 0); s.dashes += r.dashes; s.events += r.events;
      s.bestTime = Math.max(s.bestTime, g.time); s.bestLevel = Math.max(s.bestLevel, g.player.level); s.bestKills = Math.max(s.bestKills, r.kills);
      CS.storage.save();
      const fresh = locked.filter(CS.isUnlocked).map(c => c.name).join(', ');
      open('Employment terminated', '<p class="warn">Cause of death: ' + (g.killedBy || 'Workplace conditions') + '.</p>' +
        table([['Survived', clock(g.time) + (record ? ' (new record)' : '')], ['Level', g.player.level], ['Kills', r.kills],
          ['Damage dealt', Math.round(r.damage)], ['Damage taken', r.taken], ['Events handled', r.events], ['Hush money', '$' + r.coins]]) +
        (fresh ? '<p>New hire unlocked: ' + fresh + '.</p>' : '') +
        btn('start', 'Restart shift', 'primary big') + btn('chars', 'Change employee') + btn('menu', 'Main menu', 'quiet'), 'dead');
      setTimeout(focusMain, 600);
    },

    banner(title, sub) { flash('banner', '<b>' + title + '</b><br>' + (sub || ''), 2600); },
    say(who, line) { flash('say', '<b>' + who + ':</b> ' + line, 3200); }
  };
})(window.CS);
