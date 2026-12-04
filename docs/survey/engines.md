# Survey: inference engines

Status: light survey, decision taken (see ADR-001). As of 4 December 2026.

An inference engine is the program that loads a model into memory (GPU or CPU) and answers requests. The model is a file; the engine runs it. Any model below can run on any engine that supports its format.

## Candidates

| Engine | Where | Strengths | Weaknesses | Licence |
|---|---|---|---|---|
| Ollama | Laptop | Easiest setup; CPU or small GPU; OpenAI-compatible API on port 11434; compressed models by default | Hidden defaults (BOS token, repetition penalty) can change outputs; model registry can lag | MIT (verify) |
| llama.cpp | Laptop, small server | Most control; very frequent updates; runs any GGUF file; Ollama builds on it | Manual setup | MIT (verify) |
| LM Studio | Laptop | Desktop app with model browser | Closed-source app – fails our FOSS criterion | Proprietary |
| vLLM | GPU server | Easiest production server; largest community; widest model support; OpenAI-compatible API | Lower raw throughput than SGLang/LMDeploy in some benchmarks | Apache 2.0 (verify) |
| SGLang | GPU server | Among the fastest; strong on multi-turn and structured output | Slightly more setup | Apache 2.0 (verify) |
| LMDeploy | GPU server | Fast, low time to first token, strong with quantised models | NVIDIA-focused | Apache 2.0 (verify) |
| TensorRT-LLM | GPU server | Highest raw throughput | Complex setup; pays off only at very large volume; NVIDIA only | Apache 2.0 (verify) |
| TGI (Hugging Face) | Server | – | In maintenance mode; Hugging Face recommends vLLM or SGLang for new deployments | Apache 2.0 |

## Evidence

- Throughput (H100, Llama 3.1 8B): SGLang ~16,200 tok/s and LMDeploy ~16,100 tok/s vs vLLM ~12,500 tok/s. Publisher sells inference services; treat as indicative. [Prem AI]
- The engine changes results: same weights, prompts and decoding settings gave up to 16.6 points difference on GSM8K, and jailbreak attack success varied by 8.9 points across engines. Ollama was the largest outlier because of hidden defaults. [Pape et al., CISPA]

## Consequences for the project

1. All reported results come from one engine with a pinned version and logged settings.
2. Development may use Ollama; results never mix engines.
3. Optional experiment: run the same attacks on vLLM, SGLang and Ollama to measure whether the engine changes agent security.

## Sources

- [Hugging Face TGI README (maintenance mode)](https://raw.githubusercontent.com/huggingface/text-generation-inference/main/README.md)
- [Prem AI: vLLM vs SGLang vs LMDeploy (2026)](https://www.premai.io/blog/vllm-vs-sglang-vs-lmdeploy-fastest-llm-inference-engine-in-2026/)
- [Machine Learning Mastery: Ollama vs LM Studio vs llama.cpp](https://machinelearningmastery.com/ollama-vs-lm-studio-vs-llama-cpp-which-local-ai-runtime-should-you-use-in-2026/)
- [Pape, Evertz, Schönherr (CISPA): The Silent Hyperparameter](https://arxiv.org/pdf/2605.19537)
