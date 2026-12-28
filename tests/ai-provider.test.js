import test from 'node:test';
import assert from 'node:assert/strict';
import { generateFAQAnswer, isAIProviderConfigured, AI_LIMITS } from '../src/lib/ai-provider.js';

const environment = { OPENAI_API_KEY: 'sk-test-not-a-real-key-123456789012345', OPENAI_MODEL: 'gpt-6-luna' };

test('AI provider requires explicit credentials and a configured model', () => {
  assert.equal(isAIProviderConfigured(environment), true);
  assert.equal(isAIProviderConfigured({ OPENAI_API_KEY: '', OPENAI_MODEL: 'gpt-6-luna' }), false);
  assert.equal(isAIProviderConfigured({ OPENAI_API_KEY: environment.OPENAI_API_KEY, OPENAI_MODEL: '' }), false);
});

test('FAQ requests send only approved knowledge and the member question', async () => {
  let request;
  const answer = await generateFAQAnswer({
    knowledge: 'Server rules: be respectful. Support is available in #help.',
    question: 'Where can I get support?',
    environment,
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return { ok: true, json: async () => ({ output_text: 'Use #help for support.' }) };
    },
  });
  assert.equal(answer, 'Use #help for support.');
  assert.equal(request.url, 'https://api.openai.com/v1/responses');
  assert.equal(request.body.model, 'gpt-6-luna');
  assert.match(request.body.input, /Server rules/);
  assert.match(request.body.input, /Where can I get support/);
  assert.equal(request.body.max_output_tokens, 350);
  assert.equal(request.options.headers.Authorization, 'Bearer ' + environment.OPENAI_API_KEY);
});

test('FAQ provider rejects oversized input and handles provider errors without leaking response bodies', async () => {
  await assert.rejects(() => generateFAQAnswer({ knowledge: 'x'.repeat(5001), question: 'Hi', environment }), /empty or too large/);
  await assert.rejects(() => generateFAQAnswer({ knowledge: 'Approved FAQ', question: 'x'.repeat(501), environment }), /1–500/);
  await assert.rejects(() => generateFAQAnswer({
    knowledge: 'Approved FAQ', question: 'Hi', environment,
    fetchImpl: async () => ({ ok: false, status: 429 }),
  }), /rate limit/);
});

test('AI usage limits remain conservative', () => {
  assert.equal(AI_LIMITS.guildRequestsPerUtcDay, 20);
  assert.equal(AI_LIMITS.userRequestsPerUtcDay, 5);
});
