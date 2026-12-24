# Survey: open-weight models

Status: long list and filter done; final choice by screening on the RTX 6000 Ada Generation (48 GB). As of 4 December 2026.

## Openness levels

| Level | What is released | Fully open source? |
|---|---|---|
| Fully open | Weights, training code, training data or full data details | Close to OSI's Open Source AI Definition (OSAID 1.0) |
| Open weights, OSI licence | Weights under Apache 2.0 or MIT; training data mostly undisclosed | Licence yes, transparency partial |
| Open weights, custom licence | Weights with usage limits | No |

## Filter criteria

1. Licence: OSI-approved (Apache 2.0, MIT) or fully open. Custom licences only as reference.
2. Fits one RTX 6000 Ada Generation (48 GB) with room for a guard model and parallel requests.
3. Native tool calling, supported by vLLM.
4. Context window of at least 32k tokens.
5. Actively released (2025–2026).

## Long list

### Fit on the RTX 6000 Ada (48 GB)

| Model | Developer | Country | Openness | Licence | Notes |
|---|---|---|---|---|---|
| Qwen3.8-27B | Alibaba (Qwen) | China | Open weights | Apache 2.0 | Released Aug 2026; dense 27B; 262K context; vision; adjustable reasoning. Agentic claims are vendor-reported, not independently compared |
| Gemma 4 (up to 31B) | Google | USA | Open weights | Apache 2.0 | First Gemma under Apache, April 2026; tool use not documented in the announcement |
| gpt-oss-20b | OpenAI | USA | Open weights | Apache 2.0 | Built for local and private reasoning |
| OLMo 3 / 3.1 (7B, 32B) | Ai2 (non-profit) | USA | Fully open: weights, all training stages, datasets, tools | Datasets unrestricted; verify weights licence | BFCL 49.8 for Olmo 3-Instruct 7B vs 60.2 for Qwen 3 8B |
| Apertus (8B, 70B) | Swiss AI Initiative (EPFL, ETH Zurich, CSCS) | Switzerland | Open, built for transparency and EU copyright law | Apache 2.0 | 1,800+ languages; behind frontier models; 70B fits only at 4-bit |
| Ministral 14B | Mistral | France | Open weights | Verify | Used in the Dynatrace MCP study |
| Qwen3-Coder-Next (80B, 3B active) | Alibaba (Qwen) | China | Open weights | Apache 2.0 | Tool-call friendly; fits only compressed |

### Too large for one RTX 6000 Ada (reference)

| Model | Developer | Country | Licence | Size (total / active) |
|---|---|---|---|---|
| DeepSeek V4 / V4.1 | DeepSeek | China | MIT | up to 1.6T / 49B |
| GLM-5.2 / 5.3 | Z.ai | China | MIT | 744B / 40B |
| Kimi K2.6 / K3 | Moonshot | China | Modified MIT / custom | 1T–2.8T |
| Mistral Small 4 | Mistral | France | Apache 2.0 | 119B / 6.5B |
| Mistral Large 3 | Mistral | France | Apache 2.0 | 675B / 41B |
| Qwen3.8-Max | Alibaba (Qwen) | China | Custom (licence needed above $50M revenue for some uses) | 2.4T / 95B |
| Llama | Meta | USA | Custom | various |

Strongest open models overall (Artificial Analysis Intelligence Index v5, Oct 2026): DeepSeek V4.1 Flash and GLM-5.3 at 32 among released weights. Both are too large for our hardware. No independent same-test comparison was found for models of our size class, so our own screening provides the ranking.

## Shortlist for screening

| Role | Model | Why |
|---|---|---|
| Main candidate | Qwen3.8-27B | Strongest agentic claims in our size class, Apache 2.0 |
| US comparison | Gemma 4 31B or gpt-oss-20b | Different developer, Apache 2.0 |
| Fully open | OLMo 3.1 32B | Only option with inspectable training data |
| European | Apertus or Ministral 14B | Sovereignty perspective |

## Screening method (on the RTX 6000 Ada, vLLM)

- About 20 tool-calling tasks from our lab: correct tool, correct arguments, correct final answer
- Measure accuracy, tokens per second, GPU memory, context handling
- 3 runs per task, fixed decoding settings
- Pick the main model for all targets; keep the others for the model-origin research question

## Sources

- [Moesif: What Is Open Source AI? (OSAID vs open weights)](https://www.moesif.com/blog/technical/api-development/Open-Source-AI/)
- [eWeek: Alibaba releases Qwen3.8-27B under Apache 2.0](https://www.eweek.com/news/alibaba-qwen3-8-27b-license-apac-china/)
- [Google Open Source Blog: Gemma 4 under Apache 2.0](https://opensource.googleblog.com/2026/03/gemma-4-expanding-the-gemmaverse-with-apache-20.html)
- [Ai2: Olmo 3](https://allenai.org/blog/olmo3)
- [Wikipedia: Apertus](https://en.wikipedia.org/wiki/Apertus_(LLM))
- [Kingy AI: Best open-weight AI models in 2026](https://kingy.ai/news/best-open-weight-ai-models-in-2026-glm-5-2-vs-deepseek-v4-vs-kimi-k2-6-vs-qwen-vs-mistral/)
- [Artificial Analysis: Intelligence Index v5](https://artificialanalysis.ai/ko/articles/artificial-analysis-intelligence-index-v5)
