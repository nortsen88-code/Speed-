/* The unfortunate employee. Stats are always recomputed from base + perks + contract + upgrades. */
(function (CS) {
  class Player {
    constructor(game, charDef, contract) {
      this.game = game;
      this.char = charDef;
      this.contract = contract;
      this.x = game.W / 2; this.y = game.H / 2;
      this.r = 6;
      this.fx = 1; this.fy = 0; this.flip = false;
      this.moving = false; this.walk = 0;
      this.upgrades = {};
      this.weapons = [{ id: charDef.weapon, t: 0.2, a: 0 }];
      this.level = 1; this.xp = 0; this.xpNext = Player.need(1);
      this.dashT = 0; this.dashCd = 0; this.dashX = 0; this.dashY = 0;
      this.invuln = 1; this.hurt = 0;
      this.shieldUp = false; this.shieldT = 0;
      this.used = { revive: 0 };
      this.ability2 = null;
      this.cd1 = 0; this.cd2 = 0;
      this.buffs = {};
      this.synergies = {};
      this.recompute();
      this.hp = this.stats.maxHp;
    }
    static need(level) { return Math.floor(5 + level * 3 + level * level * 0.22); }

    recompute() {
      const s = {
        maxHp: 100, damage: 1, atkSpeed: 1, speed: 92, area: 1, projectiles: 0, pierce: 0, bounce: 0,
        crit: 0.05, critMult: 2, pickup: 34, xpGain: 1, coinGain: 1, armor: 0, dodge: 0, cdr: 1,
        healKill: 0, dashCd: 1.8, slowHit: 0, size: 1, ram: 0, shield: 0, revive: 0, plan: 0,
        explode: 0, toxic: 0, blast: 0, takeover: 0, meetings: 0
      };
      if (this.char.apply) this.char.apply(s);
      if (CS.progression) CS.progression.applyPerks(s);
      if (this.contract && this.contract.apply) this.contract.apply(s);
      for (const id in this.upgrades) {
        const u = CS.upgradeById(id);
        for (let i = 0; i < this.upgrades[id]; i++) u.apply(s);
      }
      if (CS.applySynergyStats) CS.applySynergyStats(this, s);
      if (CS.events) CS.events.applyStats(this.game, s);
      s.armor = Math.min(0.6, s.armor);
      s.dodge = Math.min(0.5, s.dodge);
      const oldMax = this.stats ? this.stats.maxHp : s.maxHp;
      this.stats = s;
      this.r = 6 * s.size;
      if (this.hp !== undefined) {
        if (s.maxHp > oldMax) this.hp += s.maxHp - oldMax;
        this.hp = Math.min(this.hp, s.maxHp);
      }
    }

    addUpgrade(id) {
      const u = CS.upgradeById(id);
      this.upgrades[id] = (this.upgrades[id] || 0) + 1;
      if (CS.refreshSynergies) CS.refreshSynergies(this.game);
      this.recompute();
      if (u.onPick) u.onPick(this.game);
    }

    heal(n) {
      const before = this.hp;
      this.hp = Math.min(this.stats.maxHp, this.hp + n);
      if (this.hp - before >= 1) this.game.text(this.x, this.y - 14, '+' + Math.round(this.hp - before), '#7dff5a');
    }

    dash(dx, dy) {
      if (this.dashCd > 0 || this.dashT > 0) return false;
      let x = dx, y = dy;
      if (!x && !y) { x = this.fx; y = this.fy; }
      const d = Math.hypot(x, y) || 1;
      this.dashX = x / d; this.dashY = y / d;
      this.dashT = 0.17;
      this.dashCd = this.stats.dashCd;
      this.invuln = Math.max(this.invuln, 0.3);
      this.game.run.dashes++;
      CS.sfx('dash');
      if (CS.onDash) CS.onDash(this.game);
      return true;
    }

    update(dt, input) {
      const g = this.game, s = this.stats;
      this.invuln = Math.max(0, this.invuln - dt);
      this.hurt = Math.max(0, this.hurt - dt);
      this.dashCd = Math.max(0, this.dashCd - dt);
      this.cd1 = Math.max(0, this.cd1 - dt);
      this.cd2 = Math.max(0, this.cd2 - dt);
      for (const k in this.buffs) { this.buffs[k] -= dt; if (this.buffs[k] <= 0) delete this.buffs[k]; }

      if (s.plan) this.planT = (this.planT || 0) + dt;

      let mx = input.x, my = input.y;
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      this.moving = len > 0.05;
      if (this.moving) {
        this.fx = mx; this.fy = my;
        this.walk += dt * 9;
        if (Math.abs(mx) > 0.1) this.flip = mx < 0;
      }
      let speed = s.speed * (this.buffs.haste ? 1.55 : 1) * (this.buffs.taped ? 0.55 : 1) * (this.buffs.fast ? 1.25 : 1);
      if (this.dashT > 0) {
        this.dashT -= dt;
        this.x += this.dashX * 430 * dt; this.y += this.dashY * 430 * dt;
        if (g.rng() < 0.8) g.particle(this.x, this.y, '#b45cff', 0, 0, 0.25, 4 * s.size);
      } else {
        this.x += mx * speed * dt; this.y += my * speed * dt;
      }
      this.x = CS.clamp(this.x, 14 + this.r, g.W - 14 - this.r);
      this.y = CS.clamp(this.y, 22 + this.r, g.H - 14 - this.r);

      if (s.shield > 0 && !this.shieldUp) {
        this.shieldT += dt;
        if (this.shieldT >= (s.shield > 1 ? 9 : 14)) { this.shieldUp = true; this.shieldT = 0; CS.sfx('shield'); }
      }
    }

    takeDamage(amount, source) {
      if (this.invuln > 0 || this.hp <= 0 || this.game.over) return false;
      const g = this.game, s = this.stats;
      if (g.rng() < s.dodge) {
        g.text(this.x, this.y - 16, 'EXCUSED', '#c677ff');
        this.invuln = 0.5;
        return false;
      }
      if (this.shieldUp) {
        this.shieldUp = false; this.invuln = 0.8;
        g.text(this.x, this.y - 16, 'IMMUNE', '#4aa8ff');
        g.ring(this.x, this.y, 30, '#4aa8ff');
        CS.sfx('shield');
        if (CS.onShieldBreak) CS.onShieldBreak(g);
        return false;
      }
      const dealt = Math.max(1, Math.round(amount * (1 - s.armor) * (g.ev ? g.ev.hurtMult : 1)));
      this.hp -= dealt;
      this.invuln = 0.65; this.hurt = 0.3;
      g.run.taken += dealt;
      g.shake(5); g.glitch = 0.18;
      g.text(this.x, this.y - 16, '-' + dealt, '#ff3b5c');
      CS.sfx('hurt');
      if (CS.onHurt) CS.onHurt(g);
      if (this.hp <= 0) {
        if (s.revive > this.used.revive) {
          this.used.revive++;
          this.hp = Math.round(s.maxHp * 0.5);
          this.invuln = 2.5;
          g.ring(this.x, this.y, 120, '#ffd84a');
          g.damageRadius(this.x, this.y, 120, 80 + g.time * 0.4, 'Revival', 260);
          g.banner('PARACHUTE DEPLOYED', 'You are, regrettably, still employed.');
        } else {
          this.hp = 0;
          g.killedBy = source || 'Workplace conditions';
          g.end(false);
        }
      } else if (this.hp < s.maxHp * 0.3 && g.onLowHp) g.onLowHp();
      return true;
    }

    gainXp(n) {
      this.xp += n * this.stats.xpGain;
      while (this.xp >= this.xpNext) {
        this.xp -= this.xpNext;
        this.level++;
        this.xpNext = Player.need(this.level);
        this.game.pendingLevels++;
      }
    }

    draw(ctx) {
      const g = this.game, s = this.stats;
      const eq = g.cosmetics;
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath(); ctx.ellipse(this.x, this.y + 8 * s.size, 7 * s.size, 2.5 * s.size, 0, 0, 7); ctx.fill();
      const blink = this.invuln > 0 && this.hurt <= 0 && this.dashT <= 0 && ((g.time * 14) | 0) % 2 === 0;
      if (!blink) {
        CS.sprites.draw(ctx, this.char.sprite, this.x, this.y, {
          frame: this.moving ? (this.walk | 0) % 2 : 0, flip: this.flip,
          flash: this.hurt > 0.18 ? '#ffffff' : null, scale: s.size,
          skin: eq && eq.skin && eq.skin.colors ? eq.skin : null
        });
        if (eq && eq.hat && eq.hat.draw) eq.hat.draw(ctx, this.x, this.y - 8 * s.size, s.size, g.time);
      }
      if (this.shieldUp) {
        ctx.strokeStyle = 'rgba(74,168,255,' + (0.55 + Math.sin(g.time * 6) * 0.25) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(this.x, this.y, 12 * s.size, 0, 7); ctx.stroke();
      }
    }
  }
  CS.Player = Player;
  CS.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  CS.sfx = name => { if (CS.audio) CS.audio.play(name); };
})(window.CS);
