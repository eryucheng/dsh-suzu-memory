import * as core from '@suzu-memory/upstream-core';
import { projectionReader } from './projection-reader.mjs';

export * from '@suzu-memory/upstream-core';

// The retriever creates its own read transaction (also in worker threads).
// Capture its base repository before the source proxy binds methods to it.
// Only that transaction's source view can opt into these batched reads.
const retrievals = new WeakMap();
const entityReaders = new WeakMap();

export function createEventSourceView(repository, scope, agentId) {
  const view = core.createEventSourceView(repository, scope, agentId);
  const entities = new Set(), cutoffs = new Set();
  retrievals.set(view, {
    agentId, entities, cutoffs, repository,
    reader: projectionReader(repository, agentId, entities, cutoffs, view),
  });
  return view;
}

function forProjection(repository, agentId, options, ids) {
  const batch = retrievals.get(options?.sourceView);
  if (!batch || batch.agentId !== agentId || batch.repository === repository
    || batch.repository.database !== repository.database) return repository;
  for (const id of ids) batch.entities.add(id);
  if (options.at != null) batch.cutoffs.add(new Date(options.at).toISOString());
  entityReaders.set(repository, batch);
  return batch.reader;
}

export function listObservedPersonNames(repository, agentId, entities, options) {
  const reader = forProjection(repository, agentId, options, entities.map(entity => entity.id));
  return core.listObservedPersonNames(reader, agentId, entities, options);
}

export function createPersonFactView(repository, agentId, ids, options) {
  const reader = forProjection(repository, agentId, options, ids);
  return core.createPersonFactView(reader, agentId, ids, options);
}

export function personEntity(repository, agentId, id, world) {
  const batch = entityReaders.get(repository);
  const reader = batch?.agentId === agentId && batch.entities.has(id) ? batch.reader : repository;
  return core.personEntity(reader, agentId, id, world);
}

export function projectIndexedParticipantTexts(repository, agentId, memories, projections) {
  const batch = entityReaders.get(repository);
  return core.projectIndexedParticipantTexts(batch?.agentId === agentId ? batch.reader : repository,
    agentId, memories, projections);
}
