// Render once at the device sample rate. The short noisy transient and distorted
// descending sweep give the beam a hard edge without increasing the master gain.
function laserPulse(rate) {
  const pulse = new Float32Array(Math.ceil(rate * 0.52));
  const step = (2 * Math.PI) / rate;
  let phase = 0,
    bass = 0,
    noise = 0,
    air = 0;
  for (let i = 0; i < pulse.length; i++) {
    const t = i / rate;
    const white = (Math.random() * 2 - 1) * Math.sqrt(rate / 24000);
    noise += (white - noise) * (1 - Math.exp(-step * (950 + 6900 * Math.exp(-t * 32))));
    air += (noise - air) * (1 - Math.exp(-step * 640));
    phase += step * (105 + 1230 * Math.exp(-t * 22) + 1450 * Math.exp(-t * 190));
    bass += step * (50 + 190 * Math.exp(-t * 43));
    const carrier = Math.sin(phase + 1.25 * Math.sin(phase * 2.07) * Math.exp(-t * 14));
    const rasp = Math.tanh(2.6 * (carrier + 0.39 * Math.sin(phase * 1.021) + noise * 0.54));
    const crack = (noise - air) * (3.4 * Math.exp(-t * 48) + 1.24 * Math.exp(-t * 9));
    const crunch = Math.tanh(5 * air + 0.46 * Math.sin(phase * 0.61)) * Math.exp(-t * 10);
    const thump = Math.sin(bass) * Math.exp(-t * 13);
    const tail = Math.sin(phase * 2.97) * Math.exp(-t * 9);
    const envelope = Math.min(1, t * 1700, (0.52 - t) * 50);
    pulse[i] =
      envelope *
      0.83 *
      Math.tanh(crack + 0.76 * crunch + rasp * Math.exp(-t * 19) + 0.94 * thump + 0.11 * tail);
  }
  return pulse;
}

export class Sound {
  constructor(settings) {
    this.settings = settings;
  }
  unlock() {
    try {
      if (!this.ctx) {
        const c = (this.ctx = new AudioContext());
        this.master = c.createGain();
        const limiter = c.createDynamicsCompressor();
        this.master.connect(limiter).connect(c.destination);
        const buffer = (this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate));
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        const pulse = laserPulse(c.sampleRate);
        this.laser = c.createBuffer(1, pulse.length, c.sampleRate);
        this.laser.copyToChannel(pulse, 0);
        this.level();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }
  fire(main, gain, pan) {
    const c = this.ctx;
    if (!c || this.settings.muted) return;
    const source = c.createBufferSource(),
      level = c.createGain();
    source.buffer = this.laser;
    source.playbackRate.value = (main ? 1 : 0.79) * (0.98 + Math.random() * 0.04);
    level.gain.value = gain;
    source.connect(level);
    if (pan && c.createStereoPanner) {
      const lr = c.createStereoPanner();
      lr.pan.value = pan;
      level.connect(lr).connect(this.master);
    } else level.connect(this.master);
    source.start();
  }
  level() {
    if (this.ctx)
      this.master.gain.setTargetAtTime(
        this.settings.muted ? 0 : this.settings.vol / 100,
        this.ctx.currentTime,
        0.015
      );
  }
  tone(type, freq, end, len, amp, delay = 0, pan = 0) {
    const c = this.ctx;
    if (!c || this.settings.muted) return;
    const gain = c.createGain(),
      t = c.currentTime + delay;
    let source, channel;
    if (type === 'noise') {
      source = c.createBufferSource();
      source.buffer = this.noise;
      const band = c.createBiquadFilter();
      band.type = 'lowpass';
      band.Q.value = 0.74;
      channel = band.frequency;
      source.connect(band).connect(gain);
    } else {
      source = c.createOscillator();
      source.type = type;
      channel = source.frequency;
      source.connect(gain);
    }
    channel.setValueAtTime(freq, t);
    channel.exponentialRampToValueAtTime(end, t + len);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    if (pan && c.createStereoPanner) {
      const lr = c.createStereoPanner();
      lr.pan.value = pan;
      gain.connect(lr).connect(this.master);
    } else gain.connect(this.master);
    source.start(t);
    source.stop(t + len + 0.01);
  }
  click() {
    this.tone('triangle', 560, 920, 0.1, 0.18);
    this.tone('noise', 4600, 250, 0.065, 0.14);
  }
  music(win = true) {
    (win ? [261, 392, 523, 784] : [349, 293, 220]).forEach((hz, i) => {
      this.tone('triangle', hz, hz, 0.69, 0.19, i * 0.11);
      this.tone('sine', hz / 2, hz / 2, 1.08, 0.22, i * 0.11);
    });
  }
  event(type, p, other, me, detail) {
    const main = p === me;
    switch (type) {
      case 'shot': {
        const d = p.pos.distanceTo(me.pos),
          a = main ? 1 : 0.45 / (1 + d * 0.045);
        const pan = main
          ? 0
          : Math.min(
              1,
              Math.max(
                -1,
                ((p.pos.x - me.pos.x) * Math.cos(me.yaw) - (p.pos.z - me.pos.z) * Math.sin(me.yaw)) / (d || 1)
              )
            );
        this.fire(main, a, pan);
        break;
      }
      case 'hit':
        if (main) {
          this.tone('noise', 2650, 134, 0.29, 0.45);
          this.tone('triangle', 150, 47, 0.22, 0.46);
        }
        if (other === me && p.health > 0) {
          this.tone('sine', 980, 930, 0.14, 0.32, 0.045);
          this.tone('sine', 1580, 1520, 0.15, 0.2, 0.086);
        }
        break;
      case 'frag':
        if (other === me) {
          this.tone('noise', 5300, 240, 0.21, 0.52, 0.046);
          this.tone('triangle', 211, 43, 0.46, 0.48, 0.055);
          if (detail) {
            // A metallic double strike rings above the tail of a headshot.
            this.tone('sine', 2680, 2200, 0.23, 0.22, 0.065);
            this.tone('triangle', 1390, 1320, 0.48, 0.31, 0.083);
            this.tone('sine', 2040, 1980, 0.52, 0.24, 0.158);
          } else {
            this.tone('triangle', 930, 720, 0.34, 0.33, 0.092);
            this.tone('sine', 580, 510, 0.41, 0.28, 0.155);
          }
        }
        if (main) {
          if (detail) this.tone('sine', 2540, 1810, 0.66, 0.15, 0.03);
          this.tone('sawtooth', 116, 34, 0.72, 0.18);
          this.tone('noise', 1800, 90, 0.98, 0.46);
        }
        break;
      case 'jump':
        if (main) this.tone('noise', 380, 1800, 0.24, 0.31);
        break;
      case 'land':
        if (main) {
          this.tone('noise', 1300, 95, 0.21, 0.4);
          this.tone('sine', 95, 27, 0.21, 0.37);
        }
        break;
      case 'launch':
        if (main) {
          this.tone('sine', 106, 1020, 0.61, 0.43);
          this.tone('noise', 310, 4300, 0.95, 0.48);
          this.tone('triangle', 330, 1710, 0.63, 0.1, 0.13);
        }
        break;
      case 'spawn':
        if (main) this.tone('triangle', 235, 792, 0.37, 0.31);
        break;
    }
  }
}
