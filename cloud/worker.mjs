import {DurableObject} from 'cloudflare:workers';
import {timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {WorkspaceStore, digest, parse, fail, title, loginKey} from '../server/workspace.mjs';
import {buildServer} from '../server/tools.mjs';

// One private workspace per installation. All document versions, credentials and
// comments live in a single SQLite-backed Durable Object. No shared control plane.
class CloudStore extends WorkspaceStore {
  constructor(storage) {
    super();
    this.storage = storage;
    const exec=(sql, ...args)=>storage.sql.exec(sql,...args);
    this.db={
      exec:ddl=>{for (const statement of ddl.split(';'))if(statement.trim())exec(statement)},
      prepare:sql=>({
        run:(...args)=>({changes:exec(sql,...args).rowsWritten}),
        all:(...args)=>exec(sql,...args).toArray(),
        get:(...args)=>exec(sql,...args).toArray()[0],
      })
    };
    this.initialize(false);
  }
  atomic(fn) {return this.storage.transactionSync(fn)}
}
const sessionKey="__Host-backboard";
function json(data,status=200,extra={}){
  return Response.json(data,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=(), payment=()', ...extra}});
}
const uuid=z.string().uuid();
const safeName=title.max(60);
const responseError = (e)=>e instanceof z.ZodError?json({error:"입력값을 확인하세요."},400):
  e.status?json({error:e.message},e.status):json({error:"요청을 처리하지 못했어요."},500);

export class Workspace extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.db=new CloudStore(ctx.storage)}
  async fetch(req){
    try{return await this.dispatch(req)}catch(err){return responseError(err)}
  }
  async dispatch(req){
    const {origin,pathname,searchParams}=new URL(req.url), s=this.db;
    const post=req.method==='POST', isMcp=pathname==='/mcp';
    if(req.headers.has('origin') && req.headers.get('origin')!==origin) fail(403,"허용되지 않은 주소예요.");
    if(req.method!=='GET'&&!post)fail(405,"지원하지 않는 요청이에요.");
    if(post && (!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||"")||(!isMcp &&req.headers.get('x-boards')!=='web')))fail(415,"잘못된 형식이에요.");
    const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    const owner=this.env.BACKBOARD_OWNER_KEY;
    if(!owner||owner.length<32)fail(503,"설정이 필요해요.");
    if(isMcp){
      const agent=s.auth(token,'agent');
      if(!agent) return json({error:'Unauthorized'},401,{'www-authenticate':'Bearer realm="109"'});
      if(!post)fail(405,'POST only');
      const server=buildServer(s,agent,origin);
      const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
      await server.connect(transport);
      try{return await transport.handleRequest(req)}finally{await server.close()}
    }
    let body={};
    if(post){
      const raw=await req.text();
      if(raw.length>4000000)fail(413,"파일이 너무 커요.");
      try{body=JSON.parse(raw)}catch{fail(400,"잘못된 JSON이에요.")}
      if(!body||typeof body!=='object'||Array.isArray(body))fail(400,"잘못된 JSON이에요.");
    }
    if(post&&pathname==='/api/login'){
      const key=loginKey.parse(body.key), code=s.auth(key,'login');
      if(!code&&!timingSafeEqual(Buffer.from(digest(key)),Buffer.from(digest(owner))))fail(401,"접속 키를 확인하세요.");
      if(code)s.revoke(code.id,'login');
      s.query("DELETE FROM credentials WHERE json_extract(body,'$.expires')<=?",Date.now());
      if(!code&&body.issue)return json({key:s.issue('login','일회용',{expires:Date.now()+90000}).token});
      const age=30*86400;
      const login=s.issue('session','웹',{expires:Date.now()+age*1000});
      return json({ok:true},200,{'set-cookie':sessionKey+'='+login.token+'; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax; Path=/'});
    }
    const review=req.headers.get('x-review');
    const viewer=review?s.auth(review,'share'):null;
    const session=s.auth(req.headers.get('cookie')?.split(';').map(t=>t.trim()).find(t=>t.startsWith(sessionKey+'='))?.slice(sessionKey.length+1),'session');
    if(review){
      if(!viewer||s.info(viewer.board).archived)fail(403,'이 링크의 공유가 종료됐거나 잘못된 주소예요.');
      const base='/api/boards/'+viewer.board;
      if(searchParams.has('version') || !(post?viewer.role==='comment' && pathname===base+'/comments':pathname===base)) fail(403,'허용되지 않은 요청이에요.');
    }else if(!session)fail(401,'로그인이 필요해요.');
    if(post&&pathname==='/api/logout'){
      s.revoke(session.id,'session');
      return json({ok:true},200,{'set-cookie':sessionKey+'=; Secure; HttpOnly; SameSite=Lax; Max-Age=0; Path=/'});
    }
    if(pathname==='/api/templates')return json(post?s.addTemplate(body):s.templates());
    if(post&&pathname==='/api/templates/remove')return json(s.removeTemplate(body));
    if(pathname==='/api/boards'){
      if(post)return json(s.create(body,"나"));
      let left=1300000;
      const boards=s.list().map(b=>{
        if(left<=0)return b;
        const src=s.preview(b.id);
        const preview=b.format==='note'?src.slice(0,1200):src;
        if(preview.length<75000&&preview.length<=left){left-=preview.length;return {...b,preview}}
        return b;
      });
      return json({boards,folders:s.folders(),agents:s.credentials('agent')})
    }
    if(post&&pathname==='/api/folders'){
      const name=title.max(50).parse(body.name);
      body.remove?s.removeFolder(name):s.folder(name);
      return json({ok:true});
    }
    if(post&&pathname==='/api/agents'){
      const {name,board,readOnly}=parse({name:safeName,board:uuid.optional(),readOnly:z.boolean()},body);
      if(board)s.info(board);
      return json(s.issue('agent',name,{board,readOnly}));
    }
    if(post&&pathname==='/api/revoke'){
      s.revoke(uuid.parse(body.id),z.enum(['agent','share']).parse(body.kind));return json({ok:true});
    }
    const route=pathname.match(/^\/api\/boards\/([\da-fA-F-]{36})(?:\/([a-z]+))?$/);
    if(!route)fail(404,'경로가 없어요.');
    const [,id,action]=route;
    if(!post&&!action){
      const b=s.get(id,searchParams.has('version')?z.coerce.number().int().positive().parse(searchParams.get('version')):undefined);
      const comments=s.comments(id);
      if(viewer){
        const {title,format,updated,version}=b;
        const source=s.preview(id);
        return json({id,title,source,format,updated,version,latest:version,role:viewer.role,comments:viewer.role==='comment'?comments.filter(c=>c.version>=viewer.since):[]});
      }
      return json({...b,comments,history:s.history(id),links:s.credentials('share',id)});
    }
    if(!post)fail(405,"POST only");
    switch(action){
      case 'update':return json(s.update(id,body,'나'));
      case 'restore':return json(s.restore(id,body,'나'));
      case 'meta':return json(s.meta(id,body));
      case 'comments':
        return json(s.comment(id,body,viewer?'게스트 · '+viewer.name:'나',{latestOnly:!!viewer}));
      case 'resolve':return json(s.resolve(id,uuid.parse(body.id),z.boolean().parse(body.resolved),'나'));
      case 'share':{
        const b=s.info(id);
        if(b.archived)fail(409,'보관함에서 먼저 복원하세요.');
        const {name,role}=parse({name:safeName,role:z.enum(['view','comment'])},body);
        return json(s.issue('share',name,{board:id,role,since:b.version}));
      }
      default:fail(404,'경로가 없어요.');
    }
  }
}
export default {
  fetch(request,env) {
    if(new URL(request.url).pathname==='/health')return json({service:'backboard',ok:true});
    return env.WORKSPACE.getByName("personal").fetch(request);
  }
};
