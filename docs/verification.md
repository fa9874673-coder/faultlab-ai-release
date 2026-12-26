# Local release verification

Candidate `16acfbce49f24105b6f458d244413c3c429a8e8b` ? 26 December 2026

| Check | Result |
|---|---|
| Standard product and experiment source | Files in `app/` and `experiment/` compared byte for byte against the candidate. |
| Offline build | 143,171 bytes. A rebuild matched the candidate SHA-256 `e441cd6e4e98cce87708d0e0adf318fd0c1cb73359ec5e51d0a8f207fc626781`. |
| Unit and deterministic scoring | 23 unit tests passed. Each language covered 225 legal observation paths, 4,725 structured-answer combinations and all six interpretation orders. |
| Pages project subpath | Served the actual `app/` bytes over loopback HTTP at `/faultlab-ai/`. Completed observation through replay on desktop and simulated touch phone, with no requests to an inference service. |
| Direct offline entry and recovery | Browser tests opened the actual embedded HTML via `file:` with networking off. Checked both languages, desktop and simulated touch phone, valid and invalid structured answers, and the rule-only fallback. Source tests covered keyword fallback and failure of both text-analysis modules. |
| Experiment builds | Mock, proxy and disconnected builds produced successfully. 36 comparable flows passed across three modes, three cases, two languages and two viewports. Browser proxy traffic was intercepted. Additional checks covered async feedback, late results, switching, quotas, invalid evidence and disconnected fallback. |
| Additional browser regressions | The six-step smoke, keyboard, contrast, responsive layout, bilingual and direct-file suites passed in a separate test copy with the keyword function substituted for the optional local classifier. |
| Dependency audit | Playwright Core 1.56.1 was installed from a cache against the public lockfile. The npm audit response contained no advisories for that dependency tree at review time. |
| Cold load | In three Chromium contexts per profile, median to the page load event was 41.9 ms at 1366 x 900 and 198.8 ms at 390 x 844 with simulated touch and 4x CPU throttling. The measurement excludes first submission and represents a desktop simulation. |

Checks used Node.js 24.18.0, Playwright Core 1.56.1 and Chrome 159.0.8154.113. For the Pages check, the browser harness blocked the optional English classifier and exercised keyword fallback. In the exact offline file test, a script policy applied after page load blocked both optional text-analysis modules. These browser checks cover UI and deterministic scores rather than classifier quality. The historical evidence remains [separate](../evidence/README.md).

The workflow is prepared for manual dispatch. Its GitHub-hosted deployment and a physical Android run remain to be checked.

## Publication audit

The release was assembled from a commit-pinned file allowlist. The standard app, optional experiment source, offline file and offline build script retain their exact candidate bytes. The archival scan checked source text, embedded JavaScript and SVG, local links and PNG chunk types. It found no credential patterns, account identifiers or personal absolute paths in the published files. The release excludes private repository history, collaboration records, evaluation datasets, temporary configurations, dependencies on disk and runtime caches.

The Pages workflow accepts manual dispatch from the default branch. It uploads the standard static files together with the project license and notice. The public experiment configuration example stays disabled until an authorized operator supplies a local configuration.
