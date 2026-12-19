// Draw a field of light behind the contact bar, then sample it through
// a rounded lens. Cache the lens geometry between resizes.
const canvas = document.querySelector('#light');
const nav = document.querySelector('nav');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const ctx = canvas.getContext('2d', {willReadFrequently: true});
let lens, elapsed = 0, last = 0, frame = 0, visible = false;

let waveTime = 0, textureTime = 0, buzz = 0;

function resize() {
  const rect = nav.getBoundingClientRect();
  const d = 2;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w*d);
  canvas.height = Math.round(h*d);

  ctx.scale(d,d);
  ctx.translate(w/2,h/2);
  const span = Math.min(w,1500);
  ctx.scale(span/1100, Math.min(span/780,1));
  ctx.globalCompositeOperation = 'lighter';
  const gradient = ctx.createLinearGradient(-550,0,550,0);
  for (const [at,color] of [[0,'#10204100'],[.19,'#748dff'],[.36,'#6edfff'],[.5,'#426092'],[.66,'#938bff'],[.83,'#657fea'],[1,'#19265100']]) {
    gradient.addColorStop(at,color);
  }
  ctx.strokeStyle = gradient;
  lens = makeLens(Math.round(rect.width*d), Math.round(rect.height*d));
  paint(elapsed);
}

// Smooth random values in space and time, with independent rows for each layer.
const lattice = Float32Array.from({length: 65536}, () => Math.random()*2-1);
const smooth = t => t*t*(3-2*t);
const mix = (a,b,t) => a+(b-a)*t;
function noise(x, time, seed) {
  const i = Math.floor(x), j = Math.floor(time);
  const k = i + j*257 + seed*7919;
  const u = smooth(x-i);
  const row = n => mix(lattice[n & 65535], lattice[(n+1) & 65535], u);
  return mix(row(k), row(k+257), smooth(time-j));
}

// Overlapping swells, snaps and occasional delayed echoes.
let nextPulse = 3.6, peaks = [];
function pulse(time) {
  const age = time-nextPulse;
  if (age < 0) return 0;
  if (!peaks.length) {
    const rand = Math.random;
    peaks.push([0, .07+rand()*.15, .38+rand()*.42, .62]);
    const count = 3+Math.floor(rand()*4);
    for (let i=0; i<count; i++) {
      peaks.push([rand()*.53, .025+rand()*.05, .07+rand()*.17, .25+rand()*.52]);
    }
    if (rand()<.55) peaks.push([.6+rand()*.28, .06, .19+rand()*.17, .35+rand()*.34]);
  }
  let strength = 0, finished = true;
  for (const [delay,attack,decay,gain] of peaks) {
    const t = age-delay;
    if (t >= attack+decay) continue;
    finished = false;
    if (t>0) strength += gain*smooth(t<attack ? t/attack : 1-(t-attack)/decay);
  }
  if (finished) {
    peaks = [];
    nextPulse = time + 3.5 + Math.random()*2.5;
  }
  return Math.tanh(strength*1.25);
}

function paint(time) {
  ctx.clearRect(-600,-2000,1200,4000);
  const left = 20 * Math.sin(waveTime * .27);
  const right = 18 * Math.sin(waveTime * .34);
  const middle = 8 * Math.sin(waveTime * .41);
  const drift = 30 * Math.sin(waveTime * .21);
  // Keep the shimmer continuous, with faster fluctuations during a burst.
  const brightness = 1 + .04*noise(0,time*1.6,10)
    + .025*noise(0,time*5,11) + .08*buzz*noise(0,time*12,12);
  // The strands share large movements but split into finer independent detail.
  const strands = [];
  function vibrate(x0,y0,x1,y1,x2,y2,x3,y3) {
    for (let i=1; i<=460; i++) {
      const u=i/460, v=1-u;
      const cubic = (a,b,c,d) => v*v*v*a + 3*v*v*u*b + 3*v*u*u*c + u*u*u*d;
      const x = cubic(x0,x1,x2,x3);
      const y = cubic(y0,y1,y2,y3);
      const envelope = buzz*(.82+.46*noise(x/90,textureTime*4,1));
      const swell = 2*noise(x/75,textureTime*3,2) + 3*noise(x/31,textureTime*6,3);
      const ripple = 8*noise(x/14,textureTime*9,4);
      const grain = 5*noise(x/6,textureTime*14,5) + 3*noise(x/3,textureTime*19,6);
      strands[0].lineTo(x,y+envelope*(swell+ripple+grain));
      strands[1].lineTo(x,y+envelope*(swell+6*noise(x/18,textureTime*7,7)+4*noise(x/8,textureTime*11,8)));
      strands[2].lineTo(x,y+envelope*(swell*.55-ripple+7*noise(x/5,textureTime*17,9)));
    }
  }
  if (buzz) {
    for (let i=0;i<3;i++) {
      const path = new Path2D();
      path.moveTo(-560,75-left/2);
      strands.push(path);
    }
    vibrate(-560,75-left/2,-300,155+left,-217+drift,-125-left,drift,-16+middle);
    vibrate(drift,-16+middle,234+drift,89+right,270,-145-right,560,-92+right/2);
  }
  function arc(t, width, alpha) {
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha*brightness;
    if (buzz && t === 0 && width <= 6) {
      ctx.stroke(strands[0]);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(-560,75-105*t-left/2);
    ctx.bezierCurveTo(-300,155-100*t+left,-217+drift,-125+139*t-left,drift,-16+44*t+middle);
    ctx.bezierCurveTo(234+drift,89-46*t+right,270,-145+148*t-right,560,-92+87*t+right/2);
    ctx.stroke();
  }
  for (let i=0; i<95; i++) {
    const t = i/95;
    arc(t*t, 1.6, .045*(1-t));
  }
  for (const [size,opacity] of [[1,.42],[3,.09]]) arc(0,size,opacity);
  for (let i=1; i<=22; i++) arc(0, 2+i*i*.33, .035*(1-i/26));
  arc(.23,.8,.17);
  arc(.8,.7,.14);

  if (buzz) {
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = .36*buzz*brightness;
    ctx.stroke(strands[1]);
    ctx.globalAlpha = .24*buzz*brightness;
    ctx.stroke(strands[2]);
  }
  lens();
}

// Pull samples toward the centre, more strongly near the bevel.
function makeLens(W,H) {
  const x0 = Math.round((canvas.width-W)/2), y0 = Math.round((canvas.height-H)/2);
  const offsets = new Uint32Array(W*H);
  const weights = new Float32Array(W*H*3);
  const out = ctx.createImageData(W,H);
  const r = H/2, stem = W/2-r;
  for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
    const u = x+.5-W/2, v = y+.5-r;
    const dx = u - Math.max(-stem,Math.min(stem,u));
    const radius = Math.hypot(dx,v)/r;
    const i = y*W+x;
    const bend = radius<1 ? .13+.65*Math.pow(radius,5) : 0;
    const sx = x-dx*bend, sy = y-v*bend;
    offsets[i] = (Math.floor(sy)*W+Math.floor(sx))*4;
    weights[3*i] = sx%1;
    weights[3*i+1] = sy%1;
    weights[3*i+2] = radius < 1 ? .32+.68*Math.pow(radius,3) : 1;
  }
  return () => {
    const src = ctx.getImageData(x0,y0,W,H).data;
    for (let i=0;i<offsets.length;i++) {
      const j = offsets[i], a = weights[3*i], b = weights[3*i+1];
      for (let k=0;k<4;k++) {
        const top = src[j+k]*(1-a) + (src[j+4+k] || 0)*a;
        const bottom = (src[j+4*W+k] || 0)*(1-a) + (src[j+4*W+4+k] || 0)*a;
        out.data[4*i+k] = (top*(1-b)+bottom*b)*(k===3 ? weights[3*i+2] : 1);
      }
    }
    ctx.putImageData(out,x0,y0);
  };
}

// Advance the ribbon independently of the pulse schedule and brightness.
// The fine noise already moves quickly, so give it a smaller speed boost.
function advance(dt) {
  elapsed += dt;
  const previous = buzz;
  buzz = pulse(elapsed);
  const boost = (smooth(previous) + smooth(buzz)) / 2;
  waveTime += dt * (1 + 40*boost);
  textureTime += dt * (1 + 1.5*boost);
}

function tick(now) {
  if (!last) last = now;
  if (buzz || now-last >= 1000/24) {
    advance(Math.min(now-last,100)/1000);
    last = now;
    paint(elapsed);
  }
  frame = requestAnimationFrame(tick);
}
function updateMotion() {
  cancelAnimationFrame(frame);
  last = 0;
  if (motion.matches && lens) {
    elapsed = waveTime = textureTime = buzz = 0;
    peaks = [];
    nextPulse = 3.6;
    paint(0);
  }
  if (!motion.matches && visible && !document.hidden) frame = requestAnimationFrame(tick);
}
const observer = new ResizeObserver(resize);
observer.observe(nav);
observer.observe(canvas);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  updateMotion();
}).observe(nav);
motion.addEventListener('change', updateMotion);
document.addEventListener('visibilitychange', updateMotion);
