import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderVideo, transitionFades } from "./render-video.mjs";

const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const ffprobe = process.env.FFPROBE_PATH || "ffprobe";
const available = [ffmpeg, ffprobe].every(bin => spawnSync(bin, ["-version"], { stdio: "ignore" }).status === 0);
test("fade timing preserves clip lengths and bounds short scenes", () => {
  assert.deepEqual(transitionFades([{ duration: 1, transition: "fade" }, { duration: 0.2, transition: "cut" }], 0.5),
    [{ in: 0, out: 0.1, length: 1 }, { in: 0.1, out: 0, length: 0.2 }]);
  assert.throws(() => transitionFades([{ duration: 1, transition: "unknown" }]), /Unsupported/);
});
test("render a local fixture with fade, burned captions and audio", { skip: !available && "ffmpeg and ffprobe are unavailable" }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "rd-render-test-"));
  const exec = promisify(execFile);
  try {
    const clip = join(dir, "clip.mp4"), audio = join(dir, "audio.wav");
    await exec(ffmpeg, ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=gold:s=64x96:r=10",
      "-t", "1.5", "-c:v", "libx264", "-pix_fmt", "yuv420p", clip]);
    await exec(ffmpeg, ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440",
      "-t", "3", audio]);
    await writeFile(join(dir, "captions.srt"), "1\n00:00:00,000 --> 00:00:01,000\nFixture\n");
    const manifest = join(dir, "render.json");
    await writeFile(manifest, JSON.stringify({ clips: [{ path: clip, duration: 1, transition: "fade" },
      { path: clip, duration: 1, transition: "cut" }], width: 64, height: 96, fps: 10,
      captions: "captions.srt", captionMode: "burn", voiceover: audio, output: "final.mp4" }));
    const report = await renderVideo(manifest);
    assert.equal(report.fades, 1);
    assert.equal(report.captionMode, "burn");
    assert.equal(report.audio, true);
    assert.equal(report.durationWithinTolerance, true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
