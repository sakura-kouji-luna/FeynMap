(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const E = window.FeynExam;
  const phone = matchMedia("(max-width: 850px)");
  const time = t => new Date(t).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
  const mean = list => list.length ? Math.round(list.reduce((a,b)=>a+b,0)/list.length) : null;
  const scoreText = n => n == null ? "—" : n+" 分";
  const icons = {
    graph:'<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-4M9 14l6 4"/>',
    teach:'<path d="M5 18H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-9l-6 4zM7 9h10M7 13h6"/>',
    exam:'<path d="M15 3h3a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><rect x="9" y="1" width="6" height="5" rx="1"/><path d="m8 13 3 3 5-6"/>',
    review:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2"/>',
    report:'<path d="M3 3v18h18M8 16v-5m5 5V5m5 11V8"/>'
  };
  const icon = id => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[id]}</svg>`;
  const button = (action,text,primary=false) => `<button type="button" class="btn ${primary?"btn-primary":""}" data-do="${action}">${text}</button>`;
  const metric = (name,value) => `<div class="metric"><span>${name}</span><b>${value}</b></div>`;
  function bind(state, hooks) {
    const esc=hooks.escapeHtml, panel=$("studyPanel"), rail=$("studyNav");
    const nameMap = {graph:"学习图谱",teach:"费曼讲解",exam:"模拟考试",review:"复习计划",report:"学习报告"};
    rail.innerHTML = Object.entries(nameMap).map(([id,label])=>`<button data-page="${id}" aria-label="${label}">${icon(id)}<span>${label}</span>${id==="review"?'<b id="dueCount" hidden></b>':""}</button>`).join("")+
      '<span class="local-note" id="storeNote">进度保存在当前浏览器</span>';
    let book, storageKey, view="graph", waiting, number=5, focus="weak", result=false;
    const nodes=()=>state.graph.nodes;
    const record=n=>book.records["id:"+n.id];
    const ordered=()=>nodes().filter(record).sort((a,b)=>record(a).due-record(b).due);
    const due=()=>ordered().filter(n=>record(n).due<=Date.now());
    const keyFor=g=>"feynmap:v2:"+hooks.hash(JSON.stringify([g.title,g.nodes.map(n=>[n.id,n.label,n.summary])]));
    function save() {
      try { window.FeynCloud.write(storageKey,JSON.stringify(book)); }
      catch { $("storeNote").textContent="空间不足，进度只保留到关闭页面"; $("storeNote").classList.add("warn"); }
      badge();
    }
    function restore(graph,remote=false) {
      if(!remote){ waiting?.abort(); waiting=null; }
      storageKey=keyFor(graph);
      let cached;
      try { cached=JSON.parse(window.FeynCloud.read(storageKey)); } catch {}
      book=cached?.version===2 ? cached : {version:2,records:{},turns:[],papers:[],draft:null,last:null,cards:[]};
      state.correctionCards=book.cards;
      $("cardCountBadge").textContent=String(book.cards.length);
      for (const node of graph.nodes) {
        const last=book.turns.findLast(t=>t.id===node.id);
        if (last) { node.mastery=last.mastery;node.score=last.score; }
      }
      if(!remote)result=false;
    }
    function badge() {
      if (!state.graph || !book) return;
      const count=due().length;
      $("dueCount").hidden=!count;
      $("dueCount").textContent=String(count);
    }
    function track(node,ev) {
      const at=Date.now();
      book.records["id:"+node.id]=E.schedule(record(node),ev.overall_score,at);
      book.turns.push({at,id:node.id,score:ev.overall_score,mastery:node.mastery,
        dims:[ev.accuracy,ev.simplicity,ev.completeness]});
      book.turns=book.turns.slice(-500);
      book.cards=state.correctionCards;
      save(); mobileList();
      if (["review","report"].includes(view)) render();
    }
    function mobileList() {
      if (!state.graph) return;
      $("mobileList").innerHTML=nodes().map((n,i)=>`<button data-node="${i}" class="${state.selectedNodeId===n.id?"picked":""}"><i>${String(i+1).padStart(2,"0")}</i><span>${esc(n.label)}</span><small>${n.mastery==="untested"?"未测":scoreText(n.score)} ›</small></button>`).join("");
      $("mobilePicker").innerHTML=nodes().map((n,i)=>`<option value="${i}" ${n.id===state.selectedNodeId?"selected":""}>${esc(n.label)}</option>`).join("");
    }
    const openNode=i=>{
      if (!nodes()[i]) return;
      hooks.selectNode(nodes()[i].id);show(phone.matches?"teach":"graph");
      $("chatMessages").scrollTop=$("chatMessages").scrollHeight;
    };
    $("mobileList").onclick=e=>{const b=e.target.closest("[data-node]");if(b)openNode(+b.dataset.node);};
    $("mobilePicker").onchange=e=>openNode(+e.target.value);
    function show(next) {
      if (!state.graph) return;
      if (waiting) {waiting.abort();waiting=null;}
      if (next!==view) hooks.stop();
      view=next==="teach"&&!phone.matches?"graph":next;
      document.body.dataset.page=view;
      rail.querySelectorAll("[data-page]").forEach(b=>b.setAttribute("aria-current",b.dataset.page===view?"page":"false"));
      panel.hidden=["graph","teach"].includes(view);
      document.querySelector(".workspace").hidden=!panel.hidden;
      mobileList();badge();render();
      panel.scrollTop=0;
      if (view==="graph") requestAnimationFrame(hooks.center);
      if (view==="teach") requestAnimationFrame(()=>{ $("chatMessages").scrollTop=$("chatMessages").scrollHeight; });
    }
    rail.onclick=e=>{const b=e.target.closest("[data-page]");if (b)show(b.dataset.page);};
    phone.addEventListener("change",()=>show(view));
    function header(text,sub) {
      return `<div class="study-title"><div><div class="subject">${esc(state.graph.title)}</div><h1>${text}</h1><p>${sub}</p></div></div>`;
    }
    function jump(n,text) { return button("go-"+nodes().indexOf(n),text); }
    function render() {
      if (panel.hidden || !book) return;
      panel.innerHTML='<div class="study-wrap">'+(view==="exam"?exam():view==="review"?review():report())+'</div>';
    }
    function exam() {
      if (waiting) return `<section class="tile"><h2>正在根据讲义出题…</h2><p>若模型响应超时，将自动使用本地题目。</p>${button("cancel","取消出题")}</section>`;
      if (result && book.last) return answers(book.last);
      if (book.draft) return question(book.draft);
      const size=nodes().length;
      const lengths=[...new Set([Math.min(size,5),Math.min(size,10),size])];
      if (!lengths.includes(number)) number=lengths[0];
      const cloud=!!(state.llmConfig.api_key||state.serverHasEnvKey);
      const history=book.papers.slice(-4).reverse().map(p=>`<div class="attempt"><span>${time(p.at)}</span><span>答对 ${p.right} / ${p.count}</span><b>${scoreText(p.score)}</b></div>`).join("");
      return header("模拟期末考试","每个知识点一道单选题。交卷后查看解析，错题自动进入复习计划。")+
       `<div class="study-grid"><section class="tile"><h2>组卷方式</h2><div class="choices">${[["weak","薄弱优先","先练到期和易错的知识点"],["mixed","综合抽题","随机抽取本课知识点"]].map(([v,t,s])=>`<button class="choice ${focus===v?"chosen":""}" data-do="mode-${v}"><b>${t}</b><small>${s}</small></button>`).join("")}</div>
       <h3>题量</h3><div class="study-actions">${lengths.map(v=>button("num-"+v,v+" 题",number===v)).join("")}</div>
       <p>${cloud?"AI 出题会发送选中知识点的摘要和易错点。模型生成的答案请结合课件复核。":"当前使用内置题库或讲义原文。打开右上角 API 设置，配置模型后可生成新情境题。"}</p>
       <div class="study-actions">${button("start","开始考试",!cloud)}${cloud?button("ai","AI 出题并开始",true):button("settings","配置 AI")}</div></section>
       <section class="tile"><h2>最近成绩</h2>${history||"<p>首次交卷后，这里会记录成绩和答对的题数。</p>"}${book.last?button("last","查看上次解析"):""}</section></div>`;
    }
    async function start(ai, retry) {
      const list=E.shuffle(retry || nodes());
      if (!retry && focus==="weak") {
        const rank=n=>record(n) ? (record(n).due<=Date.now()?0:record(n).score<85?1:3) : n.mastery==="mastered"?3:2;
        list.sort((a,b)=>rank(a)-rank(b)||(record(a)?.score??a.score)-(record(b)?.score??b.score));
      }
      const picked=retry?list:list.slice(0,number);
      let generated=new Map();
      if (ai) {
        const req=waiting=new AbortController();render();
        const timeout=setTimeout(()=>req.abort(),24000);
        try {generated=await E.generate(state,picked,req.signal);} catch {} finally {clearTimeout(timeout);}
        if (req!==waiting) return;
        waiting=null;
      }
      const qs=picked.map(n=>retry?book.last.qs.find(q=>q.id===n.id):generated.get(n.id)||E.local(n,nodes()));
      book.draft={qs,chosen:qs.map(()=>null),i:0,started:Date.now(),
        notice:ai&&generated.size<qs.length?"部分 AI 题目不可用，已用本地题目补齐。":""};
      result=false;save();render();panel.scrollTop=0;
    }
    function question(d) {
      const q=d.qs[d.i],size=d.qs.length;
      const total=d.chosen.filter(n=>n!=null).length;
      return `<div class="paper-head"><b>模拟考试　${d.i+1} / ${size}</b><span>${q.origin} · 已答 ${total} 题</span></div>
       <div class="progress"><i style="width:${100*total/size}%"></i></div>
       <section class="tile question">${d.notice?'<p class="warn">'+esc(d.notice)+'</p>':""}<h2>${esc(q.prompt)}</h2>
       ${q.options.map((o,i)=>`<button class="answer ${d.chosen[d.i]===i?"chosen":""}" aria-pressed="${d.chosen[d.i]===i}" data-do="answer-${i}"><b>${"ABCD"[i]}</b><span>${esc(o)}</span></button>`).join("")}
       <div class="paper-foot"><div class="study-actions">${d.i?button("prev","上一题"):""}${d.i<size-1?button("next","下一题",true):button("submit",total===size?"交卷评分":"检查未答题",true)}</div>${button("quit","放弃本卷")}</div></section>
       <div class="steps">${d.chosen.map((v,i)=>`<button data-do="step-${i}" class="${v!==null?"filled":""} ${i===d.i?"current":""}">${i+1}</button>`).join("")}</div>
       <p>可切换到其他页面，返回时继续作答。${d.i<size-1&&total===size?button("submit","交卷评分",true):""}</p>`;
    }
    function submit() {
      const d=book.draft,missing=d.chosen.indexOf(null);
      if (missing>=0) {d.i=missing;return;}
      const at=Date.now(); let right=0;
      d.qs.forEach((q,i)=>{
        const ok=q.key===d.chosen[i],node=nodes().find(n=>n.id===q.id);
        if (ok) right++;
        if (!node) return;
        book.records["id:"+node.id]=E.schedule(record(node),ok?100:0,at);
        if (!ok) hooks.card(node,{overall_score:0,mastery:"weak",blind_spot:q.prompt,
          correction_card:{user_view:q.options[d.chosen[i]],expert_fix:q.options[q.key]+"。"+q.why}});
      });
      const stats={at,right,count:d.qs.length,score:Math.round(right*100/d.qs.length)};
      book.papers.push(stats);book.papers=book.papers.slice(-100);
      book.last={...d,...stats};book.draft=null;result=true;book.cards=state.correctionCards;
    }
    function answers(d) {
      return header("本次得分 "+d.score+" 分","答对 "+d.right+" / "+d.count+" 题 · "+time(d.at))+
       `<div class="study-actions">${button("new","重新组卷",true)}${d.right<d.count?button("retry","重练错题"):""}${button("review","查看复习计划")}</div>`+
       d.qs.map((q,i)=>`<section class="tile solution"><small class="${q.key===d.chosen[i]?"good":"warn"}">${q.key===d.chosen[i]?"正确":"需复习"} · ${esc(q.label)} · ${esc(q.origin)}</small>
         <h3>${i+1}. ${esc(q.prompt)}</h3><p>你的答案　${esc(q.options[d.chosen[i]])}</p>
         ${q.key!==d.chosen[i]?`<p class="good">参考答案　${esc(q.options[q.key])}</p>`:""}<p>${esc(q.why)}</p>
         ${jump(nodes().find(n=>n.id===q.id),"去讲解")}</section>`).join("");
    }
    function review() {
      const now=Date.now(),list=ordered(),ready=due();
      const first=ready[0]||list[0]||nodes()[0];
      const future=list.filter(n=>record(n).due>now&&record(n).due<=now+86400000);
      return header("复习计划","先复习到期内容，再尝试下一项。完成讲解或交卷后，系统会调整下次复习时间。")+
        `<div class="metrics">${metric("已到期",ready.length)}${metric("未来 24 小时",future.length)}${metric("已安排",list.length+" / "+nodes().length)}</div>
        <section class="tile"><div class="paper-foot"><h2>${ready.length?"现在复习":list.length?"下一次复习":"从一次讲解开始"}</h2>${jump(first,ready.length?"开始复习":list.length?"提前练习":"开始讲解")}</div>
        ${list.map(n=>{
          const r=record(n),value=E.retention(r,now);
          return `<div class="plan-row"><div><b>${esc(n.label)}</b><small class="${r.due<=now?"warn":""}">${r.due<=now?"已到期 · ":""}${time(r.due)}　练习 ${r.attempts} 次</small></div>
          <div><small>预计保留 ${value}%</small><div class="progress"><i style="width:${value}%"></i></div></div>${jump(n,"再讲一次")}</div>`;
        }).join("")||"<p>还没有练习记录。先完成一次讲解或模拟考试。</p>"}
        </section><div class="study-actions" style="margin-top:16px">${list.length?button("calendar","导出日历提醒 (.ics)"):""}</div><p>复习间隔按成绩调整。答错或低于 60 分，10 分钟后重练。60–84 分，次日复习。答对或达到 85 分，间隔依次增至 1、3、7、14、30 天。预计保留率按指数衰减估算，到期为 70%，仅用于安排复习。</p>`;
    }
    function stats() {
      const turns=book.turns,papers=book.papers;
      const dims=["准确度","通俗度","完整度"].map((name,i)=>[name,mean(turns.map(t=>t.dims[i]).filter(Number.isFinite))]);
      const repeated=nodes().map(n=>turns.filter(t=>t.id===n.id)).filter(ts=>ts.length>1);
      const delta=mean(repeated.map(ts=>ts.at(-1).score-ts[0].score));
      return {dims,turns,papers,delta,count:repeated.length,
        weak:ordered().filter(n=>record(n).score<85).sort((a,b)=>record(a).score-record(b).score),
        mastered:nodes().filter(n=>n.mastery==="mastered").length};
    }
    function report() {
      const {dims,turns,papers,delta,count,weak,mastered}=stats();
      const series=papers.slice(-8);
      const low=dims.filter(d=>d[1]!=null).sort((a,b)=>a[1]-b[1])[0];
      const tips={"准确度":"对照原文检查定义、数字和适用条件。","通俗度":"先用一句白话解释，再举一个日常例子。","完整度":"补上前提、推理过程和一个反例。"};
      return header("学习报告","仅统计当前课程在本浏览器中的练习。图谱掌握度依据费曼讲解，考试单独计分。")+
       `<div class="metrics">${metric("讲解次数",turns.length)}${metric("讲解已掌握",mastered+" / "+nodes().length)}${metric("考试均分",scoreText(mean(papers.map(p=>p.score))))}</div>
        <div class="study-grid"><section class="tile"><h2>讲解能力</h2>
        ${dims.map(([name,v])=>`<div class="dim"><span>${name}</span><div class="progress"><i style="width:${v||0}%"></i></div><b>${v??"—"}</b></div>`).join("")}
        <p>${count?count+" 个重复练习的知识点，末次比首次平均"+(delta>=0?"提升 ":"下降 ")+Math.abs(delta)+" 分。":"重复讲解同一知识点后，可对比首次和最近一次得分。"}</p>
        <p>${low?tips[low[0]]:"完成讲解后会显示三项平均分。"}</p></section>
        <section class="tile"><h2>考试趋势</h2>${series.length?'<div class="columns">'+series.map((p,i)=>`<div title="${time(p.at)}"><b>${p.score}</b><i style="height:${Math.max(2,p.score)}px"></i><small>第${papers.length-series.length+i+1}次</small></div>`).join("")+"</div>":"<p>暂无考试记录。交卷后展示最近八次成绩。</p>"}${button("exam","去考试")}</section></div>
        <section class="tile solution"><h2>优先巩固</h2>${weak.map(n=>`<div class="attempt"><b>${esc(n.label)}</b><span>${time(record(n).due)}</span>${jump(n,"去练习")}</div>`).join("")||"<p>暂无需要巩固的记录。</p>"}</section>
        <div class="study-actions">${button("download","导出学习报告",true)}${button("review","查看复习计划")}</div>`;
    }
    function calendar() {
      const date=t=>new Date(t).toISOString().replace(/[-:]/g,"").replace(/\.\d+Z$/,"Z");
      const escape=v=>v.replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/([;,])/g,"\\$1");
      const now=Date.now();
      const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//FeynMap//Review//ZH","CALSCALE:GREGORIAN"];
      for(const n of ordered()){
        const r=record(n),at=Math.max(r.due,now+60000);
        lines.push("BEGIN:VEVENT","UID:"+hooks.hash(storageKey+":"+n.id)+"@feynmap.local",
          "DTSTAMP:"+date(now),"DTSTART:"+date(at),"DTEND:"+date(at+600000),
          "SUMMARY:"+escape("复习 · "+n.label),"DESCRIPTION:"+escape(state.graph.title),
          "BEGIN:VALARM","TRIGGER:PT0M","ACTION:DISPLAY","DESCRIPTION:"+escape("费曼复习 · "+n.label),
          "END:VALARM","END:VEVENT");
      }
      lines.push("END:VCALENDAR","");
      const enc=new TextEncoder();
      hooks.download("FeynMap-复习计划.ics",lines.map(line=>{
        let length=0,folded="";
        for(const c of line){
          const len=enc.encode(c).length;
          if(length+len>74){folded+="\r\n ";length=1;}
          folded+=c;length+=len;
        }
        return folded;
      }).join("\r\n"),"text/calendar;charset=utf-8");
    }
    function download() {
      const {dims,turns,papers,weak,mastered}=stats();
      const lines=["# "+state.graph.title+" · 学习报告",new Date().toLocaleString("zh-CN"),"",
        "讲解 "+turns.length+" 次，掌握 "+mastered+" / "+nodes().length+" 个知识点。",...dims.map(([k,v])=>k+"　"+scoreText(v)),
        "","## 模拟考试",...papers.map(p=>"- "+time(p.at)+"　"+p.score+" 分，答对 "+p.right+"/"+p.count+" 题"),
        "","## 优先巩固",...weak.map(n=>"- "+n.label),"","## 下次复习",...ordered().map(n=>"- "+n.label+"　"+new Date(record(n).due).toLocaleString("zh-CN"))];
      hooks.download("FeynMap-学习报告.md",lines.join("\n"),"text/markdown;charset=utf-8");
    }
    panel.onclick=e=>{
      const btn=e.target.closest("[data-do]");
      if(!btn)return;
      const [a,v]=btn.dataset.do.split("-"),d=book.draft;
      if (a==="go") return openNode(+v);
      if (a==="exam"||a==="review") return show(a);
      if (a==="settings") return $("btnOpenApiModal").click();
      if (a==="download") return download();
      if (a==="calendar") return calendar();
      if (a==="start" || a==="ai") return start(a==="ai");
      if (a==="cancel") { waiting?.abort();waiting=null; }
      if (a==="mode") focus=v;
      if (a==="num") number=+v;
      if (a==="last") result=true;
      if (a==="new") result=false;
      if (a==="retry") return start(false,book.last.qs.filter((q,i)=>q.key!==book.last.chosen[i]).map(q=>nodes().find(n=>n.id===q.id)));
      if (d) {
        if (a==="quit" && confirm("放弃这份未交卷的试卷？已交卷的记录会保留。")) book.draft=null;
        if (a==="answer") d.chosen[d.i]=+v;
        if (a==="step") d.i=+v;
        if (a==="next") d.i++;
        if (a==="prev") d.i--;
        if (a==="submit") submit();
        save();
      }
      const pos=panel.scrollTop;render();
      panel.scrollTop=["answer","num","mode"].includes(a)?pos:0;
    };
    setInterval(()=>{badge();if(view==="review")render();},30000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden){badge();if(view==="review")render();}});
    return {restore,track,mobileList,show,remote:()=>{badge();mobileList();if(!waiting)render();},refresh:()=>{if(view==="exam"&&!waiting)render();}};
  }
  window.FeynStudy={bind};
})();
