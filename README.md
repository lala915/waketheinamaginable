# Wake the Ink

One public link. Anyone points a phone at a gothic drawing, scans it once, and it wakes up as its own character.

## Put it online (about 15 minutes, no coding)

1. **Get an AI key.** At platform.claude.com, create a workspace for this project, add a little credit, **set a monthly spend limit on that workspace**, then create an API key in it. Copy the key somewhere private. Never paste it into a file, a chat or GitHub.
2. **Put these files on GitHub.** Make a free account at github.com, create a new repository named `wake-the-ink` (Private is fine), choose *uploading an existing file*, and drag in everything inside this folder: `public`, `worker.js`, `wrangler.jsonc`, `package.json`, `README.md`. Commit.
3. **Connect Cloudflare.** Make a free account at cloudflare.com. Go to *Workers & Pages*, create an application, choose to import a repository, connect GitHub and pick `wake-the-ink`. Keep the suggested settings (deploy command `npx wrangler deploy`) and deploy.
4. **Add the key.** Open the new Worker, *Settings*, *Variables and Secrets*, *Add*. Type: **Secret**. Name: `ANTHROPIC_API_KEY`. Value: your key. Deploy.
5. **Open your link**, `https://wake-the-ink.<your-name>.workers.dev`, in Safari or Chrome on a phone. That is the link to share. It does not expire.

Without step 4 everything still works, except people mark the eyes and mouth by hand and replies are pre-written.

## Costs and limits

Hosting fits Cloudflare's free plan. AI use is billed to your key. `wrangler.jsonc` caps a day at 100 scans and 1,000 replies for the whole site, and 10 scans and 80 replies per person. When a cap is reached, the app falls back to hand marking and written replies. The workspace spend limit is your real safety net; set it.

## Privacy

One photo per scan goes through your Worker to the AI. The Worker stores only daily counters with a scrambled visitor code. The live camera feed never leaves the phone. No audio is recorded by the app; speech-to-text is done by the browser, which may use Apple's or Google's service. Clips exist only on the phone that recorded them. If you share the link widely, add your own short privacy page.

## Where things are

`public/js/soul.js` natures, voices, lines. `public/js/prompts.js` what the AI is asked. `public/js/mind.js` behaviour and distances. `public/js/rig.js`, `shaders.js` movement. `worker.js` key and limits. The opening picture is `public/assets/sample.jpg`.

Third party: MindAR 1.2.5 (MIT), TensorFlow.js (Apache 2.0), CMU Flite 2.2 with cmu_us_rms (notice in `public/vendor`).
