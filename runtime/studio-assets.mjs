import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { localAssetStore } from "./studio-workflow.mjs";

const [command, file] = process.argv.slice(2);
const index = process.argv.indexOf("--assets");
const directory = index >= 0 ? process.argv[index + 1] : null;
const mime = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp4": "video/mp4" };
if (command !== "add" || !file || !directory || !mime[extname(file).toLowerCase()]) {
  console.error("Usage: node runtime/studio-assets.mjs add <file.png|file.jpg|file.mp4> --assets <directory>");
  process.exitCode = 1;
} else {
  try {
    const asset = await localAssetStore(directory).put(await readFile(file), mime[extname(file).toLowerCase()]);
    console.log(JSON.stringify(asset, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
