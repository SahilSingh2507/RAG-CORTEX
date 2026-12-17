"""
Generate an original 2.8-second stereo WAV startup sound for CORTEX.
Produces a restrained, futuristic scientific startup tone (warm sub-bass
swell + crystalline fifth chord + subtle telemetry harmonic decay) using
only Python standard library modules.
"""

import math
import struct
import wave
from pathlib import Path

SAMPLE_RATE = 44100
DURATION_SEC = 2.85
NUM_SAMPLES = int(SAMPLE_RATE * DURATION_SEC)


def _envelope(t: float, attack: float, decay_start: float, total: float) -> float:
    if t < 0.0 or t > total:
        return 0.0
    if t < attack:
        return t / max(attack, 1e-6)
    if t > decay_start:
        ratio = (t - decay_start) / max(total - decay_start, 1e-6)
        return math.exp(-4.2 * ratio) * (1.0 - ratio * 0.12)
    return 1.0


def synthesize_cortex_startup(output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    left_samples: list[float] = []
    right_samples: list[float] = []

    # Frequencies in A-minor / suspended scientific register (A2, E3, A3, E4, B4, E5)
    for i in range(NUM_SAMPLES):
        t = i / SAMPLE_RATE

        # 1. Warm sub-bass resonance (110 Hz rising gently to 164.81 Hz)
        sub_freq = 110.0 + 54.81 * min(1.0, t / 0.75) ** 1.4
        sub = 0.32 * math.sin(2.0 * math.pi * sub_freq * t) * _envelope(t, 0.14, 0.7, 2.3)

        # 2. Suspended crystalline chord (A3=220, E4=329.63, B4=493.88) with stereo spread
        c1 = 0.18 * math.sin(2.0 * math.pi * 220.0 * t) * _envelope(t - 0.05, 0.18, 0.9, 2.7)
        c2 = 0.13 * math.sin(2.0 * math.pi * 329.63 * t + 0.15) * _envelope(t - 0.12, 0.2, 0.95, 2.75)
        c3 = 0.09 * math.sin(2.0 * math.pi * 493.88 * t + 0.35) * _envelope(t - 0.2, 0.22, 1.0, 2.8)

        # 3. Clean high-precision telemetry bell (E5=659.25 -> A5=880.0)
        p1 = 0.075 * math.sin(2.0 * math.pi * 659.25 * t) * _envelope(t - 0.28, 0.015, 0.35, 1.45)
        p2 = 0.065 * math.sin(2.0 * math.pi * 880.0 * t) * _envelope(t - 0.44, 0.015, 0.52, 1.9)

        left = sub + c1 + c2 * 0.92 + c3 * 1.08 + p1 * 1.05 + p2 * 0.85
        right = sub + c1 + c2 * 1.08 + c3 * 0.92 + p1 * 0.85 + p2 * 1.05

        left_samples.append(left)
        right_samples.append(right)

    peak = max(max(abs(s) for s in left_samples), max(abs(s) for s in right_samples), 1e-6)
    scale = 0.78 / peak  # Clean headroom (-2.1 dBFS)

    with wave.open(str(output_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for l_val, r_val in zip(left_samples, right_samples):
            l_int = max(-32767, min(32767, int(l_val * scale * 32767)))
            r_int = max(-32767, min(32767, int(r_val * scale * 32767)))
            frames.extend(struct.pack("<hh", l_int, r_int))
        wf.writeframes(bytes(frames))


if __name__ == "__main__":
    target = Path(__file__).resolve().parents[2] / "frontend" / "public" / "audio" / "cortex-startup.wav"
    synthesize_cortex_startup(target)
    print(f"Generated original startup audio: {target} ({target.stat().st_size} bytes)")
