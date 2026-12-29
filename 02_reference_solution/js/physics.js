// Keplerian orbital mechanics — pure ES module, zero external dependencies.
// Constants: J2000 heliocentric GM and astronomical unit.
export const MU_SUN = 132712440041.93938; // km^3 / s^2
export const AU_KM = 149597870.7;         // km
export const DAY_SEC = 86400;
export const YEAR_DAYS = 365.25;
export const J2000_UNIX_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

export function deg2rad(d) { return (d * Math.PI) / 180; }
export function rad2deg(r) { return (r * 180) / Math.PI; }

export function wrapDeg(d) {
  let r = d % 360;
  if (r < 0) r += 360;
  return r;
}

// Solve Kepler's equation M = E - e*sin(E) via Newton-Raphson.
// M, E in radians; returns { E, iterations, residual }.
export function solveKepler(M, e, tol = 1e-11, maxIter = 50) {
  let m = ((M + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  let E = m + e * Math.sin(m);
  let iter = 0;
  let residual = 0;
  for (; iter < maxIter; iter++) {
    const f = E - e * Math.sin(E) - m;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    residual = Math.abs(E - e * Math.sin(E) - m);
    if (Math.abs(dE) < tol || residual < tol) {
      iter += 1;
      break;
    }
  }
  return { E, iterations: iter, residual };
}

// State of a body at julianDay (days since J2000.0).
// elements: { a_au, e, i_deg, Omega_deg, w_deg (argument of perihelion), M0_deg, n_deg_day }
// Returns heliocentric ecliptic position in AU (x,y,z), orbital-plane (x_orb,y_orb), r_au, nu_rad, v_kms.
export function bodyState(el, daysSinceJ2000) {
  const a = el.a_au;
  const e = el.e;
  const n = (el.n_deg_day != null) ? el.n_deg_day : (0.9856076686 / Math.pow(a, 1.5));
  const M_deg = wrapDeg((el.M0_deg != null ? el.M0_deg : 0) + n * daysSinceJ2000);
  const M = deg2rad(M_deg);
  const { E, iterations, residual } = solveKepler(M, e);
  const xOrb = a * (Math.cos(E) - e);
  const yOrb = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const r_au = a * (1 - e * Math.cos(E));
  const nu = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e);

  const O = deg2rad(el.Omega_deg || 0);
  const w = deg2rad(el.w_deg != null ? el.w_deg : 0);
  const inc = deg2rad(el.i_deg || 0);
  const cO = Math.cos(O), sO = Math.sin(O);
  const cw = Math.cos(w), sw = Math.sin(w);
  const ci = Math.cos(inc), si = Math.sin(inc);

  // Standard rotation R3(-O) * R1(-i) * R3(-w) applied to (xOrb, yOrb, 0)
  const x = (cO * cw - sO * sw * ci) * xOrb + (-cO * sw - sO * cw * ci) * yOrb;
  const y = (sO * cw + cO * sw * ci) * xOrb + (-sO * sw + cO * cw * ci) * yOrb;
  const z = (sw * si) * xOrb + (cw * si) * yOrb;

  // Vis-viva speed: v = sqrt(mu * (2/r - 1/a))
  const r_km = r_au * AU_KM;
  const a_km = a * AU_KM;
  const v_kms = Math.sqrt(MU_SUN * (2 / r_km - 1 / a_km));

  return { x, y, z, r_au, nu_rad: nu, nu_deg: wrapDeg(rad2deg(nu)), M_deg, E_rad: E, v_kms, iterations, residual };
}

export function unixMsToJ2000Days(ms) {
  return (ms - J2000_UNIX_MS) / (DAY_SEC * 1000);
}

export function j2000DaysToUnixMs(days) {
  return J2000_UNIX_MS + days * DAY_SEC * 1000;
}

// Full orbital ellipse points (AU) for rendering, including inclination & node orientation.
export function orbitPath(el, segments = 256) {
  const pts = [];
  const O = deg2rad(el.Omega_deg || 0);
  const w = deg2rad(el.w_deg != null ? el.w_deg : 0);
  const inc = deg2rad(el.i_deg || 0);
  const cO = Math.cos(O), sO = Math.sin(O);
  const cw = Math.cos(w), sw = Math.sin(w);
  const ci = Math.cos(inc), si = Math.sin(inc);
  const a = el.a_au, e = el.e;
  for (let k = 0; k <= segments; k++) {
    const E = (2 * Math.PI * k) / segments;
    const xOrb = a * (Math.cos(E) - e);
    const yOrb = a * Math.sqrt(1 - e * e) * Math.sin(E);
    pts.push([
      (cO * cw - sO * sw * ci) * xOrb + (-cO * sw - sO * cw * ci) * yOrb,
      (sO * cw + cO * sw * ci) * xOrb + (-sO * sw + cO * cw * ci) * yOrb,
      (sw * si) * xOrb + (cw * si) * yOrb
    ]);
  }
  return pts;
}

// Hohmann transfer between coplanar circular approximations of two planets (r1 < r2 or r1 > r2).
// Uses osculating semi-major axes at current epoch. All delta-v in km/s, times in days.
export function hohmannTransfer(a1_au, a2_au) {
  const r1 = a1_au * AU_KM;
  const r2 = a2_au * AU_KM;
  const at = (r1 + r2) / 2; // transfer semi-major axis (km)
  const vCirc1 = Math.sqrt(MU_SUN / r1);
  const vCirc2 = Math.sqrt(MU_SUN / r2);
  // departure burn: transfer speed at r1 vs circular speed at r1
  const vTrans1 = Math.sqrt(MU_SUN * (2 / r1 - 1 / at));
  const vTrans2 = Math.sqrt(MU_SUN * (2 / r2 - 1 / at));
  const dv1 = Math.abs(vTrans1 - vCirc1);
  const dv2 = Math.abs(vCirc2 - vTrans2);
  const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(at, 3) / MU_SUN);
  const transferDays = (periodSec / 2) / DAY_SEC;
  const aOuter = Math.max(a1_au, a2_au);
  const aInner = Math.min(a1_au, a2_au);
  const T1 = YEAR_DAYS * Math.pow(aInner, 1.5);
  const T2 = YEAR_DAYS * Math.pow(aOuter, 1.5);
  const synodicDays = 1 / Math.abs(1 / T1 - 1 / T2);
  return { aTrans_au: at / AU_KM, r1_km: r1, r2_km: r2, dv1_kms: dv1, dv2_kms: dv2, dvTotal_kms: dv1 + dv2, transferDays, synodicDays };
}

// Phase angle (target longitude minus departure longitude, deg, in [-180,180]) at given sim day.
export function phaseAngleDeg(el1, el2, day) {
  const s1 = bodyState(el1, day);
  const s2 = bodyState(el2, day);
  const l1 = Math.atan2(s1.y, s1.x);
  const l2 = Math.atan2(s2.y, s2.x);
  let d = rad2deg(l2 - l1);
  d = ((d + 180) % 360 + 360) % 360 - 180;
  return d;
}

// Ideal departure phase angle (target ahead of departure by phi*) for Hohmann transfer.
// phi* = pi - omega_target * t_transfer (for outward transfer; general signed formula below).
export function requiredPhaseDeg(a1_au, a2_au, transferDays) {
  const outward = a2_au > a1_au;
  const TtargetDays = YEAR_DAYS * Math.pow(a2_au, 1.5);
  const omegaT_degDay = 360 / TtargetDays;
  // During transfer spacecraft sweeps pi radians; target advances omegaT * t_trans.
  // Initial angular separation (target - craft) must be 180 - targetAdvance.
  const phi = 180 - omegaT_degDay * transferDays;
  const norm = ((phi + 180) % 360 + 360) % 360 - 180;
  return { idealDeg: norm, outward };
}

// Scan next N days at coarse+fine steps to find minimum |wrap(phase - idealPhase)| window.
export function nextLaunchWindow(el1, el2, currentDay, transferDays) {
  const { idealDeg } = requiredPhaseDeg(el1.a_au, el2.a_au, transferDays);
  const T1 = YEAR_DAYS * Math.pow(el1.a_au, 1.5);
  const T2 = YEAR_DAYS * Math.pow(el2.a_au, 1.5);
  const syn = 1 / Math.abs(1 / T1 - 1 / T2);
  const errAt = (d) => {
    const p = phaseAngleDeg(el1, el2, d);
    return Math.abs(((p - idealDeg + 180) % 360 + 360) % 360 - 180);
  };
  // Search up to 2 synodic periods with 1-day grid then refine by golden-section / ternary on local minimum.
  const horizon = Math.max(syn * 1.05, 120);
  let bestD = currentDay, bestE = errAt(currentDay);
  const step = Math.max(0.5, horizon / 1500);
  for (let d = currentDay; d <= currentDay + horizon; d += step) {
    const e = errAt(d);
    if (e < bestE) { bestE = e; bestD = d; }
  }
  let lo = bestD - step * 2, hi = bestD + step * 2;
  for (let k = 0; k < 40; k++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (errAt(m1) < errAt(m2)) hi = m2; else lo = m1;
  }
  const refined = (lo + hi) / 2;
  return {
    windowDayOffset: refined - currentDay,
    windowDateMs: j2000DaysToUnixMs(refined),
    idealPhaseDeg: idealDeg,
    currentPhaseDeg: phaseAngleDeg(el1, el2, currentDay),
    phaseErrorAtWindowDeg: errAt(refined),
    synodicPeriodDays: syn
  };
}
