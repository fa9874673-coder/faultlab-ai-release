# FaultLab AI

**[Open the live AI demo · Gemma 4](https://faultlab-ai.fa9874673.workers.dev/)** · [GitHub Pages backup](https://fa9874673-coder.github.io/faultlab-ai-release/) · [Offline HTML](offline/FaultLab-AI.html)

The motor stays still while Start is held. Did the request reach the controller? Which reading would change your mind?

FaultLab AI is an evidence-chain trainer for one virtual motor start/stop circuit. Three cases share the same symptom. You can work in English or Simplified Chinese. No sign-in or API key is required.

## Try the live coach

1. Expand **Experimental AI coach** and read the notice. AI is off by default. Check **Enable experimental AI · Cloudflare Workers AI · Gemma 4**.
2. In Case 01, check **Motor**, then choose **Write hypothesis**. Try “The motor is stopped. I can't tell why yet.”
3. Choose **Ask AI about my reasoning**. Look for a follow-up question about the evidence. Select a claim to continue the exercise.

**What gets sent.** While AI is enabled, asking for analysis or submitting a hypothesis or revision sends your answer text, the public symptom and observed readings to Cloudflare. Omit personal information. Uncheck the box or reload to stop future requests. Restarting a case keeps your setting.

**Model limits.** Gemma 4 can misread an argument in either language. Its classification selects a prewritten question after validation. The rule coach recommends the next check. The simulator and scoring rules determine readings, diagnosis and scores. If the model times out, returns an invalid answer or reaches a limit, you can continue with the rule coach.

**Service window.** Live inference is scheduled through January 2, 2027 worldwide. New requests stop at **12:00 UTC on January 3, 2027** (20:00 Beijing time). Shared limits allow up to 4 requests per IP and 12 across the site per minute, with up to 75 per UTC day. The daily budget resets at 00:00 UTC. Availability can vary.

## Standard backups

[Play on GitHub Pages](https://fa9874673-coder.github.io/faultlab-ai-release/) or [download the standalone HTML](offline/FaultLab-AI.html) using **Download raw file** and open the saved file with JavaScript enabled. Both offer the full exercise without remote inference. The saved file works offline.

**Simulation only.** Follow real power-off and lockout/tagout procedures. The emergency stop is an independent safety system. The exercise never simulates bypassing it.

## Finish a case in either mode

In Case 01, start by checking **Motor**. If stopped is all you know, enter a hypothesis and choose **Exact cause still unknown.** Read the rule coach's feedback, then check **Start input**. Interpret the reading, choose the circuit finding or an outstanding check, and decide how much you can say about the cause. **Reveal & replay** shows what your measurements established, how they changed the possible explanations and how the score was awarded.

The simulator determines readings and scoring. A defensible decision to withhold judgment can earn full credit. The score reflects structured selections against the observations. It does not evaluate written reasoning.

## Two kinds of text feedback

| Feature | What it does |
|---|---|
| Local English topic classifier | A lightweight TF-IDF nearest-centroid classifier offers a topic hint from English text. It is embedded in both standard entry points. If unavailable, the app tries keywords, then continues with the rule coach alone. |
| Optional Gemma 4 experiment | The live site calls Gemma 4 through a Cloudflare Workers AI Binding after opt-in. The local mock returns a fixed question. See the [experiment guide](docs/experiment.md). |

No classifier controls the readings, reveal, next measurement or scores. Revision analysis, including measurement value and the number of matching explanations, appears after submission. An enabled experimental coach can preview an initial hypothesis and shows any revision question in replay.

## Evidence and limitations

The [validation record](evidence/README.md) reports two historical sessions separately. The first sent four synthetic initial hypotheses through the real Gemma 4 Binding. The second was a four-interaction manual walkthrough of the earlier build, including revision replay. A prompt in that walkthrough recognized unsupported attribution but missed the more specific problem of citing an unobserved reading. The examples document integration and observed teaching behavior. They provide no estimate of model accuracy or learning gains.

Desktop and mobile-sized touch viewports were tested with Chromium. Android hardware remains untested. The local classifier was selected in a historical comparison on small synthetic sets for its combination of result, size and startup cost. Topic hints can misread uncertainty or give a different topic from the selected claim. [Architecture and scoring](docs/architecture.md)

## Source and tests

The frozen T-010 release retains the T-009 simulator, offline file and experiment interface. The Worker includes the judging-period cutoff. The public configuration example has inference disabled. The standard browser app needs zero npm dependencies. Tools for developers require Node.js 24. Playwright Core is the sole locked development dependency.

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
