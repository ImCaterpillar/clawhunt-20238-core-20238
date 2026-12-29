# -*- coding: utf-8 -*-
"""Independently generate ballistic benchmark reference data using pure Python RK4.
Outputs ballistic_reference_table.json used by brief.md and score_rubric.py.
All numbers are original computed physics data (no external third-party data).
"""
import json
import math
from pathlib import Path

G = 9.80665
RHO0 = 1.225


def vacuum_metrics(v0, deg, y0=30.0):
    th = math.radians(deg)
    vy = v0 * math.sin(th)
    t = (vy + math.sqrt(vy * vy + 2 * G * y0)) / G
    r = v0 * math.cos(th) * t
    h = y0 + vy * vy / (2 * G)
    return {"range_m": round(r, 3), "apex_m": round(h, 3), "flight_time_s": round(t, 4)}


def terrain_height(x):
    if x <= 0:
        return 30.0
    if x < 120:
        return 30.0
    # rolling hills that flatten near target pads
    base = 30.0 + 14.0 * math.sin(x / 210.0) + 8.0 * math.sin(x / 73.0 + 0.6) + 0.004 * min(x, 4000)
    return base


def accel(state, p):
    x, y, z, vx, vy, vz = state
    wx = p["wind_ms"] + p["shear_per_km"] * (y / 1000.0)
    wz = p["crosswind_ms"]
    rvx, rvy, rvz = vx - wx, vy, vz - wz
    vrel = math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz)
    # exponential atmosphere with density scale
    rho = RHO0 * p["density_scale"] * math.exp(-max(y, 0.0) / 8500.0)
    k = 0.5 * rho * p["cd"] * p["area_m2"] / p["mass_kg"]
    # Magnus lift: lateral spin produces vertical/horizontal force proportional to spin * vrel^2
    mag = p["spin_magnus"] * vrel * vrel / p["mass_kg"]
    ax = -k * vrel * rvx
    ay = -G - k * vrel * rvy + mag * (vx / max(vrel, 1e-6)) * 0.15
    az = -k * vrel * rvz + mag * 0.4
    return (vx, vy, vz, ax, ay, az)


def rk4(state, dt, p):
    k1 = accel(state, p)
    s2 = tuple(s + 0.5 * dt * k for s, k in zip(state, k1))
    k2 = accel(s2, p)
    s3 = tuple(s + 0.5 * dt * k for s, k in zip(state, k2))
    k3 = accel(s3, p)
    s4 = tuple(s + dt * k for s, k in zip(state, s3))
    k4 = accel(s4, p)
    return tuple(s + dt * (a + 2 * b + 2 * c + d) / 6.0 for s, a, b, c, d in zip(state, k1, k2, k3, k4))


def simulate(v0, deg, **kw):
    p = dict(cd=0.42, area_m2=0.04, mass_kg=32.0, wind_ms=0.0, shear_per_km=0.0,
             crosswind_ms=0.0, density_scale=1.0, spin_magnus=0.0)
    p.update(kw)
    th = math.radians(deg)
    y0 = 30.0
    st = (0.0, y0, 0.0, v0 * math.cos(th), v0 * math.sin(th), 0.0)
    dt = 0.005
    t = 0.0
    apex = y0
    while t < 200.0:
        nxt = rk4(st, dt, p)
        if nxt[1] > apex:
            apex = nxt[1]
        # ground collision (after clearing muzzle)
        if nxt[0] > 1.0 and nxt[1] <= terrain_height(nxt[0]):
            # linear interpolation of last sub-step to ground crossing
            frac = (st[1] - terrain_height(st[0])) / max((st[1] - terrain_height(st[0])) - (nxt[1] - terrain_height(nxt[0])), 1e-9)
            frac = min(max(frac, 0.0), 1.0)
            t_imp = t + frac * dt
            x_imp = st[0] + frac * (nxt[0] - st[0])
            z_imp = st[2] + frac * (nxt[2] - st[2])
            v_imp = ((st[3] + frac * (nxt[3] - st[3])) ** 2 + (st[4] + frac * (nxt[4] - st[4])) ** 2 + (st[5] + frac * (nxt[5] - st[5])) ** 2) ** 0.5
            return {"range_m": round(x_imp, 3), "drift_m": round(z_imp, 3), "apex_m": round(apex, 3),
                    "flight_time_s": round(t_imp, 4), "impact_speed_ms": round(v_imp, 3)}
        st = nxt
        t += dt
    raise RuntimeError("no impact")


def main():
    cases = []
    # Vacuum checks
    for v0, deg in [(150, 30), (200, 45), (250, 60), (300, 40)]:
        cases.append({"name": f"vacuum_{v0}_{deg}", "v0": v0, "angle_deg": deg,
                      "params": {"cd": 0.0, "wind_ms": 0.0, "shear_per_km": 0.0, "crosswind_ms": 0.0, "density_scale": 1.0},
                      "expected": vacuum_metrics(v0, deg), "kind": "closed_form_vacuum"})
    # Drag / wind cases
    configs = [
        ("std_default", 240, 52, {}),
        ("low_angle_drag", 220, 28, {"cd": 0.5}),
        ("high_altitude_thin_air", 240, 50, {"density_scale": 0.65}),
        ("tailwind_15", 240, 52, {"wind_ms": 15}),
        ("headwind_15", 240, 52, {"wind_ms": -15}),
        ("crosswind_shear", 230, 48, {"wind_ms": 12, "shear_per_km": 14, "crosswind_ms": 10}),
        ("heavy_low_cd", 260, 45, {"mass_kg": 55, "cd": 0.25, "area_m2": 0.03}),
    ]
    for name, v0, deg, kw in configs:
        p = dict(cd=0.42, area_m2=0.04, mass_kg=32.0, wind_ms=0.0, shear_per_km=0.0,
                 crosswind_ms=0.0, density_scale=1.0, spin_magnus=0.0)
        p.update(kw)
        exp = simulate(v0, deg, **kw)
        cases.append({"name": name, "v0": v0, "angle_deg": deg, "params": p,
                      "expected": exp, "kind": "python_rk4_dt0.005"})
    out = {"gravity_ms2": G, "rho0_kg_m3": RHO0, "launch_height_m": 30.0,
           "integration": "RK4 with fixed dt=0.005s, exponential density rho=rho0*scale*exp(-h/8500)",
           "cases": cases}
    path = Path(__file__).resolve().parent / "ballistic_reference_table.json"
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", path, "cases:", len(cases))
    for c in cases:
        print(c["name"], c["expected"])


if __name__ == "__main__":
    main()
