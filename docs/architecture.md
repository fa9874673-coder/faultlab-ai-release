# Architecture and scoring

## Standard mode

`app/index.html` loads local CSS, the circuit drawing and ES modules using relative paths. GitHub Pages serves that directory as a static project site. `scripts/offline.js` packs the same files into `offline/FaultLab-AI.html`. The offline file inlines CSS and embeds the circuit and JavaScript modules as data URLs.

`app/circuit.js` owns the fault snapshots, observable readings, deterministic evidence rules and scores. `app/main.js` presents the observation log and collects an initial hypothesis, a follow-up measurement and three revision selections. Revision asks what the new reading establishes, which finding the log supports or which check is still missing, and whether the exact cause can be named. Replay distinguishes the scenario's authored cause from what the learner actually established.

Four items can earn credit. The hypothesis can identify a supported state or withhold attribution. The choice of measurement earns credit when it rules out a previously compatible explanation, with an inapplicable score when no further separation or no reading is available. The interpretation uses the new reading. Revision requires a grounded interpretation, a supported state or useful missing check, and proportionate attribution. Structured selections carry the score, so a guess can occasionally earn credit and contradictory prose can coexist with correct selections.

The browser keeps answers in memory. A language preference can be saved locally. `app/light.js` fits a small TF-IDF nearest-centroid classifier from the included English sample strings. If loading fails, `app/keywords.js` supplies explicitly labelled fallback hints. If both modules fail, the exercise still runs.

## Optional experiment

`experiment/build.js` copies the standard app into an isolated build and inserts the experiment panel and one adapter. The local mock returns a fixed response. The disconnected adapter refuses inference. The proxy adapter can send an opted-in answer, the public symptom and observed readings to same-origin `POST /reason`. The request excludes the case ID, structured selections, unread values, score and reveal.

The Worker validates the request and applies its origin, deadline, budget and rate checks before calling the Gemma 4 Binding. Both Worker and browser validate the seven-field response. The UI maps the checked label to an approved question. Remote text, suggested measurements and diagnosis do not enter the simulator. The rule coach keeps operating if the model response is delayed, rejected or unavailable. A hypothesis preview is available only before the initial submission; revision feedback appears in replay.

The published Pages artifact comes from `app/` alone. The [live site](https://faultlab-ai.fa9874673.workers.dev/) serves the proxy build and the Worker on one origin. The [experiment guide](experiment.md) explains the service window, fallback and local variants.
