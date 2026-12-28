import { createServer } from "node:http";
import { join } from "node:path";
import { mkdirSync, writeFileSync, readFileSync, unlinkSync } from "node:fs";
import { appFor } from "../server/app.mjs";
import { Store, localKey, secret } from "../server/store.mjs";

const home = process.env.BACKBOARD_HOME;
if (!home) throw Error("Choose a private data folder.");
mkdirSync(home,{recursive:true,mode:0o700});
const key = localKey(home);
const db = new Store(join(home,"workspace.sqlite"),false);
const control = secret();
const desktop=process.argv.includes('--desktop');
const signalFile=join(home,'running.json');
let closing = false;
const server = createServer();
function finish(){
  if(closing)return;
  closing=true;
  server.close(()=>{db.db.close();process.exit(0)});
  if (!desktop) {
    try {if (JSON.parse(readFileSync(signalFile)).control===control) unlinkSync(signalFile)} catch {}
  }
  setTimeout(()=>process.exit(1),3000).unref();
}
process.on('SIGTERM',finish);
process.on('SIGINT',finish);
server.listen(Number(process.env.BACKBOARD_PORT || 0),"127.0.0.1",()=>{
  const origin='http://127.0.0.1:'+server.address().port;
  const login=()=>origin+'/#login='+db.issue('login','앱',{expires:Date.now()+90000}).token;
  const app=appFor(db,origin,key);
  server.on("request",(req,res)=>{
    if(!desktop && req.method==='POST' && req.headers.host===new URL(origin).host &&
        req.headers['x-backboard-control']===control && !req.headers.origin){
      if(req.url==='/_open'){res.end(login());return}
      if(req.url==='/_stop'){res.end("ok");finish();return}
    }
    app(req,res);
  });
  if (desktop) {
    process.stdout.write(login()+'\n');
    process.stdin.resume();
    process.stdin.on('end',finish);
  } else {
    writeFileSync(signalFile, JSON.stringify({origin,control}),{mode:0o600});
    process.send?.({url:login()});
  }
});
