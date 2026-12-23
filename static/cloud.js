(() => {
  const $=id=>document.getElementById(id), A=window.FeynArchive;
  const utf=new TextEncoder(),keyPrefix="fm-cloud-key:";
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
  const hash=async bytes=>crypto.subtle.digest("SHA-256",bytes);
  const msg=(text,bad=false)=>{ $("cloudMsg").textContent=text;$("cloudMsg").classList.toggle("warn",bad); };
  const isPython=!!document.querySelector('meta[name="feynmap-host"]');
  let account,key,db,archive=A.blank(),rev=0,dirty=false,generation=0,latest=0,refresh,active,timer,cacheQueue=Promise.resolve(),isRegister=false,locked=false;
  const channel=typeof BroadcastChannel!=="undefined"?new BroadcastChannel("fm-session"):null;
  if(channel)channel.onmessage=e=>{
    if (e.data==="account")location.reload();
    if (account&&e.data===account.id&&!document.hidden)queue(400);
  };
  async function store(id,value){
    if(!db)db=await new Promise((ok,no)=>{
      const r=indexedDB.open("FeynMapCloud",1);
      r.onupgradeneeded=()=>r.result.createObjectStore("vault");
      r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error);
    });
    return new Promise((ok,no)=>{
      const tx=db.transaction("vault",value===undefined?"readonly":"readwrite"),os=tx.objectStore("vault");
      const r=value===undefined?os.get(id):value===null?os.delete(id):os.put(value,id);
      tx.oncomplete=()=>ok(r.result);tx.onabort=()=>no(tx.error);
    });
  }
  async function derive(name,password){
    const material=await crypto.subtle.importKey("raw",utf.encode(password),"PBKDF2",false,["deriveBits"]);
    const root=new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",iterations:600000,
      salt:utf.encode("FeynMap/account/v1/"+name)},material,256));
    const proof=hex(await hash(Uint8Array.of(1,...root)));
    const dataKey=await crypto.subtle.importKey("raw",await hash(Uint8Array.of(2,...root)),"AES-GCM",false,["encrypt","decrypt"]);
    return {proof,dataKey};
  }
  const pipe=async (b,transform)=>new Response(new Blob([b]).stream().pipeThrough(transform)).arrayBuffer();
  async function seal(text) {
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const raw=await pipe(utf.encode(text),new CompressionStream("gzip"));
    const sealed=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf.encode(account.id)},key,raw);
    const out=new Uint8Array(12+sealed.byteLength);out.set(iv);out.set(new Uint8Array(sealed),12);
    return out;
  }
  async function unseal(buffer){
    const bytes=new Uint8Array(buffer);
    const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:utf.encode(account.id)},key,bytes.slice(12));
    const obj=JSON.parse(new TextDecoder().decode(await pipe(raw,new DecompressionStream("gzip"))));
    if(obj.version!==1||!obj.docs||!obj.files)throw Error("云存档格式不兼容。");
    return obj;
  }
  async function api(path,body,base){
    const headers={"X-FeynMap":"1"};
    if(account)headers["X-Account"]=account.id;
    if(base!==undefined)headers["X-Revision"]=String(base);
    const bin=body instanceof Uint8Array;
    if(body)headers["Content-Type"]=bin?"application/octet-stream":"application/json";
    const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),18000);
    try{
      const r=await fetch("/cloud/"+path,{method:body?"POST":"GET",cache:"no-store",credentials:"same-origin",
        redirect:"error",headers,body:body?(bin?body:JSON.stringify(body)):undefined,signal:ctl.signal});
      const type=r.headers.get("Content-Type")||"";
      if(r.ok&&type.startsWith("application/octet-stream"))return {data:await r.arrayBuffer(),rev:+r.headers.get("X-Revision"),updated:+r.headers.get("X-Updated")};
      if(!type.startsWith("application/json")) throw Error("此页面未连接云服务，请打开已绑定 D1 的 Pages 网址。");
      const data=await r.json();
      if(!r.ok)throw Object.assign(Error(data.error||"请求未完成。"),{status:r.status});
      return data;
    }finally{clearTimeout(timeout);}
  }
  function status(label,bad=false) {
    $("cloudBtn").textContent=account?(bad?"同步异常":dirty?"待同步":"我的存档"):"登录";
    $("cloudBtn").dataset.tone=bad?"warn":dirty?"waiting":account?"ok":"guest";
    $("cloudBtn").title=account?account.name+" · "+label:"登录或注册";
    $("cloudState").textContent=label;
    $("cloudState").classList.toggle("warn",bad);
    $("cloudUser").textContent=account?.name||"";
    $("cloudCount").textContent=Object.keys(archive.docs).length+" 门课程记录 · "+A.list(archive).length+" 份讲义";
    if(account)$("storeNote").textContent=label;
  }
  function okStatus(){
    status(latest?"已同步 · "+new Date(latest).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}):"已登录 · 暂无云端记录");
  }
  function cache() {
    const local={rev,dirty,latest},owner=account.id,serial=JSON.stringify(archive);
    cacheQueue=cacheQueue.catch(()=>{}).then(async()=>{
      if(account?.id!==owner)return;
      const data=await seal(serial);
      if(account?.id===owner)await store("cache:"+owner,{...local,data});
    });
    cacheQueue.catch(()=>status("无法保存离线副本，请保持联网并手动同步。",true));
    return cacheQueue;
  }
  function queue(ms=900){
    clearTimeout(timer);
    if(account&&!locked)timer=setTimeout(()=>sync(),ms);
  }
  function changed(){
    generation++;dirty=true;status("已在本机更新 · 等待同步");cache();queue();
  }
  function read(k) {return account?A.get(archive,k):localStorage.getItem(k);}
  function write(k,text){
    if(!account)return localStorage.setItem(k,text);
    A.put(archive,k,text);changed();
  }
  async function exchange(){
    status("正在同步…");
    for(let tries=0;tries<4;tries++){
      const before=rev;
      const remote=await api("archive",null,before);
      if(remote.rev<before)throw Error("云版本较旧，已暂停写入。");
      if(remote.data){
        const incoming=await unseal(remote.data);
        archive=dirty?A.merge(archive,incoming):incoming;
        rev=remote.rev;latest=remote.updated;
        cache();refresh?.();
      }
      if(!dirty){okStatus();return true;}
      const gen=generation;
      const packet=await seal(JSON.stringify(archive));
      if(packet.byteLength>1850000)throw Error("存档超过 1.85 MB 压缩上限，暂存于本机，请减少已保存的课件。");
      let saved;
      try {saved=await api("archive",packet,rev);}
      catch(e){if(e.status===409)continue;throw e;}
      rev=saved.rev;latest=saved.updated;dirty=gen!==generation;
      cache();channel?.postMessage(account.id);
      if(!dirty){okStatus();return true;}
    }
    status("其他设备正在更新，即将重试。");queue(3500);return false;
  }
  async function sync(){
    if(!account||locked)return false;
    if(active)return active;
    active=exchange().catch(e=>{
      if(e.status===401){locked=true;setForm(false);$("cloudModal").showModal();}
      status(e.name==="OperationError"?"存档解密失败，已停止覆盖。":e.status||e.name==="Error"?e.message:"网络不可用，恢复连接后重试。",true);
      return false;
    }).finally(()=>{active=null;});
    return active;
  }
  function setForm(reg){
    isRegister=reg;
    $("cloudForm").hidden=!!account&&!locked;
    $("cloudSigned").hidden=!account;
    $("repeatWrap").hidden=!reg;$("cloudAgain").required=reg;
    $("cloudPass").autocomplete=reg?"new-password":"current-password";
    $("cloudSubmit").textContent=reg?"注册并登录":"登录";
    $("cloudSwitch").textContent=reg?"已有账号，去登录":"没有账号？注册";
    $("cloudSwitch").hidden=locked;
    $("cloudName").readOnly=locked;
    if(locked&&account)$("cloudName").value=account.name;
    $("cloudGuest").hidden=!account||locked;
    $("cloudTitle").textContent=locked?"重新登录":account?"云端存档":reg?"注册 FeynMap 账号":"登录 FeynMap";
    msg("");
  }
  async function hydrate(user,secret){
    const cached=await store("cache:"+user.id);
    account=user;key=secret;
    if(cached) {
      archive=await unseal(cached.data);rev=cached.rev;dirty=cached.dirty;latest=cached.latest;
    }else{archive=A.blank();rev=0;dirty=false;latest=0;}
    locked=false;setForm(false);okStatus();
  }
  function reload(){
    channel?.postMessage("account");location.reload();
  }
  async function login(e){
    e.preventDefault();
    if($("cloudSubmit").disabled)return;
    const name=$("cloudName").value.normalize("NFKC").trim().toLowerCase(),pass=$("cloudPass").value;
    if(!/^[a-z0-9_\-\u4e00-\u9fff]{3,24}$/.test(name))return msg("用户名需为 3–24 个汉字、字母、数字、短横线或下划线。",true);
    if(pass.length<10||pass.length>128)return msg("请使用 10–128 位密码。",true);
    if(isRegister&&pass!==$("cloudAgain").value)return msg("两次输入的密码不一致。",true);
    $("cloudSubmit").disabled=$("cloudSwitch").disabled=true;
    try {
      msg("正在验证账号…");
      const {proof,dataKey}=await derive(name,pass);
      const res=await api(isRegister?"register":"login",{name,proof});
      await store(keyPrefix+res.user.id,{user:res.user,key:dataKey});
      localStorage.setItem("fm:account",res.user.id);
      sessionStorage.setItem("fm:welcome","1");
      $("cloudPass").value=$("cloudAgain").value="";
      reload();
    }catch(e){msg(e.name==="Error"?e.message:"暂时无法连接，请检查网络或浏览器存储权限。",true);}
    finally{$("cloudSubmit").disabled=$("cloudSwitch").disabled=false;}
  }
  function bind(){
    $("cloudBtn").onclick=()=>{
      setForm(false);$("cloudModal").showModal();
      if(isPython)msg("当前为 Python 本地版。请在 FeynMap 的 Cloudflare Pages 网站使用云存档。",true);
      else if(!window.isSecureContext || !window.CompressionStream)msg("请用新版浏览器通过 HTTPS 打开。",true);
      if(!account)$("cloudName").focus();
    };
    $("cloudClose").onclick=()=>$("cloudModal").close();
    $("cloudModal").onclose=()=>{$("cloudPass").value=$("cloudAgain").value="";};
    $("cloudSwitch").onclick=()=>setForm(!isRegister);
    $("cloudForm").onsubmit=login;
    $("cloudSync").onclick=async()=>{msg("");await sync();};
    $("cloudGuest").onclick=async()=>{
      const guest=A.guest(),n=Object.keys(guest.docs).length,m=A.list(guest).length;
      if(!(n+m))return msg("本设备没有可导入的游客记录。");
      if(!confirm("把本浏览器的 "+n+" 门课程记录和 "+m+" 份已保存讲义合并到「"+account.name+"」？本地游客副本会保留。"))return;
      archive=A.merge(archive,guest);changed();refresh?.();
      if(await sync())msg("游客记录已合并。");
    };
    $("cloudOut").onclick=async()=>{
      try{
        if(dirty&&!locked&&!(await sync()))return msg("仍有未同步记录，请联网同步后再退出。",true);
        if(active)await active;
        await cacheQueue.catch(()=>{});
        await api("logout",{});
        await store(keyPrefix+account.id,null);
        if(!dirty)await store("cache:"+account.id,null);
        localStorage.removeItem("fm:account");sessionStorage.removeItem("feynmap_api_key");
        reload();
      }catch{msg("退出未完成，请检查网络后重试。",true);}
    };
    addEventListener("online",()=>queue(50));
    addEventListener("focus",()=>queue(400));
    document.addEventListener("visibilitychange",()=>{if(!document.hidden||dirty)queue(20);});
    setInterval(()=>{if(!document.hidden&&account)sync();},60000);
  }
  async function init(){
    bind();setForm(false);
    if(isPython||!window.isSecureContext||!window.CompressionStream){$("cloudSubmit").disabled=true;return;}
    const id=localStorage.getItem("fm:account");
    if(!id)return;
    try {
      const saved=await store(keyPrefix+id);
      if(!saved)return;
      if(navigator.onLine){
        let session;
        try {session=await api("session");} catch {}
        if(session && session.user?.id!==id) {
          localStorage.removeItem("fm:account");
          await store(keyPrefix+id,null);
          status("请重新登录。",true);
          return;
        }
      }
      await hydrate(saved.user,saved.key);
      await sync();
      if(sessionStorage.getItem("fm:welcome")){
        sessionStorage.removeItem("fm:welcome");
        const guest=A.guest();
        if(A.list(guest).length||Object.keys(guest.docs).length){
          $("cloudModal").showModal();msg("本设备有游客记录。确认属于自己后，可在下方合并。");
        }
      }
    } catch {status("本地存档读取失败，请重新登录。",true);locked=!!account;}
  }
  window.FeynCloud={init,read,write,onRefresh:fn=>refresh=fn};
})();
