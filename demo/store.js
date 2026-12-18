(() => {
  const $ = selector => document.querySelector(selector);
  const icons = {
    calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
    export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    down:'m6 9 6 6 6-6',
    right:'M4 12h16m-6-6 6 6-6 6',
    sort:'M7 20V4l-4 4m14-4v16l4-4',
    up:'M5 19 19 5M7 5h12v12',
    fall:'m5 5 14 14M7 19h12V7'
  };
  const icon = key => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
  document.querySelectorAll('[data-icon]').forEach(i => i.innerHTML=icon(i.dataset.icon));
  const merchandise = [
    ['Studio One','headphones',149,118],
    ['Mono Speaker','speaker',99,132],
    ['Orbit Turntable','record',259,39],
    ['Pods Mini','buds',69,108]
  ];
  const sales = [620,840,710,1280,1050,1140,760,940,1700,1800,1380,1480,1250,890,1360,1550,2240,1900,1700,2440,2000,1500,1660,2310,2860,2440,2670,2240,2780,3420];
  const previous = [330,460,620,550,1050,860,540,720,930,1030,860,1100,800,650,710,880,1360,1050,1300,1500,1020,890,1170,1480,1680,1560,1690,1470,1600,1900];
  const money = n => '$'+n.toLocaleString('en-US');
  const sum = arr => arr.reduce((a,b)=>a+b,0);
  const days = () => Number($('#period').value);
  let bySales = false;
  function products(){
    const sorted = merchandise.slice().sort((a,b)=>bySales ? b[3]-a[3] : b[2]*b[3]-a[2]*a[3]);
    $('#items').innerHTML = sorted.map(([name,file,price,n])=>{
      const qty = Math.round(n*days()/30);
      return `<div class="item"><img width="46" height="46" src="${file}.svg" alt="${name}"><div><strong class="product-name">${name}</strong><small>${qty} sold</small></div><b>${money(price*qty)}</b></div>`;
    }).join('');
  }
  function render(){
    const values = sales.slice(-days());
    const prior = previous.slice(-days());
    const revenue = sum(values);
    const orders = Math.round(465*days()/30);
    const rows = [
      ['Total revenue', money(revenue),(100*(revenue/sum(prior)-1)).toFixed(1),'0,26 8,21 16,23 24,12 32,17 40,8 48,12 56,4 64,6 72,1'],
      ['Orders', orders, '18.2','0,25 8,20 16,23 24,14 32,17 40,7 48,14 56,13 64,6 72,1'],
      ['Avg. order value', money(+(revenue/orders).toFixed(2)), '-3.6','0,3 8,6 16,4 24,12 32,9 40,16 48,14 56,23 64,19 72,26'],
      ['Conversion rate', (3.8+days()/100).toFixed(2)+'%', '8.4','0,25 8,19 16,20 24,12 32,16 40,14 48,15 56,6 64,9 72,1']
    ];
    $('#metrics').innerHTML = rows.map(([name,value,rate,points],i)=>`<article class="card metric">
      <span class="metric-label">${name}</span><strong class="metric-value">${value}</strong>
      <div class="rate ${rate<0?'negative':''}">${icon(rate<0?'fall':'up')}${Math.abs(rate)}%</div>
      <svg class="spark" viewBox="0 0 72 30" aria-hidden="true"><polyline points="${points}" fill="none" stroke="${i===2?'#ec7048':i?'#80b93e':'#314f21'}" stroke-width="2.3" stroke-linejoin="round"/></svg>
    </article>`).join('');
    products();
    const path = data => data.map((v,i)=>(i?'L':'M')+(i*720/(days()-1))+' '+(200-v/20)).join(' ');
    const ticks = [0,1,2,3,4];
    $('#chart').innerHTML = `<div class="plot" dir="ltr"><svg viewBox="0 0 720 200" preserveAspectRatio="none" aria-label="Daily revenue in dollars">
      <defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#b2ed6c" stop-opacity=".55"/><stop offset="1" stop-color="#b2ed6c" stop-opacity=".02"/></linearGradient></defs>
      ${ticks.map(i=>`<path d="M0 ${i*50}h720" stroke="#dce2d6" stroke-dasharray="4 4"/>`).join('')}
      <path d="${path(values)}V200H0Z" fill="url(#fill)"/>
      <path d="${path(prior)}" stroke="#b6c0b0" fill="none" stroke-width="2" stroke-dasharray="6 5"/>
      <path d="${path(values)}" stroke="#77af37" fill="none" stroke-width="3" stroke-linejoin="round"/>
      </svg>
      ${ticks.map(i=>`<span class="tick y" style="top:${i*25}%">$${4-i}${i<4?'k':''}</span>`).join('')}
      ${[...new Set(ticks.map(i=>Math.round(i*(days()-1)/4)))].map(i=>`<span class="tick x" style="left:${i*100/(days()-1)}%">Jun ${31-days()+i}</span>`).join('')}
      <div id="tip" hidden></div></div>`;
    const plot = $('.plot'), tip=$('#tip');
    plot.onpointermove=e=>{
      const x=(e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth;
      const idx=Math.max(0,Math.min(days()-1,Math.round(x*(days()-1))));
      tip.hidden=false;
      tip.textContent='Jun '+(31-days()+idx)+' · '+money(values[idx]);
      tip.style.left=Math.min(plot.clientWidth-45,Math.max(45,x*plot.clientWidth))+'px';
      tip.style.top=(100-values[idx]/40)+'%';
    };
    plot.onpointerleave=()=>tip.hidden=true;
  }
  $('#period').onchange=render;
  $('#rank').onclick=()=>{
    bySales=!bySales;
    $('#rank').firstChild.data=bySales?'Units sold ':'Revenue ';
    products();
  };
  $('#export').onclick=()=>{
    const csv='Date,Revenue (USD)\n'+sales.slice(-days()).map((v,i)=>'Jun '+(31-days()+i)+','+v).join('\n');
    const a=document.createElement('a');
    a.download='forma-revenue.csv';
    a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);
    a.click();
  };
  let showAll=false;
  function orders(){
    const people=['Ava Miller','Henry Chen','Noah Park','Olivia Reed','Jay Lin','Maya Brooks','Eli Young','Sam Lee'];
    $('tbody').innerHTML=people.slice(0,showAll?8:3).map((who,i)=>{
      const [name,,price]=merchandise[i%4];
      const status=['Paid','Pending','Paid','Refunded'][i%4];
      return `<tr><td>#FM-${2098-i}</td><td>${who}</td><td>${name}</td><td>Jun ${30-Math.floor(i/3)}</td><td><span class="badge ${status}">${status}</span></td><td>${money(price)}.00</td></tr>`;
    }).join('');
  }
  $('#more').onclick=()=>{
    showAll=!showAll;
    $('#more').firstChild.data=showAll?'Show less ':'View all ';
    orders();
  };
  document.querySelectorAll('nav a').forEach(a=>a.onclick=()=>{
    $('nav .selected').classList.remove('selected');
    a.classList.add('selected');
  });
  orders();
  render();
})();
