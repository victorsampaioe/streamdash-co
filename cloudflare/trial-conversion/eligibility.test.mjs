import {test} from "node:test";
import assert from "node:assert/strict";
import {nextTrialNotice,HOUR} from "./eligibility.mjs";
const start=Date.parse("2026-11-25T12:00:00Z");
const a={authoritative:true,emailVerified:true,activeAccess:false,marketingConsent:true,unsubscribed:false,trialGranted:true,createdAt:new Date(start).toISOString(),trialExpiresAt:new Date(start+24*HOUR).toISOString()};
test("only current windows, never backlog",()=>{
 assert.equal(nextTrialNotice(a,start),"welcome");
 assert.equal(nextTrialNotice(a,start+HOUR),null);
 assert.equal(nextTrialNotice(a,start+21*HOUR-1),null);
 assert.equal(nextTrialNotice(a,start+21*HOUR),"expiring");
 assert.equal(nextTrialNotice(a,start+24*HOUR),"expired");
 assert.equal(nextTrialNotice(a,start+25*HOUR),null);
});
test("fails closed for ineligible, uncertain or opted-out accounts",()=>{
 for(const changes of [{authoritative:false},{activeAccess:true},{activeAccess:undefined},{emailVerified:false},{marketingConsent:false},{unsubscribed:true},{trialGranted:false},{trialExpiresAt:"invalid"},{trialExpiresAt:a.createdAt}]){
  assert.equal(nextTrialNotice({...a,...changes},start+21*HOUR),null);
 }
 assert.equal(nextTrialNotice(a,NaN),null);
});
