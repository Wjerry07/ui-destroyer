// A synchronous, read-only pass. All measurements are in CSS pixels.
(function installDetector() {
  globalThis.udInstallDetector = installDetector;
  const ignore = '[data-ud-ignore],script,style,noscript,template,svg,canvas,[inert]';
  const control = 'button,a[href],select,textarea,input:not([type=hidden]),[role=button],[role=link]';
  const clips = /^(hidden|clip)$/;
  const scrolls = /^(auto|scroll|overlay)$/;
  const safeName = /^[a-zA-Z_][a-zA-Z_-]{0,48}\d{0,3}$/;
  const tolerance = 2;

  // Avoid text selectors, arbitrary attribute values, URLs and form content.
  function pathFor(el, siblings) {
    const parts = [];
    for (let node = el; node; node = node.parentElement) {
      const testId = node.getAttribute('data-testid');
      const anchor = testId && safeName.test(testId) ? '[data-testid="' + testId + '"]'
        : safeName.test(node.id) ? '#' + node.id : '';
      if (anchor && document.querySelectorAll(anchor).length === 1) {
        parts.unshift(anchor);
        break;
      }
      const name = CSS.escape(node.localName);
      const cls = Array.from(node.classList).find(c => safeName.test(c));
      let part = name + (cls ? '.' + cls : '');
      const parent = node.parentElement;
      if (parent && parent.childElementCount > 1) {
        // Index each sibling list once, even if an entire table overflows.
        if (!siblings.has(parent)) {
          const counts = new Map(), positions = new Map();
          for (const child of parent.children) {
            const index = (counts.get(child.localName) || 0) + 1;
            positions.set(child, index);
            counts.set(child.localName, index);
          }
          siblings.set(parent, {counts, positions});
        }
        const {counts, positions} = siblings.get(parent);
        if (counts.get(node.localName) > 1) part += ':nth-of-type(' + positions.get(node) + ')';
      }
      parts.unshift(part);
    }
    return parts.join(' > ');
  }

  function cssSummary(s) {
    return 'width: ' + s.width + '; height: ' + s.height + '; display: ' + s.display +
      '; position: ' + s.position + '; overflow: ' + s.overflow +
      '; white-space: ' + s.whiteSpace + '; min-width: ' + s.minWidth +
      '; flex-shrink: ' + s.flexShrink + '; overflow-wrap: ' + s.overflowWrap;
  }

  globalThis.udDetect = function udDetect() {
    const root = document.documentElement;
    const { clientWidth: width, clientHeight: height } = root;
    const results = [];
    if (!document.body || !width || !height) return results;
    const styles = new WeakMap();
    const boxes = new WeakMap();
    const paths = new WeakMap();
    function cached(cache, fn) {
      return el => {
        if (!cache.has(el)) cache.set(el, fn(el));
        return cache.get(el);
      };
    }
    const style = cached(styles, el => getComputedStyle(el));
    const box = cached(boxes, el => el.getBoundingClientRect());
    const siblings = new WeakMap();
    const path = cached(paths, el => pathFor(el, siblings));
    const rtl = style(root).direction === 'rtl';
    const range = document.createRange();
    const modal = document.querySelector('dialog:modal,[aria-modal="true"]:not([hidden])');

    function add(element, type, severity, distance, message, cause = element) {
      const px = Math.round(distance);
      results.push({
        element, selector: path(element), type, severity, px,
        message: message.replace('{px}', px), culprit: path(cause), css: cssSummary(style(cause))
      });
    }

    // A scrollable ancestor can make content reachable. Stop checking that axis
    // there; the scroller itself will still be checked against its ancestors.
    function checkBounds(el, rect, interactive) {
      let x = true;
      let y = true;
      let offset = style(el).position === 'absolute' ? el.offsetParent : null;
      if (style(el).position === 'fixed') return;
      for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
        if (offset && p !== offset) continue;
        offset = null;
        const s = style(p);
        if (s.display === 'inline' || s.display === 'contents') continue;
        if (scrolls.test(s.overflowX)) x = false;
        if (scrolls.test(s.overflowY)) y = false;
        if (!x && !y) return;
        if ((x && clips.test(s.overflowX)) || (y && clips.test(s.overflowY))) {
          const parent = box(p);
          const left = parent.left + p.clientLeft;
          const top = parent.top + p.clientTop;
          const dx = x && clips.test(s.overflowX)
            ? Math.max(left - rect.left, rect.right - left - p.clientWidth) : 0;
          const dy = y && clips.test(s.overflowY)
            ? Math.max(top - rect.top, rect.bottom - top - p.clientHeight) : 0;
          if (Math.max(dx, dy) > tolerance) {
            // Avoid repeating the same clipped branch for every descendant.
            if (p !== el.parentElement && !interactive) {
              const a = box(el.parentElement);
              if (a.width && a.height && a.left <= rect.left && a.right >= rect.right &&
                  a.top <= rect.top && a.bottom >= rect.bottom) return;
            }
            add(el, 'clippedContent', interactive ? 'high' : 'medium', Math.max(dx, dy),
              (dx > dy ? '横向' : '纵向') + '超出裁切容器约 {px}px', p);
            return;
          }
        }
        if (s.position === 'fixed') return;
      }
      const pastStart = rtl ? rect.right + scrollX - width : -rect.left - scrollX;
      const beyond = Math.max(x ? pastStart : 0, y ? -rect.top - scrollY : 0);
      if (beyond > tolerance && rect.right > 0 && rect.left < width && rect.bottom > 0) {
        add(el, 'unreachableOverflow', interactive ? 'high' : 'medium', beyond,
          '超出页面可滚动起点约 {px}px', root);
      }
    }

    // Report only a majority of blocked samples, with a single unrelated
    // blocker. Hit tests describe the current scroll position, not every state.
    function checkClicks(el, r) {
      if (r.top < 0 || r.bottom > height || r.left < 0 || r.right > width ||
          el.matches(':disabled') || style(el).pointerEvents === 'none' ||
          (modal && box(modal).width && !modal.contains(el))) return;
      const hits = new Map();
      for (const x of [.2, .5, .8]) {
        for (const y of [.2, .5, .8]) {
          let hit = document.elementFromPoint(r.left + x * r.width, r.top + y * r.height);
          if (!hit || el.contains(hit) || hit.contains(el) || hit.closest('[data-ud-ignore]')) continue;
          while (hit && !hit.contains(el) && style(hit).position === 'static') hit = hit.parentElement;
          if (hit && !hit.contains(el)) hits.set(hit, (hits.get(hit) || 0) + 1);
        }
      }
      for (const [blocker, count] of hits) {
        if (count < 5) continue;
        const b = box(blocker);
        const overlap = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
        add(el, 'obscuredControl', 'high', Math.max(0, overlap),
          '当前视口中控件有 ' + count + '/9 个采样点被遮挡', blocker);
      }
    }

    const extra = root.scrollWidth - width;
    if (extra > tolerance) add(root, 'pageOverflow', 'high', extra, '页面横向溢出 {px}px');
    for (const el of document.body.querySelectorAll('*')) {
      if (!(el instanceof HTMLElement) || el.closest(ignore)) continue;
      const rect = box(el);
      if (rect.width < 2 || rect.height < 2) continue;
      const s = style(el);
      if (s.visibility !== 'visible' || s.opacity === '0' || s.contentVisibility === 'hidden') continue;
      const interactive = el.matches(control);
      if (el instanceof HTMLImageElement && el.complete && !el.naturalWidth &&
          (el.currentSrc || el.getAttribute('src') || el.srcset)) {
        add(el, 'brokenImage', 'low', 0, '图片不可用，请检查占位与替代文字');
      }
      checkBounds(el, rect, interactive);
      if (interactive) checkClicks(el, rect);
      if (!el.clientWidth || !el.clientHeight || el.isContentEditable || el.matches('input,textarea,select')) continue;
      const dx = scrolls.test(s.overflowX) ? 0 : el.scrollWidth - el.clientWidth;
      const dy = scrolls.test(s.overflowY) ? 0 : el.scrollHeight - el.clientHeight;
      if (Math.max(dx, dy) <= tolerance) continue;
      // Only attribute overflow to text when this box owns text. A child
      // overflowing a distant ancestor should not flag the whole ancestor chain.
      let text = false;
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.data.trim()) continue;
        if (!el.childElementCount) { text = true; break; }
        range.selectNodeContents(node);
        const t = range.getBoundingClientRect();
        if ((dx > tolerance && (t.left < rect.left - tolerance || t.right > rect.right + tolerance)) ||
            (dy > tolerance && (t.top < rect.top - tolerance || t.bottom > rect.bottom + tolerance))) {
          text = true;
          break;
        }
      }
      if (!text) continue;
      const intentional = s.textOverflow === 'ellipsis' || Number(s.webkitLineClamp) > 0;
      add(el, 'textOverflow', intentional ? 'low' : interactive ? 'high' : 'medium',
        Math.max(dx, dy), '文字' + (dx >= dy ? '横向' : '纵向') + '溢出 {px}px' +
        (intentional ? '，请确认是否允许省略' : ''));
    }
    return results;
  };
})();
