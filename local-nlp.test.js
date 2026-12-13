import {test} from 'node:test';import assert from 'node:assert/strict';import {enrich} from './local-nlp.js';
const r={verdict:'Unverified',references:[{url:'https://example.org',excerpt:'India gained independence in 1947.'}]};
test('model evidence',async()=>assert.equal((await enrich(r,'India gained independence in 1947',async()=>({ok:true,json:async()=>({results:[{kind:'supporting',excerpt:r.references[0].excerpt}]})}))).verdict,'Supported by reference evidence'));
test('offline fallback',async()=>assert.equal((await enrich(r,'India gained independence in 1947',async()=>{throw Error()})).verdict,'Unverified'));
