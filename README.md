# FaultLab AI

The motor stays still while Start is held. Did the request reach the controller? Which reading would change your mind?

FaultLab AI is an evidence-chain trainer for one virtual motor start/stop circuit. Three cases share the same symptom. Observe the circuit, state a hypothesis, choose one follow-up measurement, revise your conclusion and replay the evidence. The exercise has English and Simplified Chinese interfaces.

**Simulation only.** Follow real power-off and lockout/tagout procedures. The emergency stop is an independent safety system. The exercise never simulates bypassing it.

## Try the exercise

- Open the [offline HTML](offline/FaultLab-AI.html) in a browser with JavaScript enabled. On GitHub, download the raw file first. The exercise works with the connection off.
- [Play the standard exercise online](https://fa9874673-coder.github.io/faultlab-ai-release/). It runs in the browser without a backend, account or inference API. See [local preview and publishing instructions](docs/release.md).

In Case 01, start by checking **Motor**. If stopped is all you know, enter a hypothesis and choose **Exact cause still unknown.** Read the rule coach's feedback, then check **Start input**. Interpret the reading, choose the circuit finding or an outstanding check, and decide how much you can say about the cause. **Reveal & replay** shows what your measurements established, how they changed the possible explanations and how the score was awarded.

The simulator determines readings and scoring. A defensible decision to withhold judgment can earn full credit. The score reflects structured selections against the observations. It does not evaluate written reasoning.

## Two kinds of text feedback

| Feature | What it does |
|---|---|
| Local English topic classifier | A lightweight TF-IDF nearest-centroid classifier offers a topic hint from English text. It is embedded in both standard entry points. If unavailable, the app tries keywords, then continues with the rule coach alone. |
| Optional Gemma 4 experiment | A separately built, opt-in interface can ask the Cloudflare-hosted model to classify the reasoning. Verified labels choose approved questions. The optional local demo instead uses a fixed fixture. See the [experiment guide](docs/experiment.md). |

No classifier controls the readings, reveal, next measurement or scores. Revision analysis, including measurement value and the number of matching explanations, appears after submission. An enabled experimental coach can preview an initial hypothesis and shows any revision question in replay.

## Evidence and limitations

The [validation record](evidence/README.md) reports two historical sessions separately. The first sent four synthetic initial hypotheses through the real Gemma 4 Binding. The second was a four-interaction manual walkthrough of this candidate, including revision replay. A prompt in that walkthrough recognized unsupported attribution but missed the more specific problem of citing an unobserved reading. The examples document integration and observed teaching behavior. They provide no estimate of model accuracy or learning gains.

Desktop and mobile-sized touch viewports were tested with Chromium. Android hardware remains untested. The local classifier was selected in a historical comparison on small synthetic sets for its combination of result, size and startup cost. Topic hints can misread uncertainty or give a different topic from the selected claim. [Architecture and scoring](docs/architecture.md)

## Source and tests

The simulator, offline file and experiment are from T-009 commit `16acfbc`. The standard browser app needs zero npm dependencies. Tools for developers require Node.js 24. Playwright Core is the sole locked development dependency.

```sh
npm ci --ignore-scripts
npm test
npm run build:offline
```

For browser tests use an installed Chromium or Chrome, set `CHROMIUM` to its executable, and run the tests below. If necessary, `npx playwright-core install chromium` installs a test browser.

```sh
npm run test:pages
npm run test:teaching
npm run test:experiment
```

The last command builds and tests three experiment variants. Every proxy request is intercepted locally. The teaching test blocks the optional topic model and checks that rule-based scoring works in source and direct-file builds. See [the release checks](docs/release.md) for hashes and the static site layout.

## License

Project-owned code, documentation and original project assets are available under the [Apache License, Version 2.0](LICENSE). The [NOTICE](NOTICE) and [license review](docs/licenses.md) identify third-party components and their own terms.
