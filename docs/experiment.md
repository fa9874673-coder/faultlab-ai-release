# Experimental AI coach

## Live experience

[Open FaultLab AI with Gemma 4](https://faultlab-ai.fa9874673.workers.dev/). Expand **Experimental AI coach**, read the notice and enable the Cloudflare option. Check a signal and write a hypothesis. **Ask AI about my reasoning** previews a question before claim selection. You can also submit an answer directly. A revision question appears in replay. Switching languages translates the checked result without a second request.

The proxy adapter sends the answer, public symptom and observed signals to the same site's `/reason` endpoint only after opt-in and an explicit request or submission. Leave personal information out of the text. The request omits the case ID, selected claims, hidden readings, score and reveal. The Worker derives the names of unobserved points without their values. Turning AI off stops future requests. It cannot recall a sent answer.

The Worker calls `@cf/google/gemma-4-26b-a4b-it` through a Workers AI Binding with thinking disabled and a 384-token output limit. The Worker and browser check the [seven-field protocol](../experiment/web/protocol.js). The browser displays an approved question selected by the classification. A valid label can still misinterpret a learner's reasoning. Only the rule coach recommends the next measurement.

## Availability

The [Worker](../experiment/worker/index.js) stops accepting inference requests at **12:00 UTC on January 3, 2027**, after January 2 in all time zones. The standard exercise continues to work. Use [GitHub Pages](https://fa9874673-coder.github.io/faultlab-ai-release/) or the [offline file](../offline/FaultLab-AI.html) for the same exercise without remote analysis.

- The Worker accepts JSON requests up to 4,096 bytes, with up to 500 UTF-16 code units of text and five distinct observations.
- For each attempt, a shared SQLite Durable Object reserves 120 Neurons from a daily budget of 9,000. These are conservative reservations. Actual model usage varies. Failed attempts still count. The limit is 75 reservations per UTC day, 12 per fixed minute across the site and 4 per IP per minute.
- The Worker allows 15 seconds and the browser 18 seconds. A timeout, service failure, rejected response or exhausted budget leaves the rule coach available.

## Fixed demo with no service account

Start this from the release root with Node.js 24 and Python 3. On Windows, `py -3` can replace `python3`.

```sh
node experiment/build.js --mode=mock
python3 -m http.server 4174 --bind 127.0.0.1 --directory artifacts/t-007
```

Open [the local demo](http://127.0.0.1:4174/). Expand **Experimental AI coach** and opt in. Check a signal, write an initial hypothesis and choose **Ask AI about my reasoning**. The label **Local mock · demo only** identifies the fixture. A revision question appears only in replay. Reloading returns to standard mode.

`node experiment/build.js --mode=offline` creates a disconnected variant in `artifacts/t-007-offline`. It demonstrates rule feedback when the optional service is unavailable.

To inspect the live site's static build, run `node experiment/build.js --mode=proxy`. The output in `artifacts/t-007-proxy/` requires a same-origin Worker for inference. The [example configuration](../experiment/worker/wrangler.example.toml) shows the assets, bindings and reservation size. It has no allowed origin or public route and keeps inference disabled.

The [historical trials](../evidence/README.md) used a loopback Worker with a remote Binding and a temporary 256-token output cap. The public test suite intercepts proxy requests locally.
