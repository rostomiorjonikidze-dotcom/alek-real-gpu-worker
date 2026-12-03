# ALEK REAL on-demand HD renderer

Prepared in the existing RunPod account, not yet deployed or GPU-tested.
Source: `rostomiorjonikidze-dotcom/alek-real-gpu-worker`, main, /Dockerfile, Queue.

| Setting | Prepared value |
| --- | --- |
| Endpoint name | alek-real-cinema |
| GPUs | Previous generation: A40 or RTX A6000, 48 GB |
| GPU count | 1 |
| Max workers | 1 |
| Active workers | 0 |
| Idle timeout | 1 second |
| Initialization timeout | 900 seconds |
| Execution timeout | 1800 seconds |
| Request TTL | 3600 seconds, including queue time |
| FlashBoot | Off |
| Cached model | Wan-AI/Wan2.2-TI2V-5B-Diffusers |
| Network/global volume | None required; existing global bucket untouched |
| Container disk | 5 GB |
| GPU price reviewed in console | approximately USD 1.22/hour while running |

Non-secret environment variables:

```dotenv
ALEK_ENABLE_GPU_INFERENCE=false
ALEK_ALLOW_MODEL_DOWNLOAD=false
ALEK_RENDER_PROFILE=hd720
ALEK_STORAGE_HOST=aqjpznneffqhpbiydejv.supabase.co
```

No permanent worker, scheduled warm-up or background render is configured. A request
starts one flex worker; its last job is followed by a 1-second idle timeout before
shutdown. Actual release can take additional platform time. Cold start and model
loading are billed. Container/persistent storage can carry separate charges.

The host-side model cache avoids downloading weights inside a billed handler. A
Hugging Face token is recommended by RunPod to avoid anonymous rate limits, but no
token is put in source. It must be supplied through RunPod Secrets if needed.

Before enabling actual inference: review build outcome and balance; set server-only
RunPod key/Endpoint ID/job estimate, agree a bounded test budget, enable the owner
budget and set inference=true. Submit one 5-second clip, inspect its MP4 and actual
bill. The application estimate does not enforce a hard RunPod spend cap. Do not
claim the service is operational before that test.

Official model dimensions/profile: https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B-Diffusers
Billing: https://docs.runpod.io/serverless/pricing

The gateway sends explicit 30-minute execution and 1-hour total job policies. These limit job lifetime; they are not a monetary spending guarantee.
