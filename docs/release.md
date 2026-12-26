# Frozen T-010 release

[Live AI demo](https://faultlab-ai.fa9874673.workers.dev/) · [Standard GitHub Pages site](https://fa9874673-coder.github.io/faultlab-ai-release/) · [Downloadable HTML](../offline/FaultLab-AI.html)

The judging site uses the T-010 Worker and proxy build. The [experiment guide](experiment.md) describes the inference cutoff and limits. The application, offline file, model adapter and protocol are unchanged from T-009. The published configuration is a disabled example.

The offline file is 143,171 bytes. Its SHA-256 is `e441cd6e4e98cce87708d0e0adf318fd0c1cb73359ec5e51d0a8f207fc626781`. Running `npm run build:offline` reproduces this digest.

## Local preview

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory app
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/). This is the same directory the Pages workflow publishes. There is no build step or API in the published artifact. For offline play, download `offline/FaultLab-AI.html` and open it as a saved file. On Android, copy the file to Downloads, open it from a JavaScript-enabled browser, and follow one complete case in airplane mode. This hardware check is pending.

## Verify the source snapshot

From the repository root, run `sha256sum -c RELEASE-MANIFEST.sha256` with GNU coreutils. The manifest covers every tracked file except itself. Preserve the original line endings.

The manual Pages workflow packages only `app/`, `LICENSE` and `NOTICE`. Updating the source snapshot leaves both sites untouched. See the [verification notes](verification.md) for the test scope.
