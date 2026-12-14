import test from 'node:test';
import assert from 'node:assert/strict';
import {openaiRequest,gatewayResponse,recoverableProviderFailure} from './ai.mjs';
test('quota exhausted uses approved Lovable response once', async()=>{
 const old=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='local-test-only';let calls=0;
 try {const result=await openaiRequest('/responses',{input:'local test'},false,{fetch:async()=>new Response('{"error":{"type":"insufficient_quota"}}',{status:429}),gatewayResponse:async()=>{calls++;return {output:[]}}});assert.deepEqual(result,{output:[]});assert.equal(calls,1)} finally {if(old===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=old}
});
test('ambiguous server error never repeats generation',()=>{assert.equal(recoverableProviderFailure(500,'insufficient_quota'),false)});
test('stream must finish before an article is accepted',async()=>{
 await assert.rejects(gatewayResponse({input:'local test'},async()=>({async *[Symbol.asyncIterator](){yield {type:'response.output_text.delta',delta:'partial'}}})),/incomplète/)
});
test('speech fallback returns binary audio',async()=>{
 const old=process.env.OPENAI_API_KEY;delete process.env.OPENAI_API_KEY;
 try {const b=await openaiRequest('/audio/speech',{input:'local test',voice:'coral'},true,{generateSpeech:async()=>({blob:async()=>new Blob(['audio-test'])})});assert.equal(b.toString(),'audio-test')} finally {if(old!==undefined)process.env.OPENAI_API_KEY=old}
});
