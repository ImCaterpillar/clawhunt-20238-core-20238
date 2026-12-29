// Deterministic seeded maze generator (recursive backtracker + braid openings)

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < String(str).length; i++) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DIRS = [
  { dx: 0, dy: -1, key: 'N' },
  { dx: 1, dy: 0, key: 'E' },
  { dx: 0, dy: 1, key: 'S' },
  { dx: -1, dy: 0, key: 'W' }
];

export function bfsDistances(grid, sx, sy, passableExtra = null) {
  const H = grid.length, W = grid[0].length;
  const dist = Array.from({ length: H }, () => new Int32Array(W).fill(-1));
  const prev = Array.from({ length: H }, () => new Int32Array(W).fill(-1));
  const qx = new Int32Array(W * H), qy = new Int32Array(W * H);
  let head = 0, tail = 0;
  qx[tail] = sx; qy[tail] = sy; tail++;
  dist[sy][sx] = 0;
  const order = [];
  while (head < tail) {
    const x = qx[head], y = qy[head];
    head++;
    order.push({ x, y });
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const blocked = grid[ny][nx] === 1 && !(passableExtra && passableExtra.has(ny * W + nx));
      if (!blocked && dist[ny][nx] === -1) {
        dist[ny][nx] = dist[y][x] + 1;
        prev[ny][nx] = y * W + x;
        qx[tail] = nx; qy[tail] = ny; tail++;
      }
    }
  }
  return { dist, prev, order };
}

export function reconstructPath(prev, W, tx, ty) {
  const out = [];
  let cur = ty * W + tx;
  while (cur !== -1) {
    out.push({ x: cur % W, y: Math.floor(cur / W) });
    const px = prev[Math.floor(cur / W)][cur % W];
    cur = px;
  }
  return out.reverse();
}

export function generateMaze(width, height, seedStr, braidRatio = 0.08, wispCount = 4) {
  const rand = mulberry32(hashSeed(seedStr + ':' + width + 'x' + height));
  const grid = Array.from({ length: height }, () => Array(width).fill(1));
  const stack = [[1, 1]];
  grid[1][1] = 0;

  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cx + d.dx * 2, ny = cy + d.dy * 2;
      if (nx > 0 && ny > 0 && nx < width - 1 && ny < height - 1 && grid[ny][nx] === 1) {
        options.push(d);
      }
    }
    if (options.length === 0) {
      stack.pop();
    } else {
      const pick = options[Math.floor(rand() * options.length)];
      grid[cy + pick.dy][cx + pick.dx] = 0;
      grid[cy + pick.dy * 2][cx + pick.dx * 2] = 0;
      stack.push([cx + pick.dx * 2, cy + pick.dy * 2]);
    }
  }

  // Braid: knock down a subset of interior walls separating two corridors to reduce dead-end frustration
  const candidates = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] !== 1) continue;
      if ((grid[y - 1][x] === 0 && grid[y + 1][x] === 0) || (grid[y][x - 1] === 0 && grid[y][x + 1] === 0)) {
        candidates.push([x, y]);
      }
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const braidCount = Math.floor(candidates.length * braidRatio);
  for (let i = 0; i < braidCount; i++) {
    const [bx, by] = candidates[i];
    grid[by][bx] = 0;
  }

  const start = { x: 1, y: 1 };
  const { dist } = bfsDistances(grid, start.x, start.y);
  let exit = { x: width - 2, y: height - 2 }, maxD = -1;
  const openCells = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] === 0 && dist[y][x] > 0) {
        openCells.push({ x, y, d: dist[y][x] });
        if (dist[y][x] > maxD) { maxD = dist[y][x]; exit = { x, y }; }
      }
    }
  }

  // Choose 3 shards: far from start, far from exit and mutually separated
  const shardTargetDist = Math.max(10, Math.floor(maxD * 0.35));
  const pool = openCells.filter(c => c.d >= shardTargetDist && !(c.x === exit.x && c.y === exit.y));
  pool.sort((a, b) => b.d - a.d);
  const shards = [];
  for (const c of pool) {
    if (shards.length >= 3) break;
    const farFromExit = Math.abs(c.x - exit.x) + Math.abs(c.y - exit.y) >= Math.floor(width * 0.28);
    const farFromOthers = shards.every(s => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) >= Math.floor(width * 0.3));
    if (farFromExit && farFromOthers) shards.push({ x: c.x, y: c.y, collected: false });
  }
  // Fallback fill if strict spacing yielded fewer than 3
  for (const c of pool) {
    if (shards.length >= 3) break;
    if (!shards.some(s => s.x === c.x && s.y === c.y) && !(c.x === start.x && c.y === start.y)) {
      shards.push({ x: c.x, y: c.y, collected: false });
    }
  }

  // Patrol wisps: pick straight corridor segments of length 4-8 open cells (no perpendicular openings preferred)
  const corridors = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] !== 0) continue;
      // horizontal corridor start
      if (grid[y][x - 1] === 1 && grid[y][x + 1] === 0) {
        const cells = [];
        let cx = x;
        while (cx < width - 1 && grid[y][cx] === 0) { cells.push({ x: cx, y }); cx++; }
        if (cells.length >= 4 && cells.length <= 10) corridors.push(cells);
      }
      if (grid[y - 1][x] === 1 && grid[y + 1][x] === 0) {
        const cells = [];
        let cy = y;
        while (cy < height - 1 && grid[cy][x] === 0) { cells.push({ x, y: cy }); cy++; }
        if (cells.length >= 4 && cells.length <= 10) corridors.push(cells);
      }
    }
  }
  for (let i = corridors.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [corridors[i], corridors[j]] = [corridors[j], corridors[i]];
  }
  const wisps = [];
  for (const seg of corridors) {
    if (wisps.length >= wispCount) break;
    const mid = seg[Math.floor(seg.length / 2)];
    if (mid.x < 5 && mid.y < 5) continue;
    if (shards.some(s => Math.abs(s.x - mid.x) + Math.abs(s.y - mid.y) <= 2)) continue;
    if (wisps.some(w => w.path.some(p => seg.includes(p)))) continue;
    wisps.push({ path: seg, idx: 0, dir: 1, x: seg[0].x, y: seg[0].y });
  }

  return { width, height, grid, start, exit, shards, wisps, maxDist: maxD, seed: String(seedStr) };
}
