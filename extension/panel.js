function mountDestroyer(host,call,url,close) {
  const root = host.attachShadow({mode:'open'});
  const $ = s => root.querySelector(s);
  const rows = [
    ['expand','Aa','文字膨胀',[50,100,300]],
    ['username','@','超长用户名','100 字符'],
    ['numbers','#','极端数字','999,999,999'],
    ['images','◩','图片加载失败','IMG'],
    ['rtl','⇤','从右向左布局','RTL'],
    ['font','T↗','放大字号',[100,200]],
    ['german','ß','德语复合长词','DE']
  ];
  root.innerHTML = `
    <link rel="stylesheet">
    <main>
    <header><img width="32" height="32"><strong>UI Destroyer</strong>
      <small id="state">V0.1</small>${close?'<button id="close" title="关闭">×</button>':''}</header>
    <nav><button id="setup">压力场景</button><button id="results">检测结果 <b>0</b></button></nav>
    <section id="controls">
      <div class="line"><span>选择测试条件</span><button id="all">全部开启</button></div>
      ${rows.map(([key,icon,label,detail])=>`
        <div class="row"><label><i>${icon}</i>${label}<input type="checkbox" id="${key}"></label>
        ${Array.isArray(detail)?`<select aria-label="${label}幅度" id="${key}Size">${detail.map(n=>'<option value="'+n+'">+'+n+'%</option>').join('')}</select>`:'<code>'+detail+'</code>'}</div>`).join('')}
    </section>
    <section id="findings" hidden>
      <div class="line"><span id="info"></span><label><input type="checkbox" id="existing"> 含已有</label></div>
      <div id="list"></div>
      <div class="exports"><button id="copy">复制 AI 报告</button><button id="md">↓ MD</button><button id="json">↓ JSON</button><button id="spec">↓ 测试</button></div>
    </section>
    <footer>
      <button id="run">✹　DESTROY PAGE</button>
      <div class="actions"><button id="scan">◎　重新检测</button><button id="restore">↶　恢复页面</button></div>
      <div id="note" role="status"></div>
    </footer></main>`;
  $('link').href=url;
  $('img').src=new URL('48.png',url);
  if(close) $('#close').onclick=close;
  let state, busy=false;
  const note = msg => $('#note').textContent=msg;
  function select(results) {
    $('#setup').classList.toggle('selected',!results);
    $('#results').classList.toggle('selected',results);
    $('#controls').hidden=results;
    $('#findings').hidden=!results;
    $('#run').hidden=results;
  }
  $('#setup').onclick=()=>select(false);
  $('#results').onclick=()=>select(true);
  function set(values){
    for(const [key,,,detail] of rows){
      $('#'+key).checked=!!values[key];
      if(Array.isArray(detail)) $('#'+key+'Size').value=values[key]||detail.at(-1);
    }
    update();
  }
  function update(){
    const n=$('#controls').querySelectorAll(':checked:not(option)').length;
    $('#run').disabled=!n;
    $('#all').textContent=n===rows.length?'全部清空':'全部开启';
  }
  $('#all').onclick=()=>set($('#all').textContent==='全部清空'?{}:Object.fromEntries(rows.map(([k,,,v])=>[k,Array.isArray(v)?v.at(-1):true])));
  $('#controls').onchange=e=>{
    if(e.target.tagName==='SELECT') e.target.closest('.row').querySelector('input').checked=true;
    update();
  };
  function options(){
    return Object.fromEntries(rows.map(([k,,,d])=>[k,Array.isArray(d)?Number($('#'+k).checked)*Number($('#'+k+'Size').value):$('#'+k).checked]));
  }
  function render(){
    const {issues,active,viewport,baselineCount}=state;
    const changed=issues.filter(i=>i.change!=='existing');
    $('nav b').textContent=active?changed.length:issues.length;
    $('#state').textContent=active?'● 测试中':'V0.1';
    $('#info').textContent=viewport.width+' × '+viewport.height+(active?' · 基线 '+baselineCount:' · 当前页面');
    $('#existing').parentElement.hidden=!active;
    const list=$('#list');
    list.replaceChildren();
    const visible=active&&!$('#existing').checked?changed:issues;
    if(!visible.length) list.textContent=active?'未发现新增或恶化的问题。':'选择压力场景，或点击下方按钮检测当前页面。';
    for(const item of visible){
      const button=document.createElement('button');
      button.className='issue '+item.severity;
      button.textContent=({new:'新增',worse:'恶化',existing:'已有'})[item.change]+' · '+item.message;
      const path=document.createElement('code');
      path.textContent=item.selector;
      button.append(path);
      button.title='点击定位 '+item.selector;
      button.onclick=()=>execute('locate',item.id);
      list.append(button);
    }
  }
  $('#existing').onchange=render;
  async function execute(method,arg){
    if(busy) return;
    busy=true;
    $('main').inert=true;
    note('正在读取布局…');
    try {
      const next=await call(method,arg);
      if(method==='locate') {
        if(next && close) close();
        note(next?'已定位元素 · 重新检测可显示全部标记':'元素已变化，请重新检测');
        return;
      }
      state=next;
      if(method==='status'&&state.active) set(state.options);
      render();
      select(method==='scan'||state.active||state.issues.length>0);
      note(method==='restore'?'已撤销测试修改':'本地运行 · 建议在开发环境测试');
    } catch(err){
      console.warn(err);
      note('无法操作此页。请打开普通网页，本地文件需开启文件访问权限。');
    } finally {busy=false; $('main').inert=false;}
  }
  $('#run').onclick=()=>execute('run',options());
  for(const m of ['restore','scan']) $('#'+m).onclick=()=>execute(m);
  for(const m of ['copy','md','json','spec']) $('#'+m).onclick=async()=>{
    if(!state) return;
    try {note(await exportDestroyer(m,state));}
    catch(err){note('导出失败，请尝试下载 MD 文件'); console.warn(err);}
  };
  set({expand:100,username:true,numbers:true,images:true});
  select(false);
  execute('status');
}
