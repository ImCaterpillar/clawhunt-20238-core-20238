import {
  DIRS, generateMaze, openNeighbors, findShortestPath, getPortalTarget, searchGenerator,
} from './maze.js';

const $ = (id) => document.getElementById(id);
const canvas = $('maze-canvas');
const ctx = canvas.getContext('2d');

const state = {
  size: 25,
  seed: 1270,
  maze: null,
  player: 0,
  collected: new Set(),
  steps: 0,
  portalJumps: 0,
  visitedCells: new Set([0]),
  lastJumpCooldown: false,
  fog: false,
  hint: false,
  won: false,
  startTime: performance.now(),
  elapsedFrozen: null,
  algo: 'astar',
  algoGen: null,
  algoRunning: false,
  algoTimer: null,
  algoClosed: new Set(),
  algoFrontier: new Set(),
  algoPath: [],
  lastBench: null,
};

const ALGO_NAMES = { astar: 'A*', bfs: 'BFS', dfs: 'DFS', dijkstra: 'Dijkstra' };
const SPEED_DELAY = { 1: 110, 2: 55, 3: 24, 4: 9, 5: 1 };

function fmtTime(ms) {
  const t = Math.max(0, ms);
  const mins = Math.floor(t / 60000);
  const secs = Math.floor((t % 60000) / 1000);
  const tenths = Math.floor((t % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function log(msg, kind = '') {
  const list = $('log-list');
  const li = document.createElement('li');
  if (kind) li.className = kind;
  li.textContent = `[${fmtTime(getElapsed()).slice(0, 7)}] ${msg}`;
  list.prepend(li);
  while (list.children.length > 40) list.removeChild(list.lastChild);
}

let toastTimer = null;
function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

function getElapsed() { return state.elapsedFrozen !== null ? state.elapsedFrozen : performance.now() - state.startTime; }

function initMaze(size, seed) {
  stopAlgo();
  clearAlgo();
  state.size = size;
  state.seed = seed;
  state.maze = generateMaze({ size, seed, braid: 0.2, portals: true });
  state.player = state.maze.start;
  state.collected = new Set();
  state.steps = 0;
  state.portalJumps = 0;
  state.visitedCells = new Set([0]);
  state.lastJumpCooldown = false;
  state.won = false;
  state.startTime = performance.now();
  state.elapsedFrozen = null;
  $('win-modal').hidden = true;
  $('maze-dim-tag').textContent = `${size} × ${size}`;
  $('seed-input').value = seed;
  document.querySelectorAll('#size-group .seg').forEach(b => b.classList.toggle('active', Number(b.dataset.size) === size));
  $('log-list').innerHTML = '';
  log(`星图 #${seed} 已生成（${size}×${size}，理论最短步距 ${state.maze.optimalStartExit}）`, 'good');
  log('量子跃迁门已校准；请先回收 3 枚能量星核');
  refreshHUD();
  draw();
}

function refreshHUD() {
  $('s-steps').textContent = state.steps;
  $('s-explored').textContent = state.visitedCells.size;
  $('s-portals').textContent = state.portalJumps;
  const directOpt = Math.max(1, state.maze.optimalStartExit);
  const eff = Math.max(1, Math.min(100, Math.round((directOpt / Math.max(directOpt, state.steps)) * 100)));
  $('s-efficiency').textContent = `${eff}%`;
  $('pos-readout').textContent = `(${state.player % state.maze.w}, ${Math.floor(state.player / state.maze.w)})`;
  const count = state.collected.size;
  $('core-count').textContent = `${count} / ${state.maze.cores.length}`;
  document.querySelectorAll('.core-slot').forEach((el, i) => el.classList.toggle('filled', i < count));
  const unlocked = count >= state.maze.cores.length;
  $('gate-note').textContent = unlocked ? '✓ 能量已充满，出口星门解锁！立即前往星门撤离。' : '集齐星核后出口星门解锁；未解锁时抵达出口将提示能量不足。';
  $('gate-note').classList.toggle('unlocked', unlocked);
  $('ms-1').className = unlocked ? 'done' : 'active';
  $('ms-2').className = state.portalJumps > 0 ? 'done' : (unlocked ? 'done' : '');
  $('ms-3').className = state.won ? 'done' : (unlocked ? 'active' : '');
  $('run-status-text').textContent = state.won ? '任务完成' : (state.algoRunning ? '算法推演中' : '探索进行中');
  $('run-status-pill').classList.toggle('busy', state.algoRunning);
  $('timer-tag').textContent = fmtTime(getElapsed());
}

function movePlayer(dirKey) {
  if (state.won || !state.maze) return false;
  const { w, h, walls } = state.maze;
  const d = DIRS[dirKey];
  if (!d) return false;
  if (walls[state.player] & d.bit) {
    showToast('⚠ 星墙阻挡：该方向通道封闭');
    log(`尝试向 ${dirKey.toUpperCase()} 移动被星墙阻挡`, 'warn');
    draw();
    return false;
  }
  const nx = state.player % w + d.dx;
  const ny = Math.floor(state.player / w) + d.dy;
  if (nx < 0 || nx >= w || ny < 0 || ny >= h) return false;
  state.player = ny * w + nx;
  state.steps++;
  state.visitedCells.add(state.player);
  onEnterCell();
  draw();
  return true;
}

function onEnterCell() {
  const m = state.maze;
  // Energy cores
  const corePos = m.cores.indexOf(state.player);
  if (corePos !== -1 && !state.collected.has(corePos)) {
    state.collected.add(corePos);
    log(`✦ 回收第 ${state.collected.size} 枚能量星核（位置 ${corePos % m.w}, ${Math.floor(corePos / m.w)}）`, 'good');
    showToast(`✦ 能量星核 ${state.collected.size}/${m.cores.length} 已回收！`);
    if (state.collected.size === m.cores.length) log('全部星核充能完毕！出口星门已解锁。', 'good');
  }
  // Portals (paired, with one-shot cooldown until leaving)
  const pt = getPortalTarget(m, state.player);
  if (pt !== -1 && !state.lastJumpCooldown) {
    state.player = pt;
    state.portalJumps++;
    state.visitedCells.add(pt);
    state.lastJumpCooldown = true;
    log(`◎ 触发量子跃迁：瞬移至 (${pt % m.w}, ${Math.floor(pt / m.w)})`);
    showToast('◎ 量子跃迁完成！');
  } else if (pt === -1) {
    state.lastJumpCooldown = false;
  }
  // Exit
  if (state.player === m.exit) {
    if (state.collected.size >= m.cores.length) {
      state.won = true;
      state.elapsedFrozen = performance.now() - state.startTime;
      log(`★ 抵达出口星门，任务完成！总步数 ${state.steps}。`, 'good');
      showWin();
    } else {
      log(`抵达出口星门但能量不足（${state.collected.size}/3），星门未开启`, 'warn');
      showToast(`出口星门未解锁：还需 ${m.cores.length - state.collected.size} 枚星核`);
    }
  }
  refreshHUD();
}

function showWin() {
  $('win-steps').textContent = state.steps;
  $('win-time').textContent = fmtTime(getElapsed()).slice(0, 7);
  $('win-portals').textContent = state.portalJumps;
  $('win-seed').textContent = state.seed;
  $('win-comment').textContent = `路线探索效率 ${$('s-efficiency').textContent}。回廊星图 #${state.seed} 已破解，可点击左栏运行算法复盘最短路径。`;
  $('win-modal').hidden = false;
}

// ---------- Canvas Rendering ----------
function draw() {
  if (!state.maze) return;
  const { w, h, walls, cores, exit, portalPairs } = state.maze;
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const pad = 22;
  const cell = Math.min((W - pad * 2) / w, (H - pad * 2) / h);
  const ox = (W - cell * w) / 2, oy = (H - cell * h) / 2;

  // Compute player visibility for fog of war
  const px = state.player % w, py = Math.floor(state.player / w);
  const visible = (cx, cy) => !state.fog || (Math.abs(cx - px) + Math.abs(cy - py) <= 5);

  // Algorithm overlays
  if (state.algoClosed.size || state.algoFrontier.size || state.algoPath.length) {
    for (const c of state.algoClosed) {
      const cx = c % w, cy = Math.floor(c / w);
      if (!visible(cx, cy)) continue;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
    }
    for (const c of state.algoFrontier) {
      const cx = c % w, cy = Math.floor(c / w);
      if (!visible(cx, cy)) continue;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
      ctx.fillRect(ox + cx * cell + cell * 0.18, oy + cy * cell + cell * 0.18, cell * 0.64, cell * 0.64);
    }
    if (state.algoPath.length > 1) {
      ctx.save();
      ctx.beginPath();
      state.algoPath.forEach((c, i) => {
        const x = ox + (c % w) * cell + cell / 2;
        const y = oy + Math.floor(c / w) * cell + cell / 2;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(2, cell * 0.22);
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Hint shortest path to nearest uncollected core or exit
  if (state.hint) {
    const targets = mTargetsRemaining();
    let bestPath = [];
    for (const t of targets) {
      const p = findShortestPath(state.maze, state.player, t);
      if (p.length && (!bestPath.length || p.length < bestPath.length)) bestPath = p;
    }
    if (bestPath.length > 1) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      bestPath.forEach((c, i) => {
        const x = ox + (c % w) * cell + cell / 2;
        const y = oy + Math.floor(c / w) * cell + cell / 2;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = Math.max(1.5, cell * 0.14);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Portals & cores & exit underlay
  portalPairs.forEach((pair, pi) => {
    pair.forEach((cellIdx, end) => {
      const cx = cellIdx % w, cy = Math.floor(cellIdx / w);
      if (!visible(cx, cy)) return;
      const x = ox + cx * cell + cell / 2, y = oy + cy * cell + cell / 2;
      ctx.beginPath();
      ctx.arc(x, y, cell * 0.36, 0, Math.PI * 2);
      ctx.strokeStyle = end === 0 ? '#a78bfa' : '#c084fc';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(167,139,250,0.28)';
      ctx.fill();
    });
  });

  cores.forEach((cIdx, i) => {
    if (state.collected.has(i)) return;
    const cx = cIdx % w, cy = Math.floor(cIdx / w);
    if (!visible(cx, cy)) return;
    const x = ox + cx * cell + cell / 2, y = oy + cy * cell + cell / 2;
    ctx.save();
    ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 === 0 ? cell * 0.32 : cell * 0.14;
      const ang = (Math.PI / 4) * k - Math.PI / 2;
      const xx = x + Math.cos(ang) * r, yy = y + Math.sin(ang) * r;
      if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // Exit gate
  const ex = exit % w, ey = Math.floor(exit / w);
  if (visible(ex, ey)) {
    const unlocked = state.collected.size >= cores.length;
    ctx.save();
    ctx.fillStyle = unlocked ? 'rgba(52,211,153,0.4)' : 'rgba(52,211,153,0.14)';
    ctx.fillRect(ox + ex * cell + 1, oy + ey * cell + 1, cell - 2, cell - 2);
    ctx.strokeStyle = unlocked ? '#34d399' : '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + ex * cell + cell * 0.18, oy + ey * cell + cell * 0.18, cell * 0.64, cell * 0.64);
    ctx.restore();
  }

  // Walls
  ctx.lineCap = 'round';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!visible(x, y)) continue;
      const mask = walls[y * w + x];
      const x0 = ox + x * cell, y0 = oy + y * cell;
      ctx.beginPath();
      if (mask & 1) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + cell, y0); }
      if (mask & 4) { ctx.moveTo(x0, y0 + cell); ctx.lineTo(x0 + cell, y0 + cell); }
      if (mask & 8) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cell); }
      if (mask & 2) { ctx.moveTo(x0 + cell, y0); ctx.lineTo(x0 + cell, y0 + cell); }
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
      ctx.lineWidth = Math.max(1.2, cell * 0.13);
      ctx.stroke();
    }
  }
  // fog dark overlay outside vision
  if (state.fog) {
    ctx.fillStyle = 'rgba(3, 8, 20, 0.72)';
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!visible(x, y)) ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      }
    }
  }

  // Player marker
  const playerR = cell * 0.3;
  ctx.save();
  ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 16;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(ox + px * cell + cell / 2, oy + py * cell + cell / 2, playerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function mTargetsRemaining() {
  const m = state.maze;
  const remaining = m.cores.filter((_, i) => !state.collected.has(i));
  return remaining.length ? remaining : [m.exit];
}

// ---------- Algorithm Visualization ----------
function startAlgo() {
  clearAlgo();
  state.algoGen = searchGenerator(state.maze, state.algo, state.player, state.maze.exit);
  state.algoRunning = true;
  $('run-status-text').textContent = '算法推演中';
  log(`启动 ${ALGO_NAMES[state.algo]} 寻路推演（起点 → 出口星门）`);
  tickAlgo();
}

function tickAlgo() {
  clearTimeout(state.algoTimer);
  const delay = SPEED_DELAY[$('speed-slider').value] || 24;
  state.algoTimer = setTimeout(() => {
    stepAlgo();
    if (state.algoRunning) tickAlgo();
  }, delay);
}

function stepAlgo() {
  if (!state.algoGen) return;
  const res = state.algoGen.next();
  if (res.done) {
    finishAlgo();
    return;
  }
  const v = res.value;
  if (v.type === 'visit') {
    state.algoClosed.add(v.cell);
    state.algoFrontier = new Set(v.frontier.filter(c => !state.algoClosed.has(c)));
    $('m-visited').textContent = v.visitedCount;
  } else if (v.type === 'done') {
    state.algoDone = true;
    state.algoPath = v.path || [];
    $('m-visited').textContent = v.visitedCount;
    $('m-pathlen').textContent = state.algoPath.length ? state.algoPath.length - 1 : '—';
    $('m-cost').textContent = state.algoPath.length ? `${state.algoPath.length - 1}m` : '—';
    finishAlgo(false);
    log(`${ALGO_NAMES[state.algo]} 推演结束：访问 ${v.visitedCount} 节点，最短路径 ${state.algoPath.length ? state.algoPath.length - 1 : '不可达'} 步`, 'good');
  }
  refreshHUD();
  draw();
}

function finishAlgo(clearTimerOnly = true) {
  state.algoRunning = false;
  clearTimeout(state.algoTimer);
  if (clearTimerOnly) { /* keep result overlays */ }
  refreshHUD();
  draw();
}

function stopAlgo() {
  state.algoRunning = false;
  clearTimeout(state.algoTimer);
  state.algoGen = null;
}

function clearAlgo() {
  stopAlgo();
  state.algoClosed.clear();
  state.algoFrontier.clear();
  state.algoPath = [];
  $('m-visited').textContent = '0';
  $('m-pathlen').textContent = '—';
  $('m-cost').textContent = '—';
  if (state.maze) draw();
}

function runBenchmark() {
  clearAlgo();
  const results = {};
  for (const alg of ['astar', 'bfs']) {
    const gen = searchGenerator(state.maze, alg, state.player, state.maze.exit);
    let r = gen.next();
    while (!r.done && r.value && r.value.type !== 'done') { r = gen.next(); }
    const doneVal = r.value || { visitedCount: 0, path: [] };
    results[alg] = { visited: doneVal.visitedCount, path: doneVal.path.length - 1 };
  }
  state.lastBench = results;
  const maxV = Math.max(results.astar.visited, results.bfs.visited, 1);
  $('bar-astar').style.width = `${Math.round(results.astar.visited / maxV * 100)}%`;
  $('bar-bfs').style.width = `${Math.round(results.bfs.visited / maxV * 100)}%`;
  $('bench-astar-val').textContent = results.astar.visited;
  $('bench-bfs-val').textContent = results.bfs.visited;
  log(`基准对比：A* 扩展 ${results.astar.visited} 节点 vs BFS 扩展 ${results.bfs.visited} 节点（路径均为 ${results.astar.path} 步）`, 'good');
  showToast(`A* 扩展 ${results.astar.visited} 节点，BFS 扩展 ${results.bfs.visited} 节点`);
}

// ---------- Event Wiring ----------
$('btn-apply-seed').addEventListener('click', () => {
  const s = Math.max(1, Math.min(999999, Number($('seed-input').value) || 1));
  initMaze(state.size, s);
});
$('size-group').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg');
  if (btn) initMaze(Number(btn.dataset.size), state.seed);
});
$('btn-new-seed').addEventListener('click', () => {
  initMaze(state.size, Math.floor(Math.random() * 899999) + 100000);
});
$('btn-reset').addEventListener('click', () => initMaze(state.size, state.seed));
$('toggle-fog').addEventListener('click', () => {
  state.fog = !state.fog;
  $('toggle-fog').setAttribute('aria-checked', String(state.fog));
  draw();
});
$('toggle-hint').addEventListener('click', () => {
  state.hint = !state.hint;
  $('toggle-hint').setAttribute('aria-checked', String(state.hint));
  draw();
});
$('algo-group').addEventListener('click', (e) => {
  const btn = e.target.closest('.algo-btn');
  if (!btn) return;
  state.algo = btn.dataset.algo;
  document.querySelectorAll('.algo-btn').forEach(b => b.classList.toggle('active', b === btn));
  $('m-algo').textContent = ALGO_NAMES[state.algo];
  clearAlgo();
});
$('btn-run-algo').addEventListener('click', () => { startAlgo(); });
$('btn-step-algo').addEventListener('click', () => {
  clearTimeout(state.algoTimer);
  if (!state.algoGen || state.algoDone) {
    clearAlgo();
    state.algoGen = searchGenerator(state.maze, state.algo, state.player, state.maze.exit);
    state.algoDone = false;
  }
  state.algoRunning = true;
  stepAlgo();
  if (!state.algoDone) state.algoRunning = false;
});
$('btn-clear-algo').addEventListener('click', clearAlgo);
$('speed-slider').addEventListener('input', () => {
  const names = ['极慢', '慢速', '中速', '快速', '极速'];
  $('speed-label').textContent = names[Number($('speed-slider').value) - 1];
});
$('btn-bench').addEventListener('click', runBenchmark);
$('btn-clear-log').addEventListener('click', () => { $('log-list').innerHTML = ''; });

document.querySelectorAll('.dir-btn').forEach(b => b.addEventListener('click', () => movePlayer(b.dataset.dir)));
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const map = { ArrowUp: 'n', w: 'n', W: 'n', ArrowDown: 's', s: 's', S: 's', ArrowLeft: 'w', a: 'w', A: 'w', ArrowRight: 'e', d: 'e', D: 'd' };
  const dir = map[e.key];
  if (dir) { e.preventDefault(); movePlayer(dir); }
});

const openBrief = () => { $('brief-modal').hidden = false; };
$('btn-brief').addEventListener('click', openBrief);
$('btn-close-brief').addEventListener('click', () => { $('brief-modal').hidden = true; });
$('btn-start-brief').addEventListener('click', () => { $('brief-modal').hidden = true; });
$('btn-close-win').addEventListener('click', () => { $('win-modal').hidden = true; });
$('btn-win-replay').addEventListener('click', () => initMaze(state.size, state.seed));
$('btn-win-new').addEventListener('click', () => initMaze(state.size, Math.floor(Math.random() * 899999) + 100000));
$('brief-modal').addEventListener('click', (e) => { if (e.target === $('brief-modal')) $('brief-modal').hidden = true; });

setInterval(() => { if (!state.won && state.maze) $('timer-tag').textContent = fmtTime(getElapsed()); }, 100);

// Expose lightweight test/debug hooks (read-only helpers + deterministic helpers for automated verification)
window.__mazeApp = {
  getState: () => ({
    seed: state.seed, size: state.size, player: state.player, steps: state.steps,
    collected: state.collected.size, won: state.won, portalJumps: state.portalJumps,
    fog: state.fog, hint: state.hint, algo: state.algo,
    algoClosedCount: state.algoClosed.size, algoPathLength: state.algoPath.length,
    visited: Number($('m-visited').textContent),
  }),
  getMaze: () => ({ w: state.maze.w, h: state.maze.h, start: state.maze.start, exit: state.maze.exit, cores: state.maze.cores, portalPairs: state.maze.portalPairs, optimal: state.maze.optimalStartExit }),
  pathTo: (target) => findShortestPath(state.maze, state.player, target),
  moveDir: (d) => movePlayer(d),
};

initMaze(25, 1270);
