import { expect, test } from "bun:test";
import { resolve } from "node:path";

function check(script: string) {
  const result = Bun.spawnSync({
    cmd: [
      process.execPath,
      "--no-env-file",
      "--eval",
      `
      import { strict as assert } from 'node:assert';
      const { streamChat } = await import('./src/lib/model-api.ts');
      const { ChatError } = await import('./src/lib/chat-errors.ts');
      const messages = [{ role: 'user', content: 'How do I water tomatoes?' }];
      ${script}
    `,
    ],
    cwd: resolve(import.meta.dir, ".."),
    env: { ...process.env, VITE_BACKEND: "fastapi", VITE_MODEL_API_URL: "https://advisor.invalid" },
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(new TextDecoder().decode(result.stderr)).toBe("");
  expect(result.exitCode).toBe(0);
}

test("FastAPI SSE emits content and requires a terminal marker", () => {
  check(`
    let pieces = '';
    globalThis.fetch = async () => new Response(
      'data: {"choices":[{"delta":{"content":"Hello"}}]}\\n\\n' +
      'data: {"choices":[{"delta":{"content":" farmer"}}]}\\n\\n' +
      'data: [DONE]\\n\\n', { headers: { 'content-type': 'text/event-stream' } });
    const reply = await streamChat(messages, 'en', {}, piece => pieces += piece);
    assert.equal(reply, 'Hello farmer');
    assert.equal(pieces, 'Hello farmer');
  `);
});

test("incomplete messages are kept for display but excluded from REST model history", () => {
  check(`
    let sent;
    globalThis.fetch = async (url, init) => {
      sent = JSON.parse(init.body);
      return new Response('data:{"choices":[{"delta":{"content":"Fresh answer"}}]}\\n\\ndata:[DONE]\\n\\n',
        {headers:{'content-type':'text/event-stream'}});
    };
    await streamChat([
      {role:'user',content:'Old question'},
      {role:'assistant',content:'Partial answer',incomplete:true},
      {role:'user',content:'New question'},
    ], 'en', {}, () => {});
    assert.deepEqual(sent.messages, [
      {role:'user',content:'Old question'},
      {role:'user',content:'New question'},
    ]);
  `);
});

test("FastAPI parses fragmented Bengali UTF-8, data without a space, and final lines without newlines", () => {
  check(`
    const bytes = new TextEncoder().encode('data:{"choices":[{"delta":{"reasoning":"hidden"}}]}\\r\\n\\r\\n' +
      'data:{"choices":[{"delta":{"content":"পাতা পরীক্ষা করুন।"}}]}\\r\\n\\r\\ndata:[DONE]');
    let pieces = '';
    let sent;
    globalThis.fetch = async (url, init) => {
      sent = {url, init};
      return new Response(new ReadableStream({start(controller) {
        for (let i = 0; i < bytes.length; i += 2) controller.enqueue(bytes.slice(i, i + 2));
        controller.close();
      }}), {headers: {'content-type': 'text/event-stream; charset=utf-8'}});
    };
    assert.equal(await streamChat(messages, 'bn', {farmer:{district:'Dhaka'}}, piece => pieces += piece), 'পাতা পরীক্ষা করুন।');
    assert.equal(pieces, 'পাতা পরীক্ষা করুন।');
    assert.equal(sent.url, 'https://advisor.invalid/chat/stream');
    assert.equal(JSON.parse(sent.init.body).lang, 'bn');
    assert.equal(sent.init.cache, 'no-store');
    assert(sent.init.signal instanceof AbortSignal);
  `);
});

test("FastAPI finish reason ends reads promptly and length limits remain incomplete", () => {
  check(`
    let cancelled = false;
    globalThis.fetch = async () => new Response(new ReadableStream({start(controller) {
      controller.enqueue(new TextEncoder().encode('data:{"choices":[{"delta":{"content":"Inspect leaves."},"finish_reason":"stop"}]}\\n\\n'));
    }, cancel() { cancelled = true; }}), {headers: {'content-type':'text/event-stream'}});
    assert.equal(await streamChat(messages, 'en', {}, () => {}), 'Inspect leaves.');
    assert.equal(cancelled, true);
    globalThis.fetch = async () => new Response('data:{"choices":[{"delta":{"content":"Inspect"},"finish_reason":"length"}]}\\n\\n',
      {headers: {'content-type':'text/event-stream'}});
    await assert.rejects(streamChat(messages, 'en', {}, () => {}), e => e.code === 'interrupted');
  `);
});

test("FastAPI errors, HTML, malformed events, empty replies and network failures never become replies", () => {
  check(`
    for (const [body, options, code] of [
      ['rate limited', {status:429}, 'rate_limit'],
      ['private details', {status:503}, 'unavailable'],
      ['<!doctype html><p>Vite fallback</p>', {headers:{'content-type':'text/html'}}, 'invalid_response'],
      ['data:broken\\n\\n', {headers:{'content-type':'text/event-stream'}}, 'invalid_response'],
      ['data:{"choices":[{"delta":{"content":42}}]}\\n\\n', {headers:{'content-type':'text/event-stream'}}, 'invalid_response'],
      ['data:[DONE]\\n\\n', {headers:{'content-type':'text/event-stream'}}, 'unavailable'],
    ]) {
      globalThis.fetch = async () => new Response(body, options);
      await assert.rejects(streamChat(messages, 'en', {}, () => {}), e => e instanceof ChatError && e.code === code);
    }
    globalThis.fetch = async () => { throw new TypeError('network disconnected'); };
    await assert.rejects(streamChat(messages, 'en', {}, () => {}), TypeError);
  `);
});

function checkSpace(script: string) {
  const result = Bun.spawnSync({
    cmd: [
      process.execPath,
      "--no-env-file",
      "--eval",
      `
      import { strict as assert } from 'node:assert';
      import { mock } from 'bun:test';
      let calls = 0;
      let events = [];
      let holdOpen = false;
      let connectOptions;
      let submittedData;
      let holdConnect = false;
      mock.module('@gradio/client', () => ({ Client: {connect: async (_url, options) => {
        connectOptions = options;
        if (holdConnect) return new Promise(() => {});
        return {submit: (_endpoint, data) => {
          submittedData = data;
          calls++;
          const iterator = (async function* () { yield* events; if (holdOpen) await new Promise(() => {}); })();
          iterator.cancel = async () => {};
          return iterator;
        }};
      }}}));
      const nativeTimeout = globalThis.setTimeout;
      globalThis.setTimeout = (fn, ms, ...args) => nativeTimeout(fn, ms === 4000 ? 0 : ms, ...args);
      const { streamChat } = await import('./src/lib/space-client.ts');
      const { ChatError } = await import('./src/lib/chat-errors.ts');
      const messages = [{role:'user',content:'Check my tomatoes'}];
      ${script}
    `,
    ],
    cwd: resolve(import.meta.dir, ".."),
    env: { ...process.env, VITE_SPACE_URL: "https://space.invalid" },
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(new TextDecoder().decode(result.stderr)).toBe("");
  expect(result.exitCode).toBe(0);
}

test("Space subscribes to failures and emits cumulative snapshots once in both languages", () => {
  checkSpace(`
    for (const answer of ['Inspect leaves.', 'পাতা পরীক্ষা করুন।']) {
      events = [{type:'data',data:[answer.slice(0,3)]}, {type:'data',data:[answer]}, {type:'status',stage:'complete'}];
      let rendered = '';
      assert.equal(await streamChat(messages, 'en', {}, piece => rendered += piece), answer);
      assert.equal(rendered, answer);
    }
    assert.deepEqual(connectOptions.events, ['data','status']);
  `);
});

test("incomplete messages are excluded from folded Space history", () => {
  checkSpace(`
    events = [{type:'data',data:['Fresh answer']}, {type:'status',stage:'complete'}];
    await streamChat([
      {role:'user',content:'Old question'},
      {role:'assistant',content:'Partial answer',incomplete:true},
      {role:'user',content:'New question'},
    ], 'en', {}, () => {});
    assert(!submittedData.message.includes('Partial answer'));
    assert(submittedData.message.includes('Old question'));
    assert(submittedData.message.includes('New question'));
  `);
});

test("Space resolves after complete status even when Gradio leaves the iterator open", () => {
  checkSpace(`
    events = [{type:'data',data:['Complete answer.']}, {type:'status',stage:'complete'}];
    holdOpen = true;
    let rendered = '';
    assert.equal(await streamChat(messages, 'en', {}, piece => rendered += piece), 'Complete answer.');
    assert.equal(rendered, 'Complete answer.');
  `);
});

test("Space error, early EOF and replacement snapshot never masquerade as a complete answer", () => {
  checkSpace(`
    for (const [stream, code] of [
      [[{type:'status',stage:'error',message:'private upstream info'}], 'unavailable'],
      [[{type:'data',data:['Inspect']}, {type:'status',stage:'error',message:'failed'}], 'unavailable'],
      [[{type:'data',data:['Inspect']}], 'interrupted'],
      [[{type:'data',data:['Inspect']}, {type:'data',data:['Provider failed']}], 'interrupted'],
      [[{type:'data',data:['AI service is temporarily unavailable. Please try again shortly.']}, {type:'status',stage:'complete'}], 'unavailable'],
      [[{type:'status',stage:'complete'}], 'unavailable'],
    ]) {
      events = stream;
      await assert.rejects(streamChat(messages, 'en', {}, () => {}), e => e instanceof ChatError && e.code === code);
    }
  `);
});

test("a sleeping Space connection has a deadline", () => {
  checkSpace(`
    holdConnect = true;
    globalThis.setTimeout = (fn, ms, ...args) => nativeTimeout(fn, ms === 90000 ? 10 : ms, ...args);
    await assert.rejects(streamChat(messages, 'en', {}, () => {}), e => e instanceof ChatError && e.code === 'timeout');
    assert.equal(calls, 0);
  `);
});

test("chat error notices are bilingual and never include raw provider details", () => {
  check(`
    const { chatErrorMessage } = await import('./src/lib/chat-errors.ts');
    for (const code of ['unavailable','rate_limit','timeout','interrupted','invalid_response','connection']) {
      assert.match(chatErrorMessage(new ChatError(code), 'bn'), /[\\u0980-\\u09ff]/);
      assert(chatErrorMessage(new ChatError(code), 'en').length > 20);
    }
    assert(!chatErrorMessage(new Error('credential-private'), 'en').includes('credential-private'));
    assert.match(chatErrorMessage(new DOMException('long wait','TimeoutError'), 'en'), /too long/);
  `);
});

test("stalled weather and market context cannot hold a chat, while saved farm and soil remain", () => {
  check(`
    const { buildContext } = await import('./src/lib/model-api.ts');
    const nativeTimeout = globalThis.setTimeout;
    const nativeClear = globalThis.clearTimeout;
    const budgets = new Set();
    globalThis.setTimeout = (fn, ms, ...args) => {
      const timer = nativeTimeout(fn, ms === 4000 ? 10 : ms === 15000 ? 50 : ms, ...args);
      if (ms === 4000) budgets.add(timer);
      return timer;
    };
    globalThis.clearTimeout = timer => { budgets.delete(timer); nativeClear(timer); };
    globalThis.fetch = () => new Promise(() => {});
    const farm = {district:'Dhaka',crops:[]};
    const soil = {source:'saved test',ph:6.5};
    const started = performance.now();
    const context = await buildContext('Dhaka', 'bn', soil, farm);
    assert(performance.now() - started < 2000);
    assert.equal(context.weather, null);
    assert.equal(context.market, null);
    assert.equal(context.market_meta, null);
    assert.equal(context.farm, farm);
    assert.equal(context.soil, soil);
    assert.equal(budgets.size, 0);
  `);
});

test("FastAPI SSE surfaces provider errors and incomplete EOF", () => {
  check(`
    globalThis.fetch = async () => new Response(
      'data: {"error":{"message":"upstream failed"}}\\n\\n' +
      'data: [DONE]\\n\\n', { headers: { 'content-type': 'text/event-stream' } });
    await assert.rejects(streamChat(messages, 'en', {}, () => {}), e => e instanceof ChatError && e.code === 'unavailable');
    globalThis.fetch = async () => new Response(
      'data: {"choices":[{"delta":{"content":"partial"}}]}\\n\\n',
      { headers: { 'content-type': 'text/event-stream' } });
    await assert.rejects(streamChat(messages, 'en', {}, () => {}), e => e instanceof ChatError && e.code === 'interrupted');
  `);
});
