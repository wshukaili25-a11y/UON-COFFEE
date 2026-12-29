import test from 'node:test';
import assert from 'node:assert/strict';
import {requiredGpa} from '../js/gpa-target.js';

const base={currentGpa:2.5,previousHours:60,target:2.7,hours:15};
test('finds the semester GPA needed',()=>{
  assert.deepEqual(requiredGpa(base),{status:'ok',needed:3.5});
});
test('rounds up so the target is really reached',()=>{
  const {needed}=requiredGpa({...base,target:2.61,hours:12});
  assert.ok((2.5*60+needed*12)/72>=2.61-1e-9);
});
test('reports an unreachable target with the best possible result',()=>{
  const r=requiredGpa({...base,target:3.5});
  assert.equal(r.status,'impossible');assert.equal(r.best.toFixed(2),'2.80');
});
test('a repeated course replaces its old points and adds no hours',()=>{
  // 150 points - 0 for a failed 3h course; 72 total hours.
  assert.deepEqual(requiredGpa({...base,repeated:[{hours:3,previousPoints:0}]}),{status:'ok',needed:2.96});
});
test('handles reached targets and bad input',()=>{
  assert.equal(requiredGpa({...base,currentGpa:4,target:2}).status,'reached');
  for(const bad of [{target:0},{target:4.5},{hours:0},{currentGpa:5}])assert.equal(requiredGpa({...base,...bad}).status,'invalid');
  assert.equal(requiredGpa({...base,previousHours:0,repeated:[{hours:3,previousPoints:0}]}).status,'repeated-mismatch');
});
