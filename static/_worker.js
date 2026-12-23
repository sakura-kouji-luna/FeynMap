// Cloudflare Pages advanced mode. No credentials are bundled with this file.
const schema = [
  "CREATE TABLE IF NOT EXISTS fm_users(id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL, created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS fm_sessions(digest TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS fm_expiry ON fm_sessions(expires)",
  "CREATE TABLE IF NOT EXISTS fm_archives(account TEXT PRIMARY KEY, rev INTEGER NOT NULL, updated INTEGER NOT NULL, sealed BLOB NOT NULL)",
  "CREATE TABLE IF NOT EXISTS fm_limits(bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS fm_limits_expiry ON fm_limits(expires)"
];
const utf = new TextEncoder();
const hex = b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const random = n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const hash = async s=>hex(await crypto.subtle.digest("SHA-256",utf.encode(s)));
const lifetime=30*86400;
const MAX=1850000;
let ready;
function output(value,status=200,extra={}) {
  const binary=value instanceof ArrayBuffer;
  return new Response(binary?value:JSON.stringify(value),{status,headers:{
    "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Content-Type":binary?"application/octet-stream":"application/json; charset=utf-8",...extra
  }});
}
const fail=(message,code)=>output({error:message},code);
async function limited(db,key,n,now) {
  const window=Math.floor(now/600000);
  const row=await db.prepare("INSERT INTO fm_limits(bucket,hits,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits")
    .bind(await hash(key+":"+window),(window+1)*600000).first();
  return row.hits>n;
}
async function api(req,env,url,ctx) {
  const db=env.DB;
  if(!db) return fail("云存档尚未绑定 D1，仍可使用游客模式。",503);
  const action=url.pathname.slice(7);
  const local=["localhost","127.0.0.1"].includes(url.hostname);
  if(!local && url.protocol!=="https:")return fail("请使用 HTTPS。",403);
  const cookie=local?"fm_local":"__Host-fm_session";
  const setCookie=v=>({"Set-Cookie":cookie+"="+v+"; HttpOnly; SameSite=Strict; Path=/; Max-Age="+(v?lifetime:0)+(local?"":"; Secure")});
  if(req.headers.get("X-FeynMap")!=="1" || !["GET","POST"].includes(req.method) ||
     (req.method==="POST" && req.headers.get("Origin")!==url.origin) ||
     (req.headers.has("Sec-Fetch-Site") && req.headers.get("Sec-Fetch-Site")!=="same-origin")) return fail("仅允许本站访问。",403);
  const now=Date.now();
  const tok=(req.headers.get("Cookie")||"").split(/;\s*/).find(v=>v.startsWith(cookie+"="))?.slice(cookie.length+1);

  if(!ready) ready=db.batch(schema.map(sql=>db.prepare(sql))).catch(e=>{ready=null;throw e;});
  await ready;
  if((action==="register"||action==="login")&&req.method==="POST"){
    if(!req.headers.get("Content-Type")?.startsWith("application/json") || Number(req.headers.get("Content-Length"))>1200) return fail("格式错误。",400);
    const payload=await req.json().catch(()=>null);
    const name=String(payload?.name||"").normalize("NFKC").trim().toLowerCase();
    const proof=payload?.proof;
    if(!/^[a-z0-9_\-\u4e00-\u9fff]{3,24}$/.test(name)||typeof proof!=="string"||!/^[0-9a-f]{64}$/.test(proof))return fail("用户名或密码格式不正确。",400);
    const ip=req.headers.get("CF-Connecting-IP")||"local";
    if(await limited(db,action+ip,action==="register"?8:40,now) || await limited(db,"name:"+name,16,now))
      return fail("尝试过于频繁，请稍后再试。",429);
    const fresh=action==="register";
    const user=fresh?{id:random(16),name,salt:random(16)}:await db.prepare("SELECT * FROM fm_users WHERE name=?").bind(name).first();
    const verifier=await hash("fm/v1/"+(user?.salt||random(16))+"/"+proof);
    if(fresh){
      const insert=await db.prepare("INSERT OR IGNORE INTO fm_users(id,name,salt,verifier,created) VALUES(?,?,?,?,?)")
        .bind(user.id,name,user.salt,verifier,now).run();
      if(!insert.meta.changes)return fail("该用户名已被使用，请换一个或登录。",409);
    } else if(!user || !crypto.subtle.timingSafeEqual(utf.encode(user.verifier),utf.encode(verifier))) return fail("用户名或密码不正确。",401);
    const token=random(32);
    const changes=[db.prepare("INSERT INTO fm_sessions VALUES(?,?,?)").bind(await hash(token),user.id,now+lifetime*1000)];
    if(tok)changes.push(db.prepare("DELETE FROM fm_sessions WHERE digest=?").bind(await hash(tok)));
    await db.batch(changes);
    ctx.waitUntil(db.batch(["fm_limits","fm_sessions"].map(t=>db.prepare("DELETE FROM "+t+" WHERE expires<?").bind(now))));
    return output({user:{name,id:user.id}},200,setCookie(token));
  }
  const digest=tok?await hash(tok):"";
  if(action==="logout"&&req.method==="POST"){
    if(tok)await db.prepare("DELETE FROM fm_sessions WHERE digest=?").bind(digest).run();
    return output({ok:true},200,setCookie(""));
  }
  const user=tok && await db.prepare("SELECT u.id,u.name FROM fm_sessions s JOIN fm_users u ON s.account=u.id WHERE s.digest=? AND s.expires>?").bind(digest,now).first();
  if(action==="session"&&req.method==="GET")return output({user:user||null});
  if(!user||user.id!==req.headers.get("X-Account"))return fail("登录已失效，请重新登录。",401);
  if(action!=="archive")return fail("未知请求。",404);
  const rev=Number(req.headers.get("X-Revision")??-1);
  if(req.method==="GET"){
    const meta=await db.prepare("SELECT rev,updated FROM fm_archives WHERE account=?").bind(user.id).first();
    if(!meta||meta.rev===rev)return output({rev:meta?.rev||0,updated:meta?.updated||0});
    const row=await db.prepare("SELECT rev,updated,sealed FROM fm_archives WHERE account=?").bind(user.id).first();
    return output(new Uint8Array(row.sealed).buffer,200,{"X-Revision":String(row.rev),"X-Updated":String(row.updated)});
  }
  if(!Number.isSafeInteger(rev)||rev<0||req.headers.get("Content-Type")!=="application/octet-stream")return fail("无效的存档版本。",400);
  const size=Number(req.headers.get("Content-Length"));
  if(size>MAX||size<29)return fail("压缩后的云存档上限为 1.85 MB，请减少已保存的课件。",413);
  const data=await req.arrayBuffer();
  if(data.byteLength!==size)return fail("存档数据不完整。",400);
  const update=rev===0?
    db.prepare("INSERT OR IGNORE INTO fm_archives(account,rev,updated,sealed) VALUES(?,1,?,?)").bind(user.id,now,data):
    db.prepare("UPDATE fm_archives SET rev=rev+1,updated=?,sealed=? WHERE account=? AND rev=?").bind(now,data,user.id,rev);
  const saved=await update.run();
  if(!saved.meta.changes)return fail("存档已有更新，需合并。",409);
  return output({rev:rev+1,updated:now});
}
export default {
  async fetch(req,env,ctx) {
    const url=new URL(req.url);
    if(!url.pathname.startsWith("/cloud/")) return env.ASSETS.fetch(req);
    try {return await api(req,env,url,ctx);}
    catch {return fail("云端暂时不可用，稍后再试。",503);}
  }
};
