import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_PERSONAS,
  INITIAL_MEMORIES,
  getMemoriesForPersona,
  buildContextPrompt,
  validateAndParseMemoryJson,
  generateSimulatedResponse,
  profileToPersona,
  extractFactsHeuristic
} from './personaLogic.js';
import { Profile } from '../types/index.js';

test('initial personas contain exactly the 3 required personas in order', () => {
  assert.equal(INITIAL_PERSONAS.length, 3);
  assert.equal(INITIAL_PERSONAS[0].id, 'work_code');
  assert.equal(INITIAL_PERSONAS[0].name, 'Work & Code');
  assert.equal(INITIAL_PERSONAS[1].id, 'daily_life');
  assert.equal(INITIAL_PERSONAS[1].name, 'Daily Life');
  assert.equal(INITIAL_PERSONAS[2].id, 'creative_writing');
  assert.equal(INITIAL_PERSONAS[2].name, 'Creative Writing');
});

test('getMemoriesForPersona isolates memories strictly without global if linkGlobal is false', () => {
  const workMemories = getMemoriesForPersona(INITIAL_MEMORIES, 'work_code', false);
  assert.ok(workMemories.length > 0);
  assert.ok(workMemories.every((m) => m.personaId === 'work_code'));
  assert.equal(workMemories.some((m) => m.personaId === 'global'), false);
  assert.equal(workMemories.some((m) => m.personaId === 'creative_writing'), false);
});

test('getMemoriesForPersona includes global memories when linkGlobal is true', () => {
  const workWithGlobal = getMemoriesForPersona(INITIAL_MEMORIES, 'work_code', true);
  const globalCount = INITIAL_MEMORIES.filter((m) => m.personaId === 'global').length;
  const workOnlyCount = INITIAL_MEMORIES.filter((m) => m.personaId === 'work_code').length;

  assert.equal(workWithGlobal.length, workOnlyCount + globalCount);
  assert.ok(workWithGlobal.some((m) => m.personaId === 'global'));
});

test('buildContextPrompt formats context memories and strict boundaries', () => {
  const persona = INITIAL_PERSONAS[0];
  const mems = getMemoriesForPersona(INITIAL_MEMORIES, persona.id, true);
  const prompt = buildContextPrompt(persona, mems, true);

  assert.ok(prompt.includes('ISOLATED CONTEXT MEMORIES'));
  assert.ok(prompt.includes('LINKED GLOBAL MEMORIES'));
  assert.ok(prompt.includes('Stack: React, Next.js, Firebase & Gemini 1.5 Flash'));
});

test('validateAndParseMemoryJson parses valid array and normalizes keys', () => {
  const sampleJson = JSON.stringify([
    {
      content: 'Custom rule for testing',
      category: 'constraint',
      personaId: 'work_code'
    }
  ]);

  const result = validateAndParseMemoryJson(sampleJson);
  assert.equal(result.success, true);
  assert.equal(result.data?.length, 1);
  assert.equal(result.data?.[0].content, 'Custom rule for testing');
  assert.equal(result.data?.[0].category, 'constraint');
});

test('validateAndParseMemoryJson handles invalid JSON gracefully', () => {
  const result = validateAndParseMemoryJson('INVALID_JSON');
  assert.equal(result.success, false);
  assert.ok(result.error);
});

test('generateSimulatedResponse generates clean markdown without dumping raw memory text', () => {
  const persona = INITIAL_PERSONAS[0]; // work_code
  const mems = getMemoriesForPersona(INITIAL_MEMORIES, persona.id, false);
  const response = generateSimulatedResponse(persona, 'Analyze state pattern', mems);

  // Response contains clean markdown and code block, without echoing "• [stack]" raw dumps
  assert.ok(response.includes('Architecture Assessment'));
  assert.ok(response.includes('```typescript'));
  assert.equal(response.includes('#### **Applied Persona Context:**'), false);
});

test('profileToPersona converts dynamic profile to valid Persona interface', () => {
  const mockProfile: Profile = {
    id: 'prof_test_123',
    name: 'Research & AI',
    emoji: '🔬',
    createdAt: new Date().toISOString()
  };

  const persona = profileToPersona(mockProfile);
  assert.equal(persona.id, 'prof_test_123');
  assert.equal(persona.name, 'Research & AI');
  assert.equal(persona.emoji, '🔬');
  assert.ok(persona.systemPrompt.includes('Research & AI'));
  assert.ok(persona.suggestedPrompts.length > 0);
});

test('extractFactsHeuristic extracts tech stack and preferences from user message', () => {
  const userMsg = 'We use React, Vite, and FastAPI. Also I prefer concise TypeScript code.';
  const facts = extractFactsHeuristic(userMsg, []);

  assert.ok(facts.length >= 2);
  const stackFact = facts.find((f) => f.category === 'stack');
  const prefFact = facts.find((f) => f.category === 'preference');

  assert.ok(stackFact);
  assert.ok(stackFact!.content.includes('React, Vite, and FastAPI'));
  assert.ok(prefFact);
  assert.ok(prefFact!.content.includes('concise TypeScript code'));
});

test('extractFactsHeuristic avoids duplicating already existing memories', () => {
  const userMsg = 'We use React and Tailwind.';
  const existing = ['Tech Stack: React and Tailwind.'];
  const facts = extractFactsHeuristic(userMsg, existing);

  assert.equal(facts.length, 0);
});

test('extractFactsHeuristic returns empty on generic conversational chit-chat', () => {
  const userMsg = 'Can you help me understand how quicksort works in computer science?';
  const facts = extractFactsHeuristic(userMsg, []);

  assert.equal(facts.length, 0);
});

test('validateAndParseMemoryJson sanitizes malicious HTML and script tags', () => {
  const maliciousJson = JSON.stringify([
    {
      content: '<script>alert("xss")</script>Use React 19 and <img src=x onerror=alert(1)> Tailwind.',
      category: 'stack'
    }
  ]);

  const result = validateAndParseMemoryJson(maliciousJson);
  assert.equal(result.success, true);
  assert.ok(result.data);
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].content.includes('<script>'), false);
  assert.equal(result.data[0].content.includes('<img'), false);
  assert.equal(result.data[0].content.includes('alert('), false);
  assert.ok(result.data[0].content.includes('Use React 19 and  Tailwind.'));
});

test('validateAndParseMemoryJson guards against prototype pollution attacks', () => {
  const pollutionJson = '[{"__proto__": {"admin": true}, "content": "Valid stack detail", "category": "stack"}]';
  const result = validateAndParseMemoryJson(pollutionJson);
  assert.equal(result.success, false);
});

test('validateAndParseMemoryJson rejects oversized JSON payload > 1MB', () => {
  const oversized = 'a'.repeat(1024 * 1024 + 10);
  const result = validateAndParseMemoryJson(oversized);
  assert.equal(result.success, false);
  assert.ok(result.error?.includes('1MB'));
});
