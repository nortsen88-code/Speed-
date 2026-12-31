/* 20-wave loop and between-wave shop. Load after game.js. */
(function (CS) {
  const G = CS.Game.prototype, P = CS.Player.prototype, MAX = 4;
  const I = (id, name, price, desc, apply) => ({ id, name, price, desc, apply });
  const ITEMS = [
    I('idcard', 'Corporate ID', 18, 'Shop prices -8%.', s => s.discount += 0.08),
    I('coffee', 'Cold Coffee', 16, '+15% speed, -10 max HP.', s => { s.speed *= 1.15; s.maxHp -= 10; }),
    I('gstapler', 'Golden Stapler', 30, '+12% crit, +0.25 crit damage.', s => { s.crit += 0.12; s.critMult += 0.25; }),
    I('case', 'Executive Briefcase', 25, '+25% Hush Money from drops.', s => s.coinGain *= 1.25),
    I('handbook', 'Employee Handbook', 22, '+7% armor, -5% speed.', s => { s.armor += 0.07; s.speed *= 0.95; }),
    I('overtime', 'Unpaid Overtime', 28, '+25% damage, -15 max HP.', s => { s.damage *= 1.25; s.maxHp -= 15; })
  ];
  const rc = P.recompute;
  P.recompute = function () {
    rc.call(this);
    const s = this.stats; s.discount = 0;
    for (const it of this.items || []) it.apply(s);
    s.maxHp = Math.max(20, s.maxHp); s.armor = Math.min(0.6, s.armor);
    if (this.hp !== undefined) this.hp = Math.min(this.hp, s.maxHp);
  };
  const uw = CS.combat.updateWeapons;
  CS.combat.updateWeapons = function (g, dt) {
    const p = g.player, all = p.weapons, s = p.stats, base = s.atkSpeed;
    for (const w of all) { p.weapons = [w]; s.atkSpeed = base * (1 + 0.3 * ((w.lv || 1) - 1)); uw(g, dt); }
    p.weapons = all; s.atkSpeed = base;
  };

  const wallet = g => Math.floor(g.run.coins - g.spent);
  const price = (g, o) => Math.max(1, Math.round(o.price * (1 + g.wave * 0.06) * (1 - Math.min(0.4, g.player.stats.discount))));

  function begin(g) {
    g.wave = (g.wave || 0) + 1;
    g.waveLeft = Math.min(60, 20 + g.wave * 2);
    g.bossNeed = g.run.bosses + (g.wave % 5 ? 0 : 1); g.bossT = g.wave % 5 ? Infinity : 3;
    g.spawnAcc = 0; g.state = 'running';
    g.banner('WAVE ' + g.wave + ' / 20', g.wave % 5 === 0 ? 'A senior colleague is attending.' : g.wave % 7 === 0 ? 'Elite review.' : '');
  }
  G.direct = function (dt) {
    if (this.spent === undefined) { this.spent = 0; this.banked = 0; this.locked = []; begin(this); }
    const w = this.wave, boss = this.enemies.some(e => e.boss);
    this.spawnAcc += (1 + w * 0.45) * (boss ? 0.3 : 1) * (this.ev ? this.ev.spawnMult : 1) * dt;
    while (this.spawnAcc >= 1) { this.spawnAcc--; if (this.enemies.length < Math.min(120, 20 + w * 6)) this.spawn(this.pickType()); }
    if (w % 7 === 0 && !this.eliteDone) { this.eliteDone = w; for (let i = 0; i < w / 7 + 1; i++) this.spawn('manager'); }
    if (this.eliteDone !== w) this.eliteDone = 0;
    this.waveLeft -= dt;
    if (this.waveLeft <= 0 && !boss && this.run.bosses >= this.bossNeed) finish(this);
  };
  function finish(g) {
    if (g.wave >= 20) return g.end(true);
    if (CS.events) CS.events.abort(g);
    g.enemies.length = g.shots.length = g.projs.length = g.zones.length = g.delayed.length = 0;
    for (const q of g.pickups) if (q.type !== 'pizza') g.collect(q);
    g.pickups = [];
    g.run.coins += 12 + g.wave * 4;
    g.player.hp = g.player.stats.maxHp;
    g.rolls = 0; g.stock = null; g.state = 'between';
  }
  /* XP level-ups are banked during combat and chosen at wave end. */
  const up = G.update;
  G.update = function (dt, input) {
    up.call(this, dt, input);
    if (this.over) return hide();
    if (this.state !== 'between') return;
    this.pendingLevels += this.banked; this.banked = 0;
    if (this.pendingLevels > 0 || this.pendingChest > 0) this.openChoice();
    else { if (CS.ui) CS.ui.close(); roll(this); this.state = 'shop'; draw(this); }
  };
  const oc = G.openChoice;
  G.openChoice = function () {
    if (this.spent !== undefined && this.waveLeft > 0) { this.banked += this.pendingLevels; this.pendingLevels = 0; if (!this.pendingChest) return; }
    oc.call(this);
  };
  const ch = G.choose;
  G.choose = function (i) {
    const ok = ch.call(this, i);
    if (ok && this.state === 'running' && this.waveLeft <= 0) this.state = 'between';
    return ok;
  };

  function offer(g) {
    const r = g.rng();
    if (r < 0.3) {
      const ids = Object.keys(CS.combat.WEAPONS), id = ids[g.rng() * ids.length | 0];
      return { kind: 'weapon', id, name: CS.combat.WEAPONS[id].name, price: 30, desc: 'New weapon, or +1 level (30% faster) if owned. Max level 4.' };
    }
    if (r < 0.65) return Object.assign({ kind: 'item' }, ITEMS[g.rng() * ITEMS.length | 0]);
    const u = CS.rollUpgrades(g, 1)[0];
    if (!u) return Object.assign({ kind: 'item' }, ITEMS[0]);
    return { kind: 'up', id: u.id, name: u.name, desc: u.desc, price: { common: 15, uncommon: 20, rare: 28, epic: 45, legendary: 70 }[u.rarity], rarity: u.rarity };
  }
  function roll(g) { g.stock = [0, 1, 2, 3].map(i => g.locked[i] || offer(g)); }
  function buy(g, i) {
    const o = g.stock[i], p = g.player;
    if (!o || wallet(g) < price(g, o)) return;
    const cost = price(g, o);
    if (o.kind === 'weapon') {
      const w = p.weapons.find(x => x.id === o.id);
      if (w) { if ((w.lv || 1) >= 4) return; w.lv = (w.lv || 1) + 1; }
      else if (p.weapons.length < MAX) p.weapons.push({ id: o.id, t: 0.2, a: 0, lv: 1 });
      else return;
    } else if (o.kind === 'up') {
      if ((p.upgrades[o.id] || 0) >= CS.upgradeById(o.id).max) return;
      p.addUpgrade(o.id);
    } else { (p.items = p.items || []).push(o); p.recompute(); }
    g.spent += cost; g.stock[i] = g.locked[i] = null;
  }

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:50;overflow-y:auto;background:#0b0812f2;color:#eee;font:14px monospace;padding:16px max(12px,env(safe-area-inset-left)) 32px;display:none';
  document.body.appendChild(box);
  const hide = () => { box.style.display = 'none'; };
  const btn = (a, t) => '<button data-shop="' + a + '" style="min-height:44px;margin:4px;padding:8px 12px;background:#231e36;color:#eee;border:1px solid #7dff5a;font:inherit;touch-action:manipulation">' + t + '</button>';
  function draw(g) {
    const p = g.player;
    box.innerHTML = '<h2>Vending Machine · after wave ' + g.wave + '</h2><p>Hush Money: ' + wallet(g) + '</p>' +
      g.stock.map((o, i) => !o ? '' : '<div style="border:1px solid #3a3058;padding:8px;margin:8px 0"><b>' + o.name + '</b><br><small>' + (o.rarity || o.kind) + ' · ' + o.desc + '</small><br>' + btn('buy:' + i, 'Buy ' + price(g, o)) + btn('lock:' + i, g.locked[i] ? 'Unlock' : 'Lock') + '</div>').join('') +
      btn('roll', 'Reroll ' + (3 + g.rolls * 3)) + '<h3>Loadout (' + p.weapons.length + '/' + MAX + ')</h3>' +
      p.weapons.map((w, i) => '<p>' + CS.combat.WEAPONS[w.id].name + ' L' + (w.lv || 1) + (i ? btn('sw:' + i, 'Sell ' + 15 * (w.lv || 1)) : ' (starter)') + '</p>').join('') +
      (p.items || []).map((o, i) => '<p>' + o.name + btn('si:' + i, 'Sell ' + Math.floor(o.price / 2)) + '</p>').join('') +
      btn('next', 'Start wave ' + (g.wave + 1));
    box.style.display = 'block';
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-shop]'), g = CS.main.game;
    if (!b || !g || g.state !== 'shop') return;
    const [a, n] = b.dataset.shop.split(':'), i = +n, p = g.player;
    if (a === 'buy') buy(g, i);
    if (a === 'lock') g.locked[i] = g.locked[i] ? null : g.stock[i];
    if (a === 'roll' && wallet(g) >= 3 + g.rolls * 3) { g.spent += 3 + g.rolls++ * 3; roll(g); }
    if (a === 'sw' && i) { g.spent -= 15 * (p.weapons[i].lv || 1); p.weapons.splice(i, 1); }
    if (a === 'si') { g.spent -= Math.floor(p.items.splice(i, 1)[0].price / 2); p.recompute(); }
    if (a === 'next') { hide(); return begin(g); }
    draw(g);
  });
})(window.CS);
