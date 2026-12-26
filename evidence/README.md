# Historical Gemma 4 validation

These sessions used a real `@cf/google/gemma-4-26b-a4b-it` Binding through a loopback Worker on 26 December 2026. They document the behavior of the integration and specific feedback. The local mock is a separate fixed fixture.

## T-007 initial-hypothesis trial

Four synthetic initial hypotheses, two English and two Simplified Chinese, went through the browser, Worker, real Binding and both schema validators. Desktop and simulated phone profiles were used. Four matching runs in standard mode made zero inference requests. The same checked result was reused on language switches. All four labels matched the pre-recorded expectations for those examples, spanning three of the eight labels. Both open judgments stayed uncertain. The two different uncertainty answers drew the same question. The median time from submission to the rule feedback was 4.3 ms and to the experimental prompt was 2.26 s. A separate simulated invalid response exercised the rule fallback.

[Four synthetic cases and verified responses](initial-hypothesis-trial.json) ? [Z1 in Chinese](gemma-z1-zh.png) ? [The same Z1 result after switching to English](gemma-z1-en.png)

## T-009 manual walkthrough

The user manually completed four real interactions. All four displayed an approved follow-up question. Three matched the user's teaching expectation. One caught unsupported attribution but missed the more specific issue of citing a reading the learner had not observed. The final revision replay worked and the exercise scored 3/4. Four browser-to-Worker requests completed with HTTP 200 and four matching Binding receipts totalled 40.72727 Neurons. The median Wrangler request duration was 3.50 s, distinct from the earlier browser display measurement.

[Sanitized request receipts and manual observations](manual-walkthrough.json)

## Interpretation and redactions

The first run used four authored synthetic answers. The second used four manual interactions. Neither provides a model accuracy or learning outcome estimate. The second log captured request duration, status and usage. It lacked answer text, response content and the time the question appeared. The timing metrics should not be pooled. Hardware Android testing remains pending.

The public evidence omits exact session timestamps, private account analytics, identity details, local logs and configurations. The T-007 example texts are synthetic. Both screenshots show the app viewport only, and PNG chunks were checked for text or EXIF metadata.
