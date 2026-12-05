const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const colors = [
  [.27, .55, .36], [.48, .72, .46], [.68, .83, .56],
  [1, .72, .33], [1, .88, .56], [1, .98, .79],
  [1, .40, .25], [.87, .96, .87], [1, .39, .70], [.31, .78, 1],
  [.65, .50, 1], [.44, 1, .58],
];
const sparkColors = ['255, 226, 166', '255, 126, 163', '129, 216, 255', '167, 243, 170'];
const qualityModes = {
  auto: { phone: 11800, desktop: 25500, phoneDpr: 1.55, desktopDpr: 1.85 },
  high: { phone: 19000, desktop: 38500, phoneDpr: 1.76, desktopDpr: 2.1 },
  ultra: { phone: 28000, desktop: 56000, phoneDpr: 2, desktopDpr: 2.35 },
};

export const themes = {
  green: { tint: [.35, 1, .57], sky: '78, 196, 125', glow: '127, 255, 175' },
  pink: { tint: [1, .47, .75], sky: '218, 90, 155', glow: '255, 139, 207' },
  blue: { tint: [.41, .79, 1], sky: '70, 153, 221', glow: '119, 213, 255' },
  gold: { tint: [1, .77, .37], sky: '213, 151, 68', glow: '255, 207, 121' },
  white: { tint: [1, 1, 1], sky: '167, 174, 185', glow: '249, 252, 255' },
};

function makeParticles(count) {
  const random = randomGenerator(934785);
  const points = [];
  function add(x, y, z, palette, size, alpha, kind = 0) {
    const angle = random() * TAU;
    const height = random() * 2 - 1;
    const radius = Math.sqrt(1 - height * height) * (.26 + Math.sqrt(random()) * (kind === 3 ? 1.68 : 1.29));
    points.push({
      x, y, z, sx: Math.cos(angle) * radius, sy: height * (1 + random() * .42),
      sz: Math.sin(angle) * radius, palette, size, alpha, kind, phase: random() * TAU,
    });
  }
  for (let i = 0; i < count; i++) {
    const level = Math.pow(random(), .83);
    const angle = random() * TAU;
    const tier = (level * 7.5) % 1;
    const radial = .043 + level * (.81 + tier * .30);
    const branch = Math.cos(angle * (5 + Math.floor(level * 3)) + level * 23);
    const radius = radial * (.79 + .21 * branch * branch) * (.37 + .71 * Math.pow(random(), .4));
    const y = -1.02 + level * 2 + (random() - .5) * .066 - tier * .030;
    const mix = random();
    const palette = mix < .37 ? 0 : mix < .66 ? 1 : mix < .77 ? 2 : mix < .9 ? 3 : mix < .974 ? 4 : mix < .988 ? 7 : 6;
    const bright = palette >= 3;
    add(Math.cos(angle) * radius, y, Math.sin(angle) * radius, palette,
      bright ? 2.2 + Math.pow(random(), 3) * 4.6 : 1.25 + random() * 1.8,
      bright ? .47 + random() * .39 : .17 + random() * .36);
  }
  for (const [ratio, turns, phase, accent] of [[.22, 5.8, .4, false], [.105, -4.8, 2.1, true]]) {
    const garlandCount = Math.round(count * ratio);
    for (let i = 0; i < garlandCount; i++) {
      const fraction = i / garlandCount;
      const level = .10 + fraction * .88;
      const angle = fraction * TAU * turns + phase;
      const radius = .035 + level * (1.02 + .017 * Math.sin(angle * 7)) + (random() - .5) * .045;
      const y = -1.02 + level * 2 + .023 * Math.sin(angle * 2) + (random() - .5) * .036;
      const supply = random();
      add(Math.cos(angle) * radius, y, Math.sin(angle) * radius, supply < .46 ? 3 : supply < .84 ? 4 : 5,
        1.9 + Math.pow(random(), 3.4) * (accent ? 4 : 6), (accent ? .30 : .56) + random() * .30, 1);
    }
  }
  for (let i = 0; i < count * .12; i++) {
    const angle = random() * TAU;
    const ring = Math.floor(random() * 3);
    const radius = .99 + ring * .19 + (random() - .5) * .15;
    add(Math.cos(angle) * radius, 1.07 + (random() - .5) * .11, Math.sin(angle) * radius,
      random() > .49 ? 4 : 1, 1.15 + random() * 2.5, .22 + random() * .38, 1);
  }
  for (let i = 0; i < count * .033; i++) {
    const angle = random() * TAU;
    const radius = Math.sqrt(random()) * .12;
    add(Math.cos(angle) * radius, .91 + random() * .19, Math.sin(angle) * radius, 3, 1.4 + random() * 2.6, .19 + random() * .33);
  }
  const bulbs = [6, 8, 9, 10, 11, 4];
  for (let i = 0; i < Math.max(65, count * .014); i++) {
    const level = .17 + random() * .80;
    const theta = random() * TAU;
    const radius = .05 + level * (.83 + random() * .18);
    add(Math.cos(theta) * radius, -1 + level * 1.98, Math.sin(theta) * radius,
      bulbs[i % bulbs.length], 5.2 + random() * 5.4, .74 + random() * .23, 4);
  }
  for (let i = 0; i < count * .045; i++) {
    const level = .13 + random() * .89;
    const theta = random() * TAU;
    const radius = .05 + level * (.83 + random() * .24);
    add(Math.cos(theta) * radius, level * 2 - 1.02, Math.sin(theta) * radius,
      i % 3 ? 5 : 4, 4.2 + Math.pow(random(), 3) * 7.5, .45 + random() * .49, 2);
  }
  for (let i = 0; i < count * .135; i++) {
    const level = random() * 1.20;
    const theta = random() * TAU;
    const radius = .13 + level * .87 + Math.pow(random(), 2) * .51;
    add(Math.cos(theta) * radius, level * 2 - 1.16, Math.sin(theta) * radius,
      i % 3 ? 7 : 4, .92 + random() * 2.5, .095 + random() * .23, 3);
  }
  // Each draw budget reveals a representative mix of branches, ribbons and sparks.
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [points[i], points[j]] = [points[j], points[i]];
  }
  return points;
}

const vertexSource = `
attribute vec3 aTree;
attribute vec3 aDust;
attribute vec3 aColor;
attribute vec4 aStyle;
uniform vec2 uCenter;
uniform vec2 uViewport;
uniform vec4 uPose;
uniform vec3 uMotion;
uniform vec4 uTheme;
uniform vec2 uDetail;
varying mediump vec3 vColor;
varying mediump float vAlpha;
varying mediump float vSpark;
void main() {
  float phase = aStyle.z;
  float kind = aStyle.w;
  bool bulb = kind > 3.5;
  float beat = .5+.5*sin(phase+uMotion.y*(1.5+phase*.38));
  float orbit = uMotion.y*.30 + phase;
  vec3 dust = aDust + vec3(sin(orbit)*.145, cos(orbit*1.18)*.115, sin(orbit*.77)*.09);
  vec3 tree = aTree;
  if (kind > 2.5 && !bulb) tree += vec3(cos(orbit),sin(orbit*1.22),sin(orbit))*.052;
  vec3 point = mix(tree,dust,uMotion.x);
  float x = point.x*uPose.x + point.z*uPose.y;
  float z = point.z*uPose.x - point.x*uPose.y;
  float depth = 1. + z*.19;
  vec2 pixel = uCenter + vec2(x,point.y+z*.145)*uPose.z*depth;
  gl_Position = vec4(pixel.x*2./uViewport.x-1., 1.-pixel.y*2./uViewport.y, 0., 1.);
  float glitter = kind > 1.5 && kind < 2.5 ? beat*beat*beat : 0.;
  gl_PointSize = clamp(aStyle.x*uMotion.z*depth*uPose.w*(1.+glitter*.36), 1.12, uDetail.y);
  float peak = max(aColor.r,max(aColor.g,aColor.b));
  float tint = kind < .5 ? .87 : kind < 1.5 ? .40 : .62;
  vec3 hue = mix(aColor, uTheme.rgb*(.46+.54*peak), tint);
  vColor = bulb ? aColor : mix(hue, vec3(1., .985, .92), glitter*.5);
  vAlpha = aStyle.y*(.72+z*.28)*(.65+.35*beat)*(bulb ? uTheme.a : 1.)*uDetail.x;
  vSpark = glitter;
}`;

const fragmentSource = `
precision mediump float;
varying mediump vec3 vColor;
varying mediump float vAlpha;
varying mediump float vSpark;
void main() {
  vec2 axis = abs(gl_PointCoord-.5)*2.;
  float d = length(axis);
  float core = (1.-smoothstep(.045,.40,d))*.92;
  float halo = (1.-smoothstep(.08,.98,d))*.29;
  float wings = vSpark*(1.-smoothstep(.02,.24,min(axis.x,axis.y)))*(1.-smoothstep(.19,.95,max(axis.x,axis.y)))*.62;
  gl_FragColor = vec4(vColor,vAlpha*(core+halo+wings));
}`;

function makeGpuRenderer(canvas, capacity) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const points = makeParticles(Math.ceil(capacity / 1.66));
  const data = new Float32Array(points.length * 13);
  points.forEach((point, index) => {
    const c = colors[point.palette];
    data.set([point.x, point.y, point.z, point.sx, point.sy, point.sz,
      ...c, point.size, point.alpha, point.phase, point.kind], index * 13);
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  ['aTree', 'aDust', 'aColor', 'aStyle'].forEach((name, index) => {
    const slot = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, index === 3 ? 4 : 3, gl.FLOAT, false, 52, index * 12);
  });
  const center = gl.getUniformLocation(program, 'uCenter');
  const viewport = gl.getUniformLocation(program, 'uViewport');
  const pose = gl.getUniformLocation(program, 'uPose');
  const motion = gl.getUniformLocation(program, 'uMotion');
  const theme = gl.getUniformLocation(program, 'uTheme');
  const detail = gl.getUniformLocation(program, 'uDetail');
  const maximumSize = Math.min(32, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1]);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return (frame) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(center, frame.cx, frame.cy);
    gl.uniform2f(viewport, frame.width, frame.height);
    gl.uniform4f(pose, frame.cos, frame.sin, frame.unit, frame.dpr);
    gl.uniform3f(motion, frame.spread, frame.time, frame.pointScale);
    gl.uniform4f(theme, ...frame.theme.tint, frame.decoration);
    const visible = Math.min(frame.density, points.length);
    gl.uniform2f(detail, Math.min(1.05, Math.pow(11000 / visible, .28)), maximumSize);
    gl.drawArrays(gl.POINTS, 0, visible);
  };
}

function makeFallbackRenderer(context, count = 1800) {
  const points = makeParticles(count);
  function spriteFor(values) {
    const sprite = document.createElement('canvas');
    sprite.width = 20;
    sprite.height = 20;
    const ctx = sprite.getContext('2d');
    const rgb = values.map(value => Math.round(value * 255)).join(',');
    const gradient = ctx.createRadialGradient(10, 10, 0, 10, 10, 10);
    gradient.addColorStop(0, `rgba(${rgb},1)`);
    gradient.addColorStop(.27, `rgba(${rgb},.8)`);
    gradient.addColorStop(.55, `rgba(${rgb},.27)`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 20, 20);
    return sprite;
  }
  const decorativeSprites = colors.map(spriteFor);
  let lastTheme;
  let sprites;
  return (f) => {
    if (lastTheme !== f.theme) {
      lastTheme = f.theme;
      sprites = colors.map(values => spriteFor(values.map((value, index) => value * .15 + f.theme.tint[index] * (.42 + .58 * Math.max(...values)) * .85)));
    }
    context.globalCompositeOperation = 'lighter';
    for (const p of points) {
      if (p.kind === 4 && f.decoration < .01) continue;
      const x = p.x + (p.sx - p.x) * f.spread;
      const y = p.y + (p.sy - p.y) * f.spread;
      const z = p.z + (p.sz - p.z) * f.spread;
      const rz = z * f.cos - x * f.sin;
      const depth = 1 + rz * .19;
      const px = f.cx + (x * f.cos + z * f.sin) * f.unit * depth;
      const py = f.cy + (y + rz * .145) * f.unit * depth;
      const size = Math.max(2, p.size * f.pointScale * depth * 1.33);
      context.globalAlpha = clamp(p.alpha * (.77 + rz * .23) * (.85 + .15 * Math.sin(p.phase + f.time * 2.4)) * (p.kind === 4 ? f.decoration : 1), 0, 1);
      context.drawImage((p.kind === 4 ? decorativeSprites : sprites)[p.palette], px - size / 2, py - size / 2, size, size);
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
  };
}

function drawGround(context, frame) {
  const { cx, cy, unit, spread } = frame;
  context.save();
  context.translate(cx, cy + unit * 1.07);
  context.scale(unit, unit * .24);
  context.globalAlpha = .84 - spread * .63;
  const light = context.createRadialGradient(0, 0, .03, 0, 0, 1.69);
  light.addColorStop(0, `rgba(${frame.theme.glow},.28)`);
  light.addColorStop(.42, `rgba(${frame.theme.glow},.14)`);
  light.addColorStop(.85, `rgba(${frame.theme.glow},.058)`);
  light.addColorStop(1, '#101c1200');
  context.fillStyle = light;
  context.fillRect(-1.7, -1.7, 3.4, 3.4);
  for (const [radius, stroke] of [[1.26, '#dfbd6b4f'], [1.38, '#bda96e38'], [1.55, '#a4bd831c']]) {
    context.strokeStyle = stroke;
    context.lineWidth = .009;
    context.beginPath();
    context.arc(0, 0, radius, 0, TAU);
    context.stroke();
  }
  context.restore();
}

function drawCrown(context, f) {
  const x = f.cx;
  const y = f.cy - f.unit * 1.16;
  const size = clamp(f.unit * .125, 13, 31);
  const pulse = .96 + .04 * Math.sin(f.time * 1.7);
  context.save();
  context.globalAlpha = (1 - f.spread) ** 2;
  const halo = context.createRadialGradient(x, y, 0, x, y, size * 3.9);
  halo.addColorStop(0, '#fff4cce8');
  halo.addColorStop(.17, `rgba(${f.theme.glow},.63)`);
  halo.addColorStop(.45, `rgba(${f.theme.glow},.21)`);
  halo.addColorStop(1, '#f2ba4d00');
  context.fillStyle = halo;
  context.fillRect(x - size * 4, y - size * 4, size * 8, size * 8);
  for (let ray = 0; ray < 8; ray++) {
    context.save();
    context.translate(x, y);
    context.rotate(ray * TAU / 8);
    const length = size * (ray % 2 ? .51 : ray % 4 ? .89 : 1.18) * pulse;
    const gradient = context.createLinearGradient(0, 0, 0, -length);
    gradient.addColorStop(0, '#fff9e5');
    gradient.addColorStop(.58, `rgb(${f.theme.glow})`);
    gradient.addColorStop(1, '#efc46b80');
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(-size * .14, 0);
    context.quadraticCurveTo(-size * .03, -length * .43, 0, -length);
    context.quadraticCurveTo(size * .03, -length * .43, size * .14, 0);
    context.fill();
    context.restore();
  }
  context.restore();
}

export function createScene(canvas, ornaments, onQuality = () => {}) {
  const backdrop = document.createElement('canvas');
  const particles = document.createElement('canvas');
  for (const layer of [backdrop, particles]) {
    layer.className = 'scene-layer';
    layer.setAttribute('aria-hidden', 'true');
  }
  canvas.before(backdrop, particles);
  const background = backdrop.getContext('2d');
  const context = canvas.getContext('2d');
  const compact = matchMedia('(pointer: coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const photoSlots = compact ? 10 : 14;
  const platform = compact ? 'phone' : 'desktop';
  const budgetFloor = compact ? 5200 : 9500;
  let density = qualityModes.auto[platform];
  let pixelLimit = qualityModes.auto[`${platform}Dpr`];
  let renderGpu;
  function initializeGpu() {
    try { renderGpu = makeGpuRenderer(particles, qualityModes.ultra[platform]); }
    catch { renderGpu = null; }
    reportQuality();
  }
  initializeGpu();
  particles.addEventListener('webglcontextlost', (event) => { event.preventDefault(); renderGpu = null; reportQuality(); redraw(); });
  particles.addEventListener('webglcontextrestored', () => { initializeGpu(); redraw(); });
  let fallback;
  let spread = 0;
  let targetSpread = 0;
  let zoom = 1;
  let targetZoom = 1;
  let rotation = .23;
  let lastTime = 0;
  let time = 0;
  let request = 0;
  let groundKey = '';
  let theme = themes.green;
  let decoration = 0;
  let decorated = false;
  let effectTime = -Infinity;
  let igniteEffect = false;
  let paused = false;
  let slowTime = 0;
  let lastPhotoDraw = -Infinity;
  const attractor = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const state = { width: 0, height: 0 };
  const pointers = new Map();
  const random = randomGenerator(1205);
  const snow = Array.from({ length: compact ? 42 : 70 }, () => [random(), random(), random(), random()]);
  const sparks = Array.from({ length: compact ? 53 : 78 }, () => [random(), random(), random(), random()]);

  function reportQuality() {
    onQuality({ gpu: Boolean(renderGpu), particles: density });
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const dpr = Math.min(devicePixelRatio || 1, pixelLimit);
    if (!(width && height) || (width === state.width && height === state.height && dpr === state.dpr)) return;
    Object.assign(state, { width, height, dpr, cx: width * .5, cy: height * .49 });
    for (const layer of [backdrop, particles, canvas]) {
      layer.width = Math.round(width * dpr);
      layer.height = Math.round(height * dpr);
    }
    background.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    groundKey = '';
    redraw();
  }

  function positionOrnaments(frame) {
    const buttons = ornaments.children;
    for (let i = 0; i < buttons.length; i++) {
      const button = buttons[i];
      const theta = i * 2.39996 + rotation;
      const level = .34 + (i % 6) * .102;
      const radius = .14 + level * .94;
      const depth = Math.cos(theta) * radius;
      const scale = 1 + depth * .19;
      const orbit = rotation * .79 + TAU * i / Math.max(5, buttons.length);
      const x = Math.sin(theta) * radius * scale * (1 - frame.spread) + Math.cos(orbit) * (.97 + .24 * (i % 3)) * frame.spread;
      const y = (-1.02 + level * 1.98 + depth * .145) * scale * (1 - frame.spread) + Math.sin(orbit) * (.67 + .12 * (i % 4)) * frame.spread;
      button.style.setProperty('--x', `${Math.round(frame.cx + x * frame.unit)}px`);
      button.style.setProperty('--y', `${Math.round(frame.cy + y * frame.unit)}px`);
      button.style.setProperty('--scale', (scale * (1 - frame.spread * .18)).toFixed(2));
      const opacity = depth < -.13 ? '0.59' : '1';
      if (button.style.opacity !== opacity) button.style.opacity = opacity;
    }
  }

  function drawEffects(frame) {
    const { cx, cy, unit, spread } = frame;
    if (spread > .15) {
      context.save();
      context.translate(cx, cy);
      context.lineWidth = .75;
      for (let i = 0; i < 3; i++) {
        context.rotate(Math.PI / 3 + frame.time * .009);
        context.beginPath();
        context.ellipse(0, 0, unit * .37, unit * (.15 + .06 * i), 0, 0, TAU);
        context.strokeStyle = `rgba(${frame.theme.glow},${spread * .44})`;
        context.stroke();
      }
      context.restore();
    }
    const age = frame.time - effectTime;
    for (const [direction, reach, delay, color] of sparks) {
      if (age > 2 && spread < .2) break;
      const angle = direction * TAU + frame.time * .18;
      const phase = igniteEffect ? age * 1.2 - delay * .25 : age - delay * .69;
      const shower = phase > 0 && phase < 1.08;
      if (!shower && spread < .3) continue;
      const x = shower ? cx + Math.cos(angle) * unit * reach * (igniteEffect ? 1.2 - phase : phase * .92)
        : cx + Math.cos(angle) * unit * (.55 + reach * .95) * spread;
      const y = shower ? cy + unit * (-1.27 + phase * 1.9 + reach * .25)
        : cy + Math.sin(angle) * unit * (.45 + delay * .77) * spread;
      const opacity = shower ? (1 - phase / 1.09) * .92 : spread * (.31 + reach * .37);
      const size = (1.4 + reach * 3.1) * frame.pointScale;
      const ink = color < .35 ? frame.theme.glow : sparkColors[Math.floor(color * sparkColors.length)];
      context.save();
      context.translate(x, y);
      context.rotate(angle);
      context.fillStyle = `rgba(${ink},${opacity.toFixed(2)})`;
      if (color > .53) context.fillRect(-size, -size * .6, size * 2, size * 1.2);
      else { context.beginPath(); context.arc(0, 0, size * .65, 0, TAU); context.fill(); }
      context.restore();
    }
  }

  function redraw() {
    if (!request && !document.hidden) request = requestAnimationFrame(render);
  }

  function render(now) {
    request = 0;
    if (document.hidden || !state.width) return;
    const interval = compact ? 29 : 14;
    const elapsed = lastTime ? now - lastTime : interval;
    if (!reduced.matches && !paused && elapsed < interval) { redraw(); return; }
    lastTime = now;
    const delta = Math.min(elapsed, 70) / 1000;
    if (!reduced.matches && !paused) {
      time += delta;
      if (!pointers.size) rotation += delta * .105;
    }
    if (renderGpu && !paused && !reduced.matches) {
      slowTime = elapsed > (compact ? 51 : 35) ? slowTime + Math.min(elapsed, 110) : Math.max(0, slowTime - elapsed);
      if (slowTime > 1450 && (density > budgetFloor || pixelLimit > 1.05)) {
        density = Math.max(budgetFloor, Math.floor(density * .80 / 100) * 100);
        pixelLimit = Math.max(1.05, Math.min(devicePixelRatio || 1, pixelLimit) - .18);
        slowTime = 0;
        reportQuality();
        resize();
      }
    }
    const ease = reduced.matches || paused ? 1 : 1 - Math.exp(-delta * (igniteEffect && time - effectTime < .9 ? 3.4 : 8));
    spread += (targetSpread - spread) * ease;
    zoom += (targetZoom - zoom) * ease;
    decoration += (Number(decorated) - decoration) * ease * .92;
    attractor.x += (attractor.targetX - attractor.x) * ease;
    attractor.y += (attractor.targetY - attractor.y) * ease;
    const unit = Math.min(state.height * .36, state.width * .341) * zoom;
    const frame = { ...state, cx: state.cx + attractor.x * unit * spread, cy: state.cy + attractor.y * unit * spread,
      unit, time, spread, theme, decoration, density, cos: Math.cos(rotation), sin: Math.sin(rotation), pointScale: clamp(unit / 168, .85, 1.6) };
    const key = spread >= .94 ? 'scattered' : `${Math.round(unit * 2)}:${Math.round(spread * 40)}:${Math.round(frame.cx)}:${Math.round(frame.cy)}:${theme.sky}`;
    if (groundKey !== key) {
      background.clearRect(0, 0, frame.width, frame.height);
      if (spread < .94) drawGround(background, frame);
      groundKey = key;
    }
    context.clearRect(0, 0, frame.width, frame.height);
    if (renderGpu) renderGpu(frame);
    else {
      fallback ||= makeFallbackRenderer(context);
      fallback(frame);
    }
    if (spread < .98) drawCrown(context, frame);
    drawEffects(frame);
    for (const [x, y, speed, seed] of snow) {
      const fall = (y + time * (.009 + speed * .018)) % 1;
      const drift = Math.sin(time * .37 + seed * 20) * 10;
      const opacity = (.19 + .45 * seed) * Math.sin(fall * Math.PI);
      context.fillStyle = `rgba(${frame.theme.glow},${opacity.toFixed(2)})`;
      context.beginPath();
      context.arc(x * frame.width + drift, fall * frame.height, .5 + seed * 1.35, 0, TAU);
      context.fill();
    }
    if (paused || reduced.matches || now - lastPhotoDraw > 23) { positionOrnaments(frame); lastPhotoDraw = now; }
    if (!reduced.matches && !paused) redraw();
  }

  function setZoom(value) { targetZoom = clamp(value, .66, 1.25); redraw(); }
  const gap = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointers.size >= 2) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const oldGap = pointers.size === 2 ? gap() : 0;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (oldGap > 3) setZoom(targetZoom * gap() / oldGap);
    else if (pointers.size === 1) rotation += (event.clientX - previous.x) * .012;
    redraw();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, ({ pointerId }) => pointers.delete(pointerId));
  }
  canvas.addEventListener('wheel', (event) => {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    setZoom(targetZoom * Math.exp(-event.deltaY * .0015));
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft') rotation -= .23;
    if (event.key === 'ArrowRight') rotation += .23;
    if (event.key === 'ArrowUp') setZoom(targetZoom + .1);
    if (event.key === 'ArrowDown') setZoom(targetZoom - .1);
    redraw();
  });
  new ResizeObserver(resize).observe(canvas);
  document.addEventListener('visibilitychange', () => {
    lastTime = 0;
    slowTime = 0;
    if (document.hidden) { cancelAnimationFrame(request); request = 0; }
    else redraw();
  });
  reduced.addEventListener('change', redraw);
  resize();
  return {
    setQuality(mode) {
      const preset = Object.hasOwn(qualityModes, mode) ? qualityModes[mode] : qualityModes.auto;
      density = preset[platform];
      pixelLimit = preset[`${platform}Dpr`];
      lastTime = 0;
      slowTime = 0;
      reportQuality();
      resize();
      redraw();
    },
    setSpread(value) { targetSpread = value; redraw(); },
    turnBy(value) { if (!pointers.size) rotation += value; redraw(); },
    setHand(x = 0, y = 0) { attractor.targetX = clamp(x, -.34, .34); attractor.targetY = clamp(y, -.28, .28); redraw(); },
    setTheme(value) { theme = themes[value] || themes.green; redraw(); },
    setPaused(value) { paused = value; lastTime = 0; redraw(); },
    ignite() { igniteEffect = true; effectTime = reduced.matches ? -Infinity : time; if (!reduced.matches) spread = .78; targetSpread = 0; redraw(); },
    addLights() { igniteEffect = false; effectTime = reduced.matches ? -Infinity : time; decorated = true; redraw(); },
    photoSlots,
    drawPhotoBackground(target, width, height) {
      const glow = target.createRadialGradient(width * .5, height * .34, 0, width * .5, height * .34, width * .67);
      glow.addColorStop(0, `rgba(${theme.glow},.27)`);
      glow.addColorStop(1, '#071410');
      target.fillStyle = '#071410'; target.fillRect(0, 0, width, height);
      target.fillStyle = glow; target.fillRect(0, 0, width, height);
      const half = Math.min(width * .24, height * .195);
      const frame = { cx: width * .5, cy: height * .31, unit: half, time, spread: 0,
        theme, decoration: 1, cos: Math.cos(rotation), sin: Math.sin(rotation), pointScale: width / 640 };
      drawGround(target, frame);
      makeFallbackRenderer(target)(frame);
      drawCrown(target, frame);
    },
    redraw,
  };
}
