/* ATLAS-9 Ballistic Physics Engine — pure JS, zero external dependencies.
 * Exposes window.BallisticEngine (also usable from Node for sanity checks).
 * Physics matches materials/generate_reference_data.py:
 *  - Exponential atmosphere rho(h) = rho0 * densityScale * exp(-max(h,0)/8500)
 *  - Relative wind drag with windMs + shearPerKm*(h/1000) and crosswindMs on z axis
 *  - Fixed-step RK4 (default dt=0.005 s), linear interpolation on ground crossing.
 */
(function (root) {
  'use strict';

  var RHO0 = 1.225;
  var SCALE_HEIGHT = 8500.0;
  var LAUNCH_Y = 30.0;

  var DEFAULTS = {
    v0: 240,
    angleDeg: 52,
    cd: 0.42,
    areaM2: 0.04,
    massKg: 32.0,
    windMs: 0.0,
    shearPerKm: 0.0,
    crosswindMs: 0.0,
    densityScale: 1.0,
    gravity: 9.80665,
    spinMagnus: 0.0,
    targetDist: 2550,
    toleranceM: 80
  };

  function terrainHeight(x, flatGround) {
    if (flatGround) return LAUNCH_Y;
    if (x <= 0) return 30.0;
    if (x < 120) return 30.0;
    return 30.0 + 14.0 * Math.sin(x / 210.0) + 8.0 * Math.sin(x / 73.0 + 0.6) + 0.004 * Math.min(x, 4000.0);
  }

  function accel(s, p, gOverride) {
    var x = s[0], y = s[1], z = s[2], vx = s[3], vy = s[4], vz = s[5];
    var g = (typeof gOverride === 'number') ? gOverride : p.gravity;
    var wx = p.windMs + p.shearPerKm * (y / 1000.0);
    var wz = p.crosswindMs;
    var rvx = vx - wx, rvy = vy, rvz = vz - wz;
    var vrel = Math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz);
    var rho = RHO0 * p.densityScale * Math.exp(-Math.max(y, 0.0) / SCALE_HEIGHT);
    var k = 0.5 * rho * p.cd * p.areaM2 / p.massKg;
    var mag = p.spinMagnus * vrel * vrel / p.massKg;
    return [
      vx, vy, vz,
      -k * vrel * rvx,
      -g - k * vrel * rvy + mag * (vx / Math.max(vrel, 1e-6)) * 0.15,
      -k * vrel * rvz + mag * 0.4
    ];
  }

  function rk4(s, dt, p, gOverride) {
    var i;
    var k1 = accel(s, p, gOverride);
    var s2 = new Array(6);
    for (i = 0; i < 6; i++) s2[i] = s[i] + 0.5 * dt * k1[i];
    var k2 = accel(s2, p, gOverride);
    var s3 = new Array(6);
    for (i = 0; i < 6; i++) s3[i] = s[i] + 0.5 * dt * k2[i];
    var k3 = accel(s3, p, gOverride);
    var s4 = new Array(6);
    for (i = 0; i < 6; i++) s4[i] = s[i] + dt * k3[i];
    var k4 = accel(s4, p, gOverride);
    var out = new Array(6);
    for (i = 0; i < 6; i++) out[i] = s[i] + dt * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6.0;
    return out;
  }

  function analyticVacuum(v0, angleDeg, y0, g) {
    var th = angleDeg * Math.PI / 180;
    var vy = v0 * Math.sin(th);
    var ystart = (typeof y0 === 'number') ? y0 : LAUNCH_Y;
    var grav = (typeof g === 'number') ? g : 9.80665;
    var t = (vy + Math.sqrt(vy * vy + 2 * grav * ystart)) / grav;
    var r = v0 * Math.cos(th) * t;
    var apex = ystart + vy * vy / (2 * grav);
    return { range: r, apex: apex, flightTime: t };
  }

  function simulate(overrides, opts) {
    opts = opts || {};
    var p = {};
    for (var k in DEFAULTS) p[k] = DEFAULTS[k];
    if (overrides) for (var k2 in overrides) if (Object.prototype.hasOwnProperty.call(overrides, k2)) p[k2] = Number(overrides[k2]);
    var dt = opts.dt || 0.005;
    var sampleEvery = opts.sampleEvery || 0.05;
    var flat = !!opts.flatGround;
    var g = p.gravity;
    var th = p.angleDeg * Math.PI / 180;
    var s = [0, LAUNCH_Y, 0, p.v0 * Math.cos(th), p.v0 * Math.sin(th), 0];
    var t = 0, apex = LAUNCH_Y, apexT = 0;
    var points = [{ t: 0, x: 0, y: LAUNCH_Y, z: 0, speed: p.v0 }];
    var nextSample = sampleEvery;
    var last = s;
    var lastT = 0;
    var result = null;

    while (t < 200) {
      var nxt = rk4(s, dt, p, g);
      var tn = t + dt;
      if (nxt[1] > apex) { apex = nxt[1]; apexT = tn; }
      var gh = terrainHeight(nxt[0], flat);
      var ghs = terrainHeight(s[0], flat);
      if (nxt[0] > 1.0 && nxt[1] <= gh) {
        var denom = (s[1] - ghs) - (nxt[1] - gh);
        var frac = denom !== 0 ? (s[1] - ghs) / denom : 0;
        frac = Math.min(Math.max(frac, 0), 1);
        var tImp = lastT + frac * dt + (t - lastT) * (1 - frac); // == t + frac*dt
        tImp = t + frac * dt;
        var xImp = s[0] + frac * (nxt[0] - s[0]);
        var zImp = s[2] + frac * (nxt[2] - s[2]);
        var vix = s[3] + frac * (nxt[3] - s[3]);
        var viy = s[4] + frac * (nxt[4] - s[4]);
        var viz = s[5] + frac * (nxt[5] - s[5]);
        var vImp = Math.sqrt(vix * vix + viy * viy + viz * viz);
        points.push({ t: tImp, x: xImp, y: gh, z: zImp, speed: vImp });
        result = {
          range: xImp,
          drift: zImp,
          apex: apex,
          apexTime: apexT,
          flightTime: tImp,
          impactSpeed: vImp
        };
        break;
      }
      s = nxt; t = tn; last = s; lastT = t;
      if (t >= nextSample) {
        var spd = Math.sqrt(s[3] * s[3] + s[4] * s[4] + s[5] * s[5]);
        points.push({ t: t, x: s[0], y: s[1], z: s[2], speed: spd });
        nextSample += sampleEvery;
      }
    }
    if (!result) {
      var spd2 = Math.sqrt(s[3] * s[3] + s[4] * s[4] + s[5] * s[5]);
      result = { range: s[0], drift: s[2], apex: apex, apexTime: apexT, flightTime: t, impactSpeed: spd2 };
    }
    var vac = analyticVacuum(p.v0, p.angleDeg, LAUNCH_Y, g);
    result.dragLossPct = vac.range > 0 ? (vac.range - result.range) / vac.range * 100 : 0;
    result.vacuumRange = vac.range;
    result.vacuumApex = vac.apex;
    result.vacuumFlightTime = vac.flightTime;
    result.points = points;
    result.params = p;
    return result;
  }

  function sampleAtTime(traj, timeSec) {
    var pts = traj.points;
    if (!pts.length || timeSec <= 0) return pts[0];
    var last = pts[pts.length - 1];
    if (timeSec >= traj.flightTime) return last;
    // binary search
    var lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (pts[mid].t <= timeSec) lo = mid; else hi = mid;
    }
    var a = pts[lo], b = pts[hi];
    var f = (timeSec - a.t) / Math.max(b.t - a.t, 1e-9);
    return {
      t: timeSec,
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      z: a.z + (b.z - a.z) * f,
      speed: a.speed + (b.speed - a.speed) * f
    };
  }

  function goldenMaxRangeAngle(p, loDeg, hiDeg) {
    var gr = (Math.sqrt(5) - 1) / 2;
    var a = loDeg, b = hiDeg;
    var c = b - gr * (b - a), d = a + gr * (b - a);
    for (var i = 0; i < 36; i++) {
      if (simulate(Object.assign({}, p, { angleDeg: c }), { dt: 0.01, sampleEvery: 5 }).range <
          simulate(Object.assign({}, p, { angleDeg: d }), { dt: 0.01, sampleEvery: 5 }).range) {
        a = c;
      } else { b = d; }
      c = b - gr * (b - a); d = a + gr * (b - a);
    }
    return (a + b) / 2;
  }

  // Bisection fire solution. mode='speed' solves v0 for fixed angle; mode='angle' solves angle for fixed v0.
  function solveFire(overrides, targetDist, mode, maxIter, tolM) {
    var p = {};
    for (var k in DEFAULTS) p[k] = DEFAULTS[k];
    if (overrides) for (var k2 in overrides) p[k2] = Number(overrides[k2]);
    mode = mode || 'speed';
    maxIter = maxIter || 32;
    tolM = tolM || 1.0;

    var lo, hi, mid, iterations = 0, bestVal, bestErr = Infinity, bestRes = null;

    function evalFor(val) {
      var q = Object.assign({}, p);
      if (mode === 'speed') q.v0 = val; else q.angleDeg = val;
      return simulate(q, { dt: 0.005, sampleEvery: 2 });
    }

    if (mode === 'speed') {
      lo = 60; hi = 650;
      var rLo = evalFor(lo).range, rHi = evalFor(hi).range;
      if (targetDist > rHi) hi = hi; // unreachable within cap; clamp final
      if (targetDist < rLo) {
        bestVal = lo; bestRes = evalFor(lo);
        return { mode: mode, value: lo, iterations: 0, range: bestRes.range, residual_m: bestRes.range - targetDist, feasible: false };
      }
      if (targetDist > rHi) {
        bestVal = hi; bestRes = evalFor(hi);
        return { mode: mode, value: hi, iterations: 0, range: bestRes.range, residual_m: bestRes.range - targetDist, feasible: false };
      }
      for (var i = 0; i < maxIter; i++) {
        mid = 0.5 * (lo + hi);
        bestRes = evalFor(mid);
        var err = bestRes.range - targetDist;
        iterations = i + 1;
        if (Math.abs(err) < bestErr) { bestErr = Math.abs(err); bestVal = mid; }
        if (Math.abs(err) <= tolM) break;
        if (err < 0) lo = mid; else hi = mid;
      }
      bestVal = Math.round(bestVal * 100) / 100;
      bestRes = evalFor(bestVal);
      return { mode: mode, value: bestVal, iterations: iterations, range: bestRes.range, residual_m: bestRes.range - targetDist, feasible: Math.abs(bestRes.range - targetDist) <= Math.max(tolM, 2) };
    } else {
      // Angle mode: find optimum angle first, use monotonic lower branch [8, optAngle]
      var optAngle = goldenMaxRangeAngle(p, 10, 82);
      lo = 8; hi = Math.min(optAngle, 85);
      var rMin = evalFor(lo).range, rMax = evalFor(hi).range;
      if (targetDist > rMax) {
        bestVal = hi; bestRes = evalFor(hi);
        return { mode: mode, value: Math.round(bestVal * 100) / 100, iterations: 0, range: bestRes.range, residual_m: bestRes.range - targetDist, feasible: false };
      }
      if (targetDist < rMin) {
        bestVal = lo; bestRes = evalFor(lo);
        return { mode: mode, value: bestVal, iterations: 0, range: bestRes.range, residual_m: bestRes.range - targetDist, feasible: false };
      }
      for (var j = 0; j < maxIter; j++) {
        mid = 0.5 * (lo + hi);
        bestRes = evalFor(mid);
        var err2 = bestRes.range - targetDist;
        iterations = j + 1;
        if (Math.abs(err2) < bestErr) { bestErr = Math.abs(err2); bestVal = mid; }
        if (Math.abs(err2) <= tolM) break;
        if (err2 < 0) lo = mid; else hi = mid;
      }
      bestVal = Math.round(bestVal * 100) / 100;
      bestRes = evalFor(bestVal);
      return { mode: mode, value: bestVal, iterations: iterations, range: bestRes.range, residual_m: bestRes.range - targetDist, feasible: Math.abs(bestRes.range - targetDist) <= Math.max(tolM, 2) };
    }
  }

  function mulberry32(a) {
    return function () {
      var t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gaussian(rand) {
    var u = Math.max(rand(), 1e-12), v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function runMonteCarlo(overrides, n, sigmaV, sigmaAngle, seed, toleranceM) {
    n = n || 100;
    sigmaV = typeof sigmaV === 'number' ? sigmaV : 2.5;
    sigmaAngle = typeof sigmaAngle === 'number' ? sigmaAngle : 0.25;
    var rand = mulberry32((seed || 4476) >>> 0);
    var baseP = {};
    for (var k in DEFAULTS) baseP[k] = DEFAULTS[k];
    if (overrides) for (var k2 in overrides) baseP[k2] = Number(overrides[k2]);
    var pts = [], ranges = [], drifts = [];
    for (var i = 0; i < n; i++) {
      var vi = Math.max(20, baseP.v0 + gaussian(rand) * sigmaV);
      var ai = Math.min(89, Math.max(2, baseP.angleDeg + gaussian(rand) * sigmaAngle));
      var res = simulate({ v0: vi, angleDeg: ai }, { dt: 0.01, sampleEvery: 10 });
      ranges.push(res.range); drifts.push(res.drift);
      pts.push({ x: res.range, z: res.drift, v0: vi, angle: ai });
    }
    var mr = ranges.reduce(function (a, b) { return a + b; }, 0) / n;
    var mz = drifts.reduce(function (a, b) { return a + b; }, 0) / n;
    var radii = pts.map(function (p) { return Math.hypot(p.x - mr, p.z - mz); }).sort(function (a, b) { return a - b; });
    var cep = radii[Math.floor((n - 1) * 0.5)];
    var tol = toleranceM || baseP.toleranceM;
    var target = baseP.targetDist;
    var hits = pts.filter(function (p) { return Math.hypot(p.x - target, p.z) <= tol; }).length;
    var meanRerr = mr - target;
    return {
      count: n,
      cep: cep,
      meanRange: mr,
      meanDrift: mz,
      meanRangeError: meanRerr,
      hitRate: hits / n * 100,
      points: pts,
      meanX: mr,
      meanZ: mz,
      sigmaV: sigmaV,
      sigmaAngle: sigmaAngle
    };
  }

  root.BallisticEngine = {
    DEFAULTS: DEFAULTS,
    RHO0: RHO0,
    SCALE_HEIGHT: SCALE_HEIGHT,
    LAUNCH_Y: LAUNCH_Y,
    terrainHeight: terrainHeight,
    analyticVacuum: analyticVacuum,
    simulate: simulate,
    sampleAtTime: sampleAtTime,
    solveFire: solveFire,
    runMonteCarlo: runMonteCarlo
  };
})(typeof window !== 'undefined' ? window : globalThis);
