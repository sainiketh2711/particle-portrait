import './style.css';
import * as THREE from 'three';

const app = document.querySelector('#app');

app.innerHTML = `
  <div class="intro" id="intro">
    <div class="intro-stars" id="introStars"></div>
    <div class="intro-orbit orbit-one"></div>
    <div class="intro-orbit orbit-two"></div>

    <div class="intro-content">
      <p class="intro-eyebrow">AN UNIVERSE MADE OF MOMENTS</p>
      <div class="intro-symbol">✧</div>

      <h1>
        Some souls<br />
        <em>feel like starlight.</em>
      </h1>

      <p class="intro-description">
        Somewhere between a million little moments,<br />
        a universe found its favourite person.
      </p>

      <button class="enter-button" id="enterButton">
        <span>ENTER THE UNIVERSE</span>
        <span class="enter-arrow">↗</span>
      </button>

      <p class="intro-footer">A LITTLE SOMETHING MADE WITH CARE</p>
    </div>

    <div class="intro-bottom">
      <span>01 / A PORTRAIT IN PARTICLES</span>
      <span>MADE OF MOMENTS</span>
    </div>
  </div>

  <main class="main-experience" id="experience">
    <header class="topbar">
      <a class="brand" href="#">MADE OF MOMENTS<span> ✧</span></a>
      <span class="topbar-label">A DIGITAL UNIVERSE</span>
    </header>

    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">A MILLION LITTLE DETAILS</p>
        <h2>Some people<br /><em>are magic.</em></h2>
        <p class="hero-description">
          Every little dot holds a piece of a picture.
          Together, they become something beautiful.
        </p>
      </div>

      <div class="portrait-frame">
        <div id="portraitCanvas"></div>
        <div class="portrait-caption">
          <span>01 / THE PORTRAIT</span>
          <span>MADE OF STARDUST</span>
        </div>
      </div>

      <div class="controls">
        <button id="rebuildButton">✧ Reform portrait</button>
        <button id="scatterButton">Scatter particles</button>
        <button id="paletteButton">Change colours</button>

        <label class="upload-button">
          Add photographs
          <input
            id="photoInput"
            type="file"
            accept="image/*"
            multiple
            hidden
          />
        </label>
      </div>

      <div class="gallery" id="gallery"></div>
    </section>

    <footer class="page-footer">
      <span>EVERY DOT HAS A PLACE.</span>
      <span>MADE WITH A LITTLE MAGIC ✧</span>
    </footer>
  </main>
`;

// --------------------------------------------------
// INTRODUCTION
// --------------------------------------------------

const intro = document.querySelector('#intro');
const enterButton = document.querySelector('#enterButton');
const stars = document.querySelector('#introStars');

let hasEntered = false;

for (let i = 0; i < 150; i++) {
  const star = document.createElement('span');

  star.className = 'intro-star';
  star.style.left = `${Math.random() * 100}%`;
  star.style.top = `${Math.random() * 100}%`;
  star.style.animationDelay = `${Math.random() * 5}s`;
  star.style.animationDuration = `${2 + Math.random() * 4}s`;

  stars.appendChild(star);
}

// --------------------------------------------------
// PARTICLE SETTINGS
// --------------------------------------------------

const COUNT = window.innerWidth < 700 ? 45000 : 100000;

const FORMATION_TIME = 30000;
const SCATTER_TIME = 5500;

const palettes = [
  ['#fff1fa', '#e5a4ff', '#b68aff', '#83aaff'],
  ['#ffffff', '#ffd2e7', '#ff9cce', '#bd8cff'],
  ['#fff4d9', '#ffcf87', '#f58fbc', '#a98cff'],
  ['#d9fff8', '#a4e8ff', '#a4b5ff', '#e0a8ff'],
  ['#ffffff', '#f7e9ff', '#d6b7ff', '#ffb8d5']
];

let paletteIndex = 0;

let scene;
let camera;
let renderer;
let geometry;
let material;
let points;

let targets;
let scatterTargets;
let startPositions;
let currentPositions;

let mode = 'idle';

let transitionStart = 0;
let transitionDuration = FORMATION_TIME;

let activePhoto = null;
let animationStarted = false;

let pointerX = 0;
let pointerY = 0;
let pointerActive = false;
let pointerDirty = false;
let interactionEnabled = false;

// --------------------------------------------------
// THREE.JS INITIALIZATION
// --------------------------------------------------

function initThree() {
  const container = document.querySelector('#portraitCanvas');

  if (!container) {
    console.error('Portrait container was not found.');
    return;
  }

  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(
    45,
    container.clientWidth / container.clientHeight,
    0.1,
    100
  );

  camera.position.z = 12;

  renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
  );

  renderer.setSize(
    container.clientWidth,
    container.clientHeight
  );

  container.appendChild(renderer.domElement);

  // Mouse and touch pointer interaction
  renderer.domElement.addEventListener('pointermove', (event) => {
    const rect = renderer.domElement.getBoundingClientRect();

    const viewHeight =
      2 *
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
      camera.position.z;

    const viewWidth = viewHeight * camera.aspect;

    pointerX =
      ((event.clientX - rect.left) / rect.width - 0.5) *
      viewWidth;

    pointerY =
      (0.5 - (event.clientY - rect.top) / rect.height) *
      viewHeight;

    pointerActive = true;
    pointerDirty = true;
  });

  renderer.domElement.addEventListener('pointerleave', () => {
    pointerActive = false;
    pointerDirty = true;
  });

  // Particle geometry
  geometry = new THREE.BufferGeometry();

  currentPositions = new Float32Array(COUNT * 3);
  targets = new Float32Array(COUNT * 3);
  scatterTargets = new Float32Array(COUNT * 3);
  startPositions = new Float32Array(COUNT * 3);

  for (let i = 0; i < COUNT; i++) {
    const p = i * 3;

    currentPositions[p] =
      (Math.random() - 0.5) * 14;

    currentPositions[p + 1] =
      (Math.random() - 0.5) * 14;

    currentPositions[p + 2] =
      (Math.random() - 0.5) * 4;

    scatterTargets[p] =
      (Math.random() - 0.5) * 24;

    scatterTargets[p + 1] =
      (Math.random() - 0.5) * 24;

    scatterTargets[p + 2] =
      (Math.random() - 0.5) * 12;
  }

  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(currentPositions, 3)
  );

  // Keep the complete particle cloud inside its bounding volume.
  geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, 0, 0),
    30
  );

  // IMPORTANT: Preserve normal blending.
  material = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.018,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexColors: true,
    sizeAttenuation: true
  });

  points = new THREE.Points(geometry, material);

  scene.add(points);

  window.addEventListener('resize', resizeScene);

  animate();
}

// --------------------------------------------------
// RESPONSIVE RESIZING
// --------------------------------------------------

function resizeScene() {
  if (!renderer || !camera) return;

  const container = document.querySelector('#portraitCanvas');

  if (!container || !container.clientHeight) return;

  camera.aspect =
    container.clientWidth / container.clientHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    container.clientWidth,
    container.clientHeight
  );
}

// --------------------------------------------------
// IMAGE TO PARTICLE CONVERSION
// --------------------------------------------------

function buildPortrait(image) {
  if (!geometry || !material) return;

  const canvas = document.createElement('canvas');

  const ctx = canvas.getContext('2d', {
    willReadFrequently: true
  });

  if (!ctx) {
    console.error('Could not create image processing context.');
    return;
  }

  const maxWidth = 420;
  const maxHeight = 540;

  const scale = Math.min(
    maxWidth / image.width,
    maxHeight / image.height
  );

  canvas.width = Math.max(
    1,
    Math.round(image.width * scale)
  );

  canvas.height = Math.max(
    1,
    Math.round(image.height * scale)
  );

  ctx.drawImage(
    image,
    0,
    0,
    canvas.width,
    canvas.height
  );

  const imageData = ctx.getImageData(
    0,
    0,
    canvas.width,
    canvas.height
  );

  const data = imageData.data;

  const pixelCount = canvas.width * canvas.height;

  const portraitWidth = 5.8;

  const portraitHeight =
    portraitWidth * canvas.height / canvas.width;

  const colorArray = new Float32Array(COUNT * 3);

  const tintColor = new THREE.Color(
    palettes[paletteIndex][1]
  );

  for (let i = 0; i < COUNT; i++) {
    const pixelIndex = Math.min(
      pixelCount - 1,
      Math.floor(i * pixelCount / COUNT)
    );

    const pixel = pixelIndex * 4;

    const x = pixelIndex % canvas.width;

    const y = Math.floor(pixelIndex / canvas.width);

    const p = i * 3;

    // Full photograph positioning
    targets[p] =
      (x / canvas.width - 0.5) * portraitWidth;

    targets[p + 1] =
      (0.5 - y / canvas.height) * portraitHeight;

    targets[p + 2] =
      (Math.random() - 0.5) * 0.12;

    // Original photograph RGB
    let r = data[pixel] / 255;
    let g = data[pixel + 1] / 255;
    let b = data[pixel + 2] / 255;

    // Contrast enhancement
    const contrast = 1.45;

    r = Math.max(
      0,
      Math.min(1, (r - 0.5) * contrast + 0.5)
    );

    g = Math.max(
      0,
      Math.min(1, (g - 0.5) * contrast + 0.5)
    );

    b = Math.max(
      0,
      Math.min(1, (b - 0.5) * contrast + 0.5)
    );

    // Subtle palette tint
    colorArray[p] =
      r * 0.88 + tintColor.r * 0.12;

    colorArray[p + 1] =
      g * 0.88 + tintColor.g * 0.12;

    colorArray[p + 2] =
      b * 0.88 + tintColor.b * 0.12;
  }

  geometry.setAttribute(
    'color',
    new THREE.BufferAttribute(colorArray, 3)
  );

  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.color.needsUpdate = true;

  material.vertexColors = true;
  material.size = 0.014;

  interactionEnabled = false;
  pointerDirty = true;

  beginTransition(FORMATION_TIME, 'forming');
}

// --------------------------------------------------
// PARTICLE TRANSITIONS
// --------------------------------------------------

function beginTransition(duration, nextMode) {
  if (!currentPositions) return;

  startPositions = new Float32Array(currentPositions);

  transitionStart = performance.now();

  transitionDuration = duration;

  mode = nextMode;
}

function rebuild() {
  if (!activePhoto) return;

  if (!animationStarted) {
    initThree();
    animationStarted = true;
  }

  buildPortrait(activePhoto);
}

function scatter() {
  if (!animationStarted) return;

  interactionEnabled = false;

  beginTransition(SCATTER_TIME, 'scattered');
}

// --------------------------------------------------
// PARTICLE ANIMATION AND CURSOR INTERACTION
// --------------------------------------------------

function animate() {
  requestAnimationFrame(animate);

  if (!renderer || !scene || !camera) return;

  // Formation and scattering animation
  if (mode === 'forming' || mode === 'scattered') {
    const elapsed =
      performance.now() - transitionStart;

    const progress = Math.min(
      elapsed / transitionDuration,
      1
    );

    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;

    for (let i = 0; i < COUNT * 3; i++) {
      const destination =
        mode === 'forming'
          ? targets[i]
          : scatterTargets[i];

      currentPositions[i] =
        startPositions[i] +
        (destination - startPositions[i]) * eased;
    }

    geometry.attributes.position.needsUpdate = true;

    if (progress >= 1) {
      const finishedMode = mode;

      mode = 'idle';

      interactionEnabled =
        finishedMode === 'forming';

      pointerDirty = true;
    }
  }

  // Cursor ripple interaction
  if (
    mode === 'idle' &&
    interactionEnabled &&
    pointerDirty
  ) {
    for (let i = 0; i < COUNT; i++) {
      const p = i * 3;

      const baseX = targets[p];
      const baseY = targets[p + 1];
      const baseZ = targets[p + 2];

      let x = baseX;
      let y = baseY;
      let z = baseZ;

      if (pointerActive) {
        const dx = baseX - pointerX;
        const dy = baseY - pointerY;

        const distance = Math.sqrt(
          dx * dx + dy * dy
        );

        const radius = 1.15;

        if (distance < radius && distance > 0.0001) {
          const strength =
            (1 - distance / radius) * 0.32;

          x += (dx / distance) * strength;
          y += (dy / distance) * strength;
          z += strength * 0.7;
        }
      }

      currentPositions[p] = x;
      currentPositions[p + 1] = y;
      currentPositions[p + 2] = z;
    }

    geometry.attributes.position.needsUpdate = true;

    pointerDirty = false;
  }

  // Very subtle portrait movement
  if (points) {
    points.rotation.y =
      Math.sin(performance.now() * 0.0002) * 0.025;
  }

  renderer.render(scene, camera);
}

// --------------------------------------------------
// PHOTO MANAGEMENT
// --------------------------------------------------

function setPortraitFromImage(image) {
  activePhoto = image;

  if (!animationStarted) {
    initThree();
    animationStarted = true;
  }

  buildPortrait(image);
}

function addPhoto(url, label) {
  const image = new Image();

  image.onload = () => {
    const gallery = document.querySelector('#gallery');

    const item = document.createElement('button');

    item.className = 'gallery-item';

    const thumbnail = document.createElement('img');

    thumbnail.src = url;
    thumbnail.alt = 'Portrait thumbnail';

    const caption = document.createElement('span');

    caption.textContent = label;

    item.appendChild(thumbnail);
    item.appendChild(caption);

    item.addEventListener('click', () => {
      setPortraitFromImage(image);
    });

    gallery.appendChild(item);

    if (!activePhoto) {
      activePhoto = image;

      if (hasEntered) {
        setPortraitFromImage(image);
      }
    }
  };

  image.onerror = () => {
    console.error('Could not load photograph:', url);
  };

  image.src = url;
}

// --------------------------------------------------
// BUTTON EVENTS
// --------------------------------------------------

enterButton.addEventListener('click', () => {
  if (hasEntered) return;

  hasEntered = true;

  enterButton.disabled = true;

  enterButton.innerHTML =
    '<span>WELCOME TO THE UNIVERSE</span> <span>✧</span>';

  intro.classList.add('intro-leaving');

  setTimeout(() => {
    intro.style.display = 'none';

    document
      .querySelector('#experience')
      .classList.add('experience-visible');

    rebuild();
  }, 1100);
});

document
  .querySelector('#rebuildButton')
  .addEventListener('click', rebuild);

document
  .querySelector('#scatterButton')
  .addEventListener('click', scatter);

document
  .querySelector('#paletteButton')
  .addEventListener('click', () => {
    paletteIndex =
      (paletteIndex + 1) % palettes.length;

    rebuild();
  });

// --------------------------------------------------
// MULTIPLE PHOTO UPLOAD
// --------------------------------------------------

document
  .querySelector('#photoInput')
  .addEventListener('change', (event) => {
    const files = Array.from(
      event.target.files || []
    );

    files.forEach((file) => {
      if (!file.type.startsWith('image/')) return;

      const url = URL.createObjectURL(file);

      addPhoto(url, file.name);
    });

    event.target.value = '';
  });

// --------------------------------------------------
// LOAD ORIGINAL PHOTOGRAPH
// --------------------------------------------------

addPhoto('/portrait.jpeg', 'Original portrait');