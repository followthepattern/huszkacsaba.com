import { LIMIT, RELOAD, MAX_HEALTH, clamp } from './sim.js';
export const $ = (id) => document.getElementById(id);
export function show(id, visible = true) {
  $(id).hidden = !visible;
}
function text(id, str) {
  const node = $(id);
  if (node.textContent !== String(str)) node.textContent = str;
}
export class Hud {
  constructor() {
    this.reset();
  }
  reset() {
    this.resetHealth();
    this.angle = 0;
    this.logs = [];
    this.dirty = true;
    $('feed').replaceChildren();
    show('notice', false);
    text('goal', LIMIT);
    show('death', false);
  }
  resetHealth() {
    this.damage = this.hit = this.note = 0;
    this.deathAge = 0;
    this.hp = this.trail = MAX_HEALTH;
    this.drain = null;
  }
  event(type, p, other, detail) {
    if (type === 'hit') {
      if (!p.id) {
        this.damage = 0.5;
        this.angle = Math.atan2(other.pos.x - p.pos.x, p.pos.z - other.pos.z);
        // Continue from the visible values when a second shot interrupts the drain.
        const stacked = this.drain?.age < 0.18 ? this.drain.loss : 0;
        const loss = stacked + detail.damage;
        this.drain = { from: this.hp, trail: this.trail, age: 0, loss };
        text('hpLoss', '−' + loss + ' HP');
      }
      if (!other.id) {
        this.hit = p.health === 0 ? 0.32 : 0.2;
        $('hit').style.color = p.health ? 'white' : detail.critical ? '#ffcc52' : 'var(--cyan)';
      }
    }
    if (type === 'frag') {
      const critical = detail;
      const row = document.createElement('div');
      if (other) {
        const frag = document.createElement('span'),
          victim = document.createElement('span');
        frag.textContent = other.name;
        victim.textContent = p.name;
        if (!other.id) frag.className = 'mine';
        if (!p.id) victim.className = 'mine';
        row.innerHTML = critical
          ? '<svg aria-label="Headshot"><use href="#aim"/></svg>'
          : '<svg><use href="#kill"/></svg>';
        row.prepend(frag);
        row.append(victim);
      } else row.textContent = p.name + ' fell into ' + p.map.hazard;
      $('feed').prepend(row);
      this.logs.push({ row, life: 4 });
      if (!p.id) {
        const reason = critical ? 'Headshot by ' : 'Eliminated by ';
        text('death', other ? reason + other.name : 'Fell into ' + p.map.hazard);
        $('death').classList.toggle('critical', !!critical);
        this.note = this.hit = 0;
      }
      if (other && !other.id) {
        $('notice').classList.toggle('critical', critical);
        text('award', critical ? '+1 Headshot' : '+1 Frag');
        text('victim', p.name);
        this.note = 1.18;
      }
      this.dirty = true;
    }
    if (type === 'spawn' && !p.id) this.resetHealth();
  }
  updateHealth(health, dt, motion) {
    // Only the display eases. Damage takes effect on the simulation tick of the hit.
    const drain = this.drain;
    if (drain) {
      drain.age += dt;
      const remaining = clamp(1 - drain.age / 0.36, 0, 1);
      const trailing = clamp(1 - (drain.age - 0.24) / 0.52, 0, 1);
      this.hp = health + (drain.from - health) * remaining ** 2;
      this.trail = health + (drain.trail - health) * trailing ** 2;
      $('hpLoss').style.opacity = clamp((1.1 - drain.age) / 0.38, 0, 1);
      $('hpLoss').style.transform = motion ? 'translateY(-' + drain.age * 1.15 + 'em)' : '';
      if (drain.age >= 1.1) this.drain = null;
    } else {
      this.hp = this.trail = health;
    }
    show('hpLoss', !!this.drain);
    show('hpTrail', this.trail > this.hp);
    $('vitals').classList.toggle('injured', health < MAX_HEALTH);
    $('vitals').classList.toggle('impact', this.damage > 0 || !health);
    text('health', Math.round(this.hp));
    $('hp').style.width = (this.hp / MAX_HEALTH) * 100 + '%';
    $('hpTrail').style.width = (this.trail / MAX_HEALTH) * 100 + '%';
  }
  update(match, dt, target) {
    const p = match.me;
    this.damage = Math.max(0, this.damage - dt);
    this.hit = Math.max(0, this.hit - dt);
    this.note = Math.max(0, this.note - dt);
    const motion = match.settings.motion;
    show('notice', this.note > 0);
    if (this.note > 0) {
      const age = 1.18 - this.note;
      const pop = motion ? Math.sin(Math.min(1, age / 0.28) * Math.PI) : 0;
      const rise = motion ? (1 - this.note / 1.18) * 0.88 : 0;
      $('notice').style.transform =
        'translate(-50%,calc(-50% - ' + rise + 'em)) scale(' + (1 + 0.14 * pop) + ')';
      $('notice').style.opacity = Math.min(this.note * 3.5, 1);
      $('medal').style.transform = 'scale(' + (1 + 0.32 * pop) + ') rotate(' + -14 * pop + 'deg)';
    }
    show('blackout', !!p.dead);
    if (p.dead) {
      this.deathAge += dt;
      const fall = Math.min(1, this.deathAge / 0.48);
      $('blackout').style.opacity = Math.min(1, 0.22 + 0.78 * fall);
      $('death').style.opacity = Math.min(1, fall * 3);
      $('death').style.transform =
        'translate(-50%,-50%) scale(' + (motion ? 1 + 0.26 * (1 - fall) ** 3 : 1) + ')';
    }
    for (const log of this.logs) log.life -= dt;
    while (this.logs.length > 4 || this.logs[0]?.life <= 0) this.logs.shift().row.remove();
    text('marker', !p.dead && target ? target.name + (target.shield > 0 ? ' · Shield' : '') : '');
    this.updateHealth(p.health, dt, match.settings.motion);
    text('myPoints', p.score);
    text('theirPoints', Math.max(...match.players.slice(1).map((b) => b.score)));
    $('cool').style.width = 100 * (1 - p.cool / RELOAD) + '%';
    $('damage').style.opacity = Math.max(0, this.damage - 0.14) * 2.7;
    $('bearing').style.opacity = this.damage * 3;
    $('bearing').style.transform = 'translate(-50%,-50%) rotate(' + (this.angle + p.yaw) + 'rad)';
    $('hit').style.opacity = String(Math.min(this.hit * 9, 1));
    $('hit').style.transform = 'translate(-50%,-50%) scale(' + (motion ? 1 + 4 * this.hit ** 2 : 1) + ')';
    $('reticle').style.background = target ? '#ff7848' : '';
    show('reticle', !p.dead);
    show('death', !!p.dead);
  }
  board(match, end = false) {
    text('verdict', !end ? match.map.name : match.winner.id === 0 ? 'Victory' : match.winner.name + ' wins');
    text(
      'subtitle',
      (match.settings.skill ? 'Deathmatch' : 'Practice') + '  ·  First to ' + LIMIT + ' frags'
    );
    const tbody = $('board').querySelector('tbody');
    tbody.replaceChildren();
    for (const p of [...match.players].sort((a, b) => b.score - a.score || a.deaths - b.deaths)) {
      const row = tbody.insertRow();
      if (!p.id) row.className = 'mine';
      for (const field of [
        p.name,
        p.score,
        p.deaths,
        p.shots ? Math.round((p.hits / p.shots) * 100) + '%' : '–',
      ])
        row.insertCell().textContent = field;
    }
    show('results', end);
    this.dirty = false;
  }
}
