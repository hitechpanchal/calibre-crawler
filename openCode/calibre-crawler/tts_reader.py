"""Text-to-speech engines for the reader: Edge, Kokoro (local) and Azure."""
from __future__ import annotations

import asyncio
import io
import json
import os
import re
import threading
import urllib.error
import urllib.request
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
KOKORO_DIR = HERE / "user" / "kokoro"
KOKORO_MODEL = KOKORO_DIR / "kokoro-v1.0.onnx"
KOKORO_VOICES = KOKORO_DIR / "voices-v1.0.bin"

ENGINES = ("edge", "kokoro", "azure", "piper", "browser")
DEFAULT_VOICES = {
    "edge": "en-US-AriaNeural",
    "kokoro": "af_heart",
    "azure": "en-US-AriaNeural",
    "piper": "en_US-lessac-medium",
}
PIPER_DIR = HERE / "user" / "piper"


class TTSError(Exception):
    pass


def _clean_text(text: str) -> str:
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    if not text:
        raise TTSError("There is no text to read.")
    if len(text) > 4000:
        raise TTSError("That text is too long for one speech request.")
    return text


def _voice(engine: str, voice: str) -> str:
    v = str(voice or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{2,48}", v or ""):
        v = DEFAULT_VOICES[engine]
    return v


def _config() -> dict:
    try:
        return json.loads((HERE / "config.json").read_text(encoding="utf-8"))
    except Exception:
        return {}


def _azure_creds() -> tuple[str, str]:
    cfg = _config()
    key = (os.environ.get("AZURE_SPEECH_KEY") or os.environ.get("AZURE_TTS_KEY")
           or str(cfg.get("azure_speech_key") or cfg.get("azure_key") or "")).strip()
    region = (os.environ.get("AZURE_SPEECH_REGION") or os.environ.get("AZURE_TTS_REGION")
              or str(cfg.get("azure_speech_region") or cfg.get("azure_region") or "")).strip()
    return key, region


def synthesize(engine: str, text: str, voice: str = "", speed: float = 1.0):
    """Return (audio bytes, content type, word timing or None)."""
    engine = str(engine or "edge").strip().lower()
    if engine not in ENGINES or engine == "browser":
        raise TTSError("Choose Edge, Kokoro or Azure for server speech.")
    clean = _clean_text(text)
    if engine == "edge":
        return _edge(clean, _voice("edge", voice), speed)
    if engine == "kokoro":
        return _kokoro(clean, _voice("kokoro", voice), speed)
    if engine == "piper":
        return _piper(clean, _voice("piper", voice), speed)
    return _azure(clean, _voice("azure", voice), speed)


def _edge(text: str, voice: str, speed: float) -> tuple[bytes, str, list]:
    try:
        import edge_tts
    except Exception as exc:
        raise TTSError("Edge TTS is not installed. Run: pip install edge-tts") from exc
    pct = int(round((float(speed or 1.0) - 1.0) * 100))
    rate = ("%+d%%" % max(-50, min(100, pct)))

    async def run():
        comm = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
        audio = bytearray()
        words = []
        async for chunk in comm.stream():
            kind = chunk.get("type")
            if kind == "audio":
                audio.extend(chunk.get("data") or b"")
            elif kind == "WordBoundary":
                words.append({
                    "t": round(float(chunk.get("offset") or 0) / 1e7, 3),
                    "d": round(float(chunk.get("duration") or 0) / 1e7, 3),
                    "w": str(chunk.get("text") or ""),
                })
        return bytes(audio), words

    try:
        data, words = asyncio.run(run())
    except Exception as exc:
        raise TTSError("Edge TTS failed: " + str(exc)[:160]) from exc
    if not data:
        raise TTSError("Edge TTS returned no audio.")
    return data, "audio/mpeg", words


KOKORO_GROUPS = {
    "a": "English (US)",
    "b": "English (UK)",
    "e": "Spanish",
    "f": "French",
    "h": "Hindi",
    "i": "Italian",
    "j": "Japanese",
    "p": "Portuguese (Brazil)",
    "z": "Chinese",
}
KOKORO_LANGS = {
    "a": "en-us", "b": "en-gb", "e": "es", "f": "fr-fr", "h": "hi",
    "i": "it", "j": "ja", "p": "pt-br", "z": "cmn",
}


def _kokoro_lang(voice: str) -> str:
    return KOKORO_LANGS.get(str(voice or "")[:1], "en-us")


def _kokoro_voice_list() -> list[dict]:
    try:
        import numpy as np
        names = sorted(np.load(KOKORO_VOICES).files)
    except Exception:
        names = []
    out = []
    for name in names:
        prefix = name[:1]
        gender = "Female" if name[1:2] == "f" else "Male"
        pretty = name[2:].replace("_", " ").strip().title()
        out.append({
            "v": name,
            "n": pretty + " (" + gender + ")",
            "g": KOKORO_GROUPS.get(prefix, "Other"),
        })
    return out


_voice_cache: dict[str, list[dict]] = {}

_FALLBACK_EDGE = [
    ("en-US-AriaNeural", "Aria", "Female"),
    ("en-US-GuyNeural", "Guy", "Male"),
    ("en-US-JennyNeural", "Jenny", "Female"),
    ("en-US-EmmaNeural", "Emma", "Female"),
    ("en-GB-SoniaNeural", "Sonia", "Female"),
    ("en-GB-RyanNeural", "Ryan", "Male"),
    ("en-IN-NeerjaNeural", "Neerja", "Female"),
    ("en-IN-PrabhatNeural", "Prabhat", "Male"),
    ("hi-IN-SwaraNeural", "Swara", "Female"),
    ("hi-IN-MadhurNeural", "Madhur", "Male"),
]


def _short_voice_name(short: str) -> str:
    tail = str(short or "").split("-")[-1]
    tail = re.sub(r"(Multilingual)?Neural$", "", tail)
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", tail) or tail


def _edge_voices() -> list[dict]:
    if "edge" in _voice_cache:
        return _voice_cache["edge"]
    cache_path = HERE / "user" / "tts-voices-edge.json"
    if cache_path.is_file():
        try:
            data = json.loads(cache_path.read_text(encoding="utf-8"))
            if isinstance(data, list) and data:
                _voice_cache["edge"] = data
                return data
        except Exception:
            pass
    try:
        import edge_tts
        raw = asyncio.run(edge_tts.list_voices())
        out = []
        for item in raw or []:
            short = str(item.get("ShortName") or "").strip()
            if not short:
                continue
            gender = str(item.get("Gender") or "").strip()
            out.append({
                "v": short,
                "n": _short_voice_name(short) + (" (" + gender + ")" if gender else ""),
                "g": str(item.get("Locale") or "Other"),
            })
        if out:
            out.sort(key=lambda x: (x["g"], x["v"]))
            _voice_cache["edge"] = out
            try:
                cache_path.write_text(json.dumps(out), encoding="utf-8")
            except Exception:
                pass
            return out
    except Exception:
        pass
    out = []
    for short, name, gender in _FALLBACK_EDGE:
        out.append({"v": short, "n": name + " (" + gender + ")",
                    "g": "-".join(short.split("-")[:2])})
    _voice_cache["edge"] = out
    return out


def _azure_voices() -> list[dict]:
    if "azure" in _voice_cache:
        return _voice_cache["azure"]
    key, region = _azure_creds()
    if key and region:
        cache_path = HERE / "user" / "tts-voices-azure.json"
        if cache_path.is_file():
            try:
                data = json.loads(cache_path.read_text(encoding="utf-8"))
                if isinstance(data, list) and data:
                    _voice_cache["azure"] = data
                    return data
            except Exception:
                pass
        try:
            url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/voices/list"
            req = urllib.request.Request(url, headers={
                "Ocp-Apim-Subscription-Key": key,
                "User-Agent": "calibre-crawler-reader",
            })
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = json.loads(resp.read().decode("utf-8", "ignore"))
            out = []
            for item in raw or []:
                short = str(item.get("ShortName") or "").strip()
                if not short:
                    continue
                gender = str(item.get("Gender") or "").strip()
                out.append({
                    "v": short,
                    "n": _short_voice_name(short) + (" (" + gender + ")" if gender else ""),
                    "g": str(item.get("Locale") or "Other"),
                })
            if out:
                out.sort(key=lambda x: (x["g"], x["v"]))
                _voice_cache["azure"] = out
                try:
                    cache_path.write_text(json.dumps(out), encoding="utf-8")
                except Exception:
                    pass
                return out
        except Exception:
            pass
    out = []
    for short, name, gender in _FALLBACK_EDGE:
        out.append({"v": short, "n": name + " (" + gender + ")",
                    "g": "-".join(short.split("-")[:2])})
    _voice_cache["azure"] = out
    return out


_FALLBACK_PIPER = [
    ("en_US-lessac-medium", "Lessac (Medium)", "English (United States)"),
    ("en_US-amy-medium", "Amy (Medium)", "English (United States)"),
    ("en_US-ryan-medium", "Ryan (Medium)", "English (United States)"),
    ("en_GB-alba-medium", "Alba (Medium)", "English (United Kingdom)"),
    ("hi_IN-pratham-medium", "Pratham (Medium)", "Hindi (India)"),
]


def _piper_voices() -> list[dict]:
    if "piper" in _voice_cache:
        return _voice_cache["piper"]
    cache_path = HERE / "user" / "tts-voices-piper.json"
    if cache_path.is_file():
        try:
            data = json.loads(cache_path.read_text(encoding="utf-8"))
            if isinstance(data, list) and data:
                _voice_cache["piper"] = data
                return data
        except Exception:
            pass
    try:
        from piper.download_voices import get_voices
        raw = get_voices()
        out = []
        for key, item in (raw or {}).items():
            try:
                speakers = int(item.get("num_speakers") or 1)
            except Exception:
                speakers = 1
            if speakers != 1:
                continue
            lang = item.get("language") or {}
            pretty = str(item.get("name") or key).replace("_", " ").strip().title()
            quality = str(item.get("quality") or "").strip().title()
            group = str(lang.get("name_english") or "Other").strip()
            country = str(lang.get("country_english") or "").strip()
            if country and country.lower() != group.lower():
                group += " (" + country + ")"
            out.append({
                "v": key,
                "n": pretty + (" (" + quality + ")" if quality else ""),
                "g": group,
            })
        if out:
            out.sort(key=lambda x: (x["g"], x["v"]))
            _voice_cache["piper"] = out
            try:
                cache_path.write_text(json.dumps(out), encoding="utf-8")
            except Exception:
                pass
            return out
    except Exception:
        pass
    out = [{"v": v, "n": n, "g": g} for v, n, g in _FALLBACK_PIPER]
    _voice_cache["piper"] = out
    return out


def list_voices(engine: str) -> list[dict]:
    engine = str(engine or "edge").strip().lower()
    if engine == "kokoro":
        return _kokoro_voice_list()
    if engine == "azure":
        return _azure_voices()
    if engine == "edge":
        return _edge_voices()
    if engine == "piper":
        return _piper_voices()
    return []


_piper_loaded: dict = {}
_piper_load_lock = threading.Lock()
_piper_synth_lock = threading.Lock()


def _get_piper(voice: str):
    allowed = {x["v"] for x in _piper_voices()}
    if voice not in allowed:
        raise TTSError("Choose a Piper voice from the voice list.")
    with _piper_load_lock:
        if voice in _piper_loaded:
            return _piper_loaded[voice]
        model_path = PIPER_DIR / (voice + ".onnx")
        config_path = PIPER_DIR / (voice + ".onnx.json")
        if not model_path.is_file() or not config_path.is_file():
            try:
                from piper.download_voices import download_voice
                PIPER_DIR.mkdir(parents=True, exist_ok=True)
                download_voice(voice, PIPER_DIR)
            except Exception as exc:
                raise TTSError("Piper voice download failed: " + str(exc)[:160]) from exc
        if not model_path.is_file() or not config_path.is_file():
            raise TTSError("Piper voice files are missing.")
        try:
            from piper import PiperVoice
            model = PiperVoice.load(str(model_path), config_path=str(config_path))
        except Exception as exc:
            raise TTSError("Piper failed to load: " + str(exc)[:160]) from exc
        _piper_loaded[voice] = model
        return model


def _piper(text: str, voice: str, speed: float) -> tuple[bytes, str, None]:
    model = _get_piper(voice)
    speed = max(0.5, min(2.0, float(speed or 1.0)))
    try:
        from piper import SynthesisConfig
        config = SynthesisConfig(length_scale=1.0 / speed)
        buf = io.BytesIO()
        with _piper_synth_lock:
            with wave.open(buf, "wb") as wav:
                model.synthesize_wav(text, wav, syn_config=config)
    except TTSError:
        raise
    except Exception as exc:
        raise TTSError("Piper failed: " + str(exc)[:160]) from exc
    data = buf.getvalue()
    if not data:
        raise TTSError("Piper returned no audio.")
    return data, "audio/wav", None


_kokoro_model = None
_kokoro_lock = threading.Lock()


def _get_kokoro():
    global _kokoro_model
    if _kokoro_model is not None:
        return _kokoro_model
    if not KOKORO_MODEL.is_file() or not KOKORO_VOICES.is_file():
        raise TTSError("Kokoro models are missing. Put kokoro-v1.0.onnx and "
                       "voices-v1.0.bin in user/kokoro/.")
    try:
        from kokoro_onnx import Kokoro
    except Exception as exc:
        raise TTSError("Kokoro is not installed. Run: pip install kokoro-onnx") from exc
    with _kokoro_lock:
        if _kokoro_model is None:
            _kokoro_model = Kokoro(str(KOKORO_MODEL), str(KOKORO_VOICES))
    return _kokoro_model


def _kokoro(text: str, voice: str, speed: float) -> tuple[bytes, str, None]:
    model = _get_kokoro()
    speed = max(0.5, min(2.0, float(speed or 1.0)))
    # Kokoro has a token limit per call. Keep each call short so the model
    # never cuts off the end of a sentence.
    parts = [p.strip() for p in re.split(r"(?<=[.!?])\s+", text) if p.strip()]
    chunks: list[str] = []
    cur = ""
    for p in parts or [text]:
        while len(p) > 200:
            cut = p.rfind(" ", 0, 200)
            if cut < 60:
                cut = 200
            if cur:
                chunks.append(cur)
                cur = ""
            chunks.append(p[:cut].strip())
            p = p[cut:].strip()
        if not p:
            continue
        if cur and len(cur) + 1 + len(p) > 220:
            chunks.append(cur)
            cur = p
        else:
            cur = (cur + " " + p).strip()
    if cur:
        chunks.append(cur)
    try:
        import numpy as np
    except Exception as exc:
        raise TTSError("Kokoro needs numpy.") from exc
    samples_all = []
    sample_rate = 24000
    for chunk in chunks:
        try:
            samples, sample_rate = model.create(chunk, voice=voice,
                                                speed=speed, lang=_kokoro_lang(voice))
        except Exception as exc:
            raise TTSError("Kokoro failed: " + str(exc)[:160]) from exc
        if samples is not None and len(samples):
            samples_all.append(np.asarray(samples, dtype=np.float32))
    if not samples_all:
        raise TTSError("Kokoro returned no audio.")
    samples = np.concatenate(samples_all)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(sample_rate))
        w.writeframes((np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16).tobytes())
    return buf.getvalue(), "audio/wav", None


def _azure(text: str, voice: str, speed: float = 1.0) -> tuple[bytes, str, None]:
    key, region = _azure_creds()
    if not key or not region:
        raise TTSError("Azure TTS needs AZURE_SPEECH_KEY and AZURE_SPEECH_REGION "
                       "(environment variables or config.json azure_speech_key / "
                       "azure_speech_region).")
    from xml.sax.saxutils import escape
    pct = int(round((float(speed or 1.0) - 1.0) * 100))
    rate = ("%+d%%" % max(-50, min(100, pct)))
    ssml = (
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' "
        "xml:lang='en-US'>"
        f"<voice name='{escape(voice)}'>"
        f"<prosody rate='{rate}'>{escape(text)}</prosody>"
        "</voice></speak>"
    ).encode("utf-8")
    url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
    req = urllib.request.Request(url, data=ssml, method="POST", headers={
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "calibre-crawler-reader",
    })
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            data = resp.read()
    except urllib.error.HTTPError as exc:
        body = ""
        try:
            body = exc.read().decode("utf-8", "ignore")[:200]
        except Exception:
            pass
        raise TTSError(f"Azure TTS failed ({exc.code}): {body or exc.reason}") from exc
    except Exception as exc:
        raise TTSError("Azure TTS failed: " + str(exc)[:160]) from exc
    if not data:
        raise TTSError("Azure TTS returned no audio.")
    return data, "audio/mpeg", None
