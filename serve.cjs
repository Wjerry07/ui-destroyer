const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const types = {html:'text/html',css:'text/css',js:'text/javascript',png:'image/png',svg:'image/svg+xml',webp:'image/webp'};
const server = module.exports = http.createServer((req,res)=>{
  let file=req.url.split('?')[0];
  if (file==='/' || file==='/demo') return res.writeHead(302,{Location:'/demo/'}).end();
  if(file==='/demo/') file+='index.html';
  if(!/^\/(demo|extension)\/([\w-]+\/)*[\w.-]+$/.test(file) || !Object.hasOwn(types,file.split('.').pop()))
    return res.writeHead(404).end();
  fs.readFile(path.join(__dirname,file),(err,data)=>{
    if(err) return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Cache-Control':'no-store'}).end(data);
  });
});
if(require.main===module) server.listen(Number(process.env.PORT)||4173,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/demo/'));
