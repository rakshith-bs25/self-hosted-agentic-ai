# ADR-001: Inference engine

## Status
Accepted (4 December 2026)

## Context
We need an engine to run open-weight models locally. Results must be reproducible, and the engine is known to change model outputs and even jailbreak success rates (see `docs/survey/engines.md`).

## Options
Ollama, llama.cpp, LM Studio, vLLM, SGLang, LMDeploy, TensorRT-LLM, TGI.

## Decision
- **vLLM** on the RTX 6000 Ada Generation (48 GB) server for all reported results.
- **Ollama** on laptops for development only.

## Rationale
- vLLM: open source, easiest production setup, largest community, widest model and tool-calling support, OpenAI-compatible API; throughput is sufficient for our workload.
- Ollama: simplest on laptops, same API format, so code does not change between development and real runs.
- Rejected: LM Studio (not FOSS), TGI (maintenance mode), TensorRT-LLM (setup cost without benefit at our scale). SGLang and LMDeploy remain candidates for the optional engine-effect experiment.

## Consequences
- Every result records engine name, version, model, quantisation and decoding settings.
- No comparison mixes engines.
- Switching engine later only changes the model URL in configuration.
