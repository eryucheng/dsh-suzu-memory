import { projectionReader } from '@suzu-memory/core/projection-reader';
import { createMemoryAnswerProjection, createMemorySearchSession } from '@suzu-memory/service';

// Keep the engine's page fitting, reference assignment and replay checks. Only
// IDs and cutoffs survive a page boundary; the next read reloads all evidence.
export function createDshSearchSession(options) {
  const { memory, signal, searchOptions, language } = options;
  let ids = new Set();
  const cutoffs = new Set();
  const projection = createMemoryAnswerProjection({
    signal, language, sourceScope: searchOptions?.sourceScope,
    memory: {
      agentId: memory.agentId,
      withRepository: (read, scope) => memory.withRepository(repository =>
        read(ids.size ? projectionReader(repository, memory.agentId, new Set(ids), cutoffs) : repository), scope),
    },
  });
  const project = projection.project;
  projection.project = (records, maximum, at, speaker, unfolded) => {
    const previous = ids;
    ids = new Set(previous);
    for (const record of [...records, ...(unfolded || [])]) {
      for (const span of record.document?.personSpans || []) ids.add(span.entity_id);
    }
    const cutoff = at && ids.size ? new Date(at).toISOString() : null;
    const added = cutoff && !cutoffs.has(cutoff);
    if (added) cutoffs.add(cutoff);
    try {
      const page = project(records, maximum, at, speaker, unfolded);
      ids = new Set(page.references?.keys() ?? previous);
      if (added && !Object.keys(page.people || {}).length) cutoffs.delete(cutoff);
      return page;
    } catch (error) {
      if (added) cutoffs.delete(cutoff);
      ids = previous;
      throw error;
    }
  };
  return createMemorySearchSession({ ...options, answerProjection: projection });
}
