(function () {
  'use strict';
  const { entries, ranges, fieldsFor, empty, validate } = window.SummerLayout;
  const $ = selector => document.querySelector(selector);
  const frame = $('#page-frame');
  const storageKey = 'summer-studio.layout.v1';
  const copy = value => JSON.parse(JSON.stringify(value));
  let state = empty();
  let savedJSON = JSON.stringify(state);
  let savedAt = '';
  let device = 'desktop';
  let selectedId = 'portrait';
  let preview = false;
  let doc = null;
  let overlay = null;
  let drag = null;
  let frameReady = false;
  const originals = new Map();
  const nodes = new Map();
  const undo = [];
  const redo = [];
  let loadWarning = '';

  function notice(message, error = false) {
    $('#notice').textContent = message;
    $('#notice').classList.toggle('error', error);
  }
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const envelope = JSON.parse(saved);
      state = validate(envelope.layout);
      savedJSON = JSON.stringify(state);
      savedAt = typeof envelope.savedAt === 'string' ? envelope.savedAt : '';
    }
  } catch (_) {
    loadWarning = '本机草稿无法读取。已显示原布局；你仍可编辑并导出文件。';
  }

  const select = $('#element-select');
  for (const group of [...new Set(entries.map(entry => entry.group))]) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = group;
    entries.filter(entry => entry.group === group).forEach(entry => {
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = entry.label;
      optgroup.append(option);
    });
    select.append(optgroup);
  }
  document.querySelectorAll('[data-field]').forEach(input => {
    const range = ranges[input.dataset.field];
    input.min = range[0];
    input.max = range[1];
    input.addEventListener('change', () => {
      if (!frameReady || preview) return;
      const key = input.dataset.field;
      const value = input.value.trim();
      const next = copy(state);
      const props = next.layouts[device][selectedId] || {};
      if (value === '') delete props[key];
      else {
        const number = Number(value);
        if (!Number.isFinite(number) || number < ranges[key][0] || number > ranges[key][1]) {
          notice('这一项请输入 ' + ranges[key][0] + ' 到 ' + ranges[key][1] + ' 之间的数字。', true);
          updateInspector();
          return;
        }
        props[key] = Math.round(number * 10) / 10;
      }
      if (Object.keys(props).length) next.layouts[device][selectedId] = props;
      else delete next.layouts[device][selectedId];
      commit(next);
    });
  });
  $('#properties').addEventListener('submit', event => event.preventDefault());

  function updateSaveStatus() {
    const dirty = JSON.stringify(state) !== savedJSON;
    $('#save-status').textContent = dirty ? '有新的调整，尚未保存到本机。' : savedAt ? '本机已保存 · ' + savedAt : '还没有保存本机草稿';
    $('#save').textContent = dirty ? '保存到本机 ·' : '保存到本机';
    $('#undo').disabled = !undo.length;
    $('#redo').disabled = !redo.length;
  }

  function commit(next, previous = state) {
    next = validate(next);
    if (JSON.stringify(next) === JSON.stringify(previous)) return;
    undo.push(copy(previous));
    if (undo.length > 80) undo.shift();
    redo.length = 0;
    state = next;
    render();
    notice('调整已显示在画面中，记得保存到本机。');
  }

  function updateInspector() {
    const entry = entries.find(item => item.id === selectedId);
    const props = state.layouts[device][selectedId] || {};
    const allowed = fieldsFor(entry);
    select.value = selectedId;
    $('#selection-name').textContent = entry.label;
    $('#selection-group').textContent = entry.group + ' / ' + (device === 'desktop' ? '电脑版' : '手机版');
    document.querySelectorAll('[data-field]').forEach(input => {
      input.value = props[input.dataset.field] ?? '';
      input.disabled = !frameReady || preview || !allowed.includes(input.dataset.field);
    });
    document.querySelectorAll('[data-control]').forEach(label => { label.hidden = !allowed.includes(label.dataset.control); });
    $('#padding-fields').hidden = entry.kind !== 'block';
    $('#reset-element').disabled = !frameReady || preview || !Object.keys(props).length;
    updateSaveStatus();
  }

  function applyStyles() {
    if (!frameReady) return;
    for (const entry of entries) {
      const node = nodes.get(entry.id);
      if (!node) continue;
      const original = originals.get(entry.id);
      if (original === null) node.removeAttribute('style');
      else node.setAttribute('style', original);
      const props = state.layouts[device][entry.id] || {};
      if ('x' in props || 'y' in props) node.style.setProperty('translate', (props.x || 0) + 'px ' + (props.y || 0) + 'px', 'important');
      if ('scale' in props) node.style.setProperty('scale', props.scale / 100, 'important');
      if ('width' in props) {
        node.style.setProperty('width', props.width + 'px', 'important');
        node.style.setProperty('max-width', 'none', 'important');
        node.style.setProperty('min-width', '0', 'important');
      }
      for (const key of ['fontSize', 'marginTop', 'marginBottom', 'paddingTop', 'paddingBottom']) {
        if (key in props) node.style.setProperty(key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()), props[key] + 'px', 'important');
      }
    }
    drawSelection();
  }

  function drawSelection() {
    if (!overlay) return;
    const node = nodes.get(selectedId);
    overlay.hidden = preview || !node || !node.getClientRects().length;
    if (overlay.hidden) return;
    const rect = node.getBoundingClientRect();
    Object.assign(overlay.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
    const label = overlay.firstElementChild;
    label.textContent = entries.find(entry => entry.id === selectedId).label;
    label.style.top = rect.top < 28 ? '0' : '-24px';
  }

  function render() {
    applyStyles();
    updateInspector();
  }

  function choose(id, locate = false) {
    selectedId = id;
    updateInspector();
    if (locate) nodes.get(id)?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    drawSelection();
  }
  select.addEventListener('change', () => choose(select.value, true));
  $('#locate').addEventListener('click', () => choose(selectedId, true));

  function cancelDrag() {
    if (!drag) return;
    state = drag.previous;
    drag = null;
    render();
  }
  function pointerDown(event) {
    if (preview || event.button !== 0) return;
    const target = event.target.closest?.('[data-summer-layout]');
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!target) return;
    choose(target.dataset.summerLayout);
    const props = state.layouts[device][selectedId] || {};
    drag = { id: selectedId, pointerId: event.pointerId, node: target, clientX: event.clientX, clientY: event.clientY, x: props.x || 0, y: props.y || 0, previous: copy(state), moved: false };
    target.setPointerCapture(event.pointerId);
  }
  function pointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.clientX;
    const dy = event.clientY - drag.clientY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    drag.moved = true;
    const props = state.layouts[device][drag.id] ||= {};
    props.x = Math.max(-1000, Math.min(1000, Math.round(drag.x + dx)));
    props.y = Math.max(-1000, Math.min(1000, Math.round(drag.y + dy)));
    applyStyles();
    updateInspector();
  }
  function pointerUp(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const previous = drag.previous;
    const next = copy(state);
    if (drag.node.hasPointerCapture(event.pointerId)) drag.node.releasePointerCapture(event.pointerId);
    drag = null;
    commit(next, previous);
  }

  function handleKeys(event) {
    const typing = event.target.matches?.('input,textarea,select,[contenteditable=true]');
    const command = event.metaKey || event.ctrlKey;
    if (command && event.key.toLowerCase() === 's') { event.preventDefault(); if (typing) event.target.blur(); save(); return; }
    if (typing || preview) return;
    if (command && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      travel(event.shiftKey ? redo : undo, event.shiftKey ? undo : redo);
      return;
    }
    if (event.key === 'Escape') { cancelDrag(); return; }
    if (!frameReady || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const next = copy(state);
    const props = next.layouts[device][selectedId] ||= {};
    const key = ['ArrowLeft', 'ArrowRight'].includes(event.key) ? 'x' : 'y';
    const sign = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
    props[key] = Math.max(-1000, Math.min(1000, (props[key] || 0) + sign * (event.shiftKey ? 10 : 1)));
    commit(next);
  }

  function initializeFrame() {
    if (frameReady && doc === frame.contentDocument && overlay?.isConnected) return;
    frameReady = false;
    nodes.clear();
    originals.clear();
    try {
      doc = frame.contentDocument;
      if (!doc?.getElementById('hero-title')) {
        notice('正在浏览其他页面。点“返回编辑”会回到首页，保留你的排版。');
        return;
      }
      if (doc.getElementById('summer-editor-overlay')) return;
      const style = doc.createElement('style');
      style.textContent = 'html[data-summer-editing] {scroll-behavior:auto!important} html[data-summer-editing] [data-summer-layout]{cursor:move!important} html[data-summer-editing] *{animation:none!important;transition:none!important} #summer-editor-overlay{position:fixed;z-index:2147483646;pointer-events:none;border:1.5px solid #8661b4;box-sizing:border-box} #summer-editor-overlay>span{position:absolute;left:-1.5px;white-space:nowrap;background:#7754a5;color:#fff;font:12px/22px -apple-system,sans-serif;padding:0 7px;border-radius:3px 3px 0 0} #summer-editor-overlay::after{content:"";position:absolute;right:-3px;bottom:-3px;width:5px;height:5px;background:#fff;border:1px solid #7754a5}';
      doc.head.append(style);
      for (const entry of entries) {
        const node = doc.querySelector(entry.selector);
        if (!node) continue;
        nodes.set(entry.id, node);
        originals.set(entry.id, node.getAttribute('style'));
        node.dataset.summerLayout = entry.id;
      }
      overlay = doc.createElement('div');
      overlay.id = 'summer-editor-overlay';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.append(doc.createElement('span'));
      doc.documentElement.append(overlay);
      doc.addEventListener('pointerdown', pointerDown, true);
      doc.addEventListener('pointermove', pointerMove, true);
      doc.addEventListener('pointerup', pointerUp, true);
      doc.addEventListener('pointercancel', cancelDrag, true);
      doc.addEventListener('dragstart', event => { if (!preview) event.preventDefault(); }, true);
      doc.addEventListener('click', event => {
        if (!preview) { event.preventDefault(); event.stopImmediatePropagation(); }
      }, true);
      doc.addEventListener('keydown', handleKeys, true);
      doc.addEventListener('scroll', drawSelection, true);
      doc.defaultView.addEventListener('resize', drawSelection);
      new doc.defaultView.ResizeObserver(drawSelection).observe(doc.body);
      frameReady = true;
      doc.documentElement.toggleAttribute('data-summer-editing', !preview);
      render();
      fitCanvas();
      notice(loadWarning || (savedAt ? '已载入本机草稿，可以接着调整。' : '先试试：拖动人物，或在右边改“整体大小”。'), !!loadWarning);
    } catch (_) {
      notice('当前预览不在首页。点“返回编辑”重新载入，草稿会保留。');
    }
  }
  frame.addEventListener('load', initializeFrame);
  if (frame.contentDocument?.readyState === 'complete') initializeFrame();

  function fitCanvas() {
    const area = $('#canvas-scroll');
    const areaStyle = getComputedStyle(area);
    const availableWidth = Math.max(100, area.clientWidth - parseFloat(areaStyle.paddingLeft) - parseFloat(areaStyle.paddingRight));
    const availableHeight = Math.max(240, area.clientHeight - parseFloat(areaStyle.paddingTop) - parseFloat(areaStyle.paddingBottom));
    const width = device === 'desktop' ? 1280 : 390;
    const zoom = $('#zoom').value;
    const scale = zoom === 'fit' ? Math.min(1, availableWidth / width) : Number(zoom);
    const height = Math.round(availableHeight / scale);
    $('#paper').style.width = width * scale + 'px';
    $('#paper').style.height = height * scale + 'px';
    frame.style.width = width + 'px';
    frame.style.height = height + 'px';
    frame.style.transform = 'scale(' + scale + ')';
    $('#canvas-size').textContent = width + ' px';
    $('#zoom-value').textContent = Math.round(scale * 100) + '%';
    requestAnimationFrame(drawSelection);
  }
  new ResizeObserver(fitCanvas).observe($('#canvas-scroll'));
  $('#zoom').addEventListener('change', fitCanvas);
  document.querySelectorAll('[data-device]').forEach(button => button.addEventListener('click', () => {
    cancelDrag();
    device = button.dataset.device;
    document.querySelectorAll('[data-device]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    render();
    fitCanvas();
    notice((device === 'desktop' ? '电脑版' : '手机版') + '单独调整，不会改动另一种布局。');
  }));

  $('#preview').addEventListener('click', () => {
    cancelDrag();
    preview = !preview;
    document.body.classList.toggle('previewing', preview);
    $('#preview').textContent = preview ? '返回编辑' : '预览效果';
    $('#preview').setAttribute('aria-pressed', String(preview));
    $('#mode-help').textContent = preview ? '预览中：可以点击导航、按钮，查看真实浏览效果。' : '点选画面里的元素，按住拖动；方向键可微调。';
    if (!preview && (!frameReady || !doc?.getElementById('hero-title'))) {
      frame.src = 'index.html';
    } else {
      doc?.documentElement.toggleAttribute('data-summer-editing', !preview);
      drawSelection();
    }
    updateInspector();
    notice(preview ? '正在预览你的本机草稿，线上网站没有改变。' : '已回到编辑模式。');
  });

  function travel(from, to) {
    if (!from.length) return;
    cancelDrag();
    to.push(copy(state));
    state = from.pop();
    render();
    notice('已' + (from === undo ? '撤销' : '重做') + '上一步调整。');
  }
  $('#undo').addEventListener('click', () => travel(undo, redo));
  $('#redo').addEventListener('click', () => travel(redo, undo));
  $('#reset-element').addEventListener('click', () => {
    const next = copy(state);
    delete next.layouts[device][selectedId];
    commit(next);
  });
  $('#reset-all').addEventListener('click', () => $('#reset-dialog').showModal());
  $('#cancel-reset').addEventListener('click', () => $('#reset-dialog').close());
  $('#confirm-reset').addEventListener('click', () => { commit(empty()); $('#reset-dialog').close(); });

  function save() {
    try {
      const time = new Date().toLocaleString('zh-CN', { hour12: false });
      const envelope = JSON.stringify({ layout: state, savedAt: time });
      localStorage.setItem(storageKey, envelope);
      if (localStorage.getItem(storageKey) !== envelope) throw new Error('readback');
      savedJSON = JSON.stringify(state);
      savedAt = time;
      loadWarning = '';
      updateSaveStatus();
      notice('已保存到本机。下次用这个浏览器打开，可接着调整。');
    } catch (_) {
      notice('这个浏览器未能保存草稿。请点“导出布局”保留文件，避免关闭后丢失。', true);
    }
  }
  $('#save').addEventListener('click', save);
  $('#export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '夏天网站排版-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice('布局文件已交给浏览器下载。发给 Codex 可更新正式网站。');
  });
  $('#import').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 200000) throw new Error('文件太大，请选择从这个编辑器导出的 JSON 布局。');
      const next = validate(JSON.parse(await file.text()));
      commit(next);
      notice('已导入布局，可撤销。确认后记得保存到本机。');
    } catch (error) {
      notice(error instanceof SyntaxError ? '文件不是有效的 JSON 布局，现有草稿未改动。' : error.message + ' 现有草稿未改动。', true);
    }
    event.target.value = '';
  });
  document.addEventListener('keydown', handleKeys);
  window.addEventListener('beforeunload', event => {
    if (JSON.stringify(state) !== savedJSON) { event.preventDefault(); event.returnValue = ''; }
  });
  updateInspector();
  fitCanvas();
})();
