const {test}=require("node:test");
const assert=require("node:assert/strict");
global.window={};
for (const file of ["presets","standalone_engine","coach","exam"]) require("../static/"+file+".js");
const E=window.FeynExam;
test("三个预设课程共 36 道可判分题",()=>{
  let count=0;
  for(const c of Object.values(window.FEYNMAP_PRESETS)){
    for(const n of c.graph.nodes) {
      const q=E.local(n,c.graph.nodes);
      assert.equal(q.origin,"课程题库");
      assert.equal(new Set(q.options).size,4);
      assert(q.options[q.key] && q.why && q.prompt);
      count++;
    }
  }
  assert.equal(count,36);
});
test("导入的单节点也能出填空题",()=>{
  const n={id:"single",label:"摩擦力",summary:"摩擦力阻碍相对运动或相对运动趋势。",keywords:["相对运动"]};
  const q=E.local(n,[n]);
  assert.equal(q.options[q.key],"相对运动");
  assert.equal(new Set(q.options).size,q.options.length);
});
test("过滤不完整、重复和不在指定知识点的 AI 题",()=>{
  const q={id:"topic",prompt:"选正确的一项",options:["一","二","三","四"],key:2,why:"举例说明"};
  const nodes=[{id:"topic",label:"主题"},{id:"other",label:"选项重复"}];
  const set=E.validateAI(JSON.stringify({questions:[{...q,id:"unknown"},{...q,id:"other",options:["A","A","B","C"]},{...q,key:8},q]}),nodes);
  assert.equal(set.size,1);
  assert.equal(set.get("topic").options[set.get("topic").key],"三");
});
test("复习间隔增长、上限和失败重排",()=>{
  let r;
  for(const days of [1,3,7,14,30,30]) {
    const now=r?.due??0;
    r=E.schedule(r,90,now);
    assert.equal(r.span,days*86400000);
    assert.equal(E.retention(r,r.due),70);
  }
  assert.equal(E.schedule(r,25,0).due,600000);
  assert.equal(E.schedule(r,62,0).due,86400000);
});
test("浏览器检查真实执行并能报告失败",()=>{
  const engine=window.FeynMapEngine;
  assert.equal(engine.runTestSuiteInBrowser().failed,0);
  const old=E.schedule;
  try {E.schedule=()=>null;assert(engine.runTestSuiteInBrowser().failed>0);}
  finally {E.schedule=old;}
});
