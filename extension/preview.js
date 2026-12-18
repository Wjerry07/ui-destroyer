(() => {
  const url = new URL('.',document.currentScript.src);
  const launch = document.getElementById('ud-launch');
  const host = document.createElement('div');
  host.dataset.udIgnore = '';
  host.style.cssText = 'position:fixed;top:64px;right:12px;width:min(380px,calc(100vw - 24px));z-index:2147483647;direction:ltr;color-scheme:dark;';
  host.hidden = true;
  document.body.append(host);
  const close = () => { host.hidden=true; launch.focus({preventScroll:true}); };
  launch.addEventListener('click', () => {
    host.hidden = !host.hidden;
    if(host.hidden) return;
    if(!host.shadowRoot) mountDestroyer(host,(method,arg)=>UIDestroyer[method](arg), url+'panel.css',close);
  });
  document.addEventListener('keydown',e=>{ if(!host.hidden && e.key==='Escape') close(); });
})();
