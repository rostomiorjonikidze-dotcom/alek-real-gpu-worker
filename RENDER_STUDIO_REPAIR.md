# ALEK REAL — restored video studio

Production project: `alek-video-engine`; URL: https://video.alek.best/rendu/ .

## Implemented
- Restored the missing custom-domain CNAME to the Vercel-recommended target.
- Replaced nine truncated/corrupt HTML pages with complete UTF-8 documents.
- Added `web/rendu/`, repaired account pages and owner dashboard.
- Added read-only service status without exposing secret values.
- Connected owner draft creation, single-job start/poll and signed MP4 download.
- Aligned gateway and claim RPC with existing `owner`, `queued`, `running` job values and supported event types.
- Retained owner-only authorization, private storage, disabled GPU and zero budgets.
- Retained queued state on ambiguous provider submission instead of silently resubmitting.

## Validation
- 14 gateway/readiness tests pass: `node tests/gateway.test.cjs`.
- Static HTML/JS and asset checks pass on all 37 site files.
- Database transaction verified draft/queued/running transitions, disabled-budget rejection and one-active-job rejection, then rolled back all test changes.
- Production deployment READY; public studio and account pages inspected in browser.

## Remaining before real generation
Live status confirms missing RunPod API key, Endpoint ID and per-job cost setting. The owner must connect a funded RunPod account, verify the existing worker build/cache, review a bounded GPU test budget, then configure the server secrets and activate the budget. Run one real 5-second job and verify its MP4 before claiming the engine is operational.

Required server secrets: `ALEK_RUNPOD_API_KEY`, `ALEK_RUNPOD_ENDPOINT_ID`, `ALEK_RUNPOD_MAX_JOB_COST_CENTS`. Keep all values out of the web source and Git. Worker default remains `ALEK_ENABLE_GPU_INFERENCE=false`; cached model is required.

The first worker supports text-to-video. Photo animation, sound generation and customer billing are not implemented. Polling currently depends on the studio remaining open; persistent job reconciliation is future work.

## Web deployment
The static source is in `web/`, with its `vercel.json`. Existing production is deployed from these exact files through the Vercel API. No new hosting service or subscription is required for the static frontend.
