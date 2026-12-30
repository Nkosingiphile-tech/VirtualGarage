export class CarAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.running = false;
    this.osc1 = null;
    this.osc2 = null;
    this.sub = null;
    this.filter = null;
    this.engineGain = null;
    this.carId = "bmw-m4";
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  setCar(carId) {
    this.carId = carId;
  }

  getProfile() {
    if (this.carId === "audi-r8") {
      return { baseHz: 46, harmonic: 2.5, subRatio: 0.5, wave1: "sawtooth", wave2: "triangle" };
    }
    if (this.carId === "mercedes-c63") {
      return { baseHz: 32, harmonic: 1.5, subRatio: 0.5, wave1: "sawtooth", wave2: "square" };
    }
    // BMW M4 inline-6
    return { baseHz: 38, harmonic: 2.0, subRatio: 0.5, wave1: "sawtooth", wave2: "sawtooth" };
  }

  playCrank() {
    this.unlock();
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.21;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(105, t);
      osc.frequency.exponentialRampToValueAtTime(165, t + 0.14);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.19);
    }
  }

  startEngineLoop() {
    this.unlock();
    if (this.running) return;

    const p = this.getProfile();
    const now = this.ctx.currentTime;

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 260;
    this.filter.Q.value = 2.5;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.01, now);
    this.engineGain.gain.exponentialRampToValueAtTime(0.45, now + 0.15);

    this.osc1 = this.ctx.createOscillator();
    this.osc2 = this.ctx.createOscillator();
    this.sub = this.ctx.createOscillator();

    this.osc1.type = p.wave1;
    this.osc2.type = p.wave2;
    this.sub.type = "sine";

    this.osc1.frequency.value = p.baseHz * 2.2;
    this.osc2.frequency.value = p.baseHz * 2.2 * p.harmonic;
    this.sub.frequency.value = p.baseHz * 2.2 * p.subRatio;

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.38;

    this.osc1.connect(this.filter);
    this.osc2.connect(osc2Gain);
    osc2Gain.connect(this.filter);
    this.sub.connect(this.filter);

    this.filter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.osc1.start();
    this.osc2.start();
    this.sub.start();
    this.running = true;
  }

  updateRpm(rpm, redline) {
    if (!this.running || !this.ctx) return;
    const p = this.getProfile();
    const ratio = Math.max(0.08, rpm / redline);
    const freq = p.baseHz + ratio * (p.baseHz * 4.4);
    const now = this.ctx.currentTime;

    this.osc1.frequency.setTargetAtTime(freq, now, 0.04);
    this.osc2.frequency.setTargetAtTime(freq * p.harmonic, now, 0.04);
    this.sub.frequency.setTargetAtTime(freq * p.subRatio, now, 0.04);
    this.filter.frequency.setTargetAtTime(180 + ratio * 1500, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.24 + ratio * 0.42, now, 0.05);
  }

  stopEngineLoop() {
    if (!this.running) return;
    const now = this.ctx.currentTime;
    try {
      this.engineGain.gain.setTargetAtTime(0.001, now, 0.06);
      const o1 = this.osc1, o2 = this.osc2, sub = this.sub;
      setTimeout(() => {
        try { o1.stop(); o2.stop(); sub.stop(); } catch {}
      }, 220);
    } catch {}
    this.running = false;
  }

  playLockChirp(locked) {
    this.unlock();
    const now = this.ctx.currentTime;
    const beeps = locked ? [0] : [0, 0.13];
    beeps.forEach((offset) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = locked ? 1850 : 2150;
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.22, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + 0.1);
    });
  }

  playHorn() {
    this.unlock();
    const now = this.ctx.currentTime;
    [415, 523].forEach((hz) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.03);
      gain.gain.setValueAtTime(0.16, now + 0.34);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.45);
    });
  }
}