const FONT = '800 100px "Hanken Grotesk"';
const MORPH_MS = 800;
const FRAME_MS = 1000 / 60;
const SWEEP_MS = 1300;
const ALWAYS_LOOSE = 0.05;
const MOODS = {
  idle: { leak: 0.3, spread: 0.1, solid: "#faf9f5", escaped: "#faf9f5" },
  scanning: { leak: 0, spread: 0.1, solid: "#faf9f5", escaped: "#faf9f5" },
  found: { leak: 1, spread: 0.18, solid: "#faf9f5", escaped: "#ff1f2d" },
  clear: { leak: 0, spread: 0.08, solid: "#8fd6a5", escaped: "#8fd6a5" },
};

function sampleText(text, width, height) {
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  context.font = FONT;
  const size = Math.min((width * 0.88 * 100) / context.measureText(text).width, height * 0.62);
  const step = Math.min(3 * devicePixelRatio, Math.max(1, size / 24));
  context.font = FONT.replace("100px", `${size}px`);
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = context.measureText(text);
  context.fillText(text, width / 2, (height + ascent - descent) / 2);

  const { data } = context.getImageData(0, 0, width, height);
  const points = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (data[(Math.floor(y) * width + Math.floor(x)) * 4 + 3] > 127) points.push({ x, y });
    }
  }
  return { points, step };
}

function gaussian() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(Math.random() * Math.PI * 2);
}

function createParticle({ x, y }, origin) {
  return {
    x,
    y,
    fromX: origin.x,
    fromY: origin.y,
    threshold: Math.random(),
    phase: Math.random(),
    speed: 0.00012 + Math.random() * 0.00016,
    drift: Math.random() - 0.5,
    offsetX: gaussian(),
    offsetY: gaussian(),
    lag: 0.08 + Math.random() * 0.12,
    pull: 0,
    swarmX: x,
    swarmY: y,
  };
}

function ease(rate, frames) {
  return 1 - (1 - rate) ** frames;
}

function scanAt(now, startedAt, width) {
  const progress = ((now - startedAt) / SWEEP_MS) * Math.PI;
  return {
    x: width * (0.5 - 0.48 * Math.cos(progress)),
    direction: Math.sign(Math.sin(progress)) || 1,
  };
}

function scanBrightness(scan, x, width) {
  const distance = ((scan.x - x) * scan.direction) / width;
  const falloff = distance > 0 ? 0.2 : 0.04;
  return 0.35 + 0.65 * Math.exp(-((distance / falloff) ** 2));
}

export function createParticles(canvas, initialText) {
  const context = canvas.getContext("2d");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let text = initialText;
  let mood = MOODS.idle;
  let leak = mood.leak;
  let particles = [];
  let step = 1;
  let morphStartedAt = 0;
  let frame = 0;
  let previousFrameAt = 0;
  let scanStartedAt = 0;
  let pointer = null;

  function followPointer(particle, base, target, frames) {
    particle.pull += ((target ? 1 : 0) - particle.pull) * ease(0.08, frames);
    if (particle.pull < 0.01) {
      particle.pull = 0;
      particle.swarmX = base.x;
      particle.swarmY = base.y;
      return;
    }
    if (!target) return;
    const spread = mood.spread * canvas.height;
    const follow = ease(particle.lag, frames);
    particle.swarmX += (target.x + particle.offsetX * spread - particle.swarmX) * follow;
    particle.swarmY += (target.y + particle.offsetY * spread - particle.swarmY) * follow;
  }

  function drawParticle(particle, now, morph, frames, scan) {
    const { width, height } = canvas;
    const x = particle.fromX + (particle.x - particle.fromX) * morph;
    const y = particle.fromY + (particle.y - particle.fromY) * morph;
    const limit = leak * (0.12 + 0.75 * (particle.x / width) ** 1.5);
    const strength = Math.min(1, Math.max(0, (limit - particle.threshold) * 8));
    const age = ((particle.phase + now * particle.speed) % 1) * strength;
    const wave = Math.sin(age * 5 + particle.x / height) * 0.12;
    const base = {
      x: x + age * age * width * 0.3,
      y: y + age * height * (wave + particle.drift * 0.7),
    };
    const isLoose = strength > 0 || particle.threshold < ALWAYS_LOOSE;
    followPointer(particle, base, isLoose && !scan ? pointer : null, frames);

    const alpha = (1 - age ** 3) * (scan ? scanBrightness(scan, particle.x, width) : 1);
    context.fillStyle = strength > 0 ? mood.escaped : mood.solid;
    context.globalAlpha = alpha + (1 - alpha) * particle.pull;
    context.fillRect(
      base.x + (particle.swarmX - base.x) * particle.pull,
      base.y + (particle.swarmY - base.y) * particle.pull,
      step * 0.72,
      step * 0.72,
    );
  }

  function render(now) {
    const elapsed = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, now - morphStartedAt) / MORPH_MS);
    const morph = 1 - (1 - elapsed) ** 4;
    const frames = Math.min(4, Math.max(0, now - previousFrameAt) / FRAME_MS);
    previousFrameAt = now;
    leak = reducedMotion.matches ? mood.leak : leak + (mood.leak - leak) * ease(0.06, frames);
    const isScanning = mood === MOODS.scanning && !reducedMotion.matches;
    const scan = isScanning ? scanAt(now, scanStartedAt, canvas.width) : null;
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const particle of particles) drawParticle(particle, now, morph, frames, scan);

    const isFollowing = pointer || particles.some((particle) => particle.pull > 0);
    const isSettled = elapsed === 1 && leak < 0.001 && !isScanning && !isFollowing;
    if (!reducedMotion.matches && !isSettled) frame = requestAnimationFrame(render);
  }

  function restart() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  }

  function rebuild() {
    if (canvas.width === 0 || canvas.height === 0) return;
    const previous = particles;
    const sample = sampleText(text, canvas.width, canvas.height);
    const { points } = sample;
    step = sample.step;
    particles = points.map((point, index) => {
      const origin = previous[Math.floor((index / points.length) * previous.length)] ?? point;
      return createParticle(point, origin);
    });
    morphStartedAt = performance.now();
    restart();
  }

  function resize() {
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    rebuild();
  }

  canvas.addEventListener("pointermove", ({ offsetX, offsetY }) => {
    if (reducedMotion.matches) return;
    pointer = { x: offsetX * devicePixelRatio, y: offsetY * devicePixelRatio };
    restart();
  });
  for (const type of ["pointerleave", "pointercancel"]) {
    canvas.addEventListener(type, () => {
      pointer = null;
    });
  }

  document.fonts.load(FONT).then(() => new ResizeObserver(resize).observe(canvas));

  return {
    show(nextText, nextMood) {
      mood = MOODS[nextMood];
      if (mood === MOODS.scanning) scanStartedAt = performance.now();
      if (nextText === text) return restart();
      text = nextText;
      rebuild();
    },
  };
}
