// node serve.mjs <TOKEN_ENV_NAME> <gate>: starts the reviewed B1 preview against R0 with only the variables it needs
import { spawn } from 'node:child_process';
import http from 'node:http';
// logging loopback proxy to R0: method, path, status and any error text. No headers are logged.
http.createServer((q,r)=>{const u=http.request({host:'127.0.0.1',port:6901,path:q.url,method:q.method,headers:q.headers},a=>{const b=[];a.on('data',d=>b.push(d));a.on('end',()=>{const t=Buffer.concat(b);
 const p=decodeURIComponent(q.url.split('?')[0]);console.log('PROXY',q.method,p,a.statusCode,t.length,a.statusCode>=400?t.toString().slice(0,400):'');r.writeHead(a.statusCode,a.headers);r.end(t)})});q.pipe(u)}).listen(6902,'127.0.0.1');
const [name, gate] = process.argv.slice(2);
const t = process.env[name]; if (!t) throw new Error('missing ' + name);
const c = spawn('node', ['tests/fixtures/drumlet-preview.mjs', `--gate=${gate}`, '--family=91f68a82-ca1d-4afc-9b0f-97d919737d36', '--member=d361b2c7-d47f-4f7f-95f0-13442d00da96'], {
  cwd: '/home/shaun/becreative-0159-i1', stdio: 'inherit',
  env: { PATH: process.env.PATH, HOME: process.env.HOME, DIRECTUS_ADMIN: 'http://127.0.0.1:6902', DIRECTUS_CMS: 'http://127.0.0.1:6902', DIRECTUS_ADMIN_TOKEN: t } });
for (const s of ['SIGINT','SIGTERM']) process.on(s, () => c.kill(s));
c.on('exit', x => process.exit(x ?? 0));
