import { BlockAssembler } from '@deepseek-ai/dsh-llm';
import { assertMemoryTaskRequest } from '@suzu-memory/service';

/** Bridges Memory's structured tasks to the host's registered model route. */
export function createDshGenerator({ llm, resolveRoute, signal, getSignal, timeoutMs, maxTokens, maximumOutputCharacters, beforeRequest }) {
  const modelMessages = request => ({
    system: `${request.systemPrompt}\n\n只返回符合以下 JSON Schema 的一个 JSON 对象。不要输出 Markdown 或解释。\n${JSON.stringify(request.modelSchema ?? request.schema)}`,
    messages: [{ role: 'user', content: [{ type: 'text', text: request.modelInput ??
      (typeof request.input === 'string' ? request.input : JSON.stringify(request.input)) }] }],
  });
  const generate = async request => {
    assertMemoryTaskRequest(request);
    const combinedSignal = AbortSignal.any([signal, request.signal, getSignal?.(), AbortSignal.timeout(timeoutMs)].filter(Boolean));
    combinedSignal.throwIfAborted();
    const route = resolveRoute();
    const prepared = await llm.prepareCall({ ...route, maxTokens }, combinedSignal);
    const options = {
      ...prepared.config,
      signal: combinedSignal,
      ...modelMessages(request),
    };
    const assembler = new BlockAssembler();
    let characters = 0;
    const blockSizes = new Map();
    let finished = false;
    const responseInfo = () => {
      const usage = assembler.usage;
      return { usage: usage ? {
        input_tokens: usage.inputTokens,
        cache_read_input_tokens: usage.cacheReadTokens || 0,
        cache_creation_input_tokens: usage.cacheWriteTokens || 0,
        output_tokens: usage.outputTokens,
        ...(usage.totalTokens === undefined ? {} : { total_tokens: usage.totalTokens }),
      } : {}, model: prepared.config.model };
    };
    try {
      await beforeRequest?.(combinedSignal);
      combinedSignal.throwIfAborted();
      for await (const chunk of prepared.stream(options)) {
        combinedSignal.throwIfAborted();
        const previousSize = blockSizes.get(chunk.index) || 0;
        if (chunk.type === 'text-delta' || chunk.type === 'reasoning-delta') {
          blockSizes.set(chunk.index, previousSize + chunk.text.length);
          characters += chunk.text.length;
        } else if (chunk.type === 'block-end' && typeof chunk.block.text === 'string') {
          blockSizes.set(chunk.index, chunk.block.text.length);
          characters += chunk.block.text.length - previousSize;
        }
        if (characters > maximumOutputCharacters) throw Object.assign(new Error('记忆分析输出超过配置上限。'), { code: 'MEMORY_OUTPUT_LIMIT' });
        assembler.push(chunk);
        if (chunk.type === 'finish') finished = true;
      }
      combinedSignal.throwIfAborted();
      if (!finished || assembler.finish.kind !== 'stop') {
        const truncated = finished && assembler.finish.kind === 'max-tokens';
        throw Object.assign(new Error(`记忆分析未正常完成：${assembler.finish.kind}。`), {
          code: truncated ? 'MAX_TOKENS' : 'MEMORY_GENERATION_FAILED', cause: assembler.finish,
          ...(truncated ? { diagnostics: { kind: 'output-limit', finishReason: 'max-tokens', maxOutputTokens: maxTokens } } : {}),
        });
      }
      const text = assembler.blocks().filter(block => block.type === 'text').map(block => block.text).join('').trim()
        .replace(/^```(?:json)?\s*/iu, '').replace(/\s*```$/u, '');
      let output;
      try { output = JSON.parse(text); }
      catch (cause) {
        const error = Object.assign(new Error('记忆分析没有返回有效 JSON。', { cause }), { code: 'MEMORY_OUTPUT_INVALID' });
        Object.defineProperty(error, 'rawOutput', { value: text });
        throw error;
      }
      // The owning Memory task validates candidates and retains valid siblings.
      return { output: typeof request.decodeOutput === 'function' ? request.decodeOutput(output) : output, ...responseInfo() };
    } catch (error) {
      Object.assign(error, responseInfo());
      throw error;
    }
  };
  generate.supportsCombinedStateAnalysis = true;
  generate.supportsCombinedConsolidation = true;
  generate.supportsPlannedOrganization = true;
  generate.measureRequest = request => JSON.stringify(modelMessages(request)).length;
  return generate;
}
