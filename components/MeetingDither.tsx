"use client";

import { DitherShader, fillStyle } from "@/lib/dither";
import type { DitherShaderProps } from "@/lib/dither";

const FIELD = `
float meetingSquare(float value) {
  return value * value;
}

float meetingEnvelope(float x) {
  return 0.2 + 0.8 * exp(-meetingSquare((x - 0.58) * 2.4));
}

float meetingSignal(float x, float t) {
  float envelope = meetingEnvelope(x);
  return envelope * (
    0.032 * sin(x * 46.0 + t * 0.45) +
    0.018 * sin(x * 103.0 - t * 0.31) +
    0.009 * sin(x * 191.0 + t * 0.2)
  );
}

float field(vec2 uv, vec2 res, float t) {
  float narrow = 1.0 - smoothstep(0.55, 1.2, res.x / res.y);
  float baseHorizon = mix(0.4, 0.56, narrow);
  float horizon = baseHorizon + meetingSignal(uv.x, t);
  float distanceToSignal = (horizon - uv.y) * res.y;
  float body = smoothstep(-8.0, 42.0, distanceToSignal);
  float crest = exp(-meetingSquare((uv.y - horizon) * res.y / 2.2));

  float echoY = baseHorizon - 0.15 + 0.6 * meetingSignal(uv.x + 0.07, t - 1.3);
  float echo = 0.25 * exp(-meetingSquare((uv.y - echoY) * res.y / 5.0));
  float sparseCells = smoothstep(0.975, 1.0, hash21(floor(uv * res)))
    * smoothstep(0.48, 0.85, uv.y) * 0.55;
  float upperFade = 1.0 - smoothstep(baseHorizon + 0.04, baseHorizon + 0.35, uv.y);

  return meetingIntensity * clamp(
    body * upperFade * 0.64 + crest * 0.28 + echo + sparseCells,
    0.0,
    0.9
  );
}
`;

export type MeetingDitherProps = Omit<
  DitherShaderProps,
  "field" | "uniforms" | "fallback" | "palette"
> & {
  intensity?: number;
};

export function MeetingDither({
  intensity = 0.9,
  cell = 4,
  fps = 24,
  speed = 0.7,
  ...props
}: MeetingDitherProps) {
  return (
    <DitherShader
      {...props}
      field={FIELD}
      palette={["--dither-paper", "--success-foreground"]}
      matrix="bayer8"
      levels={17}
      cell={cell}
      fps={fps}
      speed={speed}
      stillTime={5}
      uniforms={{ meetingIntensity: intensity }}
      fallback={
        <div
          className="absolute inset-0"
          style={fillStyle("gradient", {
            color: "--success-foreground",
            edge: "bottom",
            length: 90,
            from: 0.65,
            to: 0,
          })}
        />
      }
    />
  );
}
