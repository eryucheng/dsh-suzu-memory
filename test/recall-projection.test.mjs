import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { MemoryRepository, openMemoryDatabase, withEventSourceExecution } from '@suzu-memory/core';
import { createMemorySearchSession, createMemoryService } from '@suzu-memory/service';
import { createDshSearchSession } from '../src/recall-projection.mjs';
import { temporary } from './helpers.mjs';

const agentId = 'conversation';
const scope = { agentId, owner: 'deepseek-harness', eventUpperBound: 1, clears: [] };
const names = ['程砚', '顾言', '顾清', '沈柚', '秦川', '程岚', '许昭', '铃音'];

function fixture(t, path = ':memory:') {
  const db = openMemoryDatabase(path);
  t.after(() => db.close());
  let statements = 0;
  const prepare = db.prepare.bind(db);
  db.prepare = sql => {
    const statement = prepare(sql);
    for (const method of ['get', 'iterate', 'all']) {
      const execute = statement[method].bind(statement);
      statement[method] = (...args) => {
        statements++;
        return execute(...args);
      };
    }
    return statement;
  };
  const repository = new MemoryRepository(db);
  async function measured(session, query) {
    statements = 0;
    const result = await session.execute({ query });
    return { result, count: statements };
  }
  function person(name) {
    return repository.upsertEntity({ agentId, kind: 'person', canonicalName: name });
  }
  function document(people, literal = false) {
    return { text: people.map(person => literal ? person.canonical_name : '人物').join(''),
      personSpans: people.map(({ id }, i) => ({ start_utf16: 2 * i, end_utf16: 2 * i + 2, entity_id: id })) };
  }
  function sourceFor(id, content, occurredAt = new Date().toISOString()) {
    const eventSource = { version: 1, owner: scope.owner, recipientAgentId: agentId, eventId: id,
      spaceId: agentId, commitSequence: 1, eventType: 'message.created',
      sender: { kind: 'local-user', id: 'user' }, topology: { kind: 'space' } };
    const { event } = repository.appendInputEvent({ agentId, externalId: id, protocolVersion: 2,
      actorRole: 'user', actorKey: 'user', eventType: eventSource.eventType, occurredAt,
      content: { text: content }, metadata: { eventSource } });
    return repository.upsertSource({ agentId, externalId: id, sourceKind: 'conversation_turn', content,
      occurredAt, knownAt: occurredAt, metadata: { inputEventIds: [event.id] } });
  }
  function witness(id, people, content, literal = false) {
    repository.upsertMemory({ id, agentId, kind: 'event', layer: 'episodic', content: document(people, literal) });
    repository.linkSource(id, sourceFor(id, content).id);
  }
  function session(people, create = createDshSearchSession, sourceScope = scope, at, world) {
    const result = create({ maximumSearches: Infinity, searchOptions: { sourceScope }, memory: {
      agentId, withRepository: (read, options) => withEventSourceExecution(repository, () => read(repository), options),
      search(query) {
        const doc = document(typeof people === 'function' ? people(query) : people);
        return { status: 'ready', personAt: typeof at === 'function' ? at(query) : at,
          records: [{ memoryId: query, text: doc.text, document: doc, world }] };
      },
    } });
    t.after(() => result.close());
    return result;
  }
  return { repository, person, witness, sourceFor, session, measured };
}

test('service search batches missing name evidence in entity routing and initial rendering', async t => {
  const memory = createMemoryService({ agentId, dataRoot: temporary() });
  t.after(() => memory.close());
  memory.initialize();
  const { repository, person, witness, sourceFor } = fixture(t, memory.paths.databasePath);
  const people = names.map(person);
  const topics = new Map([['北极星', people], ['长江桥', people.slice(0, 1)]]);
  for (const [title, members] of topics) {
    const text = title + '人物'.repeat(members.length);
    const personSpans = members.map(({ id }, i) => ({
      entity_id: id, start_utf16: title.length + 2 * i, end_utf16: title.length + 2 * i + 2,
    }));
    repository.upsertMemory({ id: title, agentId, kind: 'event', layer: 'episodic',
      content: { text, personSpans }, title });
    repository.linkSource(title, sourceFor(title, title).id);
  }
  witness('a', people, '青港');
  const prepare = DatabaseSync.prototype.prepare;
  const calls = new Map();
  t.mock.method(DatabaseSync.prototype, 'prepare', function(sql) {
    const statement = prepare.call(this, sql);
    for (const method of ['get', 'iterate', 'all']) {
      const execute = statement[method].bind(statement);
      statement[method] = (...args) => {
        calls.set(this, (calls.get(this) ?? 0) + 1);
        return execute(...args);
      };
    }
    return statement;
  });
  async function search(query, execution = 'inline', sourceScope = scope) {
    return memory.search(query, { sourceScope, persistTrace: false,
      options: { execution, maximumContextMemories: 1 } });
  }
  // Count executions across the service and its independently opened read connections.
  async function measure(query) {
    calls.clear();
    const result = await search(query);
    assert.ok(calls.size > 1);
    if (topics.has(query)) {
      assert.equal(result.status, 'ready');
      assert.ok(result.context.endsWith(query + '人物'.repeat(topics.get(query).length)));
    } else assert.equal(result.status, 'no-match');
    return [...calls.values()].reduce((total, count) => total + count, 0);
  }
  const route = names.join('、');
  // Compare warm reads; adding witnesses invalidates the retrieval caches.
  await search(route);
  const routing = await measure(route);
  const single = await measure(names[0]);
  assert.ok(routing <= single, routing + ' statements vs ' + single);
  await search('长江桥');
  const onePerson = await measure('长江桥');
  const rendering = await measure('北极星');
  assert.ok(rendering <= onePerson, rendering + ' statements vs ' + onePerson);
  for (const [start, end, extra] of [[0, 36, 0], [36, 160, 8]]) {
    repository.transaction(() => {
      for (let i = start; i < end; i++) witness('b' + i, people, '青港' + i);
    });
    await search(route);
    for (const [query, baseline] of [[route, routing], ['北极星', rendering]]) {
      const count = await measure(query);
      assert.ok(count <= baseline + extra, query + ': ' + count + ' statements vs ' + baseline);
    }
  }
  witness('z', people, route);
  assert.equal((await search(route)).status, 'ready');
  for (const mode of ['inline', 'worker']) {
    assert.ok((await search('北极星', mode)).context.endsWith(names.join('')));
  }
  assert.equal((await search(route, 'inline', { ...scope, eventUpperBound: 0 })).status, 'no-match');
  repository.setMemoryDeleted({ agentId, memoryId: 'z' });
  await measure('北极星');
});

test('recall batches people and missing-name witnesses across pages and detects withdrawn evidence', async t => {
  const { person, witness, session, measured, repository } = fixture(t);
  const people = names.map(person);
  witness('a', people, '青港');
  const single = session(people.slice(0, 1));
  const { result: first, count: budget } = await measured(single, 'first');
  assert.doesNotMatch(first.text, /程砚/);
  assert.ok(budget > 0);
  for (let i = 0; i < 40; i++) witness('b' + i, people, '北极星计划 ' + i);
  witness('z', people, names.join('、'));
  const many = session(people);
  for (let page = 0; page < 6; page++) {
    const { result, count } = await measured(many, 'page' + page);
    assert.equal(result.evidenceBody, '记忆编号：m' + (page + 1) + '\n' + names.join(''));
    assert.ok(count <= budget, 'Expected at most ' + budget + ' statements, got ' + count);
  }
  const successive = session(query => [people[Number(query)]], createDshSearchSession, undefined,
    query => Date.now() + (Number(query) + 1) * 1000);
  for (const [index, name] of names.entries()) {
    const { result, count } = await measured(successive, String(index));
    assert.ok(result.evidenceBody.endsWith(name));
    assert.ok(count <= budget, 'Replay exceeded the single-page SQL count: ' + count);
  }
  const hidden = session(people, createDshSearchSession, { ...scope, eventUpperBound: 0 });
  assert.doesNotMatch((await hidden.execute({ query: 'hidden' })).text, /顾言/);
  const otherWorld = session(people, createDshSearchSession, scope, undefined,
    { reality: 'fictional', worldId: 'story', worldFrame: 'fictional' });
  await assert.rejects(otherWorld.execute({ query: 'story' }), RangeError);
  repository.setMemoryDeleted({ agentId, memoryId: 'z' });
  await assert.rejects(many.execute({ query: 'next' }), { code: 'MEMORY_PERSON_VIEW_CHANGED' });
  await assert.rejects(successive.execute({ query: '0', personRefs: ['P1'] }), { code: 'MEMORY_PERSON_VIEW_CHANGED' });
});

test('direct name spans and dated identity facts match scoped engine rendering', async t => {
  const { person, witness, sourceFor, session, repository, measured } = fixture(t);
  const host = repository.ensureActorEntity({ agentId, actorRole: 'user', actorKey: 'user', displayName: 'User' }).entity;
  const people = [host, person('顾言')];
  witness('direct', people.slice(1), '顾言在青港。', true);
  const day = '2026-03-01T00:00:00Z';
  const source = sourceFor('name', '我叫程砚。', day);
  repository.upsertMemory({ id: 'name', agentId, kind: 'fact', layer: 'semantic', stateFamily: 'identity',
    representationLayer: 'reported', temporalState: 'current', subjectRole: 'user', subjectKey: 'user',
    content: source.content, knownAt: day, recordedAt: day, validFrom: day,
    metadata: { reportedStateDraft: { identityClaim: { identityField: 'name', valueText: '程砚' } } } });
  repository.linkSource('name', source.id, 'reported_state_create', { authority: 'subject_firsthand' });
  const after = Math.max(Date.now(), Date.parse(day)) + 1000;
  for (const at of [Date.parse('2026-02-01'), after]) {
    const read = create => session(people, create, undefined, at).execute({ query: 'names' });
    const result = await read(createDshSearchSession);
    assert.deepEqual(result, await read(createMemorySearchSession));
    assert.equal(result.evidenceBody.includes('程砚'), at >= Date.parse(day));
  }
  const dated = session(people, createDshSearchSession, undefined, query => after + Number(query));
  const first = await measured(dated, '1');
  const next = await measured(dated, '2');
  assert.equal(next.result.evidenceBody, '记忆编号：m2\n程砚顾言');
  assert.equal(next.count, first.count);
  const mixed = session(people, createDshSearchSession, scope,
    query => query === 'before' ? Date.parse('2026-02-01') : after);
  assert.doesNotMatch((await mixed.execute({ query: 'before' })).text, /程砚/);
  assert.match((await mixed.execute({ query: 'after' })).evidenceBody, /程砚/);
});
