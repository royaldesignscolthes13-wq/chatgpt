import test from "node:test";
import assert from "node:assert/strict";
import { sceneSubtitles } from "./studio-captions.mjs";

test("subtitles preserve scene timing including silent scenes", () => {
  const text = sceneSubtitles([{ duration_seconds: 1.5, onscreen_text: "First" },
    { duration_seconds: 2 }, { duration_seconds: 1, onscreen_text: "Last" }]);
  assert.match(text, /00:00:00,000 --> 00:00:01,500/);
  assert.match(text, /00:00:03,500 --> 00:00:04,500/);
  assert.equal(text.split("\n\n").length, 2);
});
test("invalid durations are rejected", () => {
  assert.throws(() => sceneSubtitles([{ duration_seconds: -1 }]), /duration/);
});
