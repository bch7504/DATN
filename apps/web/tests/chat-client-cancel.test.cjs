const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');

/** Args: synthetic fetch transport. Returns: real compiled chat API, without network or env files.
 * Throws: unsupported import or invalid source. */
function loadClient(fetch) {
  const source=fs.readFileSync(path.join(process.cwd(),'src/lib/api-client.ts'),'utf8');
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  vm.runInNewContext(compiled,{exports,Headers,FormData,Error,fetch,require(name){if(name==='./env') return {getApiUrl:()=> 'https://java.test/api/v1'};throw new Error(name);}});
  return exports.chatApi;
}

test('Chat forwards signal and documented payload, returning the Java message',async()=>{
  const controller=new AbortController();
  const expected={id:'answer',role:'assistant',content:'Synthetic answer',createdAt:'2030-01-01T00:00:00Z'};
  const api=loadClient(async(url,options)=>{
    assert.equal(url,'https://java.test/api/v1/student/chat/conversations/c1/messages');
    assert.equal(options.method,'POST');assert.equal(options.signal,controller.signal);
    assert.deepEqual(JSON.parse(options.body),{message:'Synthetic question'});
    return Response.json(expected);
  });
  assert.deepEqual(await api.sendMessage('c1',{message:'Synthetic question'},controller.signal),expected);
});

test('Chat rejects invalid messages before any request',async()=>{
  let calls=0;const api=loadClient(async()=>{calls++;throw new Error('Unexpected request');});
  await assert.rejects(api.sendMessage('c1',{message:'  '}),{code:'EMPTY_MESSAGE'});
  await assert.rejects(api.sendMessage('c1',{message:'x'.repeat(4001)}),{code:'MESSAGE_TOO_LONG'});
  assert.equal(calls,0);
});

test('Chat abort is propagated without retry or network error conversion',async()=>{
  const controller=new AbortController();let calls=0;
  const api=loadClient(async(_url,options)=>{
    calls++;
    return new Promise((_resolve,reject)=> options.signal.addEventListener('abort',()=>{const error=new Error('Stopped');error.name='AbortError';reject(error);},{once:true}));
  });
  const pending=api.sendMessage('c1',{message:'Synthetic question'},controller.signal);
  controller.abort();await assert.rejects(pending,{name:'AbortError'});assert.equal(calls,1);
});

test('Malformed conversation list is an explicit error',async()=>{
  const api=loadClient(async()=>Response.json({unexpected:[]}));
  await assert.rejects(api.getConversations(),{code:'INVALID_CONVERSATION_LIST'});
});
