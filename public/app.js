import { createScene, themes } from './scene.js';
import { startGestures } from './camera.js';
import { createBooth } from './booth.js';

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const LIMIT = 24;
const defaultWishes = [
  '愿你回头看时，记住的都是那些亮晶晶的小事。',
  '愿你总能给自己留一点时间，去喜欢一场雪。',
  '愿今夜的灯火，把你想见的人照得近一些。',
];
const scene = createScene($('scene'), $('ornaments'), ({ gpu, particles }) => {
  $('quality-status').textContent = gpu ? `当前使用 ${particles.toLocaleString('zh-CN')} 个粒子` : '当前使用兼容渲染模式';
});
const qualityButtons = [...document.querySelectorAll('[data-quality]')];
function selectQuality(choice) {
  const selected = qualityButtons.find(button => button.dataset.quality === choice) || qualityButtons[0];
  for (const button of qualityButtons) button.setAttribute('aria-pressed', String(button === selected));
  scene.setQuality(selected.dataset.quality);
  try { localStorage.setItem('winterwish.quality', selected.dataset.quality); } catch { /* Optional preference. */ }
}
let savedQuality;
try { savedQuality = localStorage.getItem('winterwish.quality'); } catch { /* Optional preference. */ }
selectQuality(savedQuality);
for (const button of qualityButtons) button.addEventListener('click', () => selectQuality(button.dataset.quality));
$('quality').addEventListener('click', () => $('quality-dialog').showModal());
let wish = { recipient: '', message: '' };
try { wish = { ...wish, ...JSON.parse(localStorage.getItem('winterwish.wish')) }; } catch { /* Storage can be unavailable in private contexts. */ }
let photos = [];
let toastTimer;
let wishTimer;
let scattered = false;
let wishIndex = 0;
let currentTheme = 'green';
try { currentTheme = localStorage.getItem('winterwish.theme') || 'green'; } catch { /* Optional preference. */ }

function selectTheme(choice) {
  currentTheme = Object.hasOwn(themes, choice) ? choice : 'green';
  document.documentElement.style.setProperty('--tree-rgb', themes[currentTheme].sky);
  document.querySelectorAll('[data-theme-choice]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.themeChoice === currentTheme)));
  scene.setTheme(currentTheme);
  try { localStorage.setItem('winterwish.theme', currentTheme); } catch { /* Optional preference. */ }
}
document.querySelectorAll('[data-theme-choice]').forEach(button => button.addEventListener('click', () => selectTheme(button.dataset.themeChoice)));
selectTheme(currentTheme);

function toast(message) {
  const element = $('toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 4400);
}

function updateDedication() {
  const element = $('dedication');
  element.textContent = wish.recipient ? `送给 ${wish.recipient}` : '';
  element.hidden = !wish.recipient;
}

function showWish() {
  const message = wish.message || defaultWishes[wishIndex++ % defaultWishes.length];
  $('wish-text').textContent = message;
  $('wish-card').hidden = false;
  clearTimeout(wishTimer);
  wishTimer = setTimeout(() => { $('wish-card').hidden = true; }, 8200);
}

function setTree(isScattered, withWish = false) {
  scattered = isScattered;
  scene.setSpread(scattered ? 1 : 0);
  $('gather').setAttribute('aria-pressed', String(!scattered));
  $('scatter').setAttribute('aria-pressed', String(scattered));
  if (scattered && withWish) showWish();
  else if (!scattered) { $('wish-card').hidden = true; clearTimeout(wishTimer); }
}

$('gather').addEventListener('click', () => setTree(false));
$('scatter').addEventListener('click', () => setTree(true, true));
$('light-tree').addEventListener('click', () => { setTree(false); scene.ignite(); });
$('decorate-tree').addEventListener('click', () => { setTree(false); scene.addLights(); });
$('scene').addEventListener('keydown', (event) => {
  if (event.code !== 'Space') return;
  event.preventDefault();
  if (event.repeat) return;
  setTree(!scattered, !scattered);
});
$('edit-wish').addEventListener('click', () => {
  $('recipient').value = wish.recipient;
  $('message').value = wish.message;
  $('wish-dialog').showModal();
});
$('wish-form').addEventListener('submit', (event) => {
  event.preventDefault();
  wish = { recipient: $('recipient').value.trim(), message: $('message').value.trim() };
  let saved = true;
  try { localStorage.setItem('winterwish.wish', JSON.stringify(wish)); } catch { saved = false; }
  updateDedication();
  $('wish-dialog').close();
  toast(saved ? '心愿已保存' : '心愿仅保留在本次打开期间');
  if (wish.message) setTree(true, true);
});
updateDedication();

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
}

function setQuiet(quiet) {
  $('shell').classList.toggle('quiet', quiet);
  $('exit-quiet').hidden = !quiet;
  (quiet ? $('exit-quiet') : $('quiet')).focus();
}
$('quiet').addEventListener('click', () => setQuiet(true));
$('exit-quiet').addEventListener('click', () => setQuiet(false));
document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
  if (event.key === 'Escape' && $('shell').classList.contains('quiet')) setQuiet(false);
  if (event.code === 'Space' && event.target === document.body && !event.metaKey && !event.ctrlKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) setTree(!scattered, !scattered);
  }
});

let database;
function openAlbumStorage() {
  database ||= new Promise((resolve, reject) => {
    const opening = indexedDB.open('winterwish', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('album');
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  }).catch((error) => { database = undefined; throw error; });
  return database;
}

async function albumStorage(blobs) {
  const storage = await openAlbumStorage();
  return new Promise((resolve, reject) => {
    const transaction = storage.transaction('album', blobs ? 'readwrite' : 'readonly');
    const store = transaction.objectStore('album');
    const request = blobs ? store.put(blobs, 'photos') : store.get('photos');
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function imageButton(className, url, label, listener) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.setAttribute('aria-label', label);
  const image = new Image();
  image.src = url;
  image.alt = '';
  image.decoding = 'async';
  if (className === 'album-photo') image.loading = 'lazy';
  button.append(image);
  button.addEventListener('click', listener);
  return button;
}

let photoUrls = [];
let albumBusy = true;
let ornamentOffset = 0;
let photoIndex = 0;
let fullPhotoUrl;

function showPhoto(index = 0) {
  if (!photos.length) return;
  photoIndex = ((index % photos.length) + photos.length) % photos.length;
  if (fullPhotoUrl) URL.revokeObjectURL(fullPhotoUrl);
  fullPhotoUrl = URL.createObjectURL(photos[photoIndex].full);
  $('photo-large').src = fullPhotoUrl;
  $('photo-position').textContent = `${photoIndex + 1} / ${photos.length}`;
  $('previous-photo').disabled = photos.length < 2;
  $('next-photo').disabled = photos.length < 2;
  if (!$('photo-dialog').open) $('photo-dialog').showModal();
}

function refreshOrnaments() {
  const count = Math.min(scene.photoSlots, photoUrls.length);
  const visible = [];
  for (let slot = 0; slot < count; slot++) {
    const index = (slot + ornamentOffset) % photoUrls.length;
    const button = imageButton('ornament', photoUrls[index], `查看第 ${index + 1} 张照片`, () => showPhoto(index));
    button.style.setProperty('--tilt', `${[-11, 10, 8, -8, 5, -6][slot % 6]}deg`);
    visible.push(button);
  }
  $('ornaments').replaceChildren(...visible);
  scene.redraw();
}

function renderPhotos() {
  for (const url of photoUrls) URL.revokeObjectURL(url);
  photoUrls = photos.map(photo => URL.createObjectURL(photo.thumb));
  const count = $('photo-count');
  count.textContent = photos.length;
  count.hidden = !photos.length;
  $('album-list').replaceChildren();
  $('view-album').hidden = !photos.length;
  $('choose-photos').disabled = albumBusy || photos.length >= LIMIT;
  photoUrls.forEach((url, index) => {
    const tile = document.createElement('div');
    tile.className = 'album-item';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'icon-button';
    remove.disabled = albumBusy;
    remove.setAttribute('aria-label', `移除第 ${index + 1} 张照片`);
    remove.append(icon('close'));
    remove.addEventListener('click', () => replacePhotos(photos.filter((_, position) => position !== index)));
    const label = `查看第 ${index + 1} 张照片`;
    tile.append(imageButton('album-photo', url, label, () => showPhoto(index)), remove);
    $('album-list').append(tile);
  });
  refreshOrnaments();
}

function setAlbumBusy(busy) {
  albumBusy = busy;
  $('choose-photos').disabled = busy || photos.length >= LIMIT;
  for (const button of $('album-list').querySelectorAll('.icon-button')) button.disabled = busy;
}

async function replacePhotos(next) {
  setAlbumBusy(true);
  photos = next;
  try { await albumStorage(next); }
  catch { toast('照片仅保留在本次打开期间'); }
  setAlbumBusy(false);
  renderPhotos();
}

function scaleImage(image, maximum, quality) {
  const ratio = Math.min(1, maximum / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const context = canvas.getContext('2d', { alpha: false });
  context.fillStyle = '#112118';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode image')), 'image/jpeg', quality));
}

async function preparePhoto(file, keepOriginal = false) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    const thumb = await scaleImage(image, 190, .78);
    const full = keepOriginal ? file : await scaleImage(image, 1050, .85);
    return { full, thumb };
  } finally { URL.revokeObjectURL(url); }
}

async function loadPhotos() {
  try {
    const saved = await albumStorage();
    if (!Array.isArray(saved)) return;
    let migrated = false;
    for (const element of saved.slice(0, LIMIT)) {
      if (element?.full instanceof Blob && element?.thumb instanceof Blob) photos.push(element);
      else if (element instanceof Blob) {
        try { photos.push(await preparePhoto(element, true)); migrated = true; }
        catch { photos.push({ full: element, thumb: element }); }
      }
    }
    if (migrated) await albumStorage(photos);
  } catch { /* Album access is optional in a preview environment. */ }
  finally { setAlbumBusy(false); renderPhotos(); }
}
void loadPhotos();
$('open-album').addEventListener('click', () => $('album-dialog').showModal());
$('view-album').addEventListener('click', () => { $('album-dialog').close(); showPhoto(); });
$('photo-dialog').addEventListener('close', () => {
  $('photo-large').removeAttribute('src');
  if (fullPhotoUrl) URL.revokeObjectURL(fullPhotoUrl);
  fullPhotoUrl = undefined;
});
$('previous-photo').addEventListener('click', () => showPhoto(photoIndex - 1));
$('next-photo').addEventListener('click', () => showPhoto(photoIndex + 1));
$('photo-dialog').addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') showPhoto(photoIndex - 1);
  if (event.key === 'ArrowRight') showPhoto(photoIndex + 1);
});
let swipe;
$('photo-large').parentElement.addEventListener('pointerdown', event => { swipe = event.clientX; });
$('photo-large').parentElement.addEventListener('pointerup', event => {
  if (Math.abs(event.clientX - swipe) > 34) showPhoto(photoIndex + (event.clientX < swipe ? 1 : -1));
  swipe = undefined;
});
$('choose-photos').addEventListener('click', () => $('files').click());
$('files').addEventListener('change', async (event) => {
  const files = [...event.target.files];
  event.target.value = '';
  if (!files.length || albumBusy) return;
  const slots = LIMIT - photos.length;
  setAlbumBusy(true);
  const next = [...photos];
  let failures = 0;
  for (const file of files.slice(0, slots)) {
    try { next.push(await preparePhoto(file)); } catch { failures++; }
  }
  if (next.length > photos.length) { setTree(false); await replacePhotos(next); }
  else setAlbumBusy(false);
  if (failures) toast(`有 ${failures} 张照片无法打开，可以试试 JPG 或 PNG`);
  else if (files.length > slots) toast(`树上最多能挂 ${LIMIT} 张照片`);
});

const video = $('video');
const handCanvas = $('hand-overlay');
const handInk = handCanvas.getContext('2d');
const handEdges = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
let cameraHandle;
let cameraReady = false;
let sceneCamera = false;

function cameraUi() {
  const preview = $('camera-preview');
  const compact = booth.isOpen || !sceneCamera;
  preview.hidden = !cameraHandle;
  preview.classList.toggle('in-booth', compact);
  preview.setAttribute('aria-hidden', String(compact));
  $('camera-button').setAttribute('aria-pressed', String(Boolean(cameraHandle && sceneCamera)));
}

function stopCamera() {
  cameraHandle?.stop();
  cameraHandle = undefined;
  cameraReady = false;
  sceneCamera = false;
  scene.setHand();
  handInk.clearRect(0, 0, handCanvas.width, handCanvas.height);
  cameraUi();
}

function drawHand(hand) {
  const { width, height } = handCanvas;
  handInk.clearRect(0, 0, width, height);
  if (!hand) return;
  const videoWidth = video.videoWidth || width;
  const videoHeight = video.videoHeight || height;
  const scale = Math.max(width / videoWidth, height / videoHeight);
  const x = point => (1 - point.x) * videoWidth * scale + (width - videoWidth * scale) / 2;
  const y = point => point.y * videoHeight * scale + (height - videoHeight * scale) / 2;
  handInk.strokeStyle = '#ffb3debb';
  handInk.fillStyle = '#ffecfa';
  handInk.lineWidth = 1.5;
  handInk.beginPath();
  for (const [a, b] of handEdges) { handInk.moveTo(x(hand[a]), y(hand[a])); handInk.lineTo(x(hand[b]), y(hand[b])); }
  handInk.stroke();
  handInk.beginPath();
  for (const p of hand) { handInk.moveTo(x(p) + 2.25, y(p)); handInk.arc(x(p), y(p), 2.25, 0, Math.PI * 2); }
  handInk.fill();
}

function onGesture(kind) {
  if (booth.isOpen) { if (booth.isLive && kind === 'open') booth.palm(); return; }
  if (document.querySelector('dialog[open]:not(#photo-dialog)')) return;
  const labels = { fist: '握拳 · 聚成树', open: '张掌 · 散成星光', ok: 'OK · 心愿',
    point: '食指 · 点亮树', pinch: scattered ? '捏合 · 翻照片' : '捏合 · 撒彩灯', peace: '比 V · 合照' };
  $('camera-status').textContent = labels[kind];
  switch (kind) {
    case 'fist': $('photo-dialog').close(); setTree(false); break;
    case 'open': if (!scattered) setTree(true); break;
    case 'point': $('photo-dialog').close(); setTree(false); scene.ignite(); break;
    case 'ok': setTree(true, true); break;
    case 'pinch':
      if (!scattered) scene.addLights();
      else if (photos.length) showPhoto($('photo-dialog').open ? photoIndex + 1 : 0);
      else toast('先挂一张照片，再捏合翻看');
      break;
    case 'peace': $('photo-dialog').close(); booth.open(); break;
  }
}

function requestCamera(forTree = false) {
  if (forTree) sceneCamera = true;
  if (cameraHandle) {
    cameraHandle.reset();
    cameraUi();
    if (cameraReady) booth.cameraConnected();
    return;
  }
  $('camera-status').textContent = '准备摄像头…';
  cameraHandle = startGestures(video, {
    onStatus(label) { $('camera-status').textContent = label; },
    onGesture,
    onTurn(value) { if (!booth.isOpen) scene.turnBy(value); },
    onHands(hand, kind) {
      if (booth.isOpen) return;
      drawHand(hand);
      if (scattered && hand && (kind === 'open' || kind === 'move')) {
        const palm = hand[9];
        scene.setHand((.5 - palm.x) * 1.02, (palm.y - .5) * .83);
      } else if (!hand) scene.setHand();
    },
    onConnected() { cameraReady = true; booth.cameraConnected(); },
    onModelError() { $('camera-status').textContent = '手势暂不可用，可用触控'; },
    onError(error) {
      stopCamera();
      const messages = { SecurityError: '摄像头需要安全连接', NotAllowedError: '请允许摄像头权限，或选择本地照片',
        NotFoundError: '没有可用的摄像头，也可选本地照片', NotReadableError: '摄像头暂时不可用' };
      const message = messages[error.name] || '无法开启摄像头，也可选本地照片';
      if (booth.isOpen) booth.cameraUnavailable(message);
      else toast(message);
    },
  });
  cameraUi();
}

const booth = createBooth(video, {
  requestCamera,
  stopCamera,
  onEnter() { scene.setPaused(true); cameraUi(); },
  onExit() { scene.setPaused(false); if (sceneCamera) cameraUi(); else stopCamera(); },
  async onHang(blob) {
    if (photos.length >= LIMIT) return false;
    if (albumBusy) throw new Error('Album is busy');
    setAlbumBusy(true);
    try { await replacePhotos([...photos, await preparePhoto(blob, true)]); }
    finally { setAlbumBusy(false); }
    setTree(false);
    return true;
  },
  drawBackground: scene.drawPhotoBackground,
});
window.winterWishPhotoFeedback = message => booth.setResultStatus(message);
$('open-booth').addEventListener('click', () => booth.open());
$('camera-button').addEventListener('click', () => {
  if (cameraHandle) stopCamera();
  else $('camera-dialog').showModal();
});
$('stop-camera').addEventListener('click', stopCamera);
$('enable-camera').addEventListener('click', () => { $('camera-dialog').close(); requestCamera(true); });
cameraUi();
function suspendCamera() {
  if (!cameraHandle && !booth.isOpen) return;
  stopCamera();
  booth.suspend();
  booth.cameraUnavailable('摄像头已暂停，可以重新开启');
}
document.addEventListener('visibilitychange', () => { if (document.hidden) suspendCamera(); });
window.addEventListener('pagehide', suspendCamera);
setInterval(() => {
  if (document.hidden || booth.isOpen || photoUrls.length <= scene.photoSlots || $('ornaments').contains(document.activeElement)) return;
  ornamentOffset = (ornamentOffset + scene.photoSlots) % photoUrls.length;
  refreshOrnaments();
}, 7200);
