"""Generate the original score and sound effects used by the fframes timeline."""

import math
import random
import struct
import wave
from pathlib import Path

RATE = 24_000
MEDIA = Path(__file__).resolve().parents[1] / "media"
TAU = math.tau


def write(name, length, sample):
    with wave.open(str(MEDIA / name), "wb") as out:
        out.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        data = bytearray()
        for index in range(round(length * RATE)):
            level = min(0.99, max(-0.99, sample(index / RATE)))
            data.extend(struct.pack("<h", round(32767 * level)))
        out.writeframes(data)


def shutter(t):
    # Short brushed-metal accent with a monotonic downward pitch sweep.
    envelope = min(1.0, t / 0.07) * math.exp(-6.1 * t)
    pitch = TAU * (420 * t - 246 * t * t)
    return envelope * (0.33 * math.sin(pitch) + 0.12 * math.sin(2.01 * pitch))


def click(t):
    envelope = min(1., t / 0.004) * math.exp(-43 * t)
    return envelope * (0.36 * math.sin(TAU * 920 * t) + 0.16 * math.sin(TAU * 1610 * t))


def impact(t):
    envelope = min(1., t / 0.022) * math.exp(-5.6 * t)
    return envelope * (0.55 * math.sin(TAU * (110 * t - 26 * t * t)) + 0.19 * math.sin(TAU * 162 * t))


def page_turn():
    rng = random.Random(32)
    smooth = 0.

    def sample(t):
        nonlocal smooth
        noise = rng.uniform(-1., 1.)
        smooth = (0.91 * smooth) + (0.09 * noise)
        envelope = math.sin(math.pi * (t / 0.60)) ** 2
        return (noise - smooth) * (0.09 + 0.18 * math.sin(TAU * 8 * t) ** 2) * envelope

    return sample


def rain(length, thunder_at=None):
    rng = random.Random(184)
    mids = 0.
    lows = 0.
    drops = 0.

    def sample(t):
        nonlocal mids, lows, drops
        noise = rng.uniform(-1., 1.)
        mids = 0.73 * mids + 0.27 * noise
        lows = 0.996 * lows + 0.004 * noise
        drop = rng.uniform(0.08, 0.36) if rng.random() < 0.008 else 0.
        drops = 0.945 * drops + drop
        rain_bed = 0.32 * mids + 0.14 * (noise - mids) + drops * (noise - lows) * 0.56
        wind = 0.79 + 0.17 * math.sin(TAU * 0.59 * t) + 0.04 * math.sin(TAU * 1.27 * t)
        crack = 0.
        if thunder_at is not None:
            elapsed = max(0., t - thunder_at)
            envelope = min(1., elapsed / 0.10) * math.exp(-2.05 * elapsed)
            crack = envelope * (0.22 * math.sin(TAU * (68 * elapsed - 2.4 * elapsed * elapsed))
                                + 1.25 * lows)
        edge = min(1., t / 0.08, (length - t) / 0.32)
        return edge * (wind * rain_bed + crack)

    return sample

def doorway_water():
    rng = random.Random(6597)
    filtered = 0.

    def sample(t):
        nonlocal filtered
        noise = rng.uniform(-1., 1.)
        filtered = 0.87 * filtered + 0.13 * noise
        rush = (0.58 * filtered + 0.31 * (noise - filtered)) * math.sin(math.pi * t / 1.38) ** 2
        elapsed = max(0., t - 0.20)
        contact = min(1., elapsed / 0.022) * math.exp(-13.0 * elapsed)
        slap = 0.19 * contact * math.sin(TAU * (120. - 25. * elapsed) * elapsed)
        return rush + slap

    return sample


def fabric():
    rng = random.Random(659)
    smooth = 0.

    def sample(t):
        nonlocal smooth
        noise = rng.uniform(-1., 1.)
        smooth = 0.74 * smooth + 0.26 * noise
        envelope = math.sin(math.pi * t / 1.02) ** 3
        zipper = 0.12 * math.sin(TAU * (360 * t + 620 * t * t))
        return envelope * (0.30 * smooth + zipper) * (0.78 + 0.22 * math.sin(TAU * 27 * t))

    return sample


def sustained(t, root, third, pulse_level):
    slow = 0.8 + 0.20 * math.sin(TAU * t / 9.25)
    chord = (0.54 * math.sin(TAU * root * t)
             + 0.22 * math.sin(TAU * 1.5 * root * t)
             + 0.15 * math.sin(TAU * third * root * t))
    pulse = t % 2.0
    muted = min(1., pulse / 0.045) * math.exp(-8.1 * pulse)
    return 0.17 * slow * chord + pulse_level * muted * math.sin(TAU * (102 - 16 * pulse) * pulse)


def score():
    # D minor for the storm, B-flat for the filings, G minor for review,
    # then an open D major voicing as the shelter gets brighter.
    cues = (
        (0., 25., 73.416, 1.189, 0.050),
        (24., 58., 58.270, 1.260, 0.044),
        (57., 112., 48.999, 1.189, 0.052),
        (111., 131., 65.406, 1.189, 0.049),
        (130., 175., 58.270, 1.260, 0.041),
        (174., 196., 73.416, 1.260, 0.016),
    )

    def sample(t):
        level = 0.
        for start, end, root, third, pulse in cues:
            if start <= t < end:
                tail = 2.9 if end == 196. else 1.
                envelope = min(1., (t - start) / 1.0, (end - t) / tail)
                level += envelope * sustained(t - start, root, third, pulse)
        return level

    return sample


if __name__ == "__main__":
    write("sfx-shutter.wav", 0.58, shutter)
    write("sfx-click.wav", 0.16, click)
    write("sfx-impact.wav", 0.7, impact)
    write("sfx-page.wav", 0.60, page_turn())
    write("sfx-storm.wav", 15.50, rain(15.50, thunder_at=3.42))
    write("sfx-water-door.wav", 1.38, doorway_water())
    write("sfx-shelter.wav", 12., rain(12.))
    write("sfx-fabric.wav", 1.02, fabric())
    write("score-pitch.wav", 196., score())
