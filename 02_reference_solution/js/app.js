import { generateMaze } from './maze.js';
import { runSolver, shortestPath, ALGO_INFO } from './solver.js';

const DIFFICULTIES = {
  normal: { size: 21, wisps: 2 },
  hard: { size: 31, wisps: 4 },
  nightmare: { size: 41, wisps: 6 }
};

const $ = (id) => document.getElementById(id);
const canvas = $('mazeCanvas');
const ctx = canvas.getContext('2d');
const miniCanvas = $('minimapCanvas');
const mctx = miniCanvas.getContext('2d');

const state = {
  diff: 'hard',
  maze: null,
  px: 1,
  py: 1,
  animX: 1,
  animY: 1,
  steps: 0,
  elapsedSec: 0,
  won: false,
  fog: true,
  showMinimap: true,
  hintsLeft: 3,
  hintPath: [],
  visited: new Set(),
  algo: 'bfs',
  solverRun: null,
  solverCursor: 0,
  solverPlaying: false,
  solverVisited: new Map(),
  solverPath: [],
  solverAccum: 0,
  lastTick: performance.now(),
  toastTimer: null
};

function fmtTime(sec) {
  const s = Math.floor(sec);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function addLog(msg) {
  const li = document.createElement('li');
  const t = document.createElement('time');
  t.textContent = fmtTime(state.elapsedSec);
  const span = document.createElement('span');
  span.textContent = msg;
  li.append(t, span);
  $('eventLog').prepend(li);
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function revealAround(x, y, radius = 4) {
  const { width, height } = state.maze;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius + 2) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < width && ny < height) {
        state.visited.add(ny * width + nx);
      }
    }
  }
}

function targetInfo() {
  const m = state.maze;
  const remaining = m.shards.filter(s => !s.collected);
  if (!remaining.length) return { x: m.exit.x, y: m.exit.y, kind: 'exit' };
  let best = remaining[0], bestD = Infinity;
  for (const s of remaining) {
    const d = Math.abs(s.x - state.px) + Math.abs(s.y - state.py);
    if (d < bestD) { bestD = d; best = s; }
  }
  return { x: best.x, y: best.y, kind: 'shard' };
}

function clearSolverOverlay() {
  state.solverRun = null;
  state.solverCursor = 0;
  state.solverPlaying = false;
  state.solverVisited.clear();
  state.solverPath = [];
  $('statVisited').textContent = '0';
  $('statPath').textContent = '0';
  $('statTime').textContent = '0.00 ms';
}

function initGame(diff, seed) {
  const cfg = DIFFICULTIES[diff];
  state.diff = diff;
  state.maze = generateMaze(cfg.size, cfg.size, seed, 0.08, cfg.wisps);
  state.px = state.maze.start.x;
  state.py = state.maze.start.y;
  state.animX = state.px;
  state.animY = state.py;
  state.steps = 0;
  state.elapsedSec = 0;
  state.won = false;
  state.hintsLeft = 3;
  state.hintPath = [];
  state.visited = new Set();
  clearSolverOverlay();
  revealAround(state.px, state.py, 4);

  $('gridSizeLabel').textContent = `${cfg.size} × ${cfg.size}`;
  $('winModal').classList.add('hidden');
  document.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.diff === diff));
  $('eventLog').innerHTML = '';
  addLog(`星门坐标锁定，种子 ${seed}，区域 ${cfg.size}×${cfg.size} 已生成。`);
  updateHUD();
  drawMinimap();
}

function updateHUD() {
  const m = state.maze;
  const got = m.shards.filter(s => s.collected).length;
  $('shardHud').textContent = `${got} / ${m.shards.length}`;
  $('stepsHud').textContent = String(state.steps);
  $('timeHud').textContent = fmtTime(state.elapsedSec);
  $('hintCount').textContent = String(state.hintsLeft);
  const unlocked = got === m.shards.length;
  const pill = $('exitStatus');
  pill.textContent = unlocked ? '出口已激活 · 前往星门' : '出口未激活 · 收集星髓';
  pill.className = 'status-pill ' + (unlocked ? 'unlocked' : 'locked');

  const list = $('shardList');
  list.innerHTML = '';
  m.shards.forEach((s, i) => {
    const li = document.createElement('li');
    if (s.collected) li.className = 'collected';
    const label = document.createElement('span');
    label.textContent = (s.collected ? '✓ ' : '✦ ') + `星髓 #${i + 1} ` + (s.collected ? '已回收' : '信号追踪中');
    const coord = document.createElement('span');
    coord.className = 'coords';
    coord.textContent = s.collected ? '—' : `(${s.x}, ${s.y})`;
    li.append(label, coord);
    list.append(li);
  });

  $('solverStatusBadge').textContent = unlocked ? '星门已解锁' : '探索中';
  drawMinimap();
}

function checkPickupsAndWispCollisions(fromWisp = false) {
  const m = state.maze;
  for (const s of m.shards) {
    if (!s.collected && s.x === state.px && s.y === state.py) {
      s.collected = true;
      addLog(`回收星髓碎片 (${s.x}, ${s.y})！`);
      toast(`✦ 星髓碎片已回收（剩余 ${m.shards.filter(x => !x.collected).length} 枚）`);
    }
  }
  if (!fromWisp) {
    for (const w of m.wisps) {
      if (w.x === state.px && w.y === state.py) {
        penalizeWisp();
        break;
      }
    }
  }
  if (state.px === m.exit.x && state.py === m.exit.y) {
    if (m.shards.every(s => s.collected)) {
      triggerWin();
    } else {
      toast('星门尚未解锁：请先集齐 3 枚星髓碎片');
    }
  }
  state.hintPath = [];
  updateHUD();
}

function penalizeWisp() {
  state.px = state.maze.start.x;
  state.py = state.maze.start.y;
  state.steps += 5;
  state.hintPath = [];
  toast('⚠ 遭遇巡逻哨兵！折跃回起点，步数 +5');
  addLog('触碰巡逻哨兵光灵，被折跃回起点（+5 步惩罚）。');
}

function movePlayer(dx, dy) {
  if (state.won || !state.maze) return false;
  const nx = state.px + dx, ny = state.py + dy;
  const m = state.maze;
  if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height || m.grid[ny][nx] === 1) {
    return false;
  }
  state.px = nx;
  state.py = ny;
  state.steps += 1;
  revealAround(state.px, state.py, 4);
  checkPickupsAndWispCollisions();
  return true;
}

function triggerWin() {
  state.won = true;
  state.solverPlaying = false;
  const m = state.maze;
  // Approx optimal reference: start -> nearest-neighbor shards -> exit via shortest segments
  let cx = m.start.x, cy = m.start.y, total = 0;
  const rem = m.shards.map(s => ({ x: s.x, y: s.y }));
  while (rem.length) {
    rem.sort((a, b) => (Math.abs(a.x - cx) + Math.abs(a.y - cy)) - (Math.abs(b.x - cx) + Math.abs(b.y - cy)));
    const nxt = rem.shift();
    const seg = shortestPath(m.grid, cx, cy, nxt.x, nxt.y);
    total += Math.max(0, seg.length - 1);
    cx = nxt.x; cy = nxt.y;
  }
  total += Math.max(0, shortestPath(m.grid, cx, cy, m.exit.x, m.exit.y).length - 1);
  const eff = Math.min(100, Math.round((total / Math.max(total, state.steps)) * 100));
  const rank = eff >= 85 ? 'S' : eff >= 60 ? 'A' : 'B';
  $('winRank').textContent = rank;
  $('winTime').textContent = fmtTime(state.elapsedSec);
  $('winSteps').textContent = String(state.steps);
  $('winOptimal').textContent = String(total);
  $('winEfficiency').textContent = eff + '%';
  $('winModal').classList.remove('hidden');
  addLog(`通关！评级 ${rank}，用时 ${fmtTime(state.elapsedSec)}，总步数 ${state.steps}。`);
}

function startSolverStep() {
  const m = state.maze;
  const t = targetInfo();
  state.solverRun = runSolver(state.algo, m.grid, state.px, state.py, t.x, t.y);
  state.solverCursor = 0;
  state.solverVisited.clear();
  state.solverPath = [];
  state.solverAccum = 0;
  $('statAlgo').textContent = state.algo.toUpperCase();
  $('statVisited').textContent = String(state.solverRun.visitedCount);
  $('statPath').textContent = String(state.solverRun.pathLength);
  $('statTime').textContent = state.solverRun.elapsed.toFixed(2) + ' ms';
  $('solverStatusBadge').textContent = state.solverPlaying ? '演示运行中' : '单步演示';
}

function processSolverEvents(count) {
  if (!state.solverRun) return;
  const evs = state.solverRun.events;
  for (let i = 0; i < count && state.solverCursor < evs.length; i++) {
    const e = evs[state.solverCursor++];
    if (e.type === 'visit') state.solverVisited.set(e.y * state.maze.width + e.x, e);
    else if (e.type === 'path') state.solverPath.push({ x: e.x, y: e.y });
  }
  if (state.solverCursor >= evs.length) {
    state.solverPlaying = false;
    $('solverStatusBadge').textContent = '路径已解出';
  }
}

function tick(now) {
  const dt = Math.min(0.1, (now - state.lastTick) / 1000);
  state.lastTick = now;

  if (!state.won && state.maze) state.elapsedSec += dt;
  if (Math.floor(state.elapsedSec) !== Math.floor(state.elapsedSec - dt) && state.maze) {
    $('timeHud').textContent = fmtTime(state.elapsedSec);
  }

  // Smooth player interpolation
  state.animX += (state.px - state.animX) * Math.min(1, dt * 18);
  state.animY += (state.py - state.animY) * Math.min(1, dt * 18);

  // Wisp patrol tick every 0.75s
  if (!state.won && state.maze && Math.floor(now / 750) !== state._wispTick) {
    state._wispTick = Math.floor(now / 750);
    for (const w of state.maze.wisps) {
      w.idx += w.dir;
      if (w.idx >= w.path.length - 1) { w.idx = w.path.length - 1; w.dir = -1; }
      if (w.idx <= 0) { w.idx = 0; w.dir = 1; }
      w.x = w.path[w.idx].x;
      w.y = w.path[w.idx].y;
    }
    if (state.maze.wisps.some(w => w.x === state.px && w.y === state.py)) {
      penalizeWisp();
      updateHUD();
    }
  }

  if (state.solverPlaying && state.solverRun) {
    const speed = Number($('speedRange').value);
    state.solverAccum += dt * (speed * 90);
    const n = Math.floor(state.solverAccum);
    if (n >= 1) {
      state.solverAccum -= n;
      processSolverEvents(n);
    }
  }

  render(now);
  requestAnimationFrame(tick);
}

function render(now) {
  const m = state.maze;
  if (!m) return;
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = '#050912';
  ctx.fillRect(0, 0, W, H);

  const cell = Math.floor(Math.min((W - 40) / m.width, (H - 40) / m.height));
  const ox = Math.floor((W - cell * m.width) / 2);
  const oy = Math.floor((H - cell * m.height) / 2);

  const visRadius = 5.6;
  const isVisible = (x, y) => !state.fog || Math.hypot(x - state.px, y - state.py) <= visRadius;
  const isExplored = (x, y) => !state.fog || state.visited.has(y * m.width + x);

  // Walls & floor
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (!isExplored(x, y)) continue;
      const vis = isVisible(x, y);
      const px = ox + x * cell, py = oy + y * cell;
      if (m.grid[y][x] === 1) {
        ctx.fillStyle = vis ? '#1e3a5f' : '#0d1729';
        ctx.fillRect(px, py, cell, cell);
        ctx.strokeStyle = vis ? 'rgba(56,189,248,0.75)' : 'rgba(56,189,248,0.14)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
      } else {
        ctx.fillStyle = vis ? 'rgba(16, 28, 50, 0.92)' : 'rgba(8, 14, 26, 0.95)';
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }

  // Solver visited overlay
  if (state.solverVisited.size) {
    for (const e of state.solverVisited.values()) {
      if (!isVisible(e.x, e.y)) continue;
      ctx.fillStyle = 'rgba(167, 139, 250, 0.32)';
      ctx.fillRect(ox + e.x * cell + 1, oy + e.y * cell + 1, cell - 2, cell - 2);
    }
  }
  if (state.solverPath.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#a78bfa';
    ctx.shadowColor = '#a78bfa';
    ctx.shadowBlur = 10;
    ctx.lineWidth = Math.max(2, cell * 0.22);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    state.solverPath.forEach((p, i) => {
      const sx = ox + (p.x + 0.5) * cell, sy = oy + (p.y + 0.5) * cell;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Hint path
  if (state.hintPath.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#fbbf24';
    ctx.setLineDash([5, 5]);
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    state.hintPath.forEach((p, i) => {
      const sx = ox + (p.x + 0.5) * cell, sy = oy + (p.y + 0.5) * cell;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.restore();
  }

  const pulse = 0.5 + 0.5 * Math.sin(now / 320);

  // Exit portal
  const ex = ox + (m.exit.x + 0.5) * cell, ey = oy + (m.exit.y + 0.5) * cell;
  if (isExplored(m.exit.x, m.exit.y)) {
    const unlocked = m.shards.every(s => s.collected);
    ctx.save();
    ctx.strokeStyle = unlocked ? '#34d399' : '#f59e0b';
    ctx.shadowColor = unlocked ? '#34d399' : '#f59e0b';
    ctx.shadowBlur = unlocked ? 18 + pulse * 10 : 8;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ex, ey, cell * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Shards
  for (const s of m.shards) {
    if (s.collected || !isVisible(s.x, s.y)) continue;
    const sx = ox + (s.x + 0.5) * cell, sy = oy + (s.y + 0.5) * cell;
    ctx.save();
    ctx.fillStyle = '#fbbf24';
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    const r = cell * 0.3 * (0.92 + pulse * 0.16);
    ctx.moveTo(sx, sy - r);
    ctx.lineTo(sx + r * 0.75, sy);
    ctx.lineTo(sx, sy + r);
    ctx.lineTo(sx - r * 0.75, sy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Wisps
  for (const w of m.wisps) {
    if (!isVisible(w.x, w.y)) continue;
    const wx = ox + (w.x + 0.5) * cell, wy = oy + (w.y + 0.5) * cell;
    ctx.save();
    ctx.fillStyle = '#fb7185';
    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(wx, wy, cell * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Player
  const px = ox + (state.animX + 0.5) * cell, py = oy + (state.animY + 0.5) * cell;
  ctx.save();
  const grad = ctx.createRadialGradient(px, py, 2, px, py, cell * 2.8);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(px, py, cell * 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(px, py, cell * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(px, py, cell * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMinimap() {
  const m = state.maze;
  if (!m) return;
  const W = miniCanvas.width, H = miniCanvas.height;
  mctx.clearRect(0, 0, W, H);
  mctx.fillStyle = '#060b16';
  mctx.fillRect(0, 0, W, H);
  if (!state.showMinimap) return;
  const cell = W / m.width;
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (!state.visited.has(y * m.width + x)) continue;
      mctx.fillStyle = m.grid[y][x] === 1 ? '#1d4ed8' : '#0f203a';
      mctx.fillRect(x * cell, y * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  for (const s of m.shards) {
    if (s.collected || !state.visited.has(s.y * m.width + s.x)) continue;
    mctx.fillStyle = '#fbbf24';
    mctx.fillRect(s.x * cell - 1, s.y * cell - 1, Math.max(3, cell + 2), Math.max(3, cell + 2));
  }
  if (state.visited.has(m.exit.y * m.width + m.exit.x)) {
    mctx.fillStyle = '#34d399';
    mctx.fillRect(m.exit.x * cell - 1, m.exit.y * m.width + m.exit.y, Math.max(3, cell + 2), Math.max(3, cell + 2));
  }
  mctx.fillStyle = '#38bdf8';
  mctx.beginPath();
  mctx.arc((state.px + 0.5) * cell, (state.py + 0.5) * cell, 3, 0, Math.PI * 2);
  mctx.fill();
  const total = m.width * m.height;
  $('exploredPct').textContent = Math.round((state.visited.size / total) * 100) + '%';
}

// UI Bindings
const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0]
};

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === 'INPUT') return;
  const d = KEY_DIRS[e.code];
  if (d) {
    e.preventDefault();
    movePlayer(d[0], d[1]);
  }
});

document.querySelectorAll('.dpad-btn[data-dir]').forEach(btn => {
  btn.addEventListener('click', () => {
    const map = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = map[btn.dataset.dir];
    movePlayer(dx, dy);
  });
});

$('hintBtn').addEventListener('click', () => {
  if (state.won) return;
  if (state.hintsLeft <= 0) {
    toast('最短路径提示次数已用完');
    return;
  }
  const t = targetInfo();
  state.hintPath = shortestPath(state.maze.grid, state.px, state.py, t.x, t.y);
  state.hintsLeft -= 1;
  $('hintCount').textContent = String(state.hintsLeft);
  toast(`已标出通往${t.kind === 'exit' ? '出口星门' : '最近星髓'}的最优路径（${state.hintPath.length - 1} 步）`);
  addLog(`使用最短路径提示：${state.hintPath.length - 1} 步。剩余提示 ${state.hintsLeft} 次。`);
});

$('fogToggle').addEventListener('click', () => {
  state.fog = !state.fog;
  $('fogToggle').textContent = '战争迷雾：' + (state.fog ? '开' : '关');
  $('fogToggle').classList.toggle('active', state.fog);
});

$('minimapToggle').addEventListener('click', () => {
  state.showMinimap = !state.showMinimap;
  $('minimapCard').style.display = state.showMinimap ? '' : 'none';
  $('minimapToggle').textContent = '小地图：' + (state.showMinimap ? '开' : '关');
  $('minimapToggle').classList.toggle('active', state.showMinimap);
});

$('resetPosBtn').addEventListener('click', () => {
  state.px = state.maze.start.x;
  state.py = state.maze.start.y;
  state.hintPath = [];
  toast('已传送回起始锚点（步数保持不变）');
});

document.querySelectorAll('.seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    initGame(btn.dataset.diff, $('seedInput').value.trim() || 'AETHER-1269');
    toast(`已切换难度：${btn.textContent.trim()}`);
  });
});

$('applySeedBtn').addEventListener('click', () => {
  initGame(state.diff, $('seedInput').value.trim() || 'AETHER-1269');
});

$('seedInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.stopPropagation(); initGame(state.diff, $('seedInput').value.trim() || 'AETHER-1269'); }
});

$('randomBtn').addEventListener('click', () => {
  const s = 'NEB-' + Math.floor(Math.random() * 900000 + 100000);
  $('seedInput').value = s;
  initGame(state.diff, s);
});

$('playAgainBtn').addEventListener('click', () => {
  const s = 'NEB-' + Math.floor(Math.random() * 900000 + 100000);
  $('seedInput').value = s;
  initGame(state.diff, s);
});

$('replaySameBtn').addEventListener('click', () => initGame(state.diff, state.maze.seed));

document.querySelectorAll('.algo-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    state.algo = btn.dataset.algo;
    document.querySelectorAll('.algo-btn').forEach(b => b.classList.toggle('active', b === btn));
    $('algoNote').innerHTML = '目标：从当前位置自动寻路至 <strong>最近的未收集星髓</strong>（全部集齐后寻路至出口）。' + ALGO_INFO[state.algo];
    clearSolverOverlay();
  });
});

$('runSolverBtn').addEventListener('click', () => {
  startSolverStep();
  state.solverPlaying = true;
  $('solverStatusBadge').textContent = '演示运行中';
  addLog(`启动 ${state.algo.toUpperCase()} 寻路演示。`);
});

$('stepSolverBtn').addEventListener('click', () => {
  if (!state.solverRun || state.solverCursor >= state.solverRun.events.length) startSolverStep();
  state.solverPlaying = false;
  processSolverEvents(25);
  $('solverStatusBadge').textContent = state.solverPlaying ? '暂停' : (state.solverCursor >= state.solverRun.events.length ? '路径已解出' : '单步暂停');
});

$('clearSolverBtn').addEventListener('click', () => {
  clearSolverOverlay();
  $('solverStatusBadge').textContent = '已清除';
});

$('speedRange').addEventListener('input', () => {
  $('speedLabel').textContent = $('speedRange').value + 'x';
});

$('clearLogBtn').addEventListener('click', () => { $('eventLog').innerHTML = ''; });

initGame('hard', 'AETHER-1269');
requestAnimationFrame(tick);

// Expose test/debug hooks for automated verification
window.__AETHER__ = {
  state,
  movePlayer,
  initGame,
  runSolver: (algo) => runSolver(algo, state.maze.grid, state.px, state.py, targetInfo().x, targetInfo().y),
  teleportTo: (x, y) => {
    const prevFog = state.fog;
    state.fog = false;
    state.px = x; state.py = y; state.animX = x; state.animY = y; revealAround(x, y, 4);
    checkPickupsAndWispCollisions();
    state.fog = prevFog;
  },
  triggerWin
};
