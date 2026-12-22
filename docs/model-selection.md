# Text model selection

The initial candidate for RD HEAD and the 21 business employees is `z-ai/glm-5.3:free` on OpenRouter. Model availability and limits can change. The adapter is in `runtime/openrouter-text.mjs` and implements the workforce text provider interface.

```js
import { openRouterTextProvider } from "../runtime/openrouter-text.mjs";
const ai = openRouterTextProvider(openRouterClient, "z-ai/glm-5.3:free", recordUsage);
```

Supply an initialized OpenAI-compatible OpenRouter client and a usage callback. This example does not create a running worker. The workforce runtime accepts the resulting object as its `ai` parameter. No live provider call was made.

Video and image provider selection is deferred. The voiceover and visual analysis models previously discussed are optional. They are not video generators. Before live operation, verify provider availability, data terms, model outputs, and usage limits with approved sample data. No paid calls are authorized by this document.
