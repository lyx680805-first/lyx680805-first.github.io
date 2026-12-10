(async function () {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const board = $('#artboard');
  let store, project, pageId, selectedId;
  let preview = false;
  let zoom = 1;
  let autoFit = true;
  let busy = 0;
  let gesture = null;
  let editing = null;
  let deferredState = null;
  let namingPage = null;
  let draggedLayer = null;
  let confirmResolve = null;
  const page = () => project?.pages.find(item => item.id === pageId);
  const selected = () => page()?.layers.find(item => item.id === selectedId);
  const font = name => name === 'serif' ? '"Songti SC","STSong","Noto Serif CJK SC",serif' : '-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif';
  const textButton = (text, className, title) => { const el = document.createElement('button'); el.type = 'button'; el.textContent = text; el.className = className; if (title) { el.title = title; el.setAttribute('aria-label', title); } return el; };

  function error(message) {
    $('#error-banner').textContent = message;
    $('#error-banner').hidden = !message;
    if (message) $('#save-status').textContent = '有操作未完成';
  }
  function status() {
    if (editing) $('#save-status').textContent = '正在编辑文字，结束后自动保存';
    else if (busy) $('#save-status').textContent = '正在自动保存…';
    else if (!$('#error-banner').hidden) $('#save-status').textContent = '有操作未完成';
    else if (project) $('#save-status').textContent = '已自动保存 · 本浏览器共享';
    $('#undo').disabled = !project?.canUndo || !!gesture || !!editing;
  }
  function receive(next) {
    if (!store) { project = next; return; }
    if (gesture || editing) { deferredState = next; return; }
    project = next;
    if (!project.pages.some(item => item.id === pageId)) pageId = project.pages[0]?.id;
    if (!page()?.layers.some(item => item.id === selectedId)) selectedId = null;
    render();
    status();
  }
  async function run(action) {
    busy++;
    error('');
    status();
    try {
      const result = await action();
      receive(result?.state || store.getState());
      return result;
    } catch (cause) {
      error((cause?.message || '这次操作没有完成。') + ' 你可以导出当前已保存项目留作备份。');
      if (store) receive(store.getState());
      return null;
    } finally { busy--; status(); }
  }
  const dispatch = operation => run(() => store.dispatch(operation));

  function renderPages() {
    const list = $('#page-list');
    list.replaceChildren();
    project.pages.forEach(item => {
      const row = document.createElement('div'); row.className = 'page-item' + (item.id === pageId ? ' active' : '');
      const choose = textButton(item.name, 'page-select', '切换到' + item.name);
      choose.addEventListener('click', () => switchPage(item.id));
      choose.addEventListener('dblclick', () => openName(item));
      const rename = textButton('✎', 'page-options', '重命名' + item.name); rename.addEventListener('click', () => openName(item));
      const remove = textButton('×', 'page-options', '删除' + item.name); remove.disabled = project.pages.length < 2;
      remove.addEventListener('click', async () => { if (await confirm('删除这个页面？', '“' + item.name + '”及其中图层会删除，素材库保留。删除后可以撤销。', '删除页面')) dispatch({ type: 'page:delete', pageId: item.id }); });
      row.append(choose, rename, remove); list.append(row);
    });
    $('#page-name').textContent = page()?.name || '—';
  }
  function renderAssets() {
    const grid = $('#asset-grid'); grid.replaceChildren();
    $('#asset-count').textContent = project.assets.length + ' 张';
    project.assets.forEach(asset => {
      const card = document.createElement('div'); card.className = 'asset-card';
      const add = textButton('', 'asset-add checker', '把' + asset.name + '加入当前页面');
      const image = document.createElement('img'); image.alt = asset.name;
      store.assetURL(asset.id).then(url => { image.src = url; }).catch(cause => error(cause.message));
      add.append(image);
      add.addEventListener('click', async () => { const result = await dispatch({ type: 'layer:add', pageId, assetId: asset.id }); if (result?.id) selectLayer(result.id); });
      const remove = textButton('×', 'asset-remove', '删除素材' + asset.name);
      remove.addEventListener('click', async () => {
        const count = project.pages.reduce((total, item) => total + item.layers.filter(layer => layer.assetId === asset.id).length, 0);
        const explanation = count ? '这张素材正在 ' + count + ' 个图层中使用。删除会同时移除这些图层，可以撤销。' : '会从所有页面共用的素材库移除，可以撤销。';
        if (await confirm('删除原素材？', explanation, '删除素材')) dispatch({ type: 'asset:delete', assetId: asset.id });
      });
      const name = document.createElement('div'); name.className = 'asset-name'; name.textContent = asset.name; name.title = asset.name;
      card.append(add, remove, name); grid.append(card);
    });
  }

  function styleLayer(node, layer) {
    Object.assign(node.style, { left: layer.x + 'px', top: layer.y + 'px', width: layer.width + 'px', height: layer.height + 'px', transform: 'rotate(' + layer.rotation + 'deg)' });
    const text = node.querySelector('.layer-text');
    if (text) Object.assign(text.style, { fontSize: layer.fontSize + 'px', color: layer.color, fontFamily: font(layer.fontFamily), textAlign: layer.align || 'left' });
  }
  function renderBoard() {
    board.replaceChildren();
    if (!page()) return;
    board.style.width = page().width + 'px'; board.style.height = page().height + 'px'; board.style.background = page().background || '#fff';
    page().layers.forEach(layer => {
      if (layer.hidden) return;
      const node = document.createElement('div'); node.className = 'canvas-layer' + (layer.locked ? ' locked' : ''); node.dataset.layer = layer.id;
      node.setAttribute('aria-label', layer.name || (layer.type === 'text' ? '文字' : '图片'));
      if (layer.type === 'image') {
        const image = document.createElement('img'); image.alt = layer.name || ''; image.draggable = false;
        store.assetURL(layer.assetId).then(url => { image.src = url; }).catch(cause => error(cause.message));
        node.append(image);
      } else {
        const text = document.createElement('div'); text.className = 'layer-text'; text.textContent = layer.text; node.append(text);
        text.addEventListener('dblclick', event => { if (!preview && !layer.locked) { event.stopPropagation(); editText(layer.id, text); } });
      }
      styleLayer(node, layer); board.append(node);
    });
    showSelection();
    sizeCanvas();
  }
  function renderLayers() {
    const list = $('#layer-list'); list.replaceChildren();
    const all = page()?.layers || [];
    $('#layer-count').textContent = all.length + ' 层'; $('#empty-layers').hidden = !!all.length;
    [...all].reverse().forEach(layer => {
      const row = document.createElement('div'); row.className = 'layer-row' + (layer.id === selectedId ? ' active' : '') + (layer.hidden ? ' is-hidden' : ''); row.dataset.layer = layer.id; row.draggable = !preview;
      const grip = document.createElement('span'); grip.className = 'layer-grip'; grip.textContent = '⠿'; grip.setAttribute('aria-hidden', 'true');
      const choose = textButton((layer.type === 'text' ? 'T  ' : '▧  ') + (layer.name || '图层'), 'layer-select', '选择' + (layer.name || '图层')); choose.addEventListener('click', () => selectLayer(layer.id));
      const hide = textButton(layer.hidden ? '◌' : '◉', 'layer-control' + (layer.hidden ? ' on' : ''), layer.hidden ? '显示图层' : '隐藏图层'); hide.addEventListener('click', () => dispatch({ type: 'layer:update', pageId, layerId: layer.id, patch: { hidden: !layer.hidden } }));
      const lock = textButton(layer.locked ? '🔒' : '♧', 'layer-control' + (layer.locked ? ' on' : ''), layer.locked ? '解锁图层' : '锁定图层'); lock.addEventListener('click', () => dispatch({ type: 'layer:update', pageId, layerId: layer.id, patch: { locked: !layer.locked } }));
      const remove = textButton('×', 'layer-control', '删除图层'); remove.disabled = layer.locked; remove.addEventListener('click', () => dispatch({ type: 'layer:delete', pageId, layerId: layer.id }));
      row.append(grip, choose, hide, lock, remove);
      row.addEventListener('dragstart', event => { draggedLayer = layer.id; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', layer.id); });
      row.addEventListener('dragover', event => { if (draggedLayer && draggedLayer !== layer.id) { event.preventDefault(); row.classList.add('drag-over'); } });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('dragend', () => { draggedLayer = null; document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over')); });
      row.addEventListener('drop', event => {
        event.preventDefault(); row.classList.remove('drag-over');
        if (!draggedLayer || draggedLayer === layer.id) return;
        const current = store.getState().pages.find(item => item.id === pageId)?.layers.filter(item => item.id !== draggedLayer) || [];
        const index = current.findIndex(item => item.id === layer.id);
        const above = event.clientY < row.getBoundingClientRect().top + row.offsetHeight / 2;
        const beforeId = above ? current[index + 1]?.id || null : layer.id;
        dispatch({ type: 'layer:move', pageId, layerId: draggedLayer, beforeId }); draggedLayer = null;
      });
      list.append(row);
    });
  }
  function render() { if (!project) return; renderPages(); renderAssets(); renderLayers(); renderBoard(); }

  function showSelection() {
    board.querySelectorAll('.resize-handle,.rotate-handle').forEach(el => el.remove());
    board.querySelectorAll('.selected').forEach(el => el.classList.remove('selected'));
    const layer = selected();
    const node = layer && [...board.children].find(el => el.dataset.layer === layer.id);
    if (node && !preview) {
      node.classList.add('selected');
      if (!layer.locked && !editing) {
        ['nw', 'ne', 'sw', 'se'].forEach(corner => { const handle = document.createElement('span'); handle.className = 'resize-handle ' + corner; handle.dataset.handle = corner; handle.setAttribute('aria-label', '等比缩放'); node.append(handle); });
        const rotate = document.createElement('span'); rotate.className = 'rotate-handle'; rotate.dataset.handle = 'rotate'; rotate.setAttribute('aria-label', '旋转'); node.append(rotate);
      }
    }
    const toolbar = $('#text-toolbar'); toolbar.hidden = preview || !layer || layer.hidden || !!editing;
    toolbar.querySelectorAll('label').forEach(label => { label.hidden = layer?.type !== 'text'; });
    if (layer?.type === 'text') { $('#font-size').value = layer.fontSize; $('#font-color').value = layer.color; $('#font-size').disabled = layer.locked; $('#font-color').disabled = layer.locked; }
    $('#delete-layer').disabled = !!layer?.locked;
  }
  function selectLayer(id) { selectedId = id; showSelection(); renderLayers(); }
  function switchPage(id) {
    if (gesture) finishGesture(true);
    if (editing) editing.element.blur();
    pageId = id; selectedId = null; autoFit = true; render();
    $('#library').classList.remove('open'); $('#toggle-library').setAttribute('aria-expanded', 'false');
  }
  function sizeCanvas() {
    if (!page()) return;
    const space = $('#canvas-space'); const style = getComputedStyle(space);
    const w = Math.max(100, space.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
    const h = Math.max(150, space.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom));
    if (autoFit) zoom = Math.min(1, w / page().width, h / page().height);
    board.style.transform = 'scale(' + zoom + ')';
    board.style.setProperty('--handle-scale', 1 / zoom);
    $('#artboard-holder').style.width = page().width * zoom + 'px'; $('#artboard-holder').style.height = page().height * zoom + 'px';
    $('#zoom-fit').textContent = Math.round(zoom * 100) + '%';
  }
  new ResizeObserver(sizeCanvas).observe($('#canvas-space'));
  $('#zoom-fit').addEventListener('click', () => { autoFit = true; sizeCanvas(); });
  $('#zoom-out').addEventListener('click', () => { autoFit = false; zoom = Math.max(.1, zoom - .1); sizeCanvas(); });
  $('#zoom-in').addEventListener('click', () => { autoFit = false; zoom = Math.min(2, zoom + .1); sizeCanvas(); });
  const point = event => { const rect = board.getBoundingClientRect(); return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom }; };
  const rotatePoint = (x, y, angle) => ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });

  board.addEventListener('pointerdown', event => {
    if (preview || event.button !== 0 || editing) return;
    const node = event.target.closest('.canvas-layer');
    if (!node) { selectLayer(null); return; }
    const layer = page().layers.find(item => item.id === node.dataset.layer);
    selectLayer(layer.id);
    if (layer.locked) return;
    event.preventDefault();
    const p = point(event);
    gesture = { layer: { ...layer }, node, start: p, pageId, mode: event.target.dataset.handle || 'move', pointerId: event.pointerId, patch: {}, moved: false };
  });
  board.addEventListener('pointermove', event => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const g = gesture, l = g.layer, p = point(event), dx = p.x - g.start.x, dy = p.y - g.start.y;
    if (!g.moved && Math.abs(dx) + Math.abs(dy) < 2 / zoom) return;
    if (!g.moved) board.setPointerCapture(event.pointerId);
    g.moved = true;
    if (g.mode === 'move') g.patch = { x: Math.round(l.x + dx), y: Math.round(l.y + dy) };
    else if (g.mode === 'rotate') {
      const cx = l.x + l.width / 2, cy = l.y + l.height / 2;
      let angle = l.rotation + (Math.atan2(p.y - cy, p.x - cx) - Math.atan2(g.start.y - cy, g.start.x - cx)) * 180 / Math.PI;
      if (event.shiftKey) angle = Math.round(angle / 15) * 15;
      g.patch = { rotation: Math.round(((angle + 180) % 360 + 360) % 360 - 180) };
    } else {
      const sx = g.mode.includes('e') ? 1 : -1, sy = g.mode.includes('s') ? 1 : -1;
      const angle = l.rotation * Math.PI / 180;
      const opposite = rotatePoint(-sx * l.width / 2, -sy * l.height / 2, angle);
      const anchor = { x: l.x + l.width / 2 + opposite.x, y: l.y + l.height / 2 + opposite.y };
      const local = rotatePoint(p.x - anchor.x, p.y - anchor.y, -angle);
      let ratio = Math.max(.1, Math.min(8, (local.x * sx * l.width + local.y * sy * l.height) / (l.width * l.width + l.height * l.height)));
      if (l.type === 'text') ratio = Math.min(220 / l.fontSize, Math.max(10 / l.fontSize, ratio));
      const width = Math.max(10, Math.round(l.width * ratio)), height = Math.max(10, Math.round(l.height * ratio));
      const center = rotatePoint(sx * width / 2, sy * height / 2, angle);
      g.patch = { x: Math.round(anchor.x + center.x - width / 2), y: Math.round(anchor.y + center.y - height / 2), width, height };
      if (l.type === 'text') g.patch.fontSize = Math.round(l.fontSize * ratio);
    }
    styleLayer(g.node, { ...l, ...g.patch });
  });
  async function finishGesture(cancel = false) {
    if (!gesture) return;
    const g = gesture; gesture = null;
    if (board.hasPointerCapture(g.pointerId)) board.releasePointerCapture(g.pointerId);
    const refresh = !!deferredState;
    if (deferredState) { project = deferredState; deferredState = null; }
    if (g.moved && !cancel) await dispatch({ type: 'layer:update', pageId: g.pageId, layerId: g.layer.id, patch: g.patch });
    else if (g.moved || refresh) receive(store.getState());
    else { showSelection(); status(); }
  }
  board.addEventListener('pointerup', () => finishGesture());
  board.addEventListener('pointercancel', () => finishGesture(true));

  function editText(id, element) {
    if (gesture) finishGesture(true);
    const layer = page().layers.find(item => item.id === id);
    selectedId = id; editing = { id, pageId, text: layer.text, element };
    element.contentEditable = 'plaintext-only'; element.parentElement.classList.add('editing'); showSelection(); status(); element.focus();
    const range = document.createRange(); range.selectNodeContents(element); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    element.addEventListener('blur', async () => {
      if (!editing || editing.element !== element) return;
      const previous = editing; const text = element.innerText; editing = null; element.contentEditable = 'false';
      if (deferredState) { project = deferredState; deferredState = null; }
      if (text !== previous.text) await dispatch({ type: 'layer:update', pageId: previous.pageId, layerId: previous.id, patch: { text, name: text.trim().slice(0, 24) || '文字' } });
      else receive(store.getState());
    }, { once: true });
  }
  $('#font-size').addEventListener('change', () => { const layer = selected(); const value = Number($('#font-size').value); if (layer && !layer.locked && value >= 10 && value <= 220) dispatch({ type: 'layer:update', pageId, layerId: layer.id, patch: { fontSize: value } }); else showSelection(); });
  $('#font-color').addEventListener('change', () => { const layer = selected(); if (layer && !layer.locked) dispatch({ type: 'layer:update', pageId, layerId: layer.id, patch: { color: $('#font-color').value } }); });
  $('#duplicate-layer').addEventListener('click', async () => { if (!selected()) return; const result = await dispatch({ type: 'layer:duplicate', pageId, layerId: selectedId }); if (result?.id) selectLayer(result.id); });
  $('#delete-layer').addEventListener('click', () => { if (selected() && !selected().locked) dispatch({ type: 'layer:delete', pageId, layerId: selectedId }); });
  $('#add-text').addEventListener('click', async () => { const result = await dispatch({ type: 'layer:add', pageId, kind: 'text', text: '双击写下你的文字' }); if (result?.id) selectLayer(result.id); });
  $('#undo').addEventListener('click', () => run(() => store.undo()));

  function openName(item = null) {
    namingPage = item?.id || null; $('#name-title').textContent = item ? '重命名页面' : '新建页面'; $('#name-input').value = item?.name || '新页面'; $('#page-size-row').hidden = !!item;
    $('#name-dialog').showModal(); $('#name-input').focus(); $('#name-input').select();
  }
  $('#add-page').addEventListener('click', () => openName());
  $('[data-close-dialog]').addEventListener('click', () => $('#name-dialog').close());
  $('#name-form').addEventListener('submit', async event => {
    event.preventDefault(); const name = $('#name-input').value.trim(); if (!name) return;
    const [width, height] = $('#page-size').value.split('x').map(Number);
    $('#name-dialog').close();
    const result = await dispatch(namingPage ? { type: 'page:rename', pageId: namingPage, name } : { type: 'page:add', name, width, height });
    if (result?.id) switchPage(result.id);
  });
  function confirm(title, message, action) {
    $('#confirm-title').textContent = title; $('#confirm-body').textContent = message; $('#confirm-ok').textContent = action;
    $('#confirm-dialog').showModal(); return new Promise(resolve => { confirmResolve = resolve; });
  }
  $('#confirm-cancel').addEventListener('click', () => $('#confirm-dialog').close());
  $('#confirm-ok').addEventListener('click', () => { confirmResolve?.(true); confirmResolve = null; $('#confirm-dialog').close(); });
  $('#confirm-dialog').addEventListener('close', () => { confirmResolve?.(false); confirmResolve = null; });

  $('#upload').addEventListener('click', () => $('#upload-file').click());
  $('#upload-file').addEventListener('change', async event => { const files = [...event.target.files]; event.target.value = ''; for (const file of files) { const result = await run(() => store.addAsset(file)); if (!result) break; } });
  $('#export-project').addEventListener('click', async () => {
    if (!store) return;
    try {
      const data = await store.exportProject(); const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = '夏天排版项目-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (cause) { error(cause.message || '导出没有完成。'); }
  });
  $('#import-project').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', async event => {
    const file = event.target.files[0]; event.target.value = ''; if (!file) return;
    if (file.size > 50 * 1024 * 1024) { error('项目文件超过 50MB，无法导入。'); return; }
    if (!await confirm('导入并替换当前项目？', '当前页面和素材库将替换为文件中的项目。导入后可以撤销，或先取消并导出一份备份。', '导入项目')) return;
    await run(async () => store.importProject(await file.text()));
    autoFit = true; sizeCanvas();
  });
  $('#preview').addEventListener('click', () => {
    if (gesture) finishGesture(true); if (editing) editing.element.blur();
    preview = !preview; document.body.classList.toggle('previewing', preview); $('#preview').textContent = preview ? '返回编辑' : '预览'; $('#preview').setAttribute('aria-pressed', String(preview));
    $('#canvas-hint').textContent = preview ? '这是排版草图，尚未发布为网站。' : '拖动位置 · 拖角点缩放 · 上方圆点旋转';
    showSelection(); autoFit = true; requestAnimationFrame(sizeCanvas);
  });
  [['toggle-library', 'library'], ['toggle-layers', 'layers']].forEach(([button, panel]) => $(`#${button}`).addEventListener('click', () => { const open = $(`#${panel}`).classList.toggle('open'); $(`#${button}`).setAttribute('aria-expanded', String(open)); }));
  document.addEventListener('keydown', event => {
    const typing = event.target.matches('input,textarea,select,[contenteditable="plaintext-only"],[contenteditable=true]');
    if (event.key === 'Escape') {
      if (gesture) finishGesture(true);
      if (editing) { editing.element.textContent = editing.text; editing.element.blur(); }
      return;
    }
    if (typing || preview || document.querySelector('dialog[open]')) return;
    const command = event.metaKey || event.ctrlKey;
    if (command && event.key.toLowerCase() === 'z') { event.preventDefault(); run(() => event.shiftKey ? store.redo() : store.undo()); return; }
    const layer = selected(); if (!layer || layer.locked) return;
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); dispatch({ type: 'layer:delete', pageId, layerId: layer.id }); }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); const horizontal = ['ArrowLeft', 'ArrowRight'].includes(event.key); const sign = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
      const delta = sign * (event.shiftKey ? 10 : 1);
      dispatch({ type: 'layer:nudge', pageId, layerId: layer.id, dx: horizontal ? delta : 0, dy: horizontal ? 0 : delta });
    }
  });
  window.addEventListener('beforeunload', event => {
    const uncommittedText = editing && editing.element.innerText !== editing.text;
    if (uncommittedText || gesture?.moved || busy) { event.preventDefault(); event.returnValue = ''; }
  });
  try { store = await window.CanvasStore.open(receive); receive(store.getState()); }
  catch (cause) { error(cause.message || '项目库未能打开，请检查浏览器是否允许本地存储。'); }
})();
