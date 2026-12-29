"""Generate deterministic input materials for #12453 music visualizer brief.
Creates a 24-second stereo synthwave WAV track, precomputed FFT-like spectral
feature JSON (96 bands x 1440 frames @60fps metadata), and reference art SVG.
All audio is synthesized mathematically from scratch (original, MIT, CC0-equivalent).
"""
import json, math, wave, struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "assets"
ROOT.mkdir(parents=True, exist_ok=True)
SR = 44100
DUR = 24.0
N = int(SR * DUR)
BPM = 120.0
BEAT = 60.0 / BPM  # 0.5s -> 48 beats

# Synthesize a structured 4-section electronic track
samples = []
for i in range(0, N, 2):  # compute at 22050 and duplicate-ish via simple interpolation later (keep stereo 22050 to save space)
    pass
SR = 22050
N = int(SR * DUR)
left = [0.0] * N
right = [0.0] * N
notes = [110.0, 130.81, 164.81, 196.0, 146.83, 174.61, 220.0, 246.94]
for i in range(N):
    t = i / SR
    sec = int(t // 6)
    local = t - sec * 6
    beat_pos = (t % BEAT) / BEAT
    kick = math.exp(-beat_pos * 14) * math.sin(2 * math.pi * (55 + 40 * math.exp(-beat_pos * 40)) * (t % BEAT))
    eighth = (t % (BEAT / 2)) / (BEAT / 2)
    hat = math.exp(-eighth * 30) * math.sin(2 * math.pi * 6200 * t) * 0.12
    ni = int(t / (BEAT / 2)) % len(notes)
    freq = notes[(ni + sec * 2) % len(notes)]
    env = min(1.0, ((t % (BEAT / 2)) * 25)) * math.exp(-((t % (BEAT / 2)) * 3))
    bass = math.sin(2 * math.pi * freq * 0.5 * t) * 0.28
    arp = (math.sin(2 * math.pi * freq * 2 * t) + 0.4 * math.sin(2 * math.pi * freq * 4 * t)) * env * 0.16
    lead_env = 0.6 + 0.4 * math.sin(2 * math.pi * 0.25 * t)
    lead = math.sin(2 * math.pi * freq * 3 * t + 0.8 * math.sin(2 * math.pi * 5 * t)) * 0.1 * lead_env if local > 1.0 else 0.0
    pad = math.sin(2 * math.pi * freq * t) * 0.08 + math.sin(2 * math.pi * freq * 1.5 * t) * 0.06
    fade = min(1.0, t / 1.2, (DUR - t) / 1.5)
    l = (kick * 0.45 + hat + bass + arp * (1.0 + 0.25 * math.sin(t)) + lead + pad) * fade
    r = (kick * 0.45 + hat + bass + arp * (1.0 - 0.25 * math.sin(t)) + lead * 0.85 + pad * 1.1) * fade
    left[i] = max(-1, min(1, l * 0.8))
    right[i] = max(-1, min(1, r * 0.8))

with wave.open(str(ROOT / "neon_horizon_track.wav"), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    frames = bytearray()
    for l, r in zip(left, right):
        frames += struct.pack("<hh", int(l * 32767), int(r * 32767))
    w.writeframes(bytes(frames))

# Precompute 96 log-spaced spectral bands at 60fps directly from analytic STFT-like model
FPS = 60
FRAMES = int(DUR * FPS)
BANDS = 96
matrix = []
peaks = []
for f in range(FRAMES):
    t = f / FPS
    beat_pos = (t % BEAT) / BEAT
    sec = int(t // 6)
    energy_scale = [0.65, 0.9, 1.0, 0.78][sec]
    row = []
    for b in range(BANDS):
        u = b / (BANDS - 1)
        # bass envelope + mid arp modulation + high sparkle
        bass_b = math.exp(-u * 9) * (0.55 + 0.45 * math.exp(-beat_pos * 9))
        mid_b = math.exp(-((u - 0.35) ** 2) / 0.018) * (0.5 + 0.5 * math.sin(2 * math.pi * 4 * t + b * 0.35) ** 2)
        high_b = math.exp(-((u - 0.78) ** 2) / 0.04) * (0.35 + 0.65 * math.exp(-((t % (BEAT / 2)) / (BEAT / 2)) * 8) * (0.5 + 0.5 * math.sin(b * 1.7 + t * 20)))
        ripple = 0.08 * math.sin(b * 0.45 - t * 12) + 0.06 * math.cos(b * 0.21 + t * 7)
        val = (bass_b * 0.9 + mid_b * 0.7 + high_b * 0.65 + ripple) * energy_scale
        fade = min(1.0, t / 1.2, (DUR - t) / 1.5)
        row.append(round(max(0.0, min(1.0, val * fade)), 4))
    matrix.append(row)
    peaks.append(round(max(row), 4))

beats = [round(k * BEAT, 4) for k in range(int(DUR / BEAT))]
features = {
    "track_title": "Neon Horizon — Synthetic Pulse",
    "artist_credit": "Original Procedural Score (MIT / CC0, synthesized for ClawHunt #12453)",
    "duration_seconds": DUR,
    "bpm": BPM,
    "fps": FPS,
    "bands": BANDS,
    "sample_rate": SR,
    "audio_file": "assets/neon_horizon_track.wav",
    "chapters": [
        {"id": "nebula", "start_ms": 0, "end_ms": 6000, "label": "I · Nebula Awakening"},
        {"id": "core", "start_ms": 6000, "end_ms": 12000, "label": "II · Pulse Core"},
        {"id": "velocity", "start_ms": 12000, "end_ms": 18000, "label": "III · Velocity Grid"},
        {"id": "finale", "start_ms": 18000, "end_ms": 24000, "label": "IV · Horizon Finale"}
    ],
    "beats": beats,
    "peaks": peaks,
    "spectrum": matrix
}
json.dump(features, open(ROOT / "track_features.json", "w", encoding="utf-8"), separators=(",", ":"))

(ROOT / "reference_concept.svg").write_text('''<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<defs><radialGradient id="bg" cx="50%" cy="45%" r="70%"><stop offset="0%" stop-color="#24134f"/><stop offset="100%" stop-color="#05030f"/></radialGradient>
<linearGradient id="bar" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#00f0ff"/><stop offset="100%" stop-color="#ff2bd6"/></linearGradient></defs>
<rect width="1280" height="720" fill="url(#bg)"/>
<circle cx="640" cy="340" r="210" fill="none" stroke="#00f0ff" stroke-opacity="0.35" stroke-width="2"/>
<circle cx="640" cy="340" r="145" fill="#12082b" stroke="#ff2bd6" stroke-width="3"/>
<g fill="url(#bar)">''' + "".join(
    f'<rect x="{180+i*14}" y="{340-(40+120*abs(math.sin(i*0.23))):.1f}" width="8" height="{80+240*abs(math.sin(i*0.23)):.1f}" rx="4"/>'
    for i in range(66)) + '''</g>
<text x="640" y="346" text-anchor="middle" font-family="sans-serif" font-size="38" fill="#ffffff" letter-spacing="6">NEON HORIZON</text>
<text x="640" y="385" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#8ef6ff" letter-spacing="4">SYNTHETIC PULSE · 120 BPM</text>
</svg>''', encoding="utf-8")
print("Generated WAV, features JSON and reference SVG in", ROOT)
