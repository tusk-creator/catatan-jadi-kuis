#!/usr/bin/env python3
"""Local benchmark (zero paid API): core-engine checks for CatatanJadiKuis.
Adapted from ~/workspace/gerbang/templates/eval_coding.py for PS-01."""
import subprocess, sys, pathlib
HERE = pathlib.Path(__file__).parent
JS = r"""
const {buildModel,makeQuestions,grade,ask,SAMPLE}=require('./app.js');
let pass=0, fail=0; const ok=(n,c)=>{console.log((c?'PASS':'FAIL')+' '+n); c?pass++:fail++;};
for(const lang of ['en','id']){
  const m=buildModel([{text:SAMPLE[lang],ref:'sample'}]);
  const qs=makeQuestions(m,lang);
  ok(lang+' 6 questions', qs.length===6);
  ok(lang+' 4 question types', new Set(qs.map(q=>q.type)).size===4);
  ok(lang+' every question has source quote', qs.every(q=>q.source.length>40&&q.concepts.length>=2));
  const good=grade(qs[0].source+' because the mechanism connects these ideas clearly and in detail',qs[0]);
  const bad=grade('it just happens somehow',qs[0]);
  ok(lang+' good answer scores high', good.score>=7);
  ok(lang+' bad answer scores low', bad.score<4);
  ok(lang+' empty answer scores 0-ish', grade('',qs[0]).score<1);
  ok(lang+' covered ask answered', ask(m,lang==='en'?'Why do stomata close and lose water?':'Mengapa stomata menutup dan kehilangan air?',lang).covered===true);
  ok(lang+' uncovered ask refused', ask(m,'What is the capital of France?',lang).covered===false);
  ok(lang+' topics extracted', m.topics.length>=5);
}
// edge cases
const empty=buildModel([{text:'',ref:'x'}]);
ok('empty material: no crash, no questions', makeQuestions(empty,'en').length===0);
const big=buildModel([{text:SAMPLE.en.repeat(40),ref:'p. 1'}]);
ok('large material (40x sample) builds', makeQuestions(big,'en').length===6);
console.log(`RESULT ${pass}/${pass+fail}`);
process.exit(fail?1:0);
"""
r = subprocess.run(['node', '-e', JS], cwd=HERE, capture_output=True, text=True)
print(r.stdout, r.stderr, sep='')
sys.exit(r.returncode)
