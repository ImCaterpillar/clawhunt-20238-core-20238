// BFS, DFS and A* solvers returning step-by-step events for animated visualization.

export const ALGO_INFO = {
  bfs: 'BFS 广度优先按层扩散，保证找到步数最少的最短路径。访问节点通常较多但路径严格最优。',
  dfs: 'DFS 深度优先沿分支深入探索，适合观察曲折回溯过程；找到的路径长度通常大于最短路径。',
  astar: 'A* 启发式搜索结合已走代价 g 与曼哈顿距离启发 h，优先探索朝向目标的前沿，访问节点更少且路径最短。'
};

export function shortestPath(grid, sx, sy, tx, ty) {
  const H = grid.length, W = grid[0].length;
  const prev = new Map();
  const q = [[sx, sy]];
  prev.set(sy * W + sx, null);
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    if (x === tx && y === ty) break;
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || grid[ny][nx] === 1) continue;
      const k = ny * W + nx;
      if (!prev.has(k)) {
        prev.set(k, [x, y]);
        q.push([nx, ny]);
      }
    }
  }
  if (!prev.has(ty * W + tx)) return [];
  const path = [];
  let cur = [tx, ty];
  while (cur) {
    path.push({ x: cur[0], y: cur[1] });
    cur = prev.get(cur[1] * W + cur[0]);
  }
  return path.reverse();
}

export function runSolver(algo, grid, sx, sy, tx, ty) {
  const t0 = performance.now();
  const H = grid.length, W = grid[0].length;
  const key = (x, y) => y * W + x;
  const parent = new Map();
  parent.set(key(sx, sy), null);
  const events = [];
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  let found = false;

  if (algo === 'bfs' || algo === 'dfs') {
    const list = [[sx, sy]];
    const visited = new Set([key(sx, sy)]);
    while (list.length) {
      const [x, y] = algo === 'bfs' ? list.shift() : list.pop();
      events.push({ type: 'visit', x, y });
      if (x === tx && y === ty) { found = true; break; }
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || grid[ny][nx] === 1) continue;
        const k = key(nx, ny);
        if (!visited.has(k)) {
          visited.add(k);
          parent.set(k, [x, y]);
          list.push([nx, ny]);
        }
      }
    }
  } else {
    // A* with binary-heap-free sorted priority queue (mazes up to 41x41)
    const gScore = new Map([[key(sx, sy), 0]]);
    const open = [{ x: sx, y: sy, g: 0, f: Math.abs(tx - sx) + Math.abs(ty - sy) }];
    const closed = new Set();
    while (open.length) {
      open.sort((a, b) => a.f - b.f || a.g - b.g);
      const cur = open.shift();
      const ck = key(cur.x, cur.y);
      if (closed.has(ck)) continue;
      closed.add(ck);
      events.push({ type: 'visit', x: cur.x, y: cur.y });
      if (cur.x === tx && cur.y === ty) { found = true; break; }
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx, ny = cur.y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || grid[ny][nx] === 1) continue;
        const nk = key(nx, ny);
        if (closed.has(nk)) continue;
        const ng = cur.g + 1;
        if (!gScore.has(nk) || ng < gScore.get(nk)) {
          gScore.set(nk, ng);
          parent.set(nk, [cur.x, cur.y]);
          open.push({ x: nx, y: ny, g: ng, f: ng + Math.abs(tx - nx) + Math.abs(ty - ny) });
        }
      }
    }
  }

  const path = [];
  if (found) {
    let cur = [tx, ty];
    while (cur) {
      path.push({ x: cur[0], y: cur[1] });
      cur = parent.get(key(cur[0], cur[1])) || null;
    }
    path.reverse();
    for (const p of path) events.push({ type: 'path', x: p.x, y: p.y });
  }
  const elapsed = performance.now() - t0;
  return { algo, events, path, visitedCount: events.filter(e => e.type === 'visit').length, pathLength: Math.max(0, path.length - 1), elapsed };
}
