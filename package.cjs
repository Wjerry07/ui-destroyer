const fs = require('node:fs');
const {zipSync,unzipSync} = require('fflate');
const {version} = require('./package.json');
const assert = require('node:assert/strict');
assert.equal(require('./extension/manifest.json').version,version);
fs.mkdirSync('dist',{recursive:true});
function files(folder){
  return Object.fromEntries(fs.readdirSync(folder).map(name=>[name,fs.readFileSync(folder+'/'+name)]));
}
function pack(name,entries){
  const output='dist/ui-destroyer-'+version+'-'+name+'.zip';
  const data=zipSync(entries,{level:9});
  const check=unzipSync(data);
  for(const key of Object.keys(entries)) assert.deepEqual(Buffer.from(check[key]),entries[key]);
  fs.writeFileSync(output,data);
  console.log(output,data.length+' bytes');
}
pack('chrome',{...files('extension'),LICENSE:fs.readFileSync('LICENSE')});
const source=files('extension');
for(const key of Object.keys(source)){
  source['extension/'+key]=source[key];
  delete source[key];
}
for(const dir of ['demo','docs','tests','.github/workflows']){
  for(const [name,data] of Object.entries(files(dir))) source[dir+'/'+name]=data;
}
for(const name of ['.gitignore','LICENSE','README.md','package.cjs','package.json','package-lock.json','serve.cjs']){
  source[name]=fs.readFileSync(name);
}
pack('source',source);
