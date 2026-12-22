import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile, access, copyFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
async function probe(path) {
  const { stdout } = await exec(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", path]);
  return JSON.parse(stdout);
}
function render(args, cwd) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.env.FFMPEG_PATH || "ffmpeg", args, { cwd, stdio: ["ignore", "ignore", "pipe"] });
    let errors = "";
    child.stderr.on("data", (chunk) => { errors = (errors + chunk).slice(-6000); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolvePromise() : reject(new Error("ffmpeg failed: " + errors)));
  });
}
function number(value, fallback, min, max) {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error("Invalid numeric render setting");
  return n;
}
// Fades run through black without changing scene timing.
export function transitionFades(clips, seconds = 0.25) {
  const fade = number(seconds, 0.25, 0.05, 2);
  const lengths = clips.map(clip => number(clip.duration, null, 0.1, 86400));
  if (lengths.some(length => length === null)) throw new Error("Each clip requires a duration");
  const outgoing = clips.map((clip, i) => {
    const transition = clip.transition || "cut";
    if (!["cut", "fade", "fade_to_black"].includes(transition)) throw new Error("Unsupported transition: " + transition);
    return i < clips.length - 1 && transition !== "cut" ? Math.min(fade, lengths[i] / 2, lengths[i + 1] / 2) : 0;
  });
  return lengths.map((length, i) => ({ in: i ? outgoing[i - 1] : 0, out: outgoing[i], length }));
}
export async function renderVideo(manifestPath) {
  const base = dirname(resolve(manifestPath));
  const spec = JSON.parse(await readFile(manifestPath, "utf8"));
  if (!Array.isArray(spec.clips) || !spec.clips.length || !spec.output) throw new Error("Clips and output are required");
  const width = number(spec.width, 1080, 16, 3840);
  const height = number(spec.height, 1920, 16, 3840);
  if (width % 2 || height % 2) throw new Error("Width and height must be even");
  const fps = number(spec.fps, 30, 1, 60);
  const output = resolve(base, spec.output);
  const args = ["-hide_banner", "-n"];
  const filters = [];
  let duration = 0;
  const fades = transitionFades(spec.clips, spec.transitionSeconds);
  for (let i = 0; i < spec.clips.length; i++) {
    const clip = spec.clips[i];
    const path = resolve(base, clip.path);
    await access(path);
    const start = number(clip.start, 0, 0, 86400);
    const length = number(clip.duration, null, 0.1, 86400);
    if (length === null) throw new Error("Each clip requires a duration");
    const info = await probe(path);
    if (!info.streams?.some((s) => s.codec_type === "video")) throw new Error("Clip has no video stream: " + path);
    const available = Number(info.format?.duration);
    if (Number.isFinite(available) && start + length > available + 0.15) throw new Error("Clip range exceeds source duration: " + path);
    args.push("-ss", String(start), "-t", String(length), "-i", path);
    const fade = fades[i];
    const effects = (fade.in ? ",fade=t=in:st=0:d=" + fade.in : "") +
      (fade.out ? ",fade=t=out:st=" + (length - fade.out) + ":d=" + fade.out : "");
    filters.push("[" + i + ":v]scale=" + width + ":" + height + ":force_original_aspect_ratio=decrease,pad=" + width + ":" + height + ":(ow-iw)/2:(oh-ih)/2,fps=" + fps + ",setsar=1,format=yuv420p" + effects + "[v" + i + "]");
    duration += length;
  }
  filters.push(spec.clips.map((_, i) => "[v" + i + "]").join("") + "concat=n=" + spec.clips.length + ":v=1:a=0[base]");
  let next = spec.clips.length;
  let video = "[base]";
  if (spec.approvedLogo) {
    const logo = resolve(base, spec.approvedLogo);
    await access(logo);
    args.push("-loop", "1", "-i", logo);
    const logoWidth = Math.round(width * number(spec.logoWidthFraction, 0.16, 0.05, 0.5));
    filters.push("[" + next++ + ":v]scale=" + logoWidth + ":-1[logo]");
    filters.push("[base][logo]overlay=W-w-24:24:shortest=1[video]");
    video = "[video]";
  }
  const audioLabels = [];
  for (const [pathValue, volume] of [[spec.voiceover, 1], [spec.music, number(spec.musicVolume, 0.2, 0, 1)]]) {
    if (!pathValue) continue;
    const path = resolve(base, pathValue);
    await access(path);
    const info = await probe(path);
    if (!info.streams?.some((s) => s.codec_type === "audio")) throw new Error("Audio file has no audio stream: " + path);
    args.push("-i", path);
    const label = "audio" + audioLabels.length;
    filters.push("[" + next++ + ":a]volume=" + volume + "[" + label + "]");
    audioLabels.push("[" + label + "]");
  }
  if (audioLabels.length === 1) filters.push(audioLabels[0] + "apad[aout]");
  if (audioLabels.length > 1) filters.push(audioLabels.join("") + "amix=inputs=" + audioLabels.length + ":duration=longest,apad[aout]");
  let subtitleIndex = null, captionSource = null, captionCopy = null;
  const captionMode = spec.captionMode || "soft";
  if (!["soft", "burn"].includes(captionMode)) throw new Error("Unsupported caption mode");
  if (spec.captions) {
    const path = resolve(base, spec.captions);
    await access(path);
    if (captionMode === "burn") {
      captionSource = path;
      captionCopy = resolve(base, "rd-captions-" + randomUUID() + ".srt");
      filters.push(video + "subtitles=filename=" + basename(captionCopy) + "[captioned]");
      video = "[captioned]";
    } else {
      subtitleIndex = next++;
      args.push("-i", path);
    }
  }
  args.push("-filter_complex", filters.join(";"), "-map", video);
  if (audioLabels.length) args.push("-map", "[aout]", "-c:a", "aac", "-b:a", "192k");
  if (subtitleIndex !== null) args.push("-map", subtitleIndex + ":s:0", "-c:s", "mov_text");
  args.push("-t", String(duration), "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output);
  if (captionCopy) await copyFile(captionSource, captionCopy);
  try { await render(args, base); }
  finally { if (captionCopy) await unlink(captionCopy).catch(() => {}); }
  const info = await probe(output);
  const videoStream = info.streams?.find((s) => s.codec_type === "video");
  if (!videoStream || videoStream.width !== width || videoStream.height !== height) throw new Error("Rendered video dimensions did not match");
  const actualDuration = Number(info.format?.duration);
  const report = { output, duration: actualDuration, expectedDuration: duration, width, height, audio: Boolean(info.streams?.some((s) => s.codec_type === "audio")), captions: Boolean(spec.captions), captionMode: spec.captions ? captionMode : null, fades: fades.filter(f => f.out > 0).length, approvedLogo: Boolean(spec.approvedLogo), durationWithinTolerance: Math.abs(actualDuration - duration) < 0.5 };
  await writeFile(output + ".report.json", JSON.stringify(report, null, 2), { flag: "wx" });
  return report;
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  if (!process.argv[2]) throw new Error("Provide a render manifest JSON file");
  console.log(JSON.stringify(await renderVideo(process.argv[2]), null, 2));
}
