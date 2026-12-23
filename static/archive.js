// Only these two kinds of learning data are eligible for account sync.
(() => {
  const files="feynmap_saved_lectures", valid=k=>/^feynmap:v2:\d+$/.test(k);
  const blank=()=>({version:1,docs:{},files:{}});
  const list=a=>Object.values(a.files).filter(x=>x.v).sort((a,b)=>b.at-a.at).map(x=>x.v);
  function get(a,k){
    if(k===files)return JSON.stringify(list(a));
    if(valid(k)&&a.docs[k])return JSON.stringify(a.docs[k].v);
    return null;
  }
  function put(a,k,text,at=Date.now()){
    const v=JSON.parse(text);
    if(k===files){
      const seen=new Set();
      for(const f of v){
        const id="file:"+f.id;
        seen.add(id);
        if(JSON.stringify(f)!==JSON.stringify(a.files[id]?.v))a.files[id]={at,v:f};
      }
      for(const id in a.files)if(a.files[id].v&&!seen.has(id)) a.files[id]={at,v:null};
    } else if(valid(k)&&v?.version===2)a.docs[k]={at,v};
    else throw Error("非学习数据不能同步");
  }
  const latest=(a,b)=>!a || b?.at>a.at ? b : a;
  function events(a,b,limit) {
    const rows=new Map();
    for(const row of [...(a||[]),...(b||[])])rows.set(JSON.stringify(row),row);
    return [...rows.values()].sort((a,b)=>a.at-b.at).slice(-limit);
  }
  function combine(a,b) {
    if(!a)return b;
    if(!b)return a;
    const newer=latest(a,b),older=newer===a?b:a;
    const x=newer.v,y=older.v;
    const records={...y.records};
    for(const [k,r] of Object.entries(x.records))records[k]=latest(r,records[k]);
    const cards=new Map(x.cards.map(c=>[c.nodeId,c]));
    for(const c of y.cards){
      const key="id:"+c.nodeId;
      if((y.records[key]?.at||0)>(x.records[key]?.at||0)) cards.set(c.nodeId,c);
    }
    for(const [id] of cards)if(records["id:"+id]?.score>=85 && !x.cards.some(c=>c.nodeId===id))cards.delete(id);
    const last=latest(x.last,y.last)||null;
    let draft=x.draft;
    if(draft && last?.started===draft.started)draft=null;
    return {at:newer.at,v:{version:2,records,cards:[...cards.values()],
      turns:events(x.turns,y.turns,500),papers:events(x.papers,y.papers,100),last,draft}};
  }
  function merge(a,b){
    const result=blank();
    for(const k of new Set([...Object.keys(a.docs),...Object.keys(b.docs)])){
      if(valid(k))result.docs[k]=combine(a.docs[k],b.docs[k]);
    }
    for(const key of new Set([...Object.keys(a.files),...Object.keys(b.files)])){
      if(key.startsWith("file:"))result.files[key]=latest(a.files[key],b.files[key]);
    }
    return result;
  }
  function guest(){
    const a=blank();
    for(const key of Object.keys(localStorage)){
      try{
        if(key===files)put(a,key,localStorage.getItem(key),1);
        else if(valid(key)){
          const text=localStorage.getItem(key),v=JSON.parse(text);
          put(a,key,text,Math.max(1,v.turns?.at(-1)?.at||0,v.last?.at||0,v.draft?.started||0));
        }
      }catch{}
    }
    return a;
  }
  window.FeynArchive={blank,get,put,merge,guest,list};
})();
