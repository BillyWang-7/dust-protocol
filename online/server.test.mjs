import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer as createHTTPS, get as getHTTPS } from 'node:https';
import { request as requestHTTP } from 'node:http';
import { createConnection } from 'node:net';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { startRoomServer } from './server.mjs';

function dial(url, origin, headers = {}, options = {}) {
  const ws = new WebSocket(url, {origin,headers,...options});
  const messages = [], waits = [];
  ws.on('message', data => {
    const message = JSON.parse(data.toString());
    const waiter = waits.find(w => w.filter(message));
    if (waiter) { waits.splice(waits.indexOf(waiter),1); waiter.resolve(message); }
    else messages.push(message);
  });
  ws.on('error',() => {});
  ws.on('close',() => {
    for (const waiter of waits.splice(0)) waiter.reject(Error('Connection closed before expected message'));
  });
  const ready = once(ws,'open');
  function next(type, predicate = () => true) {
    const filter = m => m.type === type && predicate(m);
    const index = messages.findIndex(filter);
    if (index !== -1) return Promise.resolve(messages.splice(index,1)[0]);
    return new Promise((resolve,reject) => {
      const entry = {filter, resolve(value) { clearTimeout(timer); resolve(value); },
        reject(error) { clearTimeout(timer); reject(error); }};
      const timer = setTimeout(() => { waits.splice(waits.indexOf(entry),1); reject(Error('Timed out waiting for '+type)); }, 2500);
      waits.push(entry);
    });
  }
  return {ws,ready,next,send:msg=>ws.send(JSON.stringify(msg))};
}
const connectArgs = app => {
  const origin = new URL(app.url).origin;
  return [origin.replace(/^http/,'ws') + '/ws',origin];
};
async function httpRejectsUpgrade(url,origin,code) {
  const ws = new WebSocket(url,{origin});
  const [,response] = await once(ws,'unexpected-response');
  assert.equal(response.statusCode,code);
  response.resume();
}

test('serves only the exact online entry point and enforces browser origin', async t => {
  const server = await startRoomServer({port:0});
  t.after(()=>server.close());
  const [url,origin] = connectArgs(server);
  const page = await fetch(server.url);
  assert.equal(page.status,200);
  assert.match(page.headers.get('content-type'), /^text\/html/);
  assert.match(page.headers.get('content-security-policy'),/connect-src ws:\/\/127\.0\.0\.1/);
  assert.match(await page.text(),/DUST PROTOCOL/);
  assert.equal((await fetch(origin + '/',{redirect:'manual'})).headers.get('location'),'/play?online=1');
  assert.equal((await fetch(origin + '/index.html')).status,404);
  assert.equal((await fetch(origin + '/play')).status,404);
  assert.equal((await fetch(origin + '/play?online=1&room=0123456789')).status,200);
  assert.equal((await fetch(origin + '/play?online=1&room=BAD')).status,404);
  assert.equal((await fetch(origin + '/play?online=1&extra=1')).status,404);
  assert.equal((await fetch(server.url,{method:'POST'})).status,405);
  await httpRejectsUpgrade(url,'https://not-the-host.example',403);
  await httpRejectsUpgrade(url,undefined,403);
  await httpRejectsUpgrade(url + '?x=1',origin,404);
});

test('separate clients are isolated by invite and seat; relay only allowed directions', async t => {
  const server = await startRoomServer({port:0});
  t.after(()=>server.close());
  const args = connectArgs(server);
  const host=dial(...args), guest=dial(...args), other=dial(...args);
  await Promise.all([host.ready,guest.ready,other.ready]);
  host.send({type:'create'});
  const room = await host.next('room');
  assert.equal(room.role,'host');
  assert.match(room.code,/^[0-9A-HJKMNP-TV-Z]{10}$/);
  assert.equal((await host.next('peer')).present,false);
  const formattedCode = room.code.slice(0,5) + '-' + room.code.slice(5).toLowerCase();
  guest.send({type:'join',code:formattedCode});
  assert.deepEqual(await guest.next('room'),{type:'room',code:room.code,role:'guest'});
  assert.deepEqual(await guest.next('peer'),{type:'peer',present:true});
  assert.deepEqual(await host.next('peer'),{type:'peer',present:true});
  other.send({type:'join',code:room.code});
  assert.equal((await other.next('error')).code,'ROOM_FULL');
  const game = {type:'snapshot',rev:1,time:1,round:1,state:'playing',phase:'live',phaseTime:10,roundDuration:30,
    selfId:'guest',score:{CT:0,T:0},self:{hp:100},actors:[{id:'guest',x:2.25,z:-1}],events:[],bomb:null,result:null};
  const input = {type:'input',seq:1,forward:1,strafe:0,yaw:0,pitch:0,fire:false,reload:false,spot:true};
  host.send(game); guest.send(input);
  assert.deepEqual(await guest.next('snapshot'),game);
  assert.deepEqual(await host.next('input'),input);
  guest.send(game); assert.equal((await guest.next('error')).code,'WRONG_ROLE');
  host.send(input); assert.equal((await host.next('error')).code,'WRONG_ROLE');
  guest.ws.close();
  assert.deepEqual(await host.next('peer'),{type:'peer',present:false});
  await new Promise(resolve=>setTimeout(resolve,400));
  other.send({type:'join',code:room.code});
  assert.equal((await other.next('room')).role,'guest');
  assert.deepEqual(await host.next('peer'),{type:'peer',present:true});
  host.ws.close();
  assert.deepEqual(await other.next('peer',m=>!m.present),{type:'peer',present:false});
  await new Promise(resolve=>setTimeout(resolve,400));
  other.send({type:'join',code:room.code});
  assert.equal((await other.next('error')).code,'ROOM_NOT_FOUND');
});

test('rejects malformed data, extra seats, non-finite input and large messages', async t => {
  const server = await startRoomServer({port:0,connectionsPerIP:2});
  t.after(()=>server.close());
  const [url,origin] = connectArgs(server);
  const host=dial(url,origin), guest=dial(url,origin);
  await Promise.all([host.ready,guest.ready]);
  await httpRejectsUpgrade(url,origin,429);
  host.send({type:'create'});
  guest.send({type:'join',code:(await host.next('room')).code});
  await guest.next('room');
  guest.ws.send('{"type":"input","data":{"forward":1e309}}');
  assert.equal((await guest.next('error')).code,'INVALID_MESSAGE');
  guest.send({type:'input', data:Array(15).fill('x'.repeat(160))});
  assert.equal((await guest.next('error')).code,'INVALID_MESSAGE');
  const closedGuest = once(guest.ws,'close');
  guest.ws.send(Buffer.from('text-only'));
  assert.equal((await closedGuest)[0],1008);
  const closedHost = once(host.ws,'close');
  host.send({type:'snapshot',pad:'x'.repeat(60 * 1024)});
  assert.equal((await closedHost)[0],1009);
});

test('public reverse-proxy profile verifies forwarded address by exact Host and Origin but stays loopback', async t => {
  const hostname = 'dust.example';
  const publicURL = 'https://' + hostname;
  await assert.rejects(startRoomServer({port:0,publicURL:'http://dust.example'}), /HTTPS origin/);
  await assert.rejects(startRoomServer({port:0,publicURL,lan:true}), /separate modes/);
  const server = await startRoomServer({port:0,publicURL});
  t.after(()=>server.close());
  assert.equal(server.address.address,'127.0.0.1');
  assert.equal(server.url, publicURL + '/play?online=1');
  const proxyTarget = 'ws://127.0.0.1:' + server.address.port + '/ws';
  await httpRejectsUpgrade(proxyTarget,publicURL,403);
  const host = dial(proxyTarget,publicURL,{Host:hostname});
  await host.ready;
  host.send({type:'create'});
  assert.equal((await host.next('room')).role,'host');
});


test('serves HTML and relays room traffic through a real loopback HTTPS/WSS reverse proxy', async t => {
  const candidate = 'C:/Program Files/Git/usr/bin/openssl.exe';
  const openssl = process.env.DUST_TEST_OPENSSL || (existsSync(candidate) ? candidate : 'openssl');
  const useOpenSSL = spawnSync(openssl,['version']).status === 0;
  const usePwsh = process.platform === 'win32' && spawnSync('pwsh',['-NoProfile','-Command','exit 0']).status === 0;
  if (!useOpenSSL && !usePwsh) {
    t.skip('OpenSSL or PowerShell 7 required for ephemeral certificate generation');
    return;
  }
  const tmp = await mkdtemp(join(tmpdir(),'dust-tls-test-'));
  t.after(()=>rm(tmp,{recursive:true,force:true}));
  const keyFile = join(tmp,'key.pem'), certFile = join(tmp,'cert.pem');
  const result = useOpenSSL
    ? spawnSync(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
      '-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',keyFile,'-out',certFile])
    : spawnSync('pwsh',['-NoProfile','-NonInteractive','-Command', [
      '$ErrorActionPreference = "Stop"',
      '$rsa = [System.Security.Cryptography.RSA]::Create(2048)',
      '$req = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new("CN=127.0.0.1", $rsa, [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)',
      '$san = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()',
      '$san.AddIpAddress([Net.IPAddress]::Loopback)',
      '$req.CertificateExtensions.Add($san.Build())',
      '$cert = $req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-2), [DateTimeOffset]::UtcNow.AddDays(1))',
      '[IO.File]::WriteAllText($env:DUST_TLS_TEST_CERT, $cert.ExportCertificatePem())',
      '[IO.File]::WriteAllText($env:DUST_TLS_TEST_KEY, $rsa.ExportPkcs8PrivateKeyPem())'
    ].join('; ')], {env:{...process.env,DUST_TLS_TEST_KEY:keyFile,DUST_TLS_TEST_CERT:certFile}});
  assert.equal(result.status,0,result.stderr?.toString());
  const [key,cert] = await Promise.all([readFile(keyFile),readFile(certFile)]);
  let backend;
  const sockets = new Set();
  const track = socket => {
    sockets.add(socket);
    socket.on('close',() => sockets.delete(socket));
    socket.on('error',()=>socket.destroy());
    return socket;
  };
  const proxy = createHTTPS({key,cert},(req,res) => {
    const internal = requestHTTP({host:'127.0.0.1',port:backend.address.port,path:req.url,method:req.method,headers:req.headers},up => {
      res.writeHead(up.statusCode,up.headers); up.pipe(res);
    });
    internal.on('error',()=>res.writeHead(502).end());
    req.pipe(internal);
  });
  proxy.on('upgrade',(req,socket,head) => {
    track(socket);
    const upstream = track(createConnection(backend.address.port,'127.0.0.1'));
    upstream.on('connect',() => {
      const headers = [];
      for (let i=0;i<req.rawHeaders.length;i+=2) headers.push(req.rawHeaders[i]+': '+req.rawHeaders[i+1]);
      upstream.write(req.method + ' ' + req.url + ' HTTP/1.1\r\n' + headers.join('\r\n') + '\r\n\r\n');
      if (head.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
  });
  await new Promise(resolve => proxy.listen(0,'127.0.0.1',resolve));
  const origin = 'https://127.0.0.1:' + proxy.address().port;
  t.after(async()=> {
    for (const socket of sockets) socket.destroy();
    await Promise.all([backend?.close(),new Promise(resolve=>proxy.close(resolve))]);
  });
  backend = await startRoomServer({port:0,publicURL:origin});
  const opts = {ca:cert}; // Only this probe trusts the ephemeral test certificate.
  await new Promise((resolve,reject) => {
    const request = getHTTPS(backend.url,opts,res => {
      try {
        assert.equal(res.statusCode,200);
        assert.match(res.headers['content-security-policy'],/connect-src wss:\/\/127\.0\.0\.1:/);
      } catch(error) { reject(error); }
      res.resume(); res.on('end',resolve);
    });
    request.on('error',reject);
  });
  const url = origin.replace('https','wss') + '/ws';
  const host = dial(url,origin,{},opts), guest = dial(url,origin,{},opts);
  await Promise.all([host.ready,guest.ready]);
  host.send({type:'create'});
  guest.send({type:'join',code:(await host.next('room')).code});
  assert.equal((await guest.next('room')).role,'guest');
  assert.equal((await host.next('peer',m=>m.present)).present,true);
  const input = {type:'input',seq:14,forward:1,strafe:0,yaw:0,pitch:0,fire:false,reload:true};
  guest.send(input);
  assert.deepEqual(await host.next('input'),input);
});
