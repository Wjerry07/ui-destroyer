// Repeated injection into the same tab must keep the current undo log alive.
(function install() {
  'use strict';
  globalThis.udInstallEngine = install;
  if (globalThis.UIDestroyer) return;

  const skip = 'script,style,template,noscript,svg,math,canvas,iframe,object,code,pre,kbd,samp,input,textarea,select,option,[contenteditable],[role="textbox"],[hidden],[data-ud-ignore]';
  const names = '[data-username],.username,.user-name,.userName,.user_name,#username,[itemprop="name"][class*="user" i],[data-testid*="username" i],[data-testid="user-name"]';
  const german = 'Donaudampfschifffahrtsgesellschaftskapitän';
  const broken = 'data:image/png;base64,AA==';
  const undo = [];
  const targets = new Map();
  let options = {}, active = false, issues = [], baseline = [], snapshot;
  let clearMarks = () => {};
  let sequence = 0;

  function normalize(input = {}) {
    return {
      expand: [50, 100, 300].includes(+input.expand) ? +input.expand : 0,
      images: !!input.images, username: !!input.username, numbers: !!input.numbers,
      rtl: !!input.rtl, font: [100, 200].includes(+input.font) ? +input.font : 0,
      german: !!input.german
    };
  }

  // Only revert fields still holding our value. Preserve app edits and listeners.
  function attribute(el, key, value) {
    const prev = el.getAttribute(key);
    if (prev === value) return;
    undo.push(() => {
      if (el.getAttribute(key) !== value) return;
      if (prev === null) el.removeAttribute(key);
      else el.setAttribute(key, prev);
    });
    el.setAttribute(key, value);
  }

  function style(el, key, value) {
    const s = el.style, original = el.getAttribute('style');
    const prev = s.getPropertyValue(key), priority = s.getPropertyPriority(key);
    s.setProperty(key, value, 'important');
    const applied = s.getPropertyValue(key), appliedStyle = el.getAttribute('style');
    undo.push(() => {
      if (s.getPropertyValue(key) !== applied || s.getPropertyPriority(key) !== 'important') return;
      if (el.getAttribute('style') === appliedStyle) {
        if (original === null) el.removeAttribute('style');
        else {
          el.setAttribute('style', original);
          // A restrictive style-src may reject setting even a previously valid attribute.
          if (s.getPropertyValue(key) !== prev) s.cssText = original;
        }
        return;
      }
      s.setProperty(key, prev, priority);
    });
  }

  function transform(raw, el) {
    const original = raw.trim();
    let text = original;
    if (options.username && el.closest(names)) {
      text = 'A'.repeat(100);
    } else {
      if (options.german) text = text.replace(/[\p{L}\p{M}]+/gu, german);
      if (options.expand) {
        const chars = Array.from(text);
        const extra = Math.ceil(chars.length * options.expand / 100);
        text += text.repeat(Math.floor(extra / chars.length)) + chars.slice(0, extra % chars.length).join('');
      }
      if (options.numbers) text = text.replace(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu, '999,999,999');
    }
    return raw.replace(original, () => text);
  }

  function apply() {
    const edits = [], fonts = new Map(), images = [];
    const root = document.body;
    if (!root || root.matches(skip) || root.isContentEditable) throw new Error('No editable test surface');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node => {
      if (node.nodeType === Node.TEXT_NODE) return node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      if (node.matches(skip) || getComputedStyle(node).display === 'none') return NodeFilter.FILTER_REJECT;
      return options.images && node instanceof HTMLImageElement ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    });

    // Take all computed measurements before changing inherited sizes.
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node instanceof HTMLImageElement) {
        images.push(node);
        continue;
      }
      const el = node.parentElement;
      const computed = getComputedStyle(el);
      if (computed.visibility !== 'visible') continue;
      if (options.font) fonts.set(el, parseFloat(computed.fontSize) * (1 + options.font / 100));
      const next = transform(node.data, el);
      if (next !== node.data) edits.push([node, node.data, next]);
    }
    if (options.rtl) {
      attribute(document.documentElement, 'dir', 'rtl');
      style(document.documentElement, 'direction', 'rtl');
      style(root, 'direction', 'rtl');
    }
    for (const [el, size] of fonts) style(el, 'font-size', size + 'px');
    for (const [node, prev, next] of edits) {
      undo.push(() => { if (node.data === next) node.data = prev; });
      node.data = next;
    }
    for (const img of images) {
      if (img.parentElement instanceof HTMLPictureElement) {
        for (const source of img.parentElement.querySelectorAll('source')) attribute(source, 'srcset', broken);
      }
      if (img.hasAttribute('srcset')) attribute(img, 'srcset', broken);
      attribute(img, 'src', broken);
      if (img.loading === 'lazy') attribute(img, 'loading', 'eager');
    }
  }

  // A single fixed, non-interactive layer never contributes to the document's scroll width.
  function highlight(rows, selected) {
    clearMarks();
    if (!rows.length) return;
    const host = document.createElement('div');
    host.setAttribute('data-ud-ignore', '');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'all:initial!important;display:block!important;position:fixed!important;inset:0!important;overflow:hidden!important;pointer-events:none!important;z-index:2147483646!important';
    const shadow = host.attachShadow({ mode: 'closed' });
    const seen = new Set(), marks = [];
    for (const row of rows) {
      const el = targets.get(row.id);
      if (!el || seen.has(el)) continue;
      seen.add(el);
      const mark = document.createElement('div');
      const focus = selected === row.id;
      const color = focus ? '#7c3aed' : row.severity === 'low' ? '#ed8400' : '#ff254c';
      mark.style.cssText = `position:absolute;box-sizing:border-box;pointer-events:none;border:${focus ? 4 : 2}px solid ${color};background:${color}14;border-radius:4px`;
      shadow.append(mark);
      marks.push([el, mark]);
    }
    document.documentElement.append(host);
    let frame = 0;
    function paint() {
      frame = 0;
      const rects = marks.map(([el]) => el.getBoundingClientRect());
      marks.forEach(([, mark], index) => {
        const r = rects[index];
        Object.assign(mark.style, {
          display: r.width && r.height ? 'block' : 'none',
          left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px'
        });
      });
    }
    const refresh = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const observer = new ResizeObserver(refresh);
    for (const [el] of marks) observer.observe(el);
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);
    paint();
    clearMarks = () => {
      window.removeEventListener('scroll', refresh, true);
      window.removeEventListener('resize', refresh);
      observer.disconnect();
      cancelAnimationFrame(frame);
      host.remove();
      clearMarks = () => {};
    };
  }

  function state() {
    return { active, options, issues, baselineCount: baseline.length,
      ...(snapshot || { viewport: { width: innerWidth, height: innerHeight }, path: location.pathname }) };
  }

  function scan() {
    clearMarks();
    const before = new Map();
    for (const item of baseline) {
      if (!before.has(item.element)) before.set(item.element, new Map());
      before.get(item.element).set(item.type, item.px);
    }
    const results = globalThis.udDetect();
    targets.clear();
    issues = results.map(({ element, ...info }) => {
      const id = String(++sequence);
      targets.set(id, element);
      const prev = before.get(element)?.get(info.type);
      const change = !active ? 'existing' : prev == null ? 'new' : info.px > prev + 1 ? 'worse' : 'existing';
      return { ...info, id, change };
    });
    snapshot = { viewport: { width: innerWidth, height: innerHeight }, path: location.pathname };
    highlight(issues.filter(i => !active || i.change !== 'existing'));
    return state();
  }

  function restore() {
    clearMarks();
    targets.clear();
    while (undo.length) undo.pop()();
    active = false;
    options = {};
    issues = [];
    baseline = [];
    snapshot = null;
    return state();
  }

  const settle = () => new Promise(resolve => setTimeout(resolve, 120));
  async function run(input) {
    const wasActive = active;
    restore();
    if (wasActive) await settle();
    try {
      baseline = globalThis.udDetect();
      options = normalize(input);
      active = true;
      apply();
      await settle();
      return scan();
    } catch (err) {
      restore();
      throw err;
    }
  }

  function locate(id) {
    const el = targets.get(id);
    if (!el?.isConnected) return false;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    highlight(issues.filter(i => i.id === id), id);
    return true;
  }

  // Serialize popup actions even across a close/reopen during image loading.
  let queue = Promise.resolve();
  const enqueue = fn => (...args) => {
    const pending = queue.then(() => fn(...args));
    queue = pending.catch(() => {});
    return pending;
  };
  globalThis.UIDestroyer = {
    run: enqueue(run), scan: enqueue(scan), status: enqueue(state),
    restore: enqueue(restore), locate: enqueue(locate)
  };
})();
