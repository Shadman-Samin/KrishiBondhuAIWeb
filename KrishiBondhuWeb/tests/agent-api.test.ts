import { expect, test } from "bun:test";
import { resolve } from "node:path";

function checkClient(script: string, config: Record<string, string> = {}) {
  const result = Bun.spawnSync({
    cmd: [
      process.execPath,
      "--no-env-file",
      "--eval",
      `
      import { strict as assert } from 'node:assert';
      const { runAgent, agentAvailable } = await import('./src/lib/model-api.ts');
      const good = {reply:'Prepared the requested change.',trace:[{node:'plan',output:'Prepared one action.',source_url:null,reported_date:null}],actions:[{type:'add_crop',crop:{name:'Tomato',nameBn:'টমেটো'}}],response_mode:'agent'};
      ${script}
    `,
    ],
    cwd: resolve(import.meta.dir, ".."),
    env: {
      ...process.env,
      VITE_BACKEND: "space",
      VITE_AGENT_API_URL: "",
      VITE_SOIL_API_URL: "",
      VITE_MODEL_API_URL: "",
      ...config,
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(new TextDecoder().decode(result.stderr)).toBe("");
  expect(result.exitCode).toBe(0);
}

test("hosted agent uses the dedicated REST origin, trims it, and bounds history", () => {
  checkClient(
    `
    assert.equal(agentAvailable,true);
    let sent;
    globalThis.fetch=async(url,init)=>{ sent={url,init}; return Response.json(good); };
    const history=Array.from({length:15},(_,i)=>({role:'user',content:String(i)}));
    const result=await runAgent('Add tomatoes','en',{farm:{district:'Dhaka'}},history);
    assert.equal(sent.url,'https://agent.invalid/agent/task');
    assert.equal(sent.init.method,'POST');
    assert.equal(sent.init.cache,'no-store');
    assert(sent.init.signal instanceof AbortSignal);
    assert.equal(JSON.parse(sent.init.body).history.length,12);
    assert.equal(JSON.parse(sent.init.body).history[0].content,'3');
    assert.equal(result.actions[0].type,'add_crop');
    assert.equal(result.responseMode,'agent');
  `,
    {
      VITE_AGENT_API_URL: " https://agent.invalid/// ",
      VITE_SOIL_API_URL: "https://soil.invalid",
      VITE_MODEL_API_URL: "https://model.invalid",
    },
  );
});

test("incomplete assistant turns are excluded from agent history", () => {
  checkClient(
    `
    let sent;
    globalThis.fetch=async(_url,init)=>{ sent=JSON.parse(init.body); return Response.json(good); };
    await runAgent('Check the weather','en',{},[
      {role:'user',content:'Old question'},
      {role:'assistant',content:'Half a response',incomplete:true},
      {role:'user',content:'Check the weather'},
    ]);
    assert.deepEqual(sent.history,[
      {role:'user',content:'Old question'},
      {role:'user',content:'Check the weather'},
    ]);
  `,
    { VITE_AGENT_API_URL: "https://agent.invalid" },
  );
});

test("agent REST configuration falls back through soil, model and local same-origin", () => {
  for (const [config, expected] of [
    [
      { VITE_SOIL_API_URL: "https://soil.invalid", VITE_MODEL_API_URL: "https://model.invalid" },
      "https://soil.invalid/agent/task",
    ],
    [{ VITE_MODEL_API_URL: "https://model.invalid" }, "https://model.invalid/agent/task"],
    [{ VITE_BACKEND: "fastapi" }, "/agent/task"],
  ] as const) {
    checkClient(
      `
      assert.equal(agentAvailable,true);
      globalThis.fetch=async(url)=>{ assert.equal(url,${JSON.stringify(expected)}); return Response.json(good); };
      await runAgent('Show my farm','en',{});
    `,
      config,
    );
  }
});

test("Space-backed Agent mode never sends a relative request when REST is unconfigured", () => {
  checkClient(`
    assert.equal(agentAvailable,false);
    let calls=0;
    globalThis.fetch=async()=>{ calls++; throw new Error('Unexpected network call'); };
    await assert.rejects(runAgent('Add tomatoes','en',{}),/not connected/);
    assert.equal(calls,0);
  `);
});

test("bad HTTP responses, malformed results and unsupported actions cannot reach the executor", () => {
  checkClient(
    `
    for (const invalid of [
      {...good,reply:{}},
      {...good,trace:[{node:'plan'}]},
      {...good,actions:undefined},
      {...good,actions:[{type:'execute',code:'untrusted'}]},
      {...good,actions:[{type:'update_profile',patch:{isDemo:false}}]},
    ]) {
      globalThis.fetch=async()=>Response.json(invalid);
      await assert.rejects(runAgent('Add tomatoes','bn',{}),/No changes were made/);
    }
    globalThis.fetch=async()=>new Response('private upstream detail',{status:503});
    await assert.rejects(runAgent('Add tomatoes','en',{}),error=>error.message==='Advisor API error 503');
  `,
    { VITE_AGENT_API_URL: "https://agent.invalid" },
  );
});
