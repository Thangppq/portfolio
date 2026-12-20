const gainFromDb = db => 10 ** (db / 20);

export class SceneAudio {
  constructor(button, quickButton, forestButton) {
    this.button = button;
    this.quickButton = quickButton;
    this.forestButton = forestButton;
    this.lastUI = -Infinity;
    this.enabled = true;
    this.inside = false;
    this.nextBird = 0;
    this.powerId = 0;
    this.effectSources = new Set();
    try { this.enabled = localStorage.getItem('forest-sound') !== 'off'; } catch {}
    this.updateButton();
    const toggle = () => {
      this.enabled = !this.enabled;
      try { localStorage.setItem('forest-sound', this.enabled ? 'on' : 'off'); } catch {}
      this.updateButton();
      if (this.enabled) void this.playUI('open');
      else if (this.context) { this.stopEffects(); void this.context.suspend().catch(() => {}); }
    };
    button.addEventListener('click', toggle);
    quickButton?.addEventListener('click', toggle);
    forestButton?.addEventListener('click',()=>{
      if(this.enabled && this.context?.state!=='running')void this.unlock();
      else toggle();
    });
    // Only real pointer/keyboard gestures can unlock audio on mobile browsers.
    const activate = event => {
      if (!event.isTrusted || event.target.closest('#sound-toggle,#taskbar-sound,#forest-sound')) return;
      void this.unlock();
    };
    document.addEventListener('pointerdown', activate, { passive: true });
    document.addEventListener('keydown', activate);
    document.addEventListener('visibilitychange', () => {
      if (!this.context) return;
      if (document.hidden) { this.stopEffects(); void this.context.suspend().catch(() => {}); }
      else void this.unlock();
    });
    window.addEventListener('pagehide', () => {
      this.stopEffects();
      if (this.context) void this.context.suspend().catch(() => {});
    });
    window.addEventListener('pageshow', () => { if (this.context) void this.unlock(); });
  }

  updateButton(unavailable = false) {
    this.button.textContent = unavailable ? 'Sound unavailable' : `Sound ${this.enabled ? 'on' : 'off'}`;
    this.button.setAttribute('aria-pressed', String(this.enabled && !unavailable));
    this.button.disabled = unavailable;
    if(this.forestButton){
      const playing=this.enabled && this.context?.state==='running' && !unavailable;
      this.forestButton.disabled=unavailable;
      this.forestButton.setAttribute('aria-pressed',String(playing));
      this.forestButton.setAttribute('aria-label',unavailable?'Sound unavailable':playing?'Mute forest sound':'Play forest sound');
      this.forestButton.title=unavailable?'Sound unavailable':playing?'Mute forest sound':'Play forest sound';
    }
    if(this.quickButton) {
      this.quickButton.disabled=unavailable;
      this.quickButton.setAttribute('aria-pressed',String(this.enabled && !unavailable));
      this.quickButton.setAttribute('aria-label',unavailable?'Sound unavailable':this.enabled?'Mute sound':'Enable sound');
      this.quickButton.title=unavailable?'Sound unavailable':this.enabled?'Sound on - click to mute':'Sound off - click to enable';
    }
  }

  async unlock() {
    if (!this.enabled || document.hidden) return false;
    try {
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) { this.updateButton(true); return false; }
        this.context = new AudioContext();
        this.context.addEventListener('statechange',()=>this.updateButton());
        this.createAmbience();
      }
      if (this.context.state !== 'running') await this.context.resume();
      // A mute or tab change can happen while resume is pending.
      if (!this.enabled || document.hidden) {
        await this.context.suspend();
        return false;
      }
      this.updateButton();
      return this.context.state === 'running';
    } catch { return false; }
  }

  createAmbience() {
    const ctx = this.context;
    this.master = ctx.createGain();
    this.master.gain.value = gainFromDb(-8);
    this.master.connect(ctx.destination);
    this.ambience = ctx.createGain();
    this.ambience.gain.value = 0;
    this.ambience.connect(this.master);
    this.effects = ctx.createGain();
    this.effects.gain.value = gainFromDb(-3);
    this.effects.connect(this.master);
    this.ui = ctx.createGain();
    this.ui.gain.value = gainFromDb(-4);
    this.ui.connect(this.master);

    // Original stereo wind and insect bed, generated locally with a quiet loop seam.
    const buffer = ctx.createBuffer(2, ctx.sampleRate * 12, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let wind = 0;
      for (let i = 0; i < samples.length; i++) {
        const t = i / ctx.sampleRate;
        const seam = Math.min(1, t / .2, (12 - t) / .2);
        wind = (wind + (Math.random() * 2 - 1) * .025) / 1.025;
        const breeze = .45 + .25 * Math.sin(t * Math.PI / 6 + channel);
        const chirp = Math.max(0, Math.sin(t * Math.PI * .5 + channel)) ** 8;
        const trill = (.5 + .5 * Math.sin(t * Math.PI * 34)) ** 4;
        samples[i] = seam * (wind * breeze + .018 * chirp * trill * Math.sin(t * Math.PI * (5400 + channel * 90)));
      }
    }
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    wind.connect(this.ambience);
    wind.start();
    this.setInside(this.inside);
    this.nextBird = ctx.currentTime + 1.5;
    this.birdTimer = setInterval(() => {
      if (!this.enabled || document.hidden || ctx.state !== 'running' || ctx.currentTime < this.nextBird) return;
      this.birdCall();
      this.nextBird = ctx.currentTime + 3 + Math.random() * 4.5;
    }, 1000);
  }

  birdCall() {
    // Short, varied phrases, with a quieter answering call across the clearing.
    const pitch=1900+Math.random()*850,pan=(Math.random()*.8+.2)*(Math.random()<.5?-1:1);
    const phrases=[[[1,1.4,.11],[1.23,.9,.16],[1.05,1.32,.10]],[[1.2,.92,.19],[1,1.38,.12]],[[1,1.25,.08],[1.1,1.42,.09],[1.2,.85,.20],[1,1.28,.09]]];
    const notes=phrases[Math.floor(Math.random()*phrases.length)];
    let delay=0;
    for(const [from,to,duration] of notes){
      this.tone(pitch*from,pitch*to,duration,.12,this.ambience,delay,pan);
      this.tone(pitch*from*2,pitch*to*2,duration,.012,this.ambience,delay,pan);
      delay+=duration+.075+Math.random()*.055;
    }
    if(Math.random()<.55)this.tone(pitch*.82,pitch*1.1,.19,.07,this.ambience,delay+.45,-pan*.8);
  }

  setInside(inside) {
    this.inside = inside;
    if(!inside && this.context)this.nextBird=this.context.currentTime+.7;
    this.powerId++;
    if (!inside) this.stopEffects();
    if (!this.ambience) return;
    this.ambience.gain.setTargetAtTime(gainFromDb(inside ? -19 : -3), this.context.currentTime, .5);
  }

  tone(from, to, duration, volume, destination, delay = 0, pan = 0, type = 'sine') {
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    const stereo = ctx.createStereoPanner();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + .008);
    envelope.gain.setValueAtTime(volume * .65, start + duration * .42);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    stereo.pan.value = pan;
    oscillator.connect(envelope).connect(stereo).connect(destination);
    if (destination === this.effects || destination === this.ui) this.effectSources.add(oscillator);
    oscillator.start(start);
    oscillator.stop(start + duration + .02);
    oscillator.onended = () => { this.effectSources.delete(oscillator); oscillator.disconnect(); envelope.disconnect(); stereo.disconnect(); };
  }

  stopEffects() {
    this.powerId++;
    for (const source of this.effectSources) { try { source.stop(); } catch {} }
    this.effectSources.clear();
  }

  async playUI(kind = 'click') {
    // Resume synchronously from the gesture before awaiting, including Safari.
    const ready=this.unlock(), id=this.powerId;
    if(!await ready || id!==this.powerId || !this.enabled || !this.inside || document.hidden)return;
    const now=this.context.currentTime;
    if(now-this.lastUI<.07 || this.effectSources.size>=8)return;
    this.lastUI=now;
    if(kind==='open' || kind==='navigate') {
      this.tone(520,620,.11,.28,this.ui,0,0,'triangle');
      this.tone(780,780,.14,.22,this.ui,.07);
    } else if(kind==='close') {
      this.tone(430,260,.12,.28,this.ui,0,0,'triangle');
    } else {
      this.tone(760,540,.065,.26,this.ui,0,0,'triangle');
    }
  }

  async powerOn() {
    const ready = this.unlock();
    const id = this.powerId;
    await ready;
    if (id !== this.powerId || !this.enabled || document.hidden || this.context?.state !== 'running' || !this.inside) return;
    // A soft switch thunk, rising electrical hum, and two short boot tones.
    this.tone(150, 55, .1, .45, this.effects, 0, 0, 'triangle');
    this.tone(65, 145, .65, .2, this.effects, .04, 0, 'triangle');
    this.tone(660, 660, .28, .32, this.effects, .92);
    this.tone(880, 880, .38, .28, this.effects, 1.18);
  }
}
