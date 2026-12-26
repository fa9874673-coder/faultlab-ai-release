# Run the experimental interface locally

## Fixed demo with no service account

Start this from the release root with Node.js 24 and Python 3. On Windows, `py -3` can replace `python3`.

```sh
node experiment/build.js --mode=mock
python3 -m http.server 4174 --bind 127.0.0.1 --directory artifacts/t-007
```

Open [the local demo](http://127.0.0.1:4174/). Expand **Experimental AI coach** and opt in. Check a signal, write an initial hypothesis and choose **Ask AI about my reasoning**. The label **Local mock ? demo only** identifies the fixture. A revision question appears only in replay. Reloading returns to standard mode.

`node experiment/build.js --mode=offline` creates a disconnected variant in `artifacts/t-007-offline`. It demonstrates rule feedback when the optional service is unavailable.

## Historical live-binding setup

The real sessions used the `proxy` build, Wrangler 4.177.0 running on loopback, the preserved Worker, a local Durable Object for the budget and a remote Workers AI Binding to the Cloudflare-hosted Gemma 4 model. The template in `experiment/worker/wrangler.example.toml` leaves the service disabled with an empty origin and zero budget.

The candidate has a hard stop at **17:00 UTC on 27 December 2026**. Until then, an authorized operator with an existing Cloudflare OAuth session and confirmed account quota can recreate the local wiring as follows.

1. Run `node experiment/build.js --mode=proxy`.
2. Copy `experiment/worker/wrangler.example.toml` to `experiment/worker/wrangler.local.toml`. Keep `workers_dev` and `preview_urls` false. Keep `main = "index.js"`, the local `BUDGET` binding and its migration. Under `[ai]`, add `remote = true`. Add the assets section below.
3. For an approved four-attempt run, verify the account plan, that the model is available, and that the remaining daily allocation exceeds the Worker reservation ceiling of 9,000 Neurons. In `[vars]`, set `ENABLED = "true"`, `ALLOWED_ORIGIN = "http://127.0.0.1:8797"` and `MAX_NEURONS_PER_CALL = "2250"`. The budget counts each reservation against the ceiling even if the request fails. Stop after the authorized session, before the UTC day rolls over.
4. From the release root, start Wrangler with the command below and open [the local proxy](http://127.0.0.1:8797/). Opt in only when ready to send an answer. Use synthetic text without personal information. The two recorded trials used an additional temporary output cap of 256 tokens. The candidate Worker defaults to 384.
5. Stop Wrangler with Ctrl+C. Remove the local config and state after preserving any permitted evidence.

```toml
[assets]
directory = "../../artifacts/t-007-proxy"
run_worker_first = ["/reason"]
```

```sh
wrangler dev --config experiment/worker/wrangler.local.toml --ip 127.0.0.1 --port 8797 --inspector-ip 127.0.0.1 --persist-to artifacts/local-worker-state
```

After the cutoff, the frozen Worker rejects inference. Use the fixed demo and the recorded validation to review the experiment. Real inference is subject to current model availability, account quota and service terms. [Cloudflare remote bindings](https://developers.cloudflare.com/workers/local-development/#remote-bindings) ? [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
