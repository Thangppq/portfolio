// Lightweight foreground atmosphere, sharing the scene's paused/motion-aware clock.
export class Atmosphere {
  constructor(sceneCanvas) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'atmosphere';
    this.canvas.setAttribute('aria-hidden', 'true');
    sceneCanvas.after(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    // One glow, stamped per firefly: far cheaper than a new gradient each frame.
    this.glow = document.createElement('canvas'); this.glow.width = this.glow.height = 64;
    const stamp = this.glow.getContext('2d');
    if (stamp) {
      const light = stamp.createRadialGradient(32, 32, 0, 32, 32, 32);
      light.addColorStop(0, 'rgba(250,255,190,1)');
      light.addColorStop(.12, 'rgba(226,250,130,.85)');
      light.addColorStop(.35, 'rgba(190,232,92,.22)');
      light.addColorStop(1, 'rgba(164,208,80,0)');
      stamp.fillStyle = light; stamp.fillRect(0, 0, 64, 64);
    }
    this.motes = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * .618034 + .13) % 1), y: .22 + ((i * .381966) % .65),
      phase: i * 2.39996, depth: .45 + (i % 5) * .2,
    }));
  }

  resize(width, height) {
    this.width = width; this.height = height;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(width * dpr); this.canvas.height = Math.round(height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Nearby insects slide outward and fade as the camera moves toward the computer.
  lean(amount, x, y) {
    amount = Math.min(1, Math.max(0, amount));
    if (amount === this.amount) return;
    this.amount = amount;
    const { style } = this.canvas;
    style.transformOrigin = `${x}% ${y}%`;
    style.transform = amount ? `scale(${1 + amount * .7})` : '';
    style.opacity = String(1 - amount * amount * (3 - 2 * amount));
  }

  draw(time, enabled, pointer, velocity) {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.width, h = this.height;
    ctx.clearRect(0, 0, w, h);
    if (!enabled) return;
    const mobile = w < 681;
    const lookX = (pointer[0] + 1) * w / 2;
    const lookY = (1 - pointer[1]) * h / 2;
    const reach = Math.min(w, h) * .32;
    const breezeX = Math.tanh(velocity[0] * .35);
    const breezeY = -Math.tanh(velocity[1] * .35);
    for (const mote of this.motes.slice(0, mobile ? 20 : 34)) {
      const { phase: p, depth: d } = mote;
      let x = w * mote.x + (Math.sin(time * .24 + p) * 38 + Math.sin(time * .61 + p * 3) * 12) * d - pointer[0] * 13 * d;
      let y = h * mote.y + (Math.cos(time * .19 + p) * 26 + Math.sin(time * .83 + p * 2) * 9) * d + pointer[1] * 9 * d;
      // Nearby lights drift with a passing look and settle as the pointer slows.
      const proximity = Math.max(0, 1 - Math.hypot(x - lookX, y - lookY) / reach);
      x += breezeX * proximity * proximity * 22 * d;
      y += breezeY * proximity * proximity * 16 * d;
      // Each firefly glows, then goes dark for a while, like the real thing.
      const blink = Math.max(0, Math.sin(time * (.9 + (p % 1) * .5) + p));
      const pulse = Math.pow(blink, 2.2);
      if (pulse < .02) continue;
      const radius = (mobile ? 10 : 14) * d;
      ctx.globalAlpha = pulse;
      ctx.drawImage(this.glow, x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.globalAlpha = 1;
    this.drawButterflies(ctx, time, w, h, mobile, pointer);
    for (let i = 0; i < (mobile ? 5 : 8); i++) {
      const phase = i * 2.39996, depth = .65 + (i % 3) * .35;
      const progress = (time / (25 + i * 3) + i * .173) % 1;
      const x = w * ((i * .618034 + .12) % 1) + Math.sin(progress * 6 + phase) * 55 * depth - pointer[0] * 18 * depth;
      const y = progress * (h + 90) - 45;
      ctx.save(); ctx.translate(x + breezeX * depth * 7, y + breezeY * depth * 3);
      ctx.rotate(Math.sin(time * .48 + phase) * .8 + phase + breezeX * depth * .22);
      ctx.scale(depth * (.4 + .6 * Math.abs(Math.cos(time * .65 + phase))), depth);
      ctx.globalAlpha = .48 * Math.min(1, progress * 12, (1-progress) * 12);
      // A turning leaf briefly catches the same warm canopy light.
      const sun=.5+.5*Math.sin(time*.48+phase);
      const base=i%2?[161,148,75]:[114,131,68];
      ctx.fillStyle=`rgb(${base[0]+sun*29},${base[1]+sun*23},${base[2]+sun*12})`;
      ctx.beginPath(); ctx.moveTo(0,-8); ctx.bezierCurveTo(9,-2,7,5,0,9); ctx.bezierCurveTo(-6,4,-6,-3,0,-8); ctx.fill();
      ctx.strokeStyle = `rgba(241,221,151,${.35+sun*.4})`; ctx.lineWidth = .55;
      ctx.beginPath(); ctx.moveTo(0,-6); ctx.quadraticCurveTo(2,0,0,10); ctx.stroke(); ctx.restore();
    }
  }

  // A few butterflies drift through the light, flapping and gliding.
  drawButterflies(ctx, time, w, h, mobile, pointer) {
    const kinds = [
      ['rgba(236,178,76,.92)', 'rgba(118,62,22,.9)'],
      ['rgba(244,240,214,.9)', 'rgba(120,118,92,.85)'],
      ['rgba(112,182,222,.92)', 'rgba(24,52,78,.9)'],
    ];
    const count = mobile ? 2 : 3;
    for (let i = 0; i < count; i++) {
      const p = i * 2.1 + .7, s = 1 + i * .23;
      const path = (t) => [
        w * (.5 + .38 * Math.sin(t * .07 * s + p) + .07 * Math.sin(t * .41 + p * 2)),
        h * (.42 + .2 * Math.sin(t * .11 * s + p * 1.7) + .05 * Math.sin(t * .67 + p)),
      ];
      const [x0, y0] = path(time), [x1, y1] = path(time + .15);
      const x = x0 - pointer[0] * 20, y = y0 + Math.sin(time * 5.5 + p) * 4 + pointer[1] * 12;
      const heading = Math.atan2(y1 - y0, x1 - x0);
      // Flap in bursts, with short glides between them.
      const burst = .5 + .5 * Math.sin(time * .9 + p);
      const flap = burst > .25 ? .18 + .82 * Math.abs(Math.sin(time * 15 + p)) : .55;
      const size = (mobile ? 1.05 : 1.4) * (.9 + (i % 2) * .25);
      const [fill, edge] = kinds[i % kinds.length];
      ctx.save(); ctx.translate(x, y); ctx.rotate(heading + Math.PI / 2); ctx.scale(size, size);
      for (const side of [-1, 1]) {
        ctx.save(); ctx.scale(side * flap, 1);
        ctx.fillStyle = fill; ctx.strokeStyle = edge; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.ellipse(6.5, -3.5, 7, 5, -.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(4.5, 4.5, 4.6, 3.6, .55, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(30,24,16,.95)';
      ctx.beginPath(); ctx.ellipse(0, 0, 1.3, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(30,24,16,.8)'; ctx.lineWidth = .7;
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(-2.5, -10); ctx.moveTo(0, -6); ctx.lineTo(2.5, -10); ctx.stroke();
      ctx.restore();
    }
  }
}
