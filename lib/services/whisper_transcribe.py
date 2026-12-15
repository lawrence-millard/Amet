"""Transcribe an audio file using faster-whisper and output JSON."""
import json
import sys
from faster_whisper import WhisperModel


def main():
    if len(sys.argv) < 2:
        print("Usage: whisper_transcribe.py <audio_path> [model]", file=sys.stderr)
        sys.exit(1)

    audio_path = sys.argv[1]
    model_size = sys.argv[2] if len(sys.argv) > 2 else "tiny"

    # Use int8 quantization for speed on CPU
    model = WhisperModel(model_size, device="cpu", compute_type="int8")

    segments_raw, info = model.transcribe(
        audio_path,
        beam_size=5,
        vad_filter=True,
        language=None,  # auto-detect
    )

    segments = []
    for seg in segments_raw:
        segments.append({
            "start": round(seg.start, 2),
            "end": round(seg.end, 2),
            "text": seg.text.strip(),
        })

    output = {
        "segments": segments,
        "language": info.language,
        "duration": round(info.duration, 2),
    }

    print(json.dumps(output))


if __name__ == "__main__":
    main()
