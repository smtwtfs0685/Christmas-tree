const HAND_MODEL = './hand/hand_landmarker.task';
const FACE_MODEL = './hand/blaze_face_short_range.tflite';
let fileset;
let landmarkPromise;
let facePromise;

async function loadTask(api, model, options) {
  fileset ||= import('./hand/vision_bundle.mjs')
    .then(async vision => ({ vision, files: await vision.FilesetResolver.forVisionTasks('./hand/wasm') }))
    .catch(error => { fileset = undefined; throw error; });
  const { vision, files } = await fileset;
  return vision[api].createFromOptions(files, {
    baseOptions: { modelAssetPath: model, delegate: 'CPU' },
    runningMode: 'VIDEO',
    ...options
  });
}

function getLandmarker() {
  landmarkPromise ||= loadTask('HandLandmarker', HAND_MODEL, { numHands: 1, minHandDetectionConfidence: .48, minHandPresenceConfidence: .48, minTrackingConfidence: .47 })
    .catch((error) => { landmarkPromise = undefined; throw error; });
  return landmarkPromise;
}

export async function loadFaceTracker() {
  facePromise ||= loadTask('FaceDetector', FACE_MODEL, { minDetectionConfidence: .5 })
    .catch((error) => { facePromise = undefined; throw error; });
  const detector = await facePromise;
  return (video, time) => {
    const faces = detector.detectForVideo(video, time).detections;
    const best = faces.reduce((largest, face) => {
      const box = face.boundingBox;
      return box && (!largest || box.width * box.height > largest.width * largest.height) ? box : largest;
    }, null);
    return best;
  };
}

function length(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }

function geometry(points) {
  const palm = Math.max(length(points[0], points[9]), length(points[5], points[17]) * .86);
  if (!Number.isFinite(palm) || palm < .006) return null;
  const fingers = [5, 9, 13, 17].map(mcp => {
    const [base, joint, end, tip] = points.slice(mcp, mcp + 4);
    const trace = length(base, joint) + length(joint, end) + length(end, tip);
    const chord = length(base, tip) / Math.max(trace, .0001);
    const reach = (length(points[0], tip) - length(points[0], joint)) / palm;
    return {
      extended: (chord >= .85 && reach > .03) || (chord >= .93 && reach > -.015),
      curled: chord <= .71 || (chord < .85 && reach < -.025),
    };
  });
  return { fingers, pinch: length(points[4], points[8]) / palm, vee: length(points[8], points[12]) / palm };
}

function primary({ fingers, pinch }) {
  const [index, middle] = fingers;
  if (index.extended && middle.extended && fingers.filter(finger => finger.extended).length >= 3 && pinch > .29) return 'open';
  if (!index.extended && !middle.extended && fingers.filter(finger => finger.curled).length >= 3) return 'fist';
  return '';
}

export function classifyGesture(points, world, aspect = 4 / 3) {
  if (points?.length !== 21) return '';
  const screen = geometry(points.map(({ x, y, z }) => ({ x: x * aspect, y, z: z * aspect * .78 })));
  const spatial = world?.length === 21 ? geometry(world) : null;
  const hand = spatial || screen;
  if (!hand) return 'move';
  const main = primary(hand);
  if (main) return main;
  const projected = screen && primary(screen);
  if (projected && spatial) {
    const [index, middle] = spatial.fingers;
    // The image is a useful second opinion if the 3D estimate is inconclusive.
    if (projected === 'open' && !index.curled && !middle.curled && spatial.pinch > .29) return projected;
    if (projected === 'fist' && !index.extended && !middle.extended && spatial.fingers.filter(finger => finger.curled).length >= 2) return projected;
  }
  const [index, middle, ring, pinky] = hand.fingers;
  if (hand.pinch < .34 && !index.extended && (middle.extended || ring.extended || pinky.extended)) {
    return middle.extended && ring.extended && pinky.extended ? 'ok' : 'pinch';
  }
  if (index.extended && middle.extended && ring.curled && pinky.curled && hand.vee > .29) return 'peace';
  if (index.extended && middle.curled && ring.curled && pinky.curled) return 'point';
  return 'move';
}

export function createGestureGate() {
  let candidate = '', frames = 0, since = 0, lastCandidate = 0;
  let active = '', lastActive = 0;

  function reset() { candidate = ''; active = ''; frames = 0; lastCandidate = 0; lastActive = 0; }

  function read(gesture, time) {
    if (time - lastActive > 390) active = '';
    if (time - lastCandidate > 285) candidate = '';
    if (!gesture || gesture === 'move') return '';
    if (gesture === active) { lastActive = time; candidate = ''; return ''; }
    if (candidate !== gesture) { candidate = gesture; since = time; frames = 0; }
    lastCandidate = time;
    frames++;
    const quick = gesture === 'open' || gesture === 'fist';
    const comingFromPrimary = active === 'open' || active === 'fist';
    const hold = quick ? 62 : comingFromPrimary ? 360 : 240;
    if (frames < (quick ? 2 : 4) || time - since < hold) return '';
    active = gesture;
    lastActive = time;
    candidate = '';
    return gesture;
  }

  return { read, reset };
}

export function startGestures(video, { onStatus, onGesture, onTurn, onHands, onConnected, onModelError, onError }) {
  let stream;
  let tick;
  let modelTimer;
  let stopped = false;
  let lastVideo = -1;
  const gate = createGestureGate();
  let lastPalm;
  let lastSeen;

  function reset() { gate.reset(); lastPalm = undefined; lastSeen = undefined; }

  function stop() {
    stopped = true;
    clearTimeout(tick);
    clearTimeout(modelTimer);
    stream?.getTracks().forEach(track => track.stop());
    if (video.srcObject === stream) video.srcObject = null;
  }

  function fail(error) { if (!stopped) { stop(); onError(error); } }

  function read(landmarker) {
    if (stopped) return;
    const start = performance.now();
    if (!document.hidden && video.readyState >= 2 && lastVideo !== video.currentTime) {
      lastVideo = video.currentTime;
      try {
        const result = landmarker.detectForVideo(video, start);
        const hand = result.landmarks[0];
        const kind = classifyGesture(hand, result.worldLandmarks?.[0], video.videoWidth / video.videoHeight || 4 / 3);
        const confirmed = gate.read(kind, start);
        if (hand) {
          if (lastSeen === undefined) onStatus('张掌散开 · 握拳聚合');
          lastSeen = start;
          const palm = hand[9];
          if (lastPalm !== undefined && (kind === 'open' || kind === 'move')) onTurn(Math.max(-.13, Math.min(.13, (lastPalm - palm.x) * 2.3)));
          lastPalm = palm.x;
        } else {
          lastPalm = undefined;
          if (lastSeen !== undefined && start - lastSeen > 260) { lastSeen = undefined; onStatus('把一只手放进画面'); }
        }
        if (confirmed) onGesture(confirmed);
        onHands(hand, kind);
      } catch { onModelError(); return; }
    }
    tick = setTimeout(() => read(landmarker), Math.max(20, 80 - (performance.now() - start)));
  }

  async function setup() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('Secure origin required', 'SecurityError');
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } },
      });
      if (stopped) { stream.getTracks().forEach(track => track.stop()); return; }
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => fail(new DOMException('Camera ended', 'NotReadableError'))));
      video.srcObject = stream;
      await video.play();
    } catch (error) { fail(error); return; }
    if (stopped) return;
    onConnected();
    onStatus('正在加载手势模型…');
    try {
      const landmarker = await Promise.race([
        getLandmarker(), new Promise((_, reject) => { modelTimer = setTimeout(reject, 23000); }),
      ]);
      if (!stopped) { onStatus('把一只手放进画面'); read(landmarker); }
    } catch { if (!stopped) onModelError(); }
    finally { clearTimeout(modelTimer); }
  }

  queueMicrotask(setup);
  return { stop, reset };
}
