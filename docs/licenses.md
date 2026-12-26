# Licenses and asset provenance

| Component | Scope and license |
|---|---|
| Project application, diagram, SVG icons, fixture text and documentation | The candidate contains in-repository assets. The inspected drawing and icons are inline SVG or local vector paths. The app only requests system font families. No third-party fonts, stock artwork or audio are bundled. The project owner authorized release of these project-owned materials under Apache-2.0. |
| Playwright Core 1.56.1 | Apache-2.0. Used for browser tests only. Installed separately from the npm registry with an integrity-pinned lockfile. No Playwright source, browser binary or browser license text is redistributed in this release. [Upstream license](https://github.com/microsoft/playwright/blob/v1.56.1/LICENSE) |
| Wrangler 4.177.0 | MIT OR Apache-2.0 in the package manifest. The CLI and its dependencies are separate, optional local development tools. [Workers SDK licenses](https://github.com/cloudflare/workers-sdk#readme) |
| Google Gemma 4 26B A4B | Upstream Gemma 4 is Apache-2.0. This release contains integration code and historical evidence. Model files, weights and inference runtime are absent. Use of the Cloudflare-hosted Binding is governed separately by the service terms and plan. [Gemma 4 license](https://gemma.ai/resources/apache-2/) ? [Workers AI model page](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/) ? [Cloudflare terms](https://www.cloudflare.com/terms/) |
| GitHub Pages build actions | GitHub-maintained Actions run on the hosting service and are referenced by the manual workflow. Checkout, Upload Pages Artifact and Deploy Pages each use MIT. Their code is not packaged in the app or the release. [Checkout](https://github.com/actions/checkout) ? [Upload Pages Artifact](https://github.com/actions/upload-pages-artifact) ? [Deploy Pages](https://github.com/actions/deploy-pages) |
| Recorded screenshots | App-only captures of the same synthetic example in two interface languages. Service names visible in the app identify the provider. They do not imply endorsement. The archive carries no separate third-party brand assets. |

The project applies [Apache-2.0](../LICENSE) to its own code, documentation and original assets, with attribution in [NOTICE](../NOTICE). The separately obtained packages, model and hosting services retain their own terms.
