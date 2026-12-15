import test from "node:test"
import assert from "node:assert/strict"
import {access,eligible,shortlistModels} from "../lib/routing.ts"
const m={id:"org/research:free",pricing:{prompt:"0",completion:"0"},architecture:{input_modalities:["text"],output_modalities:["text"]},context_length:32768}
test("no account or stale session can use guest quota via a personal request",()=>{
 assert.equal(access("A","guest",true,true),"blocked")
 assert.equal(access("A","A",false,true),"blocked")
 assert.equal(access(null,"A",false,true),"blocked")
 assert.equal(access("B","A",true,true),"blocked")
 assert.equal(access("A","A",true,true),"personal")
 assert.equal(access(null,"guest",false,false),"blocked")
 assert.equal(access(null,"guest",false,true),"guest")
})
test("reject missing, ambiguous and paid prices including auxiliary charges",()=>{
 for(const pricing of [{},{prompt:"0"},{...m.pricing,image:"0.1"},{prompt:null,completion:"0"},{...m.pricing,request:""}])assert.ok(!eligible({...m,pricing},false,100))
 assert.deepEqual(shortlistModels([m,{...m,id:"org/research"}],false,10,"chat","abc","org/research"),[])
})
test("vision and context eligibility",()=>{
 assert.ok(eligible(m,false,8192));assert.ok(!eligible(m,true,8192));assert.ok(!eligible(m,false,65536))
})
