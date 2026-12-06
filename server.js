const http=require('http'),fs=require('fs'),path=require('path');const {WebSocketServer}=require('ws');
const ROOT=__dirname;
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json','.json':'application/json','.ico':'image/x-icon'};
const BLOCK=new Set(['server.js','package.json','package-lock.json']);
const srv=http.createServer((req,res)=>{
  let p;try{p=decodeURIComponent(req.url.split('?')[0])}catch(e){res.writeHead(400);return res.end()}
  if(p.endsWith('/'))p+='index.html';
  const f=path.normalize(path.join(ROOT,p));
  if(!f.startsWith(ROOT+path.sep)||f.includes('node_modules')||BLOCK.has(path.basename(f))||path.basename(f).startsWith('.')){res.writeHead(404);return res.end('not found')}
  fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end('not found')}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(d)});
});
const wss=new WebSocketServer({server:srv,path:'/ws',maxPayload:512*1024});
const rooms=new Map();
function mkCode(){const A='ABCDEFGHJKLMNPRSTUVWXYZ';let c;do{c='';for(let i=0;i<4;i++)c+=A[Math.random()*A.length|0]}while(rooms.has(c));return c}
function other(ws){const r=rooms.get(ws.room);if(!r)return null;return ws.role==='host'?r.guest:r.host}
wss.on('connection',ws=>{
  ws.isAlive=true;ws.on('pong',()=>{ws.isAlive=true});
  ws.on('message',buf=>{let m;try{m=JSON.parse(buf)}catch(e){return}
    if(m.t==='create'&&!ws.room){const c=mkCode();rooms.set(c,{host:ws,guest:null});ws.room=c;ws.role='host';ws.send(JSON.stringify({t:'created',code:c}))}
    else if(m.t==='join'&&!ws.room){const c=String(m.code||'').toUpperCase().slice(0,4),r=rooms.get(c);
      if(!r)return ws.send('{"t":"err","m":"nocode"}');if(r.guest)return ws.send('{"t":"err","m":"full"}');
      r.guest=ws;ws.room=c;ws.role='guest';ws.send('{"t":"joined"}');if(r.host.readyState===1)r.host.send('{"t":"peer"}')}
    else if(m.t==='r'){const o=other(ws);if(o&&o.readyState===1)o.send(JSON.stringify({t:'r',d:m.d}))}
  });
  ws.on('close',()=>{const r=rooms.get(ws.room);if(!r)return;const o=other(ws);if(o&&o.readyState===1)o.send('{"t":"left"}');
    if(ws.role==='host'){rooms.delete(ws.room);if(o)o.room=null}else r.guest=null});
});
setInterval(()=>{for(const ws of wss.clients){if(!ws.isAlive){ws.terminate();continue}ws.isAlive=false;try{ws.ping()}catch(e){}}},25000);
const PORT=process.env.PORT||8080;srv.listen(PORT,()=>console.log('L&M Gaims on port '+PORT));
