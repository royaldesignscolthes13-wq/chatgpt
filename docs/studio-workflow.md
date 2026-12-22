# Studio workflow

The studio functions use an initialized database client and a local asset store. The commands below do not start a server. Supply a client module configured by the operator.

```text
node runtime/studio-runner.mjs truth-draft draft.json --clients <module>
node runtime/studio-runner.mjs script script.json --clients <module> --allow-model-usage
node runtime/studio-runner.mjs project project.json --clients <module>
node runtime/studio-runner.mjs delivery delivery.json --clients <module> --assets <directory>
```

The draft file contains productId, facts and sourceRefs, and optionally previousId. A draft is not an approved product truth record. Script input contains truthId, objective, audience and platform, with optional voiceLanguage and screenLanguage. Script generation requires an existing approved_product record with approved_assets and uses the configured model when explicitly enabled. The project file contains scriptId and optionally previousId. Delivery input contains projectRecordId. Delivery verifies the stored asset can be read and returns the script, caption, hashtags and available review details.

The video production function accepts an asset store, video provider, visual review callbacks, work directory and optional editing paths for voiceover and licensed music. An approved logo asset can be supplied. Scene text is written as a timed subtitle track. Rendering requires ffmpeg and ffprobe. Review callbacks and approved product records must be provided by the actual owner workflow. The local asset store is not a hosted file service.

Local tests use fixture data and bytes. Real provider generation, visual review, audio, rendering and downloads have not been verified in a deployed environment.
