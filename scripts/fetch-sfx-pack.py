#!/usr/bin/env python3
"""
Download, trim, resample, normalize, and validate 20 verified CC0 1.0 WAV SFX clips
from Mcamento8/open-game-sfx-index into public/audio/ as mono 16-bit PCM 22050 Hz WAV.

Uses Python 3 stdlib only (no ffmpeg, no deprecated audioop).
"""

import io
import math
import os
import struct
import sys
import urllib.parse
import urllib.request
import wave

BASE_URL = "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "audio")
TARGET_SR = 22050
SILENCE_THRESH = 0.008
TRIM_PAD_MS = 4.0
FADE_IN_MS = 4.0
FADE_OUT_MS = 18.0
PEAK_TARGET = 0.84  # ~ -1.5 dBFS

# (output_key, max_duration_sec, source_path_in_repo)
CLIPS = [
    ("attack_heavy_slash", 0.55, "audio/oga-battle/battle_sound_effects/swish_4.wav"),
    ("attack_spear", 0.55, "audio/oga-rpg-pack/RPG Sound Pack/battle/swing2.wav"),
    ("attack_crossbow", 0.55, "audio/oga-rpg-pack/RPG Sound Pack/battle/swing3.wav"),
    ("attack_fire", 0.55, "audio/oga-rpg-pack/RPG Sound Pack/battle/spell.wav"),
    ("attack_blunt", 0.55, "audio/oga-512-retro/The Essential Retro Video Game Sound Effects Collection [512 sounds] By Juhani Junkala/Weapons/Melee/sfx_wpn_punch2.wav"),
    ("hit_slash", 0.55, "audio/oga-512-retro/The Essential Retro Video Game Sound Effects Collection [512 sounds] By Juhani Junkala/General Sounds/Simple Damage Sounds/sfx_damage_hit4.wav"),
    ("hit_pierce", 0.55, "audio/oga-512-retro/The Essential Retro Video Game Sound Effects Collection [512 sounds] By Juhani Junkala/General Sounds/Simple Damage Sounds/sfx_damage_hit7.wav"),
    ("hit_blunt", 0.55, "audio/oga-512-retro/The Essential Retro Video Game Sound Effects Collection [512 sounds] By Juhani Junkala/General Sounds/Impacts/sfx_sounds_impact7.wav"),
    ("hit_fire", 0.55, "audio/oga-512-retro/The Essential Retro Video Game Sound Effects Collection [512 sounds] By Juhani Junkala/Explosions/Shortest/sfx_exp_shortest_soft3.wav"),
    ("hit_arcane", 0.55, "audio/oga-levelup-powerup/FX02.wav"),
    ("hit_armor", 0.55, "audio/oga-rpg-pack/RPG Sound Pack/inventory/metal-small2.wav"),
    ("hit_stone", 0.55, "audio/oga-512-retro/The Essential Retro Video Game Sound Effects Collection [512 sounds] By Juhani Junkala/General Sounds/Impacts/sfx_sounds_impact3.wav"),
    ("hit_wood", 0.55, "audio/oga-512-retro/The Essential Retro Video Game Sound Effects Collection [512 sounds] By Juhani Junkala/General Sounds/Impacts/sfx_sounds_impact1.wav"),
    ("summon_armor", 0.55, "audio/oga-rpg-pack/RPG Sound Pack/inventory/chainmail1.wav"),
    ("summon_cloth", 0.55, "audio/oga-rpg-pack/RPG Sound Pack/inventory/cloth.wav"),
    ("ui_click", 0.35, "audio/oga-gui-lokif/GUI_Sound_Effects_by_Lokif/click.wav"),
    ("ui_deny", 0.55, "audio/oga-gui-lokif/GUI_Sound_Effects_by_Lokif/negative.wav"),
    ("jingle_boon", 1.15, "audio/oga-levelup-powerup/Upper01.wav"),
    ("jingle_upgrade", 1.15, "audio/oga-512-retro/The Essential Retro Video Game Sound Effects Collection [512 sounds] By Juhani Junkala/General Sounds/Fanfares/sfx_sounds_fanfare2.wav"),
    ("coin_plunder", 0.70, "audio/oga-levelup-powerup/Coin01.wav"),
]


def decode_wav_to_mono_float(raw: bytes) -> tuple[list[float], int]:
    """Parse RIFF WAV supporting PCM 8/16/24/32-bit and IEEE float 32-bit."""
    if len(raw) < 44 or raw[:4] != b"RIFF" or raw[8:12] != b"WAVE":
        raise ValueError("Not a valid RIFF/WAVE file")

    pos = 12
    audio_format = None
    channels = None
    sample_rate = None
    bits_per_sample = None
    data_bytes = None

    while pos + 8 <= len(raw):
        chunk_id = raw[pos : pos + 4]
        chunk_size = struct.unpack_from("<I", raw, pos + 4)[0]
        payload_start = pos + 8
        payload_end = payload_start + chunk_size
        if payload_end > len(raw):
            payload_end = len(raw)
        if chunk_id == b"fmt " and chunk_size >= 16:
            audio_format, channels, sample_rate, _byte_rate, _block_align, bits_per_sample = (
                struct.unpack_from("<HHIIHH", raw, payload_start)
            )
            if audio_format == 0xFFFE and chunk_size >= 40:
                # WAVE_FORMAT_EXTENSIBLE: check SubFormat GUID first 2 bytes
                sub_fmt = struct.unpack_from("<H", raw, payload_start + 24)[0]
                audio_format = sub_fmt
        elif chunk_id == b"data":
            data_bytes = raw[payload_start:payload_end]
        pos = payload_start + chunk_size + (chunk_size % 2)

    if data_bytes is None or channels is None or sample_rate is None or bits_per_sample is None:
        raise ValueError("Missing fmt/data chunk in WAV")
    if audio_format not in (1, 3):
        raise ValueError(f"Unsupported WAV format tag: {audio_format} (expected PCM=1 or float=3)")

    bytes_per_sample = bits_per_sample // 8
    frame_size = bytes_per_sample * channels
    n_frames = len(data_bytes) // frame_size
    if n_frames == 0:
        raise ValueError("Empty WAV data chunk")

    mono: list[float] = [0.0] * n_frames
    if audio_format == 1:
        if bits_per_sample == 8:
            for i in range(n_frames):
                base = i * frame_size
                acc = 0.0
                for c in range(channels):
                    acc += (data_bytes[base + c] - 128) / 128.0
                mono[i] = acc / channels
        elif bits_per_sample == 16:
            vals = struct.unpack_from(f"<{n_frames * channels}h", data_bytes, 0)
            inv = 1.0 / 32768.0
            if channels == 1:
                mono = [v * inv for v in vals]
            else:
                for i in range(n_frames):
                    off = i * channels
                    mono[i] = sum(vals[off : off + channels]) * inv / channels
        elif bits_per_sample == 24:
            inv = 1.0 / 8388608.0
            for i in range(n_frames):
                base = i * frame_size
                acc = 0.0
                for c in range(channels):
                    o = base + c * 3
                    b0, b1, b2 = data_bytes[o], data_bytes[o + 1], data_bytes[o + 2]
                    v = b0 | (b1 << 8) | (b2 << 16)
                    if v & 0x800000:
                        v -= 0x1000000
                    acc += v * inv
                mono[i] = acc / channels
        elif bits_per_sample == 32:
            vals = struct.unpack_from(f"<{n_frames * channels}i", data_bytes, 0)
            inv = 1.0 / 2147483648.0
            if channels == 1:
                mono = [v * inv for v in vals]
            else:
                for i in range(n_frames):
                    off = i * channels
                    mono[i] = sum(vals[off : off + channels]) * inv / channels
        else:
            raise ValueError(f"Unsupported PCM bit depth: {bits_per_sample}")
    else:
        if bits_per_sample != 32:
            raise ValueError(f"Unsupported float bit depth: {bits_per_sample}")
        vals = struct.unpack_from(f"<{n_frames * channels}f", data_bytes, 0)
        if channels == 1:
            mono = [max(-1.0, min(1.0, v)) for v in vals]
        else:
            for i in range(n_frames):
                off = i * channels
                avg = sum(vals[off : off + channels]) / channels
                mono[i] = max(-1.0, min(1.0, avg))

    return mono, sample_rate


def resample_linear(samples: list[float], src_sr: int, dst_sr: int) -> list[float]:
    if src_sr == dst_sr:
        return samples
    n_in = len(samples)
    n_out = max(1, int(round(n_in * dst_sr / src_sr)))
    ratio = (n_in - 1) / max(1, n_out - 1)
    out = [0.0] * n_out
    for i in range(n_out):
        pos = i * ratio
        idx = int(pos)
        frac = pos - idx
        s0 = samples[idx]
        s1 = samples[idx + 1] if idx + 1 < n_in else s0
        out[i] = s0 + (s1 - s0) * frac
    return out


def process_samples(samples: list[float], sr: int, max_dur_sec: float) -> list[float]:
    # Trim leading/trailing silence
    first = 0
    last = len(samples) - 1
    while first < len(samples) and abs(samples[first]) < SILENCE_THRESH:
        first += 1
    while last > first and abs(samples[last]) < SILENCE_THRESH:
        last -= 1
    if first >= last:
        raise ValueError("Sample is entirely silent")

    pad = int(sr * TRIM_PAD_MS / 1000.0)
    first = max(0, first - pad)
    last = min(len(samples) - 1, last + pad)
    trimmed = samples[first : last + 1]

    # Resample
    resampled = resample_linear(trimmed, sr, TARGET_SR)

    # Cap max duration
    max_len = int(TARGET_SR * max_dur_sec)
    if len(resampled) > max_len:
        resampled = resampled[:max_len]

    # Remove tiny DC offset
    mean = sum(resampled) / len(resampled)
    resampled = [s - mean for s in resampled]

    # Peak normalize
    peak = max(abs(s) for s in resampled)
    if peak < 1e-4:
        raise ValueError("Sample peak is near zero after trim")
    gain = PEAK_TARGET / peak
    out = [max(-1.0, min(1.0, s * gain)) for s in resampled]

    # Fade in & fade out to avoid clicks
    fade_in = min(len(out) // 3, int(TARGET_SR * FADE_IN_MS / 1000.0))
    fade_out = min(len(out) // 2, int(TARGET_SR * FADE_OUT_MS / 1000.0))
    for i in range(fade_in):
        out[i] *= i / max(1, fade_in)
    for i in range(fade_out):
        idx = len(out) - 1 - i
        out[idx] *= i / max(1, fade_out)

    return out


def write_pcm16_wav(path: str, samples: list[float], sr: int) -> tuple[float, float, float]:
    ints = [max(-32768, min(32767, int(round(s * 32767.0)))) for s in samples]
    pcm = struct.pack(f"<{len(ints)}h", *ints)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm)

    peak = max(abs(v) for v in ints) / 32768.0
    rms = math.sqrt(sum((v / 32768.0) ** 2 for v in ints) / max(1, len(ints)))
    dur = len(ints) / sr
    return dur, peak, rms


def main() -> int:
    os.makedirs(OUT_DIR, exist_ok=True)
    failures = []
    total_bytes = 0

    for key, max_dur, rel_path in CLIPS:
        url = BASE_URL + urllib.parse.quote(rel_path, safe="/")
        out_path = os.path.join(OUT_DIR, f"sfx_{key}.wav")
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "crownward-sfx-fetcher/1.0"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read()
            mono, src_sr = decode_wav_to_mono_float(raw)
            processed = process_samples(mono, src_sr, max_dur)
            dur, peak, rms = write_pcm16_wav(out_path, processed, TARGET_SR)
            size = os.path.getsize(out_path)
            total_bytes += size
            print(
                f"[OK] sfx_{key}.wav  src={src_sr}Hz  dur={dur:.3f}s  "
                f"peak={peak:.3f}  rms={rms:.4f}  size={size}B"
            )
            if peak <= 0.05 or rms <= 0.005:
                failures.append((key, f"Low energy: peak={peak:.3f}, rms={rms:.4f}"))
        except Exception as exc:
            print(f"[FAIL] {key} ({url}): {exc}", file=sys.stderr)
            failures.append((key, str(exc)))

    print(f"\nGenerated {len(CLIPS) - len(failures)}/{len(CLIPS)} clips ({total_bytes / 1024:.1f} KiB new)")
    if failures:
        for key, err in failures:
            print(f"  ERROR {key}: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
