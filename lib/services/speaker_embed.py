"""Compute one speaker embedding per transcript segment.

Uses speechbrain's ECAPA-TDNN model (speechbrain/spkrec-ecapa-voxceleb), which
is downloaded once from Hugging Face and then runs offline on CPU. No account
or API key is needed.

Usage:
    speaker_embed.py <audio_path> <segments_json>

`segments_json` is a file holding [[start_seconds, end_seconds], ...].
Prints a JSON array of embeddings (one per segment, in order) to stdout.
"""

import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf
import torch
from speechbrain.inference.speaker import EncoderClassifier

SAMPLE_RATE = 16_000
# Segments shorter than this are extended so the model has enough signal.
MIN_SECONDS = 0.3
# Segments longer than this are embedded from their first seconds only.
MAX_SECONDS = 12.0
MODEL_SOURCE = "speechbrain/spkrec-ecapa-voxceleb"
MODEL_DIR = os.environ.get(
    "SPEAKER_MODEL_DIR",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".venv", "models", "ecapa"),
)


def load_audio(audio_path: str) -> np.ndarray:
    """Decode to 16 kHz mono float32, whatever the container."""
    with tempfile.TemporaryDirectory() as tmpdir:
        wav_path = os.path.join(tmpdir, "audio.wav")
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", audio_path,
             "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "wav", wav_path],
            check=True,
        )
        data, sample_rate = sf.read(wav_path, dtype="float32")
    if sample_rate != SAMPLE_RATE:
        raise RuntimeError(f"unexpected sample rate {sample_rate}")
    if data.ndim > 1:
        data = data.mean(axis=1)
    return data.astype("float32")


def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: speaker_embed.py <audio_path> <segments_json>", file=sys.stderr)
        sys.exit(1)

    audio_path = sys.argv[1]
    with open(sys.argv[2], "r", encoding="utf-8") as handle:
        segments = json.load(handle)

    if not segments:
        print(json.dumps([]))
        return

    audio = load_audio(audio_path)
    total = len(audio) / SAMPLE_RATE

    crops = []
    for start, end in segments:
        start = max(0.0, float(start))
        end = min(total, max(float(end), start + MIN_SECONDS))
        end = min(end, start + MAX_SECONDS)
        begin = int(round(start * SAMPLE_RATE))
        finish = int(round(end * SAMPLE_RATE))
        crop = audio[begin:finish]
        if crop.size == 0:
            # Segment outside the audio: embed a tiny slice of silence.
            crop = np.zeros(int(MIN_SECONDS * SAMPLE_RATE), dtype="float32")
        crops.append(torch.from_numpy(crop.copy()))

    classifier = EncoderClassifier.from_hparams(
        source=MODEL_SOURCE,
        savedir=os.path.normpath(MODEL_DIR),
        run_opts={"device": "cpu"},
    )

    embeddings = []
    batch_size = 16
    with torch.no_grad():
        for offset in range(0, len(crops), batch_size):
            batch = crops[offset:offset + batch_size]
            encoded = torch.nn.utils.rnn.pad_sequence(batch, batch_first=True)
            # speechbrain treats a missing wav_lens as "every frame is real",
            # which would pool the zero padding into the embedding. Pass the
            # true crop lengths relative to the longest crop in the batch.
            lengths = torch.tensor([crop.shape[0] for crop in batch])
            wav_lens = lengths / lengths.max()
            vectors = classifier.encode_batch(encoded, wav_lens=wav_lens)
            for vector in vectors.squeeze(1):
                embeddings.append([round(float(v), 6) for v in vector.tolist()])

    print(json.dumps(embeddings))


if __name__ == "__main__":
    main()
