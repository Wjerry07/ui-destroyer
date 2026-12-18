(async () => {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  const target = {tabId:tab.id};
  let loaded = false;
  async function call(method, arg) {
    if (!loaded) {
      const [check] = await chrome.scripting.executeScript({
        target, func: () => !!globalThis.UIDestroyer
      });
      if (!check.result) await chrome.scripting.executeScript({
        target, files:['detect.js','engine.js']
      });
      loaded = true;
    }
    const [reply] = await chrome.scripting.executeScript({
      target, func:(key,value) => globalThis.UIDestroyer[key](value),
      args:[method,arg ?? null]
    });
    if (reply.result == null) throw Error('页面无响应，请重新打开插件。');
    return reply.result;
  }
  mountDestroyer(document.body,call,chrome.runtime.getURL('panel.css'));
})();
