// 저장소 맨 위의 웹 파일을 앱 안(www)으로 복사하고, 시작 코드를 앱용으로 바꾼다.
// 시험할 때만 SUMGYEOL_MOVE_URL 로 '이전 앱 기록' 페이지 주소를 바꿀 수 있다.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..'), www = path.join(here, 'www');
const MOVE_URL = process.env.SUMGYEOL_MOVE_URL || 'https://logic-vc.github.io/breath-20/move.html';

rmSync(www, { recursive: true, force: true }); mkdirSync(www);
for (const f of ['styles.css', 'tide.js', 'app.js', 'lung3d.js', 'training.js', 'transfer.js', 'transfer-ui.js', 'icons', 'bgm']) cpSync(path.join(root, f), path.join(www, f), { recursive: true });

let html = readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = /  <script src="tide\.js"><\/script>[\s\S]*?<script src="transfer-ui\.js"><\/script>/;
if (!scripts.test(html)) throw new Error('index.html 의 script 줄을 찾지 못했습니다');
html = html.replace(scripts, '  <script src="native.js"></script>').replace(/\s*<link rel="manifest"[^>]*>/, '');
writeFileSync(path.join(www, 'index.html'), html);

await build({ entryPoints: [path.join(here, 'src/native.js')], outfile: path.join(www, 'native.js'), bundle: true, format: 'iife', target: 'chrome80', define: { __MOVE_URL__: JSON.stringify(MOVE_URL) } });
console.log('www 준비 완료 · 옮기기 주소:', MOVE_URL);
