import { actorEntityId, executionEventSourceView, readReportedStateDraft, worldActorIdentity } from '@suzu-memory/upstream-core';

const requested = '(SELECT value FROM json_each(?))';
// A fallback can stop at the first witness. Fetch bodies in windows rather
// than materializing an entire linked history when the first window suffices.
const witnessWindow = 128;

// Rows and negative lookups are shared by replay, fitting attempts and the
// final render, never across connections, Agents or source snapshots.
function grouped(keys, load, keyOf, windowSize = Infinity, extraKeys) {
  const groups = new Map();
  const windows = new Map();
  return key => {
    if (!groups.has(key)) {
      if (!windows.has(key)) {
        if (!extraKeys?.has(key)) keys.add(key);
        let batch = [];
        for (const id of extraKeys ? keys.union(extraKeys) : keys) {
          if (groups.has(id) || windows.has(id)) continue;
          if (batch.length === windowSize) batch = [];
          batch.push(id);
          windows.set(id, batch);
        }
      }
      const batch = windows.get(key);
      for (const id of batch) {
        windows.delete(id);
        groups.set(id, []);
      }
      for (const row of load(JSON.stringify(batch))) groups.get(keyOf(row)).push(row);
    }
    return groups.get(key);
  };
}

export function projectionReader(repository, agentId, entities, cutoffs, sourceView) {
  const db = repository.database;
  const query = (sql, ...args) => db.prepare(sql).all(...args);
  const memories = new Set(), witnesses = new Set(), reports = new Set(), sources = new Set(), proposals = new Set();
  const actors = new Set();
  // Lexical candidates need labels, not the full history of every participant.
  const participants = new Set();
  const actorKey = (role, key) => JSON.stringify([role, key]);
  const bindings = grouped(entities, ids => query(`SELECT entity_id, actor_role, display_name FROM actor_entity_bindings
    WHERE agent_id=? AND entity_id IN ${requested} ORDER BY entity_id, actor_role, actor_key`, agentId, ids),
    row => row.entity_id, Infinity, participants);
  const byActor = grouped(actors, ids => query(`SELECT binding.* FROM json_each(?) actor
    CROSS JOIN actor_entity_bindings binding ON binding.agent_id=?
      AND binding.actor_role=json_extract(actor.value,'$[0]') AND binding.actor_key=json_extract(actor.value,'$[1]')`,
    ids, agentId), row => actorKey(row.actor_role, row.actor_key));
  const entityRows = grouped(entities, ids => query(`SELECT * FROM entities WHERE agent_id=? AND id IN ${requested}`,
    agentId, ids).map(row => ({ ...row, aliases: JSON.parse(row.aliases_json), metadata: JSON.parse(row.metadata_json) })),
    row => row.id, Infinity, participants);
  // The name-first index only constrains agent_id here. Use the (entity_id, name_key) primary key.
  const names = grouped(entities, ids => query(`SELECT entity_id, name_key FROM entity_names INDEXED BY sqlite_autoindex_entity_names_1
    WHERE agent_id=? AND entity_id IN ${requested} ORDER BY entity_id, name_key`, agentId, ids), row => row.entity_id);
  // A third-party fallback must not preload the entire conversation through
  // the user and agent bindings that accompany it on the same page.
  const candidates = new Set();
  const isHost = role => role === 'user' || role === 'agent';
  function includeCandidates() {
    for (const id of entities) {
      const entity = entityRows(id)[0];
      if (!entity || isHost(worldActorIdentity(entity)?.role)) continue;
      if (!bindings(id).some(row => isHost(row.actor_role) && row.display_name)) candidates.add(id);
    }
  }
  function visibleWitnesses(rows, key) {
    const view = sourceView ?? executionEventSourceView(reader, agentId);
    return rows.filter(row => {
      const id = row[key];
      if (view && !view.memoryIds.has(id)) return false;
      witnesses.add(id);
      memories.add(id);
      return true;
    });
  }
  const documents = new Set();
  const bodies = grouped(documents, ids => query(`SELECT id, title, content FROM memory_nodes
    WHERE agent_id=? AND id IN ${requested}`, agentId, ids), row => row.id, witnessWindow);
  const spans = grouped(candidates, ids => {
    const rows = query(`SELECT span.entity_id, span.memory_id, span.start_utf16, span.end_utf16, span.field
      FROM memory_person_spans span CROSS JOIN memory_nodes memory ON memory.id=span.memory_id
      WHERE span.agent_id=? AND span.entity_id IN ${requested} AND memory.agent_id=span.agent_id
        AND memory.status='active' AND memory.layer<>'provisional'
        AND memory.kind NOT IN ('utterance','topic','episode','topic_or_episode')`, agentId, ids);
    return visibleWitnesses(rows, 'memory_id').map(span => {
      documents.add(span.memory_id);
      return { ...span, get text() { return bodies(span.memory_id)[0][span.field]; } };
    });
  }, row => row.entity_id);
  const linked = grouped(candidates, ids => {
    const rows = query(`WITH selected AS (SELECT value AS id FROM json_each(?)), refs AS (
        SELECT s.entity_id, s.memory_id, 1 AS direct, '' AS actor_role, '' AS actor_key
        FROM selected CROSS JOIN memory_person_spans s ON s.agent_id=? AND s.entity_id=selected.id
        UNION
        SELECT l.entity_id, l.memory_id, 1 AS direct, '' AS actor_role, '' AS actor_key
        FROM selected CROSS JOIN memory_entities l ON l.entity_id=selected.id
        UNION
        SELECT b.entity_id, r.memory_id, 0 AS direct, r.actor_role, r.actor_key
        FROM selected CROSS JOIN actor_entity_bindings b ON b.agent_id=? AND b.entity_id=selected.id
          CROSS JOIN memory_actor_roles r ON r.agent_id=b.agent_id AND r.actor_role=b.actor_role AND r.actor_key=b.actor_key
      ) SELECT refs.entity_id, m.id, (m.kind = 'utterance') AS is_utterance,
          MAX(refs.direct) AS has_direct,
          json_group_array(CASE WHEN refs.direct = 0 THEN json_array(refs.actor_role, refs.actor_key) END) AS actor_refs
        FROM refs CROSS JOIN memory_nodes m ON m.id=refs.memory_id
        WHERE m.agent_id=? AND m.status='active' AND m.layer<>'provisional'
        GROUP BY refs.entity_id, m.id
        ORDER BY refs.entity_id, is_utterance ASC, m.id ASC`, ids, agentId, agentId, agentId);
    return visibleWitnesses(rows, 'id');
  }, row => row.entity_id);

  const nodes = grouped(memories, ids => {
    const rows = query(`SELECT id, agent_id, status, layer, reality, world_id, world_frame, known_at, recorded_at,
      subject_role, subject_key, representation_layer, state_family, temporal_state, state_scope_key,
      valid_from, valid_to, CASE WHEN state_family IN ('identity','relationship') THEN metadata_json
        ELSE json_object('eventSourceErased',json_extract(metadata_json,'$.eventSourceErased'),
          'eventSource',json(COALESCE(json_extract(metadata_json,'$.eventSource'),json_extract(metadata_json,'$.eventMetadata.eventSource'))),
          'provisional',json_extract(metadata_json,'$.provisional'),
          'stateAnalysisDraft',json_extract(metadata_json,'$.stateAnalysisDraft'),
          'reportedStateSuspendedStatus',json_extract(metadata_json,'$.reportedStateSuspendedStatus'),
          'reportedStateProposalId',json_extract(metadata_json,'$.reportedStateProposalId')) END AS metadata_json
      FROM memory_nodes WHERE agent_id=? AND id IN ${requested}`, agentId, ids);
    for (const row of rows) {
      row.metadata = JSON.parse(row.metadata_json);
      if (row.metadata.reportedStateProposalId) proposals.add(row.metadata.reportedStateProposalId);
      if (!reports.has(row.id)) continue;
      const draft = readReportedStateDraft(row);
      for (const id of [draft.holderEntityId, draft.counterpart?.entityId, draft.samePerson?.entityId]) if (id) entities.add(id);
      for (const [role, key] of [[row.subject_role, row.subject_key], [draft.counterpart?.role, draft.counterpart?.key]]) {
        if (!role || !key) continue;
        actors.add(actorKey(role, key));
        entities.add(actorEntityId(agentId, role, key, row));
      }
    }
    return rows;
  }, row => row.id, witnessWindow);
  const owners = grouped(proposals, ids => query(`SELECT id, review_state, result_memory_id AS resultMemoryId
    FROM memory_reported_state_proposals INDEXED BY memory_reported_state_proposals_id_agent
    WHERE agent_id=? AND id IN ${requested}`, agentId, ids), row => row.id);

  // The pinned core issues these reads directly on database.prepare. Keep
  // its fact eligibility, evidence version and supplementary-source clauses
  // intact; widen only the lookup keys and group the resulting rows.
  const statements = new Map();
  function prepare(sql) {
    if (statements.has(sql)) return statements.get(sql);
    const text = sql.trim();
    let statement;
    if (text.startsWith('SELECT memory_id, field, start_utf16, end_utf16, entity_id') && text.includes('json_each(?)')) {
      statement = { all(ids) {
        const rows = query(sql, ids);
        for (const row of rows) participants.add(row.entity_id);
        return rows;
      } };
    } else if (text.startsWith('SELECT name_key FROM entity_names ')) {
      statement = { all: (_, id) => {
        if (!candidates.has(id)) includeCandidates();
        return names(id);
      } };
    } else if (text.startsWith('SELECT span.memory_id, span.start_utf16,')) {
      statement = { iterate: (_, id) => spans(id) };
    } else if (text.startsWith("SELECT memory.id, (memory.kind = 'utterance') AS is_utterance")) {
      const excludeUtterances = text.includes("memory.kind<>'utterance'");
      statement = { iterate: (_, id) => excludeUtterances ? linked(id).filter(row => !row.is_utterance) : linked(id) };
    } else if (text.startsWith('WITH requested AS') && text.includes('SELECT fact.*')) {
      const scopes = new Map();
      // Evaluate every historical cutoff against the same indexed candidates.
      // The world predicate and temporal boundaries still come from core.
      const dated = sql.includes('node.valid_to>?');
      const batch = dated ? sql.replace('WITH requested AS', 'WITH cutoffs AS (SELECT value FROM json_each(?)), requested AS')
        .replace('SELECT fact.*', 'SELECT cutoff.value AS cutoff, fact.*')
        .replace('WHERE fact.agent_id=?', 'CROSS JOIN cutoffs cutoff WHERE fact.agent_id=?')
        .replace('<=?', '<=cutoff.value').replace('node.valid_to>?', 'node.valid_to>cutoff.value') : sql;
      statement = { all(input, ...args) {
        const cutoff = dated ? args.splice(-2)[0] : null;
        const key = JSON.stringify(args);
        let scope = scopes.get(key);
        const selected = new Set(JSON.parse(input));
        if (!scope || [...selected].some(id => !scope.ids.has(id))) {
          const ids = new Set([...entities, ...selected]);
          const rows = query(batch, ...(dated ? [JSON.stringify([...cutoffs])] : []), JSON.stringify([...ids]), ...args);
          for (const row of rows) {
            reports.add(row.source_memory_id);
            memories.add(row.source_memory_id);
            entities.add(row.holder_entity_id);
            if (row.counterpart_entity_id) entities.add(row.counterpart_entity_id);
          }
          scope = { ids, byCutoff: Map.groupBy(rows, row => row.cutoff ?? null) };
          scopes.set(key, scope);
        }
        return (scope.byCutoff.get(cutoff) || []).filter(row =>
          selected.has(row.holder_entity_id) || selected.has(row.counterpart_entity_id));
      } };
    } else if (text.startsWith('SELECT source.id,') && text.includes('AS recorded_version')) {
      const batch = sql.replace('SELECT source.id,', 'SELECT link.memory_id AS report_id, source.id,')
        .replace('WHERE link.memory_id=?', 'WHERE link.memory_id IN ' + requested)
        .replace('GROUP BY source.id,', 'GROUP BY link.memory_id, source.id,');
      const evidence = [0, 1].map(flag => grouped(reports, ids => {
        const rows = query(batch, agentId, ids, flag);
        for (const row of rows) sources.add(row.id);
        return rows;
      }, row => row.report_id));
      statement = { iterate: (_, id, flag) => evidence[flag](id).map(({ report_id, ...source }) => source) };
    } else if (text.startsWith('SELECT source.*, link.relation,')) {
      const columns = `source.id, source.lifecycle, source.known_at, source.occurred_at, source.recorded_at,
        source.content, json_object('eventSourceErased',json_extract(source.metadata_json,'$.eventSourceErased'),
          'eventSource',json(COALESCE(json_extract(source.metadata_json,'$.eventSource'),json_extract(source.metadata_json,'$.eventMetadata.eventSource')))) AS metadata_json`;
      const batch = sql.replace('SELECT source.*', 'SELECT link.memory_id AS witness_id, ' + columns)
        .replace('SELECT source.*,', 'SELECT state.id, ' + columns + ',')
        .replace('JOIN memory_edges AS edge', 'JOIN memory_edges AS edge INDEXED BY memory_edges_from')
        .replace('WHERE link.memory_id = ?', 'WHERE link.memory_id IN ' + requested)
        .replace('WHERE state.id = ?', 'WHERE state.id IN ' + requested);
      let evidence;
      statement = { all(id, provenance) {
        evidence ??= grouped(witnesses, ids => {
          const rows = query(batch, ids, provenance, ids);
          for (const row of rows) sources.add(row.id);
          return rows;
        }, row => row.witness_id, witnessWindow);
        return evidence(id);
      } };
    } else if (text.startsWith('SELECT 1 FROM source_records source') && text.includes('utterance.content = source.content')) {
      const batch = sql.replace('SELECT 1 FROM source_records', 'SELECT source.id FROM source_records')
        .replace('FROM source_records source', 'FROM source_records source INDEXED BY source_records_id_agent')
        .replace('source.id = ?', 'source.id IN ' + requested);
      const current = grouped(sources, ids => query(batch, agentId, ids), row => row.id);
      statement = { get: (_, id) => current(id)[0] };
    } else return db.prepare(sql);
    statements.set(sql, statement);
    return statement;
  }

  const reader = Object.assign(Object.create(repository), {
    database: {
      prepare,
      exec: sql => db.exec(sql),
      get isTransaction() { return db.isTransaction; },
    },
    getEntity: (_, id) => entityRows(id)[0],
    getMemory: id => nodes(id)[0],
    getReportedStateProposal: (_, id) => owners(id)[0],
    listActorEntityBindings: (_, { entityId }) => bindings(entityId),
    getActorEntityBinding: ({ actorRole, actorKey: key }) => byActor(actorKey(actorRole, key))[0],
  });
  return reader;
}
