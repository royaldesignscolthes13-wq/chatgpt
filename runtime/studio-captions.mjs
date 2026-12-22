// Timed subtitle track from the approved scene timing and on-screen text.
function timestamp(ms) {
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  const rest = ms % 1000;
  const pad = (n, width) => String(n).padStart(width, "0");
  return pad(hours, 2) + ":" + pad(minutes, 2) + ":" + pad(seconds, 2) + "," + pad(rest, 3);
}
export function sceneSubtitles(scenes) {
  if (!Array.isArray(scenes) || !scenes.length) throw new Error("Scenes are required");
  let elapsed = 0, index = 0;
  const entries = [];
  for (const scene of scenes) {
    const duration = Number(scene.duration_seconds);
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("Invalid scene duration");
    const start = elapsed;
    elapsed += Math.round(duration * 1000);
    const text = typeof scene.onscreen_text === "string" ? scene.onscreen_text.trim() : "";
    if (text) entries.push(++index + "\n" + timestamp(start) + " --> " + timestamp(elapsed) + "\n" + text);
  }
  return entries.join("\n\n") + (entries.length ? "\n" : "");
}
