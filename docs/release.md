# Release and preview

The release uses T-009 commit `16acfbce49f24105b6f458d244413c3c429a8e8b`. The candidate offline file is 143,171 bytes. Its SHA-256 is `e441cd6e4e98cce87708d0e0adf318fd0c1cb73359ec5e51d0a8f207fc626781`. `npm run build:offline` must reproduce this digest. The public test harness only uses deterministic fixtures and preserved experiment adapters.

## Local preview

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory app
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/). This is the same directory the Pages workflow publishes. There is no build step or API in the published artifact. For offline play, download `offline/FaultLab-AI.html` and open it as a saved file. On Android, copy the file to Downloads, open it from a JavaScript-enabled browser, and follow one complete case in airplane mode. This hardware check is pending.

## Formal publication after approval

1. Confirm the release authorization and verify the [Apache-2.0 license](../LICENSE) and [attribution](../NOTICE). Update the manifest after any authorized packaging change.
2. Create a separate empty repository using the approved visibility. Initialize its history from the release files only. Verify the first commit against `RELEASE-MANIFEST.sha256`. Generated directories such as `node_modules/` and `artifacts/` belong outside the commit.
3. In the new repository open **Settings > Pages > Build and deployment** and choose **GitHub Actions**. The included workflow runs only on manual dispatch from the default branch. Open **Actions > Publish standard mode to GitHub Pages > Run workflow**. The workflow uploads the static `app/` files with `LICENSE` and `NOTICE`. [Configuring GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
4. In an unauthenticated browser, open the Pages URL, complete one case, switch languages mid-attempt, and check that the Network panel shows only same-site static assets. Download the raw offline HTML, compare its SHA-256 and complete one case with the network off. Confirm that the report and example images are publicly readable if approved.
5. Add the verified Pages and source links to the contest entry. Label historical live footage as recorded and the fixed demo as a mock. Submit the final entry only after the owner approves it.

See [release verification](verification.md) for checks completed on the local staging copy.
