"""Prepare optional local model caches. Run only on a computer that needs them."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

from core.local_ai import NLI_DIR, WHISPER_DIR

BASE = ("https://huggingface.co/Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7/"
        "resolve/0864ced79bf1ef851bfaf9dd9de0aa54d735d9d0/")
FILES = {
    "tokenizer.json": "e23095eb61ba944c7be3a5d3e8ec19e37ce7ced0daa03550bde03e83c21b3f8a",
    "onnx/model_quantized.onnx": "ccb655bf617edf1d3b0ccdc5b4576a4322e28cee5ce9ab8cd21af4b1f13e6836",
}


def digest(path):
    h = sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    import whisper
    import onnxruntime
    import tokenizers

    NLI_DIR.mkdir(parents=True, exist_ok=True)
    for name, expected in FILES.items():
        target = NLI_DIR / Path(name).name
        if not target.exists() or digest(target) != expected:
            print("Downloading", name, flush=True)
            temp = target.with_suffix(".part")
            with urlopen(BASE + name, timeout=90) as response, temp.open("wb") as out:
                for chunk in iter(lambda: response.read(1024 * 1024), b""):
                    out.write(chunk)
            if digest(temp) != expected:
                raise ValueError("Model checksum failed. Please try again.")
            temp.replace(target)
        print("Verified", target.name)
    # Whisper's model loader checks the official hash in the download URL.
    whisper.load_model("small", device="cpu", download_root=str(WHISPER_DIR))
    print("Local AI ready.")


if __name__ == "__main__":
    main()
