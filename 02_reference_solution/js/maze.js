// 星渊回廊 · 迷宫生成与寻路算法核心模块（纯原生 ES Module，零外部依赖）

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DIRS = {
  n: { dx: 0, dy: -1, opp: 's', bit: 1 },
  e: { dx: 1, dy: 0, opp: 'w', bit: 2 },
  s: { dx: 0, dy: 1, opp: 'n', bit: 4 },
  w: { dx: -1, dy: 0, opp: 'e', bit: 8 },
};

export function idx(x, y, w) { return y * w + x; }

export function generateMaze({ size = 25, seed = 1270, braid = 0.18, portals = true } = {}) {
  const rng = mulberry32(seed);
  const w = size, h = size;
  // walls bitmask: 1=N, 2=E, 4=S, 8=W (all closed initially)
  const walls = new Uint8Array(w * h).fill(15);
  const visited = new Uint8Array(w * h);
  const stack = [[0, 0]];
  visited[0] = 1;
  const dirKeys = ['n', 'e', 's', 'w'];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const k of dirKeys) {
      const d = DIRS[k];
      const nx = cx + d.dx, ny = cy + d.dy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && !visited[idx(nx, ny, w)]) {
        options.push([k, nx, ny, d]);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const [k, nx, ny, d] = options[Math.floor(rng() * options.length)];
    walls[idx(cx, cy, w)] &= ~d.bit;
    walls[idx(nx, ny, w)] &= ~DIRS[d.opp].bit;
    visited[idx(nx, ny, w)] = 1;
    stack.push([nx, ny]);
  }
  // Braiding: remove extra dead-end walls to create loops (hard-mode route choices)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = idx(x, y, w);
      const openCount = 4 - ((walls[i] & 1) ? 1 : 0) - ((walls[i] & 2) ? 1 : 0) - ((walls[i] & 4) ? 1 : 0) - ((walls[i] & 8) ? 1 : 0);
      if (openCount === 1 && rng() < braid) {
        const candidates = [];
        for (const k of dirKeys) {
          const d = DIRS[k];
          const nx = x + d.dx, ny = y + d.dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && (walls[i] & d.bit)) {
            candidates.push([d, idx(nx, ny, w)]);
          }
        }
        if (candidates.length) {
          const [d, ni] = candidates[Math.floor(rng() * candidates.length)];
          walls[i] &= ~d.bit;
          walls[ni] &= ~DIRS[d.opp].bit;
        }
      }
    }
  }
  // Place exit at farthest corner from start via BFS distances
  const dist = bfsDistances(walls, w, h, 0);
  let exitIdx = w * h - 1;
  let best = -1;
  for (let i = 0; i < w * h; i++) {
    if (dist[i] > best) { best = dist[i]; exitIdx = i; }
  }
  // Place 3 energy cores at well-separated high-distance cells
  const sorted = Array.from({ length: w * h - 1 }, (_, i) => i + 1)
    .filter(i => i !== exitIdx)
    .sort((a, b) => dist[b] - dist[a]);
  const cores = [];
  for (const cand of sorted) {
    if (cores.length >= 3) break;
    const cx = cand % w, cy = Math.floor(cand / w);
    if (cores.every(c => Math.abs(c % w - cx) + Math.abs(Math.floor(c / w) - cy) >= Math.floor(size * 0.28))) {
      cores.push(cand);
    }
  }
  while (cores.length < 3) {
    const fallback = sorted.find(i => !cores.includes(i));
    if (fallback === undefined) break;
    cores.push(fallback);
  }
  // Paired quantum portals (2 pairs) placed at mid-distance separated cells
  const portalPairs = [];
  if (portals && size >= 15) {
    const pool = Array.from({ length: w * h - 2 }, (_, i) => i + 1).filter(i => i !== exitIdx && !cores.includes(i));
    const used = new Set();
    const targetPairs = size >= 25 ? 2 : 1;
    for (let attempt = 0; attempt < 500 && portalPairs.length < targetPairs; attempt++) {
      const a = pool[Math.floor(rng() * pool.length)];
      const b = pool[Math.floor(rng() * pool.length)];
      if (a === b || used.has(a) || used.has(b)) continue;
      const ax = a % w, ay = Math.floor(a / w), bx = b % w, by = Math.floor(b / w);
      if (Math.abs(ax - bx) + Math.abs(ay - by) >= Math.floor(size * 0.45)) {
        portalPairs.push([a, b]);
        used.add(a); used.add(b);
      }
    }
  }
  return { w, h, seed, walls, start: 0, exit: exitIdx, cores, portalPairs, optimalStartExit: best };
}

export function openNeighbors(walls, w, h, cellIndex) {
  const x = cellIndex % w, y = Math.floor(cellIndex / w);
  const out = [];
  for (const k of ['n', 'e', 's', 'w']) {
    const d = DIRS[k];
    if (!(walls[cellIndex] & d.bit)) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h) out.push(idx(nx, ny, w));
    }
  }
  return out;
}

export function bfsDistances(walls, w, h, startIdx) {
  const dist = new Int32Array(w * h).fill(-1);
  dist[startIdx] = 0;
  const q = [startIdx];
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    for (const nb of openNeighbors(walls, w, h, cur)) {
      if (dist[nb] === -1) { dist[nb] = dist[cur] + 1; q.push(nb); }
    }
  }
  return dist;
}

export function findShortestPath(maze, fromIdx, toIdx) {
  const { w, h, walls } = maze;
  const prev = new Int32Array(w * h).fill(-1);
  const seen = new Uint8Array(w * h);
  seen[fromIdx] = 1;
  const q = [fromIdx];
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    if (cur === toIdx) break;
    for (const nb of openNeighbors(walls, w, h, cur)) {
      if (!seen[nb]) { seen[nb] = 1; prev[nb] = cur; q.push(nb); }
    }
  }
  if (!seen[toIdx]) return [];
  const path = [];
  let c = toIdx;
  while (c !== -1) { path.push(c); c = prev[c]; }
  return path.reverse();
}

export function getPortalTarget(maze, cellIndex) {
  for (const [a, b] of maze.portalPairs) {
    if (a === cellIndex) return b;
    if (b === cellIndex) return a;
  }
  return -1;
}

// Generator-based search algorithm visualization:
// yields {type:'visit', cell, frontier, visitedCount, path?}
export function* searchGenerator(maze, algo = 'astar', startIdx = 0, goalIdx = null) {
  const { w, h, walls } = maze;
  const goal = goalIdx === null ? maze.exit : goalIdx;
  const total = w * h;
  const gx = goal % w, gy = Math.floor(goal / w);
  const heuristic = (c) => Math.abs(c % w - gx) + Math.abs(Math.floor(c / w) - gy);
  const gScore = new Float64Array(total).fill(Infinity);
  const prev = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const discovered = new Uint8Array(total);
  gScore[startIdx] = 0;

  if (algo === 'bfs') {
    const q = [startIdx];
    discovered[startIdx] = 1;
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      if (closed[cur]) continue;
      closed[cur] = 1;
      yield { type: 'visit', cell: cur, frontier: q.slice(head, head + 25), visitedCount: countClosed(closed) };
      if (cur === goal) break;
      for (const nb of openNeighbors(walls, w, h, cur)) {
        if (!discovered[nb]) { discovered[nb] = 1; prev[nb] = cur; q.push(nb); }
      }
    }
  } else if (algo === 'dfs') {
    const st = [startIdx];
    while (st.length) {
      const cur = st.pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      yield { type: 'visit', cell: cur, frontier: st.slice(-25), visitedCount: countClosed(closed) };
      if (cur === goal) break;
      const nbs = openNeighbors(walls, w, h, cur);
      for (const nb of nbs) {
        if (!closed[nb]) { prev[nb] = cur; st.push(nb); }
      }
    }
  } else {
    // astar or dijkstra (uniform cost when weight=0)
    const weight = algo === 'dijkstra' ? 0 : 1;
    const open = new Set([startIdx]);
    discovered[startIdx] = 1;
    while (open.size) {
      let cur = -1, bestF = Infinity;
      for (const c of open) {
        const f = gScore[c] + weight * heuristic(c);
        if (f < bestF) { bestF = f; cur = c; }
      }
      open.delete(cur);
      if (closed[cur]) continue;
      closed[cur] = 1;
      yield { type: 'visit', cell: cur, frontier: Array.from(open).slice(0, 25), visitedCount: countClosed(closed) };
      if (cur === goal) break;
      for (const nb of openNeighbors(walls, w, h, cur)) {
        if (closed[nb]) continue;
        const tentative = gScore[cur] + 1;
        if (tentative < gScore[nb]) {
          gScore[nb] = tentative;
          prev[nb] = cur;
          open.add(nb);
        }
      }
    }
  }
  const path = prev[goal] !== -1 || goal === startIdx ? reconstruct(prev, goal) : [];
  yield { type: 'done', cell: goal, frontier: [], visitedCount: countClosed(closed), path };
}

function reconstruct(prev, goal) {
  const path = [];
  let c = goal;
  while (c !== -1) { path.unshift(c); c = prev[c]; }
  return path;
}
function countClosed(arr) { let n = 0; for (let i = 0; i < arr.length; i++) if (arr[i]) n++; return n; }

export function asciiMaze(maze) {
  const { w, h, walls } = maze;
  const lines = [];
  for (let y = 0; y < h; y++) {
    let top = '';
    for (let x = 0; x < w; x++) top += '+' + ((walls[idx(x, y, w)] & 1) ? '---' : '   ');
    lines.push(top + '+');
    let mid = '';
    for (let x = 0; x < w; x++) {
      mid += (walls[idx(x, y, w)] & 8) ? '|' : ' ';
      const i = idx(x, y, w);
      const ch = i === 0 ? 'S' : i === maze.exit ? 'E' : maze.cores.includes(i) ? 'C' : ' ';
      mid += ' ' + ch + ' ';
    }
    mid += (walls[idx(w - 1, y, w)] & 2) ? '|' : ' ';
    lines.push(mid);
  }
  let bot = '';
  for (let x = 0; x < w; x++) bot += '+' + ((walls[idx(x, h - 1, w)] & 4) ? '---' : '   ');
  lines.push(bot + '+');
  return lines.join('\n');
}
