import * as THREE from 'three';
import './style.css';

document.querySelector('#app').innerHTML = `
  <main class="page">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">✦</div>
        <span>MADE OF MOMENTS</span>
      </div>
      <div class="top-note">A little universe of her</div>
    </header>

    <section class="intro">
      <div class="eyebrow">A PORTRAIT MADE OF LIGHT</div>
      <h1>Some people are <span>magic.</span></h1>
      <p class="subtitle">
        Thousands of tiny lights, finding their way home
        to create a portrait worth remembering.
      </p>
    </section>

    <section class="stage" id="stage">
      <div class="stage-label">01 / PARTICLE PORTRAIT</div>
      <div class="loading" id="loading">PREPARING HER UNIVERSE...</div>
      <div class="stage-status" id="status">INITIALISING</div>
    </section>

    <section class="controls">
      <button class="control-button primary" id="reform">✧ Rebuild portrait</button>
      <button class="control-button" id="scatter">Scatter the lights</button>
      <button class="control-button" id="change">Change colours</button>
    </section>

    <div class="palette-row">
      <span>Colour universe</span>
      <div class="swatches">
        <button class="swatch active" data-palette="original" title="Original colours" style="background:linear-gradient(135deg,#e6b7ff,#bca1e8)"></button>
        <button class="swatch" data-palette="violet" title="Violet" style="background:#a875ff"></button>
        <button class="swatch" data-palette="rose" title="Rose" style="background:#ff8cb9"></button>
        <button class="swatch" data-palette="gold" title="Gold" style="background:#f4cb79"></button>
        <button class="swatch" data-palette="ice" title="Ice" style="background:#8de7f4"></button>
      </div>
    </div>

    <section class="gallery" id="gallery">
      <label class="add-photo" for="photoInput" title="Add photographs">+</label>
      <input class="hidden-input" id="photoInput" type="file" accept="image/*" multiple>
    </section>

    <p class="hint">Move your cursor or touch the portrait to stir the lights.</p>
    <footer class="footer">MADE OF LIGHT · MADE OF MOMENTS</footer>
  </main>
`;

const stage = document.getElementById('stage');
const loading = document.getElementById('loading');
const statusText = document.getElementById('status');
const gallery = document.getElementById('gallery');
const photoInput = document.getElementById('photoInput');

// Particle count: high density, with a mobile performance limit.
const COUNT = window.innerWidth < 700 ? 45000 : 100000;

const FORMATION_TIME = 30000;
const SCATTER_TIME = 5500;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  42,
  stage.clientWidth / stage.clientHeight,
  0.1,
  100
);

camera.position.z = 15;

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const positions = new Float32Array(COUNT * 3);
const targets = new Float32Array(COUNT * 3);
const startPositions = new Float32Array(COUNT * 3);
const scatterTargets = new Float32Array(COUNT * 3);

const colors = new Float32Array(COUNT * 3);
const originalColors = new Float32Array(COUNT * 3);
const sizes = new Float32Array(COUNT);

const geometry = new THREE.BufferGeometry();

for (let i = 0; i < COUNT; i++) {
  const p = i * 3;

  positions[p] = (Math.random() - 0.5) * 22;
  positions[p + 1] = (Math.random() - 0.5) * 16;
  positions[p + 2] = (Math.random() - 0.5) * 8;

  sizes[i] = 0.65 + Math.random() * 0.35;
}

geometry.setAttribute(
  'position',
  new THREE.BufferAttribute(positions, 3)
);

geometry.setAttribute(
  'color',
  new THREE.BufferAttribute(colors, 3)
);

geometry.setAttribute(
  'aSize',
  new THREE.BufferAttribute(sizes, 1)
);

const material = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.NormalBlending,

  vertexShader: `
    attribute float aSize;
    attribute vec3 color;
    varying vec3 vColor;

    void main() {
      vColor = color;

      vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewPosition;

      gl_PointSize = aSize * (65.0 / -viewPosition.z);
    }
  `,

  fragmentShader: `
    varying vec3 vColor;

    void main() {
      float distanceFromCenter = distance(gl_PointCoord, vec2(0.5));

      if (distanceFromCenter > 0.5) discard;

      float edge = 1.0 - smoothstep(0.32, 0.5, distanceFromCenter);

      gl_FragColor = vec4(vColor, edge);
    }
  `
});

const particles = new THREE.Points(geometry, material);
scene.add(particles);

// Background stars
const starCount = 900;
const starPositions = new Float32Array(starCount * 3);

for (let i = 0; i < starCount; i++) {
  const p = i * 3;
  starPositions[p] = (Math.random() - 0.5) * 27;
  starPositions[p + 1] = (Math.random() - 0.5) * 19;
  starPositions[p + 2] = -3 - Math.random() * 10;
}

const starGeometry = new THREE.BufferGeometry();
starGeometry.setAttribute(
  'position',
  new THREE.BufferAttribute(starPositions, 3)
);

const stars = new THREE.Points(
  starGeometry,
  new THREE.PointsMaterial({
    color: 0xbda0e7,
    size: 0.035,
    transparent: true,
    opacity: 0.65
  })
);

scene.add(stars);

let mode = 'forming';
let transitionStart = performance.now();
let transitionDuration = FORMATION_TIME;
let activePalette = 'original';
let activePhotoIndex = 0;

let pointerActive = false;
const pointer = new THREE.Vector2(999, 999);
const pointerWorld = new THREE.Vector3();

const raycaster = new THREE.Raycaster();

const paletteTints = {
  original: [1, 1, 1],
  violet: [0.82, 0.58, 1],
  rose: [1, 0.56, 0.77],
  gold: [1, 0.82, 0.48],
  ice: [0.58, 0.91, 1]
};

let photoUrls = [];

function applyPalette(name) {
  activePalette = name;
  const tint = paletteTints[name];

  for (let i = 0; i < COUNT; i++) {
    const p = i * 3;

    colors[p] = Math.min(1, originalColors[p] * tint[0]);
    colors[p + 1] = Math.min(1, originalColors[p + 1] * tint[1]);
    colors[p + 2] = Math.min(1, originalColors[p + 2] * tint[2]);
  }

  geometry.attributes.color.needsUpdate = true;

  document.querySelectorAll('.swatch').forEach(button => {
    button.classList.toggle(
      'active',
      button.dataset.palette === name
    );
  });
}

function beginTransition(destination, duration, nextMode) {
  startPositions.set(positions);
  transitionStart = performance.now();
  transitionDuration = duration;
  mode = nextMode;
  statusText.textContent =
    nextMode === 'forming' ? 'GATHERING THE LIGHTS' : 'RELEASING THE LIGHTS';
}

function buildPortrait(image) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {
    willReadFrequently: true
  });

  // Higher source resolution preserves small facial details.
  const maxWidth = 420;
  const maxHeight = 540;

  const scale = Math.min(
    maxWidth / image.naturalWidth,
    maxHeight / image.naturalHeight,
    1
  );

  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  const data = ctx.getImageData(
    0, 0, canvas.width, canvas.height
  ).data;

  const pixelCount = canvas.width * canvas.height;

  if (pixelCount < 100) {
    throw new Error('The photograph is too small.');
  }

  // Uniform sampling across the entire photograph.
  // This avoids random gaps in important facial areas.
  const sceneHeight = 9.2;
  const sceneWidth = sceneHeight * canvas.width / canvas.height;

  for (let i = 0; i < COUNT; i++) {
    const pixelIndex = Math.min(
  pixelCount - 1,
  Math.floor(i * pixelCount / COUNT)
);
    const p = i * 3;
    const c = pixelIndex * 4;

    const x = pixelIndex % canvas.width;
    const y = Math.floor(pixelIndex / canvas.width);

    targets[p] =
      (x / (canvas.width - 1) - 0.5) * sceneWidth;

    targets[p + 1] =
      (0.5 - y / (canvas.height - 1)) * sceneHeight;

    // Tiny depth variation gives the portrait a little life
    // without destroying its recognizable silhouette.
    targets[p + 2] = (Math.random() - 0.5) * 0.07;

    originalColors[p] = data[c] / 255;
    originalColors[p + 1] = data[c + 1] / 255;
    originalColors[p + 2] = data[c + 2] / 255;
  }

  // Start particles across a wide spiral cloud.
  for (let i = 0; i < COUNT; i++) {
    const p = i * 3;
    const angle = i * 2.39996;
    const radius = 3 + Math.random() * 8;

    positions[p] = Math.cos(angle) * radius;
    positions[p + 1] = Math.sin(angle) * radius;
    positions[p + 2] = (Math.random() - 0.5) * 9;
  }

  // Prepare a beautiful scatter destination for each particle.
  for (let i = 0; i < COUNT; i++) {
    const p = i * 3;

    const angle = i * 2.39996;
    const radius = 2.5 + Math.random() * 6.5;

    scatterTargets[p] =
      targets[p] + Math.cos(angle) * radius;

    scatterTargets[p + 1] =
      targets[p + 1] + Math.sin(angle) * radius;

    scatterTargets[p + 2] =
      targets[p + 2] + (Math.random() - 0.5) * 8;
  }

  geometry.attributes.position.needsUpdate = true;

  applyPalette(activePalette);

  beginTransition(targets, FORMATION_TIME, 'forming');

  loading.classList.add('hidden');
}

function loadPhoto(url) {
  loading.classList.remove('hidden');
  loading.textContent = 'READING EVERY LITTLE DETAIL...';

  const image = new Image();

  image.onload = () => {
    try {
      buildPortrait(image);
    } catch (error) {
      console.error(error);
      loading.textContent = 'COULD NOT PROCESS THIS IMAGE';
      alert(error.message);
    }
  };

  image.onerror = () => {
    loading.textContent = 'PHOTOGRAPH NOT FOUND';
    console.error('Could not load:', url);
  };

  image.src = url;
}

function scatter() {
  beginTransition(
    scatterTargets,
    SCATTER_TIME,
    'scattering'
  );
}

function reform() {
  beginTransition(
    targets,
    FORMATION_TIME,
    'forming'
  );
}

function addThumbnail(url, index) {
  const button = document.createElement('button');
  button.className = 'gallery-item';
  button.type = 'button';
  button.title = `Photograph ${index + 1}`;

  const img = document.createElement('img');
  img.src = url;
  img.alt = `Portrait ${index + 1}`;

  button.appendChild(img);

  button.addEventListener('click', () => {
    activePhotoIndex = index;
    loadPhoto(url);
    updateThumbnails();
  });

  gallery.insertBefore(
    button,
    gallery.querySelector('.add-photo')
  );
}

function updateThumbnails() {
  gallery.querySelectorAll('.gallery-item').forEach((item, index) => {
    item.classList.toggle('active', index === activePhotoIndex);
  });
}

photoInput.addEventListener('change', event => {
  const files = Array.from(event.target.files || []);

  files.forEach(file => {
    if (!file.type.startsWith('image/')) return;

    const url = URL.createObjectURL(file);
    photoUrls.push(url);

    const index = photoUrls.length - 1;
    addThumbnail(url, index);

    if (index === 0) {
      activePhotoIndex = 0;
      loadPhoto(url);
      updateThumbnails();
    }
  });

  event.target.value = '';
});

document.getElementById('reform').addEventListener('click', reform);
document.getElementById('scatter').addEventListener('click', scatter);

document.getElementById('change').addEventListener('click', () => {
  const names = ['violet', 'rose', 'gold', 'ice', 'original'];
  const index = names.indexOf(activePalette);
  applyPalette(names[(index + 1) % names.length]);
});

document.querySelectorAll('.swatch').forEach(button => {
  button.addEventListener('click', () => {
    applyPalette(button.dataset.palette);
  });
});

// Mouse and touch interaction
function movePointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  pointerActive = true;
}

renderer.domElement.addEventListener('pointermove', movePointer);

renderer.domElement.addEventListener('pointerleave', () => {
  pointerActive = false;
  pointer.set(999, 999);
});

function animate() {
  requestAnimationFrame(animate);

  const now = performance.now();

  // Transition progress.
  let progress = Math.min(
    1,
    (now - transitionStart) / transitionDuration
  );

  // Smooth easing for formation and scattering.
  const eased = progress * progress * (3 - 2 * progress);

  if (mode === 'forming') {
    const seconds = Math.ceil(
      (1 - progress) * FORMATION_TIME / 1000
    );

    statusText.textContent = progress < 1
      ? `GATHERING THE LIGHTS · ${seconds}s`
      : 'HER PORTRAIT · COMPLETE';
  } else if (mode === 'scattering') {
    statusText.textContent = progress < 1
      ? 'A UNIVERSE OF LIGHT'
      : 'FLOATING THROUGH SPACE';
  }

  if (progress >= 1 && mode !== 'idle') {
    mode = mode === 'forming' ? 'idle' : 'scattered';
  }

  // Pointer interaction in the portrait plane.
  raycaster.setFromCamera(pointer, camera);
  raycaster.ray.intersectPlane(
    new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
    pointerWorld
  );

  const pos = geometry.attributes.position.array;

  for (let i = 0; i < COUNT; i++) {
    const p = i * 3;

    let tx = pos[p];
    let ty = pos[p + 1];
    let tz = pos[p + 2];

    if (mode === 'forming') {
      tx = startPositions[p] +
        (targets[p] - startPositions[p]) * eased;

      ty = startPositions[p + 1] +
        (targets[p + 1] - startPositions[p + 1]) * eased;

      tz = startPositions[p + 2] +
        (targets[p + 2] - startPositions[p + 2]) * eased;
    } else if (mode === 'scattering') {
      tx = startPositions[p] +
        (scatterTargets[p] - startPositions[p]) * eased;

      ty = startPositions[p + 1] +
        (scatterTargets[p + 1] - startPositions[p + 1]) * eased;

      tz = startPositions[p + 2] +
        (scatterTargets[p + 2] - startPositions[p + 2]) * eased;
    } else if (mode === 'idle') {
      tx = targets[p];
      ty = targets[p + 1];
      tz = targets[p + 2];
    } else if (mode === 'scattered') {
      const angle = now * 0.00025 + i * 0.0004;
      tx = scatterTargets[p] + Math.cos(angle) * 0.12;
      ty = scatterTargets[p + 1] + Math.sin(angle) * 0.12;
      tz = scatterTargets[p + 2] + Math.sin(angle * 0.7) * 0.15;
    }

    // Gentle cursor repulsion.
    if (pointerActive) {
      const dx = pos[p] - pointerWorld.x;
      const dy = pos[p + 1] - pointerWorld.y;
      const distanceSquared = dx * dx + dy * dy;

      if (distanceSquared < 2.0) {
        const distance = Math.sqrt(distanceSquared) + 0.001;
        const force = (1.4 - distance) * 0.09;

        tx += (dx / distance) * force;
        ty += (dy / distance) * force;
      }
    }

    const speed = mode === 'forming' ? 0.16 : 0.085;

    pos[p] += (tx - pos[p]) * speed;
    pos[p + 1] += (ty - pos[p + 1]) * speed;
    pos[p + 2] += (tz - pos[p + 2]) * speed;
  }

  geometry.attributes.position.needsUpdate = true;

  stars.rotation.z += 0.00006;

  renderer.render(scene, camera);
}

function resize() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
}

window.addEventListener('resize', resize);

animate();

// Automatically load the main portrait.
loadPhoto('/portrait.jpeg');