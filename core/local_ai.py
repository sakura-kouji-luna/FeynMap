"""Optional local inference. No audio files or transcripts are stored here."""
from __future__ import annotations

import base64
import os
import re
import threading
from importlib.util import find_spec
from pathlib import Path

NLI_DIR = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".cache") / "FeynMap" / "nli"
WHISPER_DIR = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "whisper"
_speech_lock = threading.Lock()
_nli_lock = threading.Lock()
_speech = None
_nli = None


def capabilities():
    return {
        "speech": (WHISPER_DIR / "small.pt").is_file()
        and all(find_spec(m) for m in ("whisper", "torch", "numpy")),
        "nli": all((NLI_DIR / f).is_file() for f in ("model_quantized.onnx", "tokenizer.json"))
        and all(find_spec(m) for m in ("onnxruntime", "tokenizers", "numpy")),
    }


def transcribe(encoded, context=''):
    """16 kHz mono signed PCM, bounded to one short utterance."""
    global _speech
    if not isinstance(encoded, str) or len(encoded) > 520000:
        raise ValueError("语音片段过长，请分句讲解")
    buf = base64.b64decode(encoded, validate=True)
    if not buf or len(buf) % 2 or len(buf) > 12 * 32000:
        raise ValueError("无效的录音片段")
    if not capabilities()["speech"]:
        raise ValueError("本机未安装中文语音模型，请改用浏览器听写")
    import numpy as np
    audio = np.frombuffer(buf, dtype="<i2").astype(np.float32) / 32768
    if len(audio) < 3200 or np.max(np.abs(audio)) < 0.008:
        return ""
    with _speech_lock:
        if _speech is None:
            import torch
            import whisper
            torch.set_num_threads(min(6, os.cpu_count() or 2))
            _speech = whisper.load_model(str(WHISPER_DIR / "small.pt"), device="cpu")
        result = _speech.transcribe(
            audio, language="zh", fp16=False, temperature=0, verbose=None,
            condition_on_previous_text=False, initial_prompt="以下是简体中文的课堂讲解。相关术语：" + str(context)[:68] + "。",
        )
    return result["text"].strip()


def _infer(pairs):
    global _nli
    import numpy as np
    with _nli_lock:
        if _nli is None:
            import onnxruntime as ort
            from tokenizers import Tokenizer
            options = ort.SessionOptions()
            options.intra_op_num_threads = min(4, os.cpu_count() or 2)
            session = ort.InferenceSession(str(NLI_DIR / "model_quantized.onnx"),
                                           options, providers=["CPUExecutionProvider"])
            tokenizer = Tokenizer.from_file(str(NLI_DIR / "tokenizer.json"))
            tokenizer.enable_truncation(max_length=320)
            _nli = session, tokenizer
        session, tokenizer = _nli
        scores = []
        for premise, claim in pairs:
            item = tokenizer.encode(premise, claim)
            logits = session.run(None, {"input_ids": np.array([item.ids], dtype=np.int64),
                                       "attention_mask": np.array([item.attention_mask], dtype=np.int64)})[0][0]
            probs = np.exp(logits - logits.max())
            scores.append(float(probs[2] / probs.sum()))
        return scores


def _grams(text):
    s = re.sub(r"\W+", "", text.lower())
    return {s[i:i+2] for i in range(len(s)-1)}


def compare(node, explanation):
    """Compare overlapping claims with their most relevant course sentence."""
    if not capabilities()["nli"]:
        raise ValueError("本机没有语义模型")
    source = str(node.get("summary") or "")[:700] + "。" + str(node.get("source_quote") or "")[:500]
    refs = list(dict.fromkeys(s.strip() for s in re.split(r"[。；！？\n]", source) if len(s.strip()) >= 6))
    pairs = []
    matched = False
    for clause in re.split(r"[。！；\n]", explanation[-1400:]):
        claim = clause.strip()[:250]
        if not refs or len(claim) < 6 or re.search(r"[？?]|是不是|对不对|打个比方|好比|就像", claim):
            continue
        grams = _grams(claim)
        overlap, ref = max((len(grams & _grams(r)), r) for r in refs)
        if overlap >= 2:
            matched = True
            if claim not in ref:
                pairs.append((ref, claim))
    pairs = pairs[-4:]
    if pairs:
        probabilities = _infer(pairs)
        i = int(max(range(len(pairs)), key=probabilities.__getitem__))
        if probabilities[i] >= .72:
            ref, claim = pairs[i]
            return {"kind": "conflict", "quote": claim, "fix": ref,
                    "reason": "这句话可能与讲义矛盾。请核对条件和结论，再用自己的话解释。"}
    return {"kind": "clear" if matched else "unknown"}
