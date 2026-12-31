/* Phase 4 DOM layer: event intro, timer strip, choice window, result notice, modifier chips, hats. */
(function (CS) {
  const $ = id => document.getElementById(id);
  const CAT = { corporate: 'Corporate directive', encounter: 'Unscheduled encounter', arena: 'Facilities alert', risk: 'High-risk event' };

  /* ---------- collectible hats (drawn from the top of the head at x, y) ---------- */
  const R = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h)); };
  const hat = (name, from, parts) => ({
    name, from,
    draw: (ctx, x, y, s) => parts.forEach(([c, dx, dy, w, h]) => R(ctx, c, x + dx * s, y + dy * s, w * s, h * s))
  });
  CS.hats = {
    hat_party: hat('Morale Cone', 'Mandatory Team Building', [['#ff6ad5', -4, -1, 8, 2], ['#ff6ad5', -3, -3, 6, 2], ['#ffd84a', -2, -5, 4, 2], ['#f4f1ff', -1, -7, 2, 2]]),
    hat_hard: hat('Liability Helmet', 'Emergency Evacuation', [['#ffd84a', -4, -4, 8, 4], ['#ffd84a', -6, -1, 12, 2], ['#a67c12', -1, -5, 2, 4]]),
    hat_cone: hat('Intern Supervisor Cone', 'The Intern', [['#ff8a2a', -5, -1, 10, 2], ['#ff8a2a', -3, -4, 6, 3], ['#f4f1ff', -2, -6, 4, 2], ['#ff8a2a', -1, -8, 2, 2]]),
    hat_visor: hat('Audit-Proof Visor', 'Corporate Inspection', [['#2a7a36', -5, 0, 10, 2], ['#7dff5a', -6, 2, 12, 1]]),
    hat_top: hat('Acquired Top Hat', 'Hostile Takeover', [['#0b0812', -6, -1, 12, 2], ['#2a2638', -4, -9, 8, 8], ['#ff3b5c', -4, -3, 8, 2]]),
    hat_crown: hat('Crown of Record Earnings', 'Quarterly Earnings Crisis', [['#ffd84a', -5, -2, 10, 3], ['#ffd84a', -5, -5, 2, 3], ['#ffd84a', -1, -6, 2, 4], ['#ffd84a', 3, -5, 2, 3], ['#ff3b5c', -1, -2, 2, 2]]),
    hat_shades: hat('Executive Shades', 'Executive Intervention', [['#0b0812', -5, 4, 4, 2], ['#0b0812', 1, 4, 4, 2], ['#0b0812', -1, 4, 2, 1], ['#4aa8ff', -4, 4, 1, 1], ['#4aa8ff', 2, 4, 1, 1]])
  };

  const panel = () => $('eventPanel');
  let shown = '';
  function paint(html, cls) {
    const el = panel(), key = cls + html;
    if (key !== shown) { el.innerHTML = html; el.className = cls; shown = key; }
    el.hidden = false;
    document.body.classList.add('event');
  }

  Object.assign(CS.ui, {
    eventIntro(g) { this.eventHud(g); },

    eventChoice(g) {
      const a = g.ev.active;
      const cards = a.options.map((o, i) => {
        const no = o.blocked && o.blocked(g);
        return '<button class="card choice" data-act="ev:' + i + '"' + (no ? ' disabled' : '') + '><span><strong>' + o.label + '</strong>' +
          '<span class="gain">Gain: ' + o.gain + '</span><span class="cost">Cost: ' + o.cost + '</span>' + (no ? '<small>' + no + '</small>' : '') + '</span></button>';
      }).join('');
      const o = $('overlay');
      o.innerHTML = '<div class="win wide evwin ' + a.def.cat + '" role="dialog" aria-label="' + a.def.name + '"><h2>' + CAT[a.def.cat] + '</h2><div class="body">' +
        '<div><b class="evname">' + a.def.name + '</b><p><i>' + a.def.who + ':</i> ' + a.desc + '</p><p class="mute">' + a.def.notice + '</p></div>' +
        '<div class="cards">' + cards + '</div><p class="mute">You have $' + g.run.coins + ' Hush Money and ' + Math.ceil(g.player.hp) + ' of ' + Math.round(g.player.stats.maxHp) + ' HP.</p></div></div>';
      o.className = 'open'; o.scrollTop = 0;
      this.openedAt = performance.now();
    },

    eventNote(g) { this.eventHud(g); },

    eventHud(g) {
      const ev = g.ev, a = ev.active;
      const chips = g.over ? [] : Object.values(ev.mods);
      const m = $('mods');
      m.hidden = !chips.length;
      /* Timed effects first, then run-long contracts collapsed into a count. */
      const timed = chips.filter(c => c.t !== Infinity || c.own), perm = chips.length - timed.length;
      const html = timed.map(c => '<span class="' + (c.good ? 'good' : '') + '">' + c.label + (c.t === Infinity ? '' : ' <b>' + Math.ceil(c.t) + 's</b>') + '</span>').join('') +
        (perm ? '<span class="good">' + perm + ' run contract' + (perm > 1 ? 's' : '') + '</span>' : '');
      if (m.innerHTML !== html) m.innerHTML = html;

      if (!g.over && a && a.phase === 'intro') {
        const t = a.def.terms(g, a);
        paint('<small>' + CAT[a.def.cat] + '</small><b>' + a.def.name + '</b><p>' + a.desc + '</p><p class="gain">' + t.effect + '</p><p>' + t.reward + '</p><p class="mute">' + a.def.notice + '</p><small>Starts in ' + Math.ceil(a.t) + '</small>', 'intro ' + a.def.cat);
      } else if (!g.over && a && a.phase === 'active') {
        paint('<div class="line"><b>' + a.def.name + '</b><span>' + Math.ceil(a.left) + 's</span></div><p>' + a.objective + '</p><div class="time"><i style="width:' + Math.ceil(100 * Math.max(0, a.left) / a.dur) + '%"></i></div>', 'strip ' + a.def.cat);
      } else if (!g.over && ev.note) {
        const n = ev.note;
        paint('<small>' + n.event + '</small><b>' + n.title + '</b><p>' + n.line + '</p><ul>' + n.lines.map(x => '<li>' + x + '</li>').join('') + '</ul>', 'note ' + (n.good ? 'good' : 'bad'));
      } else this.eventClear(true);
    },

    eventClear(keepChips) {
      const el = panel();
      el.hidden = true; shown = '';
      if (!keepChips) $('mods').hidden = true;
      document.body.classList.remove('event');
    },

    drawer() {
      const save = CS.storage.data, eq = save.equipped.hat;
      const card = (id, name, from, have) => '<button class="card" data-act="wear:' + id + '" style="--rar:' + (id === eq ? '#8dff3f' : '#9aa398') + '"' + (have ? '' : ' disabled') + ' aria-pressed="' + (id === eq) + '"><span><strong>' + name + '</strong><small>' + (id === eq ? 'Wearing' : have ? 'Tap to wear' : 'Locked') + '</small><span>' + from + '</span></span></button>';
      const cards = card('hat_none', 'No hat', 'Bare and unprotected.', true) +
        Object.entries(CS.hats).map(([id, h]) => card(id, h.name, 'From: ' + h.from, save.owned.includes(id))).join('');
      const o = $('overlay');
      o.innerHTML = '<div class="win wide" role="dialog" aria-label="Desk drawer"><h2>Desk drawer</h2><div class="body"><p class="mute">Collectibles earned from events. Cosmetic only.</p><div class="cards">' + cards + '</div><button class="quiet" data-act="back">Back</button></div></div>';
      o.className = 'open'; o.scrollTop = 0;
      this.openedAt = performance.now();
    }
  });
})(window.CS);
