import { loadFaceTracker } from './camera.js';

const FILTERS = [
  { label: '原片', css: 'none' }, { label: '暖冬', css: 'sepia(.24) saturate(1.3) brightness(1.07)' },
  { label: '雪夜', css: 'saturate(.72) hue-rotate(12deg) contrast(1.06) brightness(1.08)', tint: '#9ed3fa25' },
  { label: '金粉', css: 'saturate(1.15) contrast(1.06)', tint: '#ffbc4c2b' },
  { label: '柔雾', css: 'brightness(1.16) contrast(.86) saturate(.90)', tint: '#e8cced22' },
  { label: '复古', css: 'sepia(.39) saturate(.88) contrast(1.08)' },
];
const STICKERS = [
  ['hat', '🎅', '圣诞帽'], ['star', '★', '星星'], ['pink', '♥', '爱心'], ['snow', '❄', '雪花'],
  ['tree', '🎄', '小圣诞树'], ['gift', '🎁', '礼物'], ['candy', '🍬', '糖果'], ['snowman', '⛄', '雪人'],
];
const $ = id => document.getElementById(id);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function printSize(aspect, width) {
  return { width, height: width * (aspect === 'portrait' ? 1.40 : .86) };
}

function imageRect(width, height) {
  const margin = width * .030;
  return { x: margin, y: margin, width: width - margin * 2, height: height - width * .103 };
}

function imageDimensions(source) {
  return [source.videoWidth || source.naturalWidth || source.width, source.videoHeight || source.naturalHeight || source.height];
}

function centeredCrop(source, rect) {
  const [width, height] = imageDimensions(source);
  const ratio = Math.max(rect.width / width, rect.height / height);
  const w = rect.width / ratio;
  const h = rect.height / ratio;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

function drawHat(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.rotate(-.12);
  ctx.fillStyle = '#d91f36';
  ctx.beginPath();
  ctx.moveTo(-42, 27); ctx.bezierCurveTo(-23, 3, -24, -48, 15, -40);
  ctx.bezierCurveTo(33, -40, 39, -22, 50, -12); ctx.lineTo(31, -10);
  ctx.bezierCurveTo(29, 1, 32, 14, 40, 30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff7e8';
  ctx.fillRect(-47, 21, 92, 18);
  ctx.beginPath(); ctx.arc(48, -13, 12, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSticker(ctx, sticker, rect) {
  const x = rect.x + rect.width * sticker.x;
  const y = rect.y + rect.height * sticker.y;
  const size = rect.width * sticker.scale;
  if (sticker.kind === 'hat') { drawHat(ctx, x, y, size); return; }
  const entry = STICKERS.find(([id]) => id === sticker.kind);
  if (!entry) return;
  ctx.save();
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowBlur = size * .10;
  ctx.shadowColor = '#37162586';
  ctx.fillStyle = sticker.kind === 'pink' ? '#ff79a5' : sticker.kind === 'snow' ? '#ecfaff' : '#ffe08f';
  ctx.fillText(entry[1], x, y);
  ctx.restore();
}

function paintPrint(ctx, dimensions, source, mirror, filter, stickers, autoHat, face, background) {
  const { width, height } = dimensions;
  const rect = imageRect(width, height);
  ctx.fillStyle = '#fff0d5';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.width, rect.height); ctx.clip();
  if (source) {
    const crop = centeredCrop(source, rect);
    ctx.save();
    if (mirror) { ctx.translate(rect.x * 2 + rect.width, 0); ctx.scale(-1, 1); }
    ctx.filter = filter.css;
    ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, rect.x, rect.y, rect.width, rect.height);
    ctx.restore();
    if (filter.tint) { ctx.fillStyle = filter.tint; ctx.fillRect(rect.x, rect.y, rect.width, rect.height); }
    if (autoHat) {
      const raw = face ? (face.originX + face.width * .49 - crop.x) / crop.width : .5;
      const x = clamp(mirror ? 1 - raw : raw, .15, .85);
      const y = clamp(face ? (face.originY - face.height * .12 - crop.y) / crop.height : .23, .13, .84);
      const scale = clamp(face ? face.width / crop.width * .90 : .27, .19, .56);
      drawSticker(ctx, { kind: 'hat', x, y, scale }, rect);
    }
  } else {
    ctx.save(); ctx.translate(rect.x, rect.y); background(ctx, rect.width, rect.height); ctx.restore();
  }
  for (const sticker of stickers) drawSticker(ctx, sticker, rect);
  ctx.restore();
  ctx.fillStyle = '#5c462e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `italic ${width * .044}px Georgia, serif`;
  ctx.fillText('Merry Christmas', width * .5, rect.y + rect.height + width * .038);
}

function buttonGroup(container, entries, select) {
  entries.forEach(({ key, text, name }, index) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    if (name) { element.title = name; element.setAttribute('aria-label', `添加${name}贴纸`); }
    element.addEventListener('click', () => select(key, index));
    container.append(element);
  });
}

function setPressed(buttons, selected) {
  [...buttons].forEach((button, index) => button.setAttribute('aria-pressed', String(index === selected)));
}

export function createBooth(video, { requestCamera, stopCamera, onEnter, onExit, onHang, drawBackground }) {
  const dialog = $('booth-dialog');
  const canvas = $('booth-frame');
  const ctx = canvas.getContext('2d', { alpha: false });
  const status = $('booth-status');
  let image;
  let mirror = true;
  let aspect = 'landscape';
  let filter = 0;
  let stickers = [];
  let selected = -1;
  let dragId;
  let autoHat = false;
  let detector;
  let loadingFace = false;
  let face;
  let lastFaceTime = 0;
  let lastVideoTime = -1;
  let lastPaint = -Infinity;
  let repaint = 0;
  let deadline = 0;
  let timer;
  let capturePending = false;
  let photo;
  let photoUrl;
  let hangBusy = false;
  let session = 0;
  let previewBackground;

  function source() { return image || (video.srcObject && video.readyState >= 2 && video.videoWidth ? video : null); }

  function drawPreviewBackground(target, width, height) {
    const w = Math.ceil(width), h = Math.ceil(height);
    if (!previewBackground || previewBackground.width !== w || previewBackground.height !== h) {
      previewBackground = document.createElement('canvas');
      previewBackground.width = w;
      previewBackground.height = h;
      drawBackground(previewBackground.getContext('2d'), w, h);
    }
    target.drawImage(previewBackground, 0, 0, width, height);
  }

  function paint() {
    paintPrint(ctx, canvas, source(), mirror && !image, FILTERS[filter], stickers, autoHat, face, drawPreviewBackground);
  }

  function fitCanvas() {
    const size = printSize(aspect, aspect === 'portrait' ? 357 : 480);
    canvas.width = Math.round(size.width);
    canvas.height = Math.round(size.height);
    paint();
  }

  function schedule() {
    if (dialog.open && !photo && !document.hidden && !repaint) repaint = requestAnimationFrame(tick);
  }

  function tick(now) {
    repaint = 0;
    if (!dialog.open || photo || document.hidden) return;
    if (!image && video.readyState >= 2 && video.srcObject && now - lastPaint > 46 && lastVideoTime !== video.currentTime) {
      lastVideoTime = video.currentTime;
      lastPaint = now;
      if (autoHat && detector && now - lastFaceTime > 205) {
        lastFaceTime = now;
        try {
          const found = detector(video, now);
          if (found && face) {
            for (const key of ['originX', 'originY', 'width', 'height']) face[key] += (found[key] - face[key]) * .48;
          } else face = found ? { ...found } : null;
        } catch { detector = null; face = null; status.textContent = '可拖动圣诞帽贴纸来调整位置'; }
      }
      paint();
    }
    if (!image && video.srcObject) schedule();
  }

  function cancelCountdown() {
    clearTimeout(timer);
    deadline = 0;
    $('booth-countdown').hidden = true;
    $('booth-capture').disabled = !source() || capturePending;
  }

  function disposePhoto() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = undefined;
    photo = undefined;
    $('booth-photo').removeAttribute('src');
  }

  function showCamera() {
    $('booth-camera').hidden = false;
    $('booth-result').hidden = true;
    $('booth-title').textContent = '和圣诞树合照';
    $('booth-capture').disabled = !source();
    status.textContent = image ? '已选照片，可调整滤镜和贴纸' : source() ? '张开手掌或点按钮，开始 5 秒倒计时' : '启用摄像头，或选择一张本地照片';
    fitCanvas();
    schedule();
  }

  async function takePhoto() {
    const input = source();
    if (!input) { cancelCountdown(); return; }
    capturePending = true;
    const currentSession = session;
    cancelCountdown();
    const receipt = document.createElement('canvas');
    receipt.width = 900;
    receipt.height = 1125;
    const output = receipt.getContext('2d', { alpha: false });
    drawBackground(output, receipt.width, receipt.height);
    const height = receipt.height * .56;
    const width = Math.min(receipt.width * .77, height / (aspect === 'portrait' ? 1.40 : .86));
    const size = printSize(aspect, width);
    output.save();
    output.translate(receipt.width * .50, receipt.height * .654);
    output.rotate(-.032);
    output.translate(-width / 2, -size.height / 2);
    output.save();
    output.shadowBlur = 26; output.shadowColor = '#020a06ce';
    output.fillStyle = '#fff0d5'; output.fillRect(0, 0, size.width, size.height);
    output.restore();
    paintPrint(output, size, input, mirror && !image, FILTERS[filter], stickers, autoHat, face, drawBackground);
    output.restore();
    try {
      const result = await new Promise(resolve => receipt.toBlob(resolve, 'image/jpeg', .89));
      if (!dialog.open || currentSession !== session) return;
      if (!result) { status.textContent = '生成失败，可以重拍'; return; }
      photo = result;
      photoUrl = URL.createObjectURL(photo);
      $('booth-photo').src = photoUrl;
      $('booth-camera').hidden = true;
      $('booth-result').hidden = false;
      $('booth-title').textContent = '合照完成';
      $('booth-result-status').textContent = '';
      $('booth-hang').disabled = false;
      stopCamera();
      dialog.scrollTop = 0;
    } finally { if (currentSession === session) { capturePending = false; $('booth-capture').disabled = !source(); } }
  }

  function countdown() {
    if (deadline || capturePending || !source() || !dialog.open || photo) return;
    deadline = performance.now() + 5000;
    $('booth-capture').disabled = true;
    function step() {
      const remaining = deadline - performance.now();
      if (remaining <= 0) { void takePhoto(); return; }
      $('booth-countdown').textContent = String(Math.ceil(remaining / 1000));
      $('booth-countdown').hidden = false;
      timer = setTimeout(step, remaining % 1000 + 12);
    }
    step();
  }

  async function saveOrShare(action) {
    if (!photo) return;
    const nativePhoto = window.webkit?.messageHandlers?.christmasPhoto;
    if (nativePhoto) {
      const reader = new FileReader();
      reader.onload = () => nativePhoto.postMessage({ action, data: reader.result });
      reader.onerror = () => { $('booth-result-status').textContent = '无法读取合照，请重试'; };
      reader.readAsDataURL(photo);
      return;
    }
    const filename = `圣诞树合照-${new Date().toISOString().slice(0, 10)}.jpg`;
    const file = new File([photo], filename, { type: 'image/jpeg' });
    const share = { files: [file], title: '圣诞树合照' };
    if (action === 'share' && navigator.canShare?.(share)) {
      try {
        await navigator.share(share);
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  buttonGroup($('booth-filters'), FILTERS.map((item, key) => ({ key, text: item.label })), (_, index) => {
    filter = index;
    setPressed($('booth-filters').children, index);
    paint();
  });
  setPressed($('booth-filters').children, 0);
  buttonGroup($('booth-stickers'), STICKERS.map(([key, text, name]) => ({ key, text, name })), (kind) => {
    if (stickers.length >= 10) { status.textContent = '最多添加 10 枚贴纸，可以先清空'; return; }
    const layout = [[.20,.22],[.80,.25],[.74,.72],[.25,.67],[.49,.18],[.48,.76]];
    const [x, y] = layout[stickers.length % layout.length];
    stickers.push({ kind, x, y, scale: Number($('sticker-size').value) / 100 });
    selected = stickers.length - 1;
    paint();
  });
  document.querySelectorAll('[data-aspect]').forEach(button => button.addEventListener('click', () => {
    aspect = button.dataset.aspect;
    document.querySelectorAll('[data-aspect]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    fitCanvas();
  }));
  $('sticker-size').addEventListener('input', (event) => {
    if (selected >= 0) { stickers[selected].scale = Number(event.target.value) / 100; paint(); }
  });
  $('booth-clear').addEventListener('click', () => { stickers = []; selected = -1; paint(); });

  function pointerPosition(event) {
    const box = canvas.getBoundingClientRect();
    const rect = imageRect(canvas.width, canvas.height);
    return { x: (event.clientX - box.left) * canvas.width / box.width / rect.width - rect.x / rect.width,
      y: (event.clientY - box.top) * canvas.height / box.height / rect.height - rect.y / rect.height };
  }
  canvas.addEventListener('pointerdown', (event) => {
    const where = pointerPosition(event);
    for (let i = stickers.length - 1; i >= 0; i--) {
      const s = stickers[i];
      if (Math.hypot(where.x - s.x, where.y - s.y) > s.scale * .65) continue;
      selected = i;
      $('sticker-size').value = String(Math.round(s.scale * 100));
      dragId = event.pointerId;
      canvas.setPointerCapture(dragId);
      break;
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (dragId !== event.pointerId || selected < 0) return;
    const where = pointerPosition(event);
    Object.assign(stickers[selected], { x: clamp(where.x,.03,.97), y: clamp(where.y,.03,.97) });
    paint();
  });
  canvas.addEventListener('lostpointercapture', () => { dragId = undefined; });

  async function ensureFaceTracker() {
    if (!autoHat || detector || loadingFace || image || !video.srcObject) return;
    loadingFace = true;
    try { detector = await loadFaceTracker(); }
    catch { if (dialog.open && autoHat) status.textContent = '自动定位暂时不可用，可以加圣诞帽贴纸手动调整'; }
    finally { loadingFace = false; }
  }
  $('booth-hat').addEventListener('click', () => {
    autoHat = !autoHat;
    $('booth-hat').setAttribute('aria-pressed', String(autoHat));
    if (!autoHat) face = null;
    paint();
    void ensureFaceTracker();
  });
  $('booth-source').addEventListener('click', () => $('booth-file').click());
  $('booth-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const next = new Image();
    try {
      next.src = url; await next.decode();
      if (!dialog.open) return;
      cancelCountdown();
      const ratio = Math.min(1, 1440 / Math.max(next.naturalWidth, next.naturalHeight));
      const resized = document.createElement('canvas');
      resized.width = Math.max(1, Math.round(next.naturalWidth * ratio));
      resized.height = Math.max(1, Math.round(next.naturalHeight * ratio));
      resized.getContext('2d').drawImage(next, 0, 0, resized.width, resized.height);
      image = resized;
      face = null;
      stopCamera();
      $('booth-use-camera').hidden = false;
      showCamera();
    } catch { status.textContent = '无法打开这张照片'; }
    finally { URL.revokeObjectURL(url); }
  });
  $('booth-use-camera').addEventListener('click', () => { image = undefined; showCamera(); requestCamera(); });
  $('booth-capture').addEventListener('click', countdown);
  $('booth-save').addEventListener('click', () => saveOrShare('save'));
  $('booth-share').addEventListener('click', () => saveOrShare('share'));
  $('booth-retake').addEventListener('click', () => { disposePhoto(); showCamera(); if (!image) requestCamera(); });
  $('booth-hang').addEventListener('click', async () => {
    if (!photo || hangBusy) return;
    hangBusy = true;
    $('booth-hang').disabled = true;
    try {
      const added = await onHang(photo);
      $('booth-result-status').textContent = added ? '已挂到圣诞树上' : '树上照片已满，可以先移除一张';
      $('booth-hang').disabled = added;
    } catch { $('booth-result-status').textContent = '暂时无法挂上合照，请重试'; $('booth-hang').disabled = false; }
    finally { hangBusy = false; }
  });
  dialog.addEventListener('close', () => {
    session++;
    capturePending = false;
    cancelAnimationFrame(repaint); repaint = 0;
    cancelCountdown();
    disposePhoto(); image = undefined; face = null; previewBackground = undefined;
    onExit();
  });

  return {
    get isOpen() { return dialog.open; },
    get isLive() { return dialog.open && !photo && !image; },
    open() {
      if (dialog.open) return;
      dialog.showModal(); onEnter(); showCamera();
      $('booth-use-camera').hidden = Boolean(video.srcObject);
      if (video.srcObject) requestCamera();
    },
    cameraConnected() {
      if (!dialog.open || image || photo) return;
      $('booth-use-camera').hidden = true;
      $('booth-capture').disabled = !source();
      status.textContent = '张开手掌或点按钮，开始 5 秒倒计时';
      schedule();
      void ensureFaceTracker();
    },
    cameraUnavailable(reason) {
      if (!dialog.open || image || photo) return;
      cancelCountdown();
      $('booth-use-camera').hidden = false;
      status.textContent = reason;
      paint();
    },
    setResultStatus(message) { $('booth-result-status').textContent = message; },
    suspend: cancelCountdown,
    palm: countdown,
  };
}
