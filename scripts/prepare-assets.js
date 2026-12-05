import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const manifest = new URL('./mediapipe.sha256', import.meta.url);
const directory = fileURLToPath(new URL('../public/hand/', import.meta.url));
const packageBase = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/';
const modelBase = 'https://storage.googleapis.com/mediapipe-models/';
const modelPaths = {
  'hand_landmarker.task': 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  'blaze_face_short_range.tflite': 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'
};

async function checksum(path) {
  try {
    const hash = createHash('sha256');
    for await (const data of createReadStream(path)) hash.update(data);
    return hash.digest('hex');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function prepare(file, expected) {
  const target = join(directory, file);
  if (await checksum(target) === expected) return;
  const temporary = `${target}.${process.pid}.tmp`;
  await mkdir(dirname(target), { recursive: true });
  try {
    if (process.env.MEDIAPIPE_ASSETS_DIR) {
      await copyFile(join(process.env.MEDIAPIPE_ASSETS_DIR, file), temporary);
    } else {
      const url = modelPaths[file] ? modelBase + modelPaths[file] : packageBase + file;
      console.log(`正在获取 ${file}`);
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}: ${url}`);
      await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary, { flags: 'wx' }));
    }
    if (await checksum(temporary) !== expected) throw new Error(`${file} 校验值不匹配`);
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}

try {
  const entries = (await readFile(manifest, 'utf8')).trim().split('\n');
  for (const entry of entries) {
    const [hash, file] = entry.split(/\s+/);
    await prepare(file, hash);
  }
} catch (error) {
  console.error(`无法准备 MediaPipe 资源：${error.message}`);
  if (error.cause?.message) console.error(error.cause.message);
  process.exitCode = 1;
}
