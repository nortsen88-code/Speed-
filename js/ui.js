/* DOM layer: HUD, overlays and messages. The simulation calls banner/say/levelUp/close/showEnd. */
(function (CS) {
  const $ = id => document.getElementById(id);
  const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const timers = {};

  function flash(id, html, ms) {
    const el = $(id);
    el.innerHTML = html; el.classList.add('on');
    clearTimeout(timers[id]);
    timers[id] = setTimeout(() => el.classList.remove('on'), ms);
  }
  function open(title, body) {
    $('overlay').innerHTML = '<div class="win" role="dialog" aria-label="' + title + '"><h2>' + title + '</h2><div class="body">' + body + '</div></div>';
    $('overlay').classList.add('open');
  }
  const btn = (act, label, primary) => '<button data-act="' + act + '"' + (primary ? ' class="primary"' : '') + '>' + label + '</button>';
  const focusMain = () => { const b = document.querySelector('#overlay .primary'); if (b) b.focus(); };

  CS.ui = {
    close() { $('overlay').classList.remove('open'); $('overlay').innerHTML = ''; if (document.activeElement) document.activeElement.blur(); },
    reset() { this.close(); for (const id of ['banner', 'say']) $(id).classList.remove('on'); },

    menu() {
      this.reset(); $('hud').hidden = true;
      const d = CS.storage.data, s = d.stats, o = d.settings;
      const toggle = (k, label) => btn('set:' + k, label + ': ' + (o[k] ? 'on' : 'off'));
      open('LUNG.OS employee terminal',
        '<h1>CANCER<br>SPEEDRUN</h1>' +
        '<p>Lung Inc. welcomes its newest unpaid asset. Your onboarding is a fight for your life.</p>' +
        '<p class="mute">Move: WASD, ZQSD or arrows. Dash: Space or Shift. Weapons fire on their own; hold the mouse button to aim. Pause: Esc or P.</p>' +
        '<div class="row">' + btn('start', 'Start shift', true) + '</div>' +
        '<div class="row">' + toggle('shake', 'Screen shake') + toggle('crt', 'CRT lines') + toggle('numbers', 'Damage numbers') + '</div>' +
        '<p class="mute">' + (s.runs ? 'Shifts: ' + s.runs + '. Longest survival: ' + clock(s.bestTime) + '. Best level: ' + s.bestLevel + '.' : 'No shifts on record. HR is optimistic.') +
        (CS.storage.available ? '' : ' Saving is blocked by this browser.') + '</p>');
      focusMain();
    },

    hud(g) {
      const p = g.player, s = p.stats;
      $('hud').hidden = false;
      $('hpFill').style.width = 100 * p.hp / s.maxHp + '%';
      $('hpText').textContent = 'HP ' + Math.ceil(p.hp) + ' / ' + Math.round(s.maxHp);
      $('xpFill').style.width = 100 * p.xp / p.xpNext + '%';
      $('xpText').textContent = 'Level ' + p.level;
      const plan = Math.floor((p.planT || 0) / 20) * 5;
      $('stats').textContent = clock(g.time) + '  Q' + g.quarter() + '  Kills ' + g.run.kills + '  $' + g.run.coins +
        '  Dash ' + (p.dashCd > 0 ? p.dashCd.toFixed(1) + 's' : 'ready') + (s.plan ? '  Plan +' + plan + '%' : '');
    },

    levelUp(g) {
      const cards = g.choice.choices.map((u, i) => {
        const r = CS.RARITY[u.rarity], rank = (g.player.upgrades[u.id] || 0) + 1;
        return '<button class="card" data-act="pick:' + i + '" style="border-left-color:' + r.color + '">' + (i + 1) + '. ' + u.name +
          '<em style="color:' + r.color + '">' + r.name + ', rank ' + rank + ' of ' + u.max + '</em><span>' + u.desc + '</span><em>' + u.flavor + '</em></button>';
      }).join('');
      open(g.choice.chest ? 'Confidential memo opened' : 'Promotion to level ' + g.player.level, cards + btn('pick:-1', 'Skip and heal 15%'));
    },

    pause(g) {
      const owned = Object.entries(g.player.upgrades).map(([id, n]) => CS.upgradeById(id).name + (n > 1 ? ' x' + n : '')).join(', ');
      open('Unapproved break', '<p>The game is paused. Your debt is not.</p><p class="mute">Upgrades: ' + (owned || 'none yet') + '</p>' +
        '<div class="row">' + btn('resume', 'Resume', true) + btn('start', 'Restart shift') + btn('menu', 'Quit to menu') + '</div>');
      focusMain();
    },

    showEnd(g) {
      const d = CS.storage.data, s = d.stats, r = g.run;
      const record = g.time > s.bestTime;
      s.runs++; s.kills += r.kills; s.time += g.time; s.coins += r.coins; s.dashes += r.dashes;
      s.bestTime = Math.max(s.bestTime, g.time); s.bestLevel = Math.max(s.bestLevel, g.player.level); s.bestKills = Math.max(s.bestKills, r.kills);
      CS.storage.save();
      const rows = [['Survived', clock(g.time) + (record ? ' (new record)' : '')], ['Level', g.player.level], ['Kills', r.kills],
        ['Damage dealt', Math.round(r.damage)], ['Damage taken', r.taken], ['Hush money', '$' + r.coins]];
      open('Employment terminated', '<p>Cause of death: ' + (g.killedBy || 'Workplace conditions') + '.</p><dl>' +
        rows.map(x => '<dt>' + x[0] + '</dt><dd>' + x[1] + '</dd>').join('') + '</dl><div class="row">' + btn('start', 'Restart shift', true) + btn('menu', 'Main menu') + '</div>');
      /* Delay focus so a held dash key cannot restart by accident. */
      setTimeout(focusMain, 600);
    },

    banner(title, sub) { flash('banner', '<b>' + title + '</b><br>' + (sub || ''), 2600); },
    say(who, line) { flash('say', '<b>' + who + ':</b> ' + line, 3200); }
  };
})(window.CS);
