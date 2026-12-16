import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readSource = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("each password recovery view focuses its first field after transition", () => {
  const source = readSource("components/auth/SignInForm.tsx");
  assert.match(source, /const resetView = useRef<HTMLDivElement>\(null\)/);
  assert.match(source, /resetView\.current\?\.querySelector\("input"\)\?\.focus\(\)/);
  assert.match(source, /\}, \[pending, view\]\);/);

  for (const view of ["reset-email", "reset-code", "reset-password"]) {
    const start = `if (view === "${view}")`;
    const block = source.slice(source.indexOf(start), source.indexOf("<AuthHeading", source.indexOf(start)));
    assert.match(block, /<div ref=\{resetView\}>/, `${view} scopes focus to its first field`);
  }
});

test("waitlist success moves focus to its programmatically focusable status", () => {
  const source = readSource("components/WaitlistForm.tsx");
  assert.match(source, /const successMessage = useRef<HTMLDivElement>\(null\)/);
  assert.match(source, /if \(status\.state === "success"\) successMessage\.current\?\.focus\(\)/);
  assert.match(source, /<Alert ref=\{successMessage\} variant="success" role="status" tabIndex=\{-1\}/);
});

test("waitlist CTA disables smooth scrolling only for reduced motion", () => {
  const source = readSource("components/WaitlistCtaLink.tsx");
  assert.match(source, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches \? "auto" : "smooth"/);
  assert.match(source, /input\.scrollIntoView\(\{ behavior, block: "center" \}\)/);
  assert.match(source, /input\.focus\(\{ preventScroll: true \}\)/);
});

test("receipt uses pressed semantics without changing reduced-motion highlighting", () => {
  const source = readSource("components/LandingExample.tsx");
  assert.doesNotMatch(source, /aria-expanded/);
  assert.match(source, /aria-pressed=\{visiblePhase === 2\}/);
  assert.match(source, /const visiblePhase = reducedMotion \? 2 : phase/);
  assert.match(source, /if \(!playing \|\| reducedMotion\) return/);
});
