import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { Context } from '@deepseek-ai/cordis';
import LlmRuntime, { LlmAdapter, createUserMessage, createAssistantMessage } from '@deepseek-ai/dsh-llm';
import SessionStore from '@deepseek-ai/dsh-session-store';
import { createDetachedSession, MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit';
import Projection from '@deepseek-ai/dsh-session-projection';
import { SessionId } from '@deepseek-ai/dsh-session';
import SystemPrompt from '@deepseek-ai/dsh-system-prompt';
import ToolRuntime from '@deepseek-ai/dsh-tools';
import Commands from '@deepseek-ai/dsh-commands';
import { resolveConfig } from '../src/config.mjs';
import { createTestDirectory } from '../vendor/suzu-memory/test/support/suite-resources.mjs';

export function temporary() {
  return createTestDirectory(path.join(os.tmpdir(), 'dsh-suzu-memory-test-'));
}

export function consoleClient(address) {
  const url = new URL(address);
  const key = new URLSearchParams(url.hash.slice(1)).get('key');
  const libraryId = url.searchParams.get('library');
  const raw = (pathname, options = {}) => fetch(new URL(pathname, url), {
    ...options, headers: { ...options.headers, authorization: `Bearer ${key}` },
  });
  return { url, libraryId, raw,
    api: (pathname, options) => raw('/libraries/' + libraryId + pathname, options),
    review: () => raw('/console/?library=' + libraryId),
  };
}

export class ScriptAdapter extends LlmAdapter {
  constructor(script) { super(); this.script = script; this.calls = []; }
  async * stream(options) {
    this.calls.push(options);
    yield* await this.script(options, this.calls.length);
  }
}

export function textChunks(text) {
  return [{ type: 'text-delta', index: 0, text },
    { type: 'usage', usage: { inputTokens: 30, cacheReadTokens: 10, cacheWriteTokens: 5, outputTokens: 20, totalTokens: 65 } },
    { type: 'finish', reason: { kind: 'stop' } }];
}

export async function enableConversation(ctx, agent) {
  const revision = ctx.suzuMemorySettings.read(agent.session.id).revision;
  const response = await ctx.commands.execute(agent, '/suzu-memory-enable ' + JSON.stringify({ enabled: true, revision }), [], new AbortController().signal);
  if (response.result.kind !== 'success' || !JSON.parse(response.result.text).saved) throw new Error('Fixture conversation could not enable memory');
}

export async function host(t, script = () => textChunks('{"memories":[]}')) {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(SessionStore);
  await ctx.plugin(MemorySessionDataService);
  await ctx.plugin(Projection);
  await ctx.plugin(SystemPrompt);
  await ctx.plugin(ToolRuntime);
  await ctx.plugin(NativeToolRegistry);
  await ctx.plugin(Commands);
  const adapter = new ScriptAdapter(script);
  ctx.llm.registerAdapter(['test'], adapter);
  return { ctx, adapter };
}

export function config(overrides = {}) {
  return resolveConfig({ dataRoot: temporary(), automaticMaintenance: false, ...overrides });
}

export async function session(ctx, id = randomUUID()) {
  const value = await createDetachedSession(ctx, { id: SessionId(id) });
  value.append('request/header', { reason: 'initial', header: { config: { provider: 'test', model: 'deepseek-test' } } });
  return value;
}

export function user(value, text, turn = 1) {
  value.append('turn/start', { turn });
  value.append('user/message', createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } }), { surfaceOp: 'append' });
}

export function assistant(value, text, turn = 1) {
  value.append('assistant/message', { turn, step: 1, stream: [], message: createAssistantMessage({ content: [{ type: 'text', text }], source: { kind: 'model', provider: 'test', model: 'deepseek-test' } }) }, { surfaceOp: 'append' });
}

export function eventCandidate(content = 'User 今天去了灯塔博物馆。') {
  return { title: '参观灯塔博物馆', content, classification: { category: 'event' }, subject: { name: 'User' },
    actors: [{ role: 'experiencer', person: { name: 'User' }, confidence: 1 }],
    reality: 'real', evidenceMode: 'explicit', temporalState: 'historical', revisionAction: 'add', time: null,
    confidence: 0.95, importance: 0.75, sourceRefs: ['M0001'] };
}

export async function executeTool(ctx, { callId, name, arguments: args, agent, signal }) {
  const { results } = await ctx.tools.execute({ agent, signal,
    calls: [{ type: 'tool-call', id: callId, name, arguments: JSON.stringify(args) }] });
  return results[0].result;
}
