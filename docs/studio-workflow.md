# Studio workflow

The studio uses a supplied database client and an asset store. The local commands do not start a server or contact a model unless explicitly invoked for generation.

## Product and script review

1. Import approved candidate images using `node runtime/studio-assets.mjs add image.png --assets <directory>`. Keep the returned asset metadata.
2. Create a product truth draft with `studio-runner.mjs truth-draft`. Its input contains productId, facts and sourceRefs, and optionally previousId.
3. Request a review with `studio-pipeline.mjs request`. Input contains kind `product`, recordId of the draft and assets containing the asset metadata.
4. Export the exact review snapshot and reference files with `studio-pipeline.mjs export`. Input contains requestId and the command takes `--review-dir <directory>`.
5. The existing authenticated owner application must call `recordStudioDecision` from `studio-review.mjs` with the request ID, displayed snapshot hash, decision, notes and the authenticated owner's ID. The ID must come from the host's established owner session. The service does not authenticate callers. Do not expose it directly or take reviewerId from browser input.
6. Apply the recorded decision using `studio-pipeline.mjs apply` with requestId. An approved product becomes an approved_product record. A changed product or draft requires a new review.

All pipeline commands require `--clients <module> --assets <directory>`. The client module exports db. The current repository has no hosted owner-decision handler for this service. The dashboard displays review snapshots, and the owner application must connect its decision action before approvals can be completed through the UI.

## Video production

Create a script with `studio-runner.mjs script` using truthId, objective, audience and platform. Text generation requires `--allow-model-usage` and a configured ai client. Request, review and apply the script using kind `script`. Create a project with `studio-runner.mjs project` using the approved scriptId.

Run `studio-pipeline.mjs produce` with projectRecordId, `--allow-video-usage` and optionally `--work-dir <directory>`. The supplied client module must export videoProvider and authorizeVideoUsage. Each new scene is subject to that usage callback. Generation pauses for a clip review. Request kind `clip` with the project record ID and scene index, then record and apply the owner decision. Resume using the new project record ID. Rejected clips can be revised with `studio-pipeline.mjs revise` using projectRecordId, scene and visualDirection. Previous versions remain stored.

Once clips are reviewed, the editor renders with ffmpeg and ffprobe. Optional editing input contains voiceover and music paths, musicVolume and approvedLogo asset metadata. Music must be licensed. Scene text is included as a subtitle track. Request kind `final` for the rendered project, record and apply the decision, then use `studio-runner.mjs delivery` with projectRecordId and `--assets <directory>`. Add `--output <directory>` to export the actual final.mp4 and package.json into a new folder. The package includes the final file reference, script, caption and hashtags. Nothing is automatically published.

Example command shape

```text
node runtime/studio-pipeline.mjs request review.json --clients <module> --assets <directory>
node runtime/studio-pipeline.mjs export request.json --clients <module> --assets <directory> --review-dir <directory>
node runtime/studio-pipeline.mjs apply request.json --clients <module> --assets <directory>
```

Local tests use fixture records and bytes. They cover review, revision, resumption and delivery with a simulated renderer. Real provider output, FFmpeg rendering and hosted operation remain unverified. Local files are not a hosted storage service.

## Preview and rendering

The approvals view can preview images and videos from a supplied assetStore. Pass a localAssetStore instance as assetStore when composing runtime clients. The business host must make the studio asset store available to its workspace. Without it the preview shows an unavailable message.

The editor supports cut and fade through black. A fade does not change the timeline duration. Studio renders burn captions into the image by default. Set editing.captionMode to soft for a selectable subtitle track. The burn mode requires FFmpeg with the subtitles filter and suitable fonts. Optional editing.transitionSeconds controls fade duration.

The local render smoke test creates fixture media and exercises audio, fades and burned captions. It skips when ffmpeg or ffprobe is unavailable. Set FFMPEG_PATH and FFPROBE_PATH to executable paths when they are not on PATH. See https://ffmpeg.org/download.html for distribution options.

A host integration is still required to call recordStudioDecision with the authenticated owner's identity. The preview and review snapshot are available in the workspace. No live owner-decision handler is configured by these changes.
