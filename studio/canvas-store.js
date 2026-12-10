/* One browser-local project; each operation reads the newest state inside one IDB transaction. */
(function (root) {
  'use strict';
  const DB_NAME = 'summer-canvas-v1', RECORD = 'current', LIMIT = 50 * 1024 * 1024;
  const clone = value => structuredClone(value);
  const id = prefix => prefix + '-' + crypto.randomUUID();
  const fail = message => { throw new Error(message); };
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const keys = (value, allowed) => { if (!object(value) || Object.keys(value).some(key => !allowed.includes(key))) fail('项目文件含有无法识别的字段。'); };
  const str = (value, max = 160) => { if (typeof value !== 'string' || !value.trim() || value.length > max) fail('名称或文字格式不正确。'); return value; };
  const identity = value => { if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) fail('项目中的编号格式不正确。'); return value; };
  const number = (value, min, max) => { if (!Number.isFinite(value) || value < min || value > max) fail('项目中的尺寸或位置超出范围。'); return value; };
  const color = value => { if (typeof value !== 'string' || !/^#[a-fA-F0-9]{6}$/.test(value)) fail('颜色格式不正确。'); return value; };
  const mimes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const layerFields = ['id', 'type', 'name', 'x', 'y', 'width', 'height', 'rotation', 'hidden', 'locked', 'assetId', 'text', 'fontSize', 'color', 'fontFamily', 'align'];
  function validateProject(project, external = false) {
    keys(project, ['pages', 'assets']);
    if (!Array.isArray(project.pages) || !project.pages.length || project.pages.length > 50 || !Array.isArray(project.assets) || project.assets.length > 300) fail('项目需要 1–50 个页面，素材最多 300 个。');
    const assets = new Set(), pages = new Set(), layers = new Set();
    project.assets.forEach(asset => {
      keys(asset, external ? ['id', 'name', 'mime', 'width', 'height', 'data'] : ['id', 'name', 'mime', 'width', 'height', 'blobKey', 'bytes']);
      identity(asset.id); str(asset.name); if (assets.has(asset.id)) fail('素材编号重复。'); assets.add(asset.id);
      if (!mimes.includes(asset.mime)) fail('仅支持 PNG、JPG、WebP 和 GIF 图片。');
      number(asset.width, 1, 30000); number(asset.height, 1, 30000);
      if (!external) { identity(asset.blobKey); number(asset.bytes, 8, 20 * 1024 * 1024); }
    });
    project.pages.forEach(page => {
      keys(page, ['id', 'name', 'width', 'height', 'background', 'layers']); identity(page.id); str(page.name, 80);
      if (pages.has(page.id)) fail('页面编号重复。'); pages.add(page.id);
      number(page.width, 320, 3000); number(page.height, 320, 6000); color(page.background);
      if (!Array.isArray(page.layers) || page.layers.length > 500) fail('每页最多 500 个图层。');
      page.layers.forEach(layer => {
        keys(layer, layerFields); identity(layer.id); str(layer.name); if (layers.has(layer.id)) fail('图层编号重复。'); layers.add(layer.id);
        if (!['image', 'text'].includes(layer.type)) fail('不支持这种图层。');
        number(layer.x, -10000, 10000); number(layer.y, -10000, 10000); number(layer.width, 2, 10000); number(layer.height, 2, 10000); number(layer.rotation, -36000, 36000);
        if (typeof layer.hidden !== 'boolean' || typeof layer.locked !== 'boolean') fail('图层状态格式不正确。');
        if (layer.type === 'image') { if (!assets.has(layer.assetId)) fail('有图层引用了不存在的素材。'); if (['text', 'fontSize', 'color', 'fontFamily', 'align'].some(k => k in layer)) fail('图片图层格式不正确。'); }
        else { if ('assetId' in layer || typeof layer.text !== 'string' || layer.text.length > 20000) fail('文字图层格式不正确。'); number(layer.fontSize, 8, 300); color(layer.color); if (!['sans', 'serif'].includes(layer.fontFamily) || !['left', 'center', 'right'].includes(layer.align)) fail('文字样式不支持。'); }
      });
    });
    if (!external) {
      const metadata = { format: 'summer-canvas-project', version: 1, pages: project.pages, assets: project.assets.map(({ blobKey, bytes, ...asset }) => ({ ...asset, data: '' })) };
      const encodedSize = project.assets.reduce((sum, asset) => sum + 4 * Math.ceil(asset.bytes / 3) + ('data:' + asset.mime + ';base64,').length, 0);
      if (JSON.stringify(metadata).length + encodedSize > LIMIT) fail('项目图片已接近 50 MB 完整备份上限。这次修改未保存，请删除不用的素材或上传较小的图片。');
    }
    return project;
  }
  function imageLayer(asset, page, offset = 0) {
    const scale = Math.min(1, page.width * .42 / asset.width, page.height * .65 / asset.height);
    const width = Math.round(asset.width * scale), height = Math.round(asset.height * scale);
    return { id: id('layer'), type: 'image', name: asset.name, assetId: asset.id, x: Math.round((page.width - width) / 2) + offset, y: Math.round((page.height - height) / 2) + offset, width, height, rotation: 0, hidden: false, locked: false };
  }
  const textLayer = (text, x, y, width, height, fontSize = 40, fontFamily = 'sans', ink = '#33283e') => ({ id: id('layer'), type: 'text', name: text.slice(0, 30) || '文字', text, x, y, width, height, fontSize, fontFamily, color: ink, align: 'left', rotation: 0, hidden: false, locked: false });
  function seedProject(assets) {
    const page = { id: id('page'), name: '首页排版草图', width: 1280, height: 850, background: '#f5f3f8', layers: [] };
    const portrait = assets.find(a => a.id === 'seed-portrait'), logo = assets.find(a => a.id === 'seed-logo');
    if (logo) page.layers.push({ ...imageLayer(logo, page), x: 54, y: 38, width: 106, height: Math.round(106 * logo.height / logo.width) });
    page.layers.push(textLayer('个人商业 × AI 实践', 58, 154, 520, 35, 18, 'sans', '#7754a5'));
    page.layers.push(textLayer('把你的专业，\n变成一门好生意。', 54, 217, 680, 205, 67, 'serif'));
    page.layers.push(textLayer('我是夏天。我帮助有专业积累的创业者，用 AI 重构高客单商业模式：减少重复劳动，改善获客与交付，让专业服务带来更多客户。', 58, 462, 590, 145, 23, 'sans', '#73677e'));
    page.layers.push(textLayer('为他人创造价值，\n把人生过成无限游戏。', 58, 668, 610, 95, 25, 'serif', '#7754a5'));
    if (portrait) page.layers.push({ ...imageLayer(portrait, page), x: 860, y: 155, width: 303, height: Math.round(303 * portrait.height / portrait.width) });
    return { pages: [page], assets };
  }
  function apply(project, operation) {
    const p = clone(project); let resultId;
    const page = () => p.pages.find(item => item.id === operation.pageId) || fail('这个页面已被其他窗口删除。');
    const layer = () => page().layers.find(item => item.id === operation.layerId) || fail('这个图层已被其他窗口删除。');
    switch (operation.type) {
      case 'page:add': {
        resultId = id('page'); p.pages.push({ id: resultId, name: operation.name || '新页面 ' + (p.pages.length + 1), width: operation.width ?? 1280, height: operation.height ?? 850, background: '#f5f3f8', layers: [] }); break;
      }
      case 'page:rename': page().name = operation.name; break;
      case 'page:delete': if (p.pages.length <= 1) fail('至少保留一个页面。'); page(); p.pages = p.pages.filter(item => item.id !== operation.pageId); break;
      case 'layer:add': {
        const target = page(); let next;
        if (operation.kind === 'text') next = textLayer(operation.text ?? '双击修改文字', 80, 80, Math.min(560, target.width - 80), 120);
        else { const asset = p.assets.find(a => a.id === operation.assetId) || fail('这张素材已被删除。'); next = imageLayer(asset, target); }
        resultId = next.id; target.layers.push(next); break;
      }
      case 'layer:update': {
        const current = layer(); keys(operation.patch, layerFields.filter(key => !['id', 'type', 'assetId'].includes(key)));
        if (current.locked && Object.keys(operation.patch).some(key => !['locked', 'hidden', 'name'].includes(key))) fail('图层已锁定，请先解锁。');
        Object.assign(current, operation.patch); break;
      }
      case 'layer:nudge': { const current = layer(); if (current.locked) fail('图层已锁定，请先解锁。'); current.x += number(operation.dx ?? 0, -10000, 10000); current.y += number(operation.dy ?? 0, -10000, 10000); break; }
      case 'layer:delete': { const current = layer(); if (current.locked) fail('请先解锁，再删除图层。'); page().layers = page().layers.filter(item => item.id !== current.id); break; }
      case 'layer:duplicate': { const current = layer(); resultId = id('layer'); page().layers.push({ ...current, id: resultId, name: current.name.slice(0, 150) + ' 副本', x: current.x + 20, y: current.y + 20, locked: false }); break; }
      case 'layer:move': {
        const target = page(), current = layer(); if (current.locked) fail('请先解锁，再移动图层顺序。');
        if (operation.beforeId === current.id) break;
        const next = target.layers.filter(item => item.id !== current.id);
        const index = operation.beforeId == null ? next.length : next.findIndex(item => item.id === operation.beforeId);
        if (index < 0) fail('目标图层已改变，请重试。'); next.splice(index, 0, current); target.layers = next; break;
      }
      case 'asset:delete': if (!p.assets.some(a => a.id === operation.assetId)) fail('素材已被删除。'); p.assets = p.assets.filter(a => a.id !== operation.assetId); p.pages.forEach(item => { item.layers = item.layers.filter(l => l.assetId !== operation.assetId); }); break;
      default: fail('无法识别这项操作。');
    }
    validateProject(p); return { project: p, id: resultId };
  }
  function openDB() { return new Promise((resolve, reject) => { const request = indexedDB.open(DB_NAME, 1); request.onupgradeneeded = () => { request.result.createObjectStore('project'); request.result.createObjectStore('blobs'); }; request.onsuccess = () => resolve(request.result); request.onerror = () => reject(new Error('浏览器未能打开项目库。请勿使用不允许本机存储的模式。')); }); }
  const read = (db, name, key) => new Promise((resolve, reject) => { const request = db.transaction(name).objectStore(name).get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  async function inspectImage(blob) {
    if (!mimes.includes(blob.type) || blob.size > 20 * 1024 * 1024 || blob.size < 8) fail('请上传 20 MB 以内的 PNG、JPG、WebP 或 GIF 图片。');
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    const valid = blob.type === 'image/png' ? head.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10' : blob.type === 'image/jpeg' ? head[0] === 255 && head[1] === 216 && head[2] === 255 : blob.type === 'image/webp' ? String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP' : ['GIF87a', 'GIF89a'].includes(String.fromCharCode(...head.slice(0, 6)));
    if (!valid) fail('图片内容与文件格式不符，请换一张图片。');
    let bitmap; try { bitmap = await createImageBitmap(blob); } catch (_) { fail('这张图片无法读取，请换一张图片。'); }
    const size = { width: bitmap.width, height: bitmap.height }; bitmap.close(); number(size.width, 1, 30000); number(size.height, 1, 30000); return size;
  }
  const dataURL = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('素材导出失败。')); reader.readAsDataURL(blob); });
  function decodeData(asset) {
    if (typeof asset.data !== 'string' || !asset.data.startsWith('data:' + asset.mime + ';base64,')) fail('导入文件缺少完整图片。');
    const encoded = asset.data.slice(asset.data.indexOf(',') + 1);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4) fail('图片编码无效。');
    let binary; try { binary = atob(encoded); } catch (_) { fail('图片编码无效。'); }
    return new Blob([Uint8Array.from(binary, c => c.charCodeAt(0))], { type: asset.mime });
  }
  async function open(onChange = () => {}) {
    const db = await openDB(); let current = null; const urls = new Map(); let closed = false;
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(DB_NAME) : null;
    function view() { return current ? { schema: 1, revision: current.revision, updatedAt: current.updatedAt, ...clone(current.project), canUndo: current.past.length > 0, canRedo: current.future.length > 0 } : null; }
    function receive(next) { if (!next || (current && next.revision < current.revision)) return; current = next; onChange(view()); }
    async function refresh() { if (!closed) receive(await read(db, 'project', RECORD)); }
    function announce() { channel?.postMessage({ revision: current.revision }); try { localStorage.setItem(DB_NAME + '.notice', String(current.revision)); } catch (_) {} }
    function transact(change, blobs = []) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['project', 'blobs'], 'readwrite'), projects = tx.objectStore('project'), images = tx.objectStore('blobs'); let next, resultId, error;
        const request = projects.get(RECORD);
        request.onsuccess = () => { try {
          const previous = request.result;
          const result = change(previous); next = result.record; resultId = result.id;
          blobs.forEach(({ key, blob }) => images.put(blob, key));
          if (next) { next.revision = (previous?.revision || 0) + 1; next.updatedAt = new Date().toISOString(); projects.put(next, RECORD); }
          else next = previous;
          // Only blobs still reachable from current state or undo/redo are retained.
          const keep = new Set([next.project, ...next.past, ...next.future].flatMap(p => p.assets.map(a => a.blobKey)));
          const allKeys = images.getAllKeys(); allKeys.onsuccess = () => allKeys.result.forEach(key => { if (!keep.has(key)) images.delete(key); });
        } catch (err) { error = err; tx.abort(); } };
        tx.oncomplete = () => { receive(next); announce(); resolve({ state: view(), id: resultId }); };
        tx.onerror = () => {};
        tx.onabort = () => reject(error || new Error(tx.error?.name === 'QuotaExceededError' ? '浏览器空间不足，未保存这次修改。请先导出项目备份。' : '这次修改未保存，请重试。'));
      });
    }
    const advance = (record, project, resultId) => {
      if (JSON.stringify(record.project) === JSON.stringify(project)) return { record: null, id: resultId };
      return { record: { ...record, project, past: [...record.past, record.project].slice(-30), future: [] }, id: resultId };
    };
    current = await read(db, 'project', RECORD);
    if (!current) {
      const initialAssets = [], blobs = [];
      for (const [assetId, name, src] of [['seed-portrait', '夏天 · 透明全身人物', 'assets/summer-fullbody.png'], ['seed-logo', 'LYX · 透明标志', 'assets/lyx-open-loop.png']]) {
        try { const response = await fetch(src); if (!response.ok) continue; const raw = await response.blob(); const blob = new Blob([raw], { type: 'image/png' }); const size = await inspectImage(blob); const blobKey = id('blob'); initialAssets.push({ id: assetId, name, mime: blob.type, ...size, blobKey, bytes: blob.size }); blobs.push({ key: blobKey, blob }); } catch (_) { /* A blank/text canvas remains usable if bundled seed artwork cannot load. */ }
      }
      await transact(record => record ? { record: null } : { record: { project: seedProject(initialAssets), past: [], future: [] } }, blobs);
    }
    const visibility = () => { if (document.visibilityState === 'visible') refresh().catch(() => {}); };
    const focus = () => refresh().catch(() => {});
    const storage = event => { if (event.key === DB_NAME + '.notice') focus(); };
    if (channel) channel.onmessage = focus;
    root.addEventListener('focus', focus); root.addEventListener('storage', storage); document.addEventListener('visibilitychange', visibility);
    return {
      getState: view,
      dispatch: operation => transact(record => { const result = apply(record.project, operation); return advance(record, result.project, result.id); }),
      undo: () => transact(record => !record.past.length ? { record: null } : { record: { ...record, project: record.past[record.past.length - 1], past: record.past.slice(0, -1), future: [...record.future, record.project].slice(-30) } }),
      redo: () => transact(record => !record.future.length ? { record: null } : { record: { ...record, project: record.future[record.future.length - 1], future: record.future.slice(0, -1), past: [...record.past, record.project].slice(-30) } }),
      async addAsset(file) {
        const size = await inspectImage(file), assetId = id('asset'), blobKey = id('blob');
        const asset = { id: assetId, name: String(file.name || '图片素材').slice(0, 160), mime: file.type, ...size, blobKey, bytes: file.size };
        return transact(record => { const project = clone(record.project); project.assets.push(asset); validateProject(project); return advance(record, project, assetId); }, [{ key: blobKey, blob: new Blob([file], { type: file.type }) }]);
      },
      async assetURL(assetId) {
        const asset = current.project.assets.find(a => a.id === assetId); if (!asset) return '';
        if (!urls.has(asset.blobKey)) { const blob = await read(db, 'blobs', asset.blobKey); if (!blob) return ''; urls.set(asset.blobKey, URL.createObjectURL(blob)); }
        return urls.get(asset.blobKey);
      },
      async exportProject() {
        // Snapshot metadata and blobs together so another window cannot delete a blob mid-export.
        const snapshot = await new Promise((resolve, reject) => {
          const tx = db.transaction(['project', 'blobs']), req = tx.objectStore('project').get(RECORD); let project; const images = new Map();
          req.onsuccess = () => { project = clone(req.result.project); project.assets.forEach(asset => { const image = tx.objectStore('blobs').get(asset.blobKey); image.onsuccess = () => images.set(asset.blobKey, image.result); }); };
          tx.oncomplete = () => resolve({ project, images }); tx.onabort = () => reject(new Error('项目暂时无法导出，请重试。'));
        });
        const assets = [];
        for (const asset of snapshot.project.assets) { const blob = snapshot.images.get(asset.blobKey); if (!blob) fail('有图片缺失，无法完整导出。'); const { blobKey, bytes, ...meta } = asset; assets.push({ ...meta, data: await dataURL(blob) }); }
        const result = { format: 'summer-canvas-project', version: 1, pages: snapshot.project.pages, assets };
        if (JSON.stringify(result).length > LIMIT) fail('项目超过 50 MB 导出上限，请减少大图后重试。'); return result;
      },
      async importProject(input) {
        const raw = typeof input === 'string' ? input : JSON.stringify(input); if (raw.length > LIMIT) fail('项目文件不能超过 50 MB。');
        let value; try { value = JSON.parse(raw); } catch (_) { fail('这不是有效的项目 JSON 文件。'); }
        keys(value, ['format', 'version', 'pages', 'assets']); if (value.format !== 'summer-canvas-project' || value.version !== 1) fail('请选择从这个画布编辑器导出的完整项目。');
        validateProject({ pages: value.pages, assets: value.assets }, true);
        const assets = [], blobs = [];
        for (const asset of value.assets) { const blob = decodeData(asset), size = await inspectImage(blob); if (size.width !== asset.width || size.height !== asset.height) fail('图片尺寸与项目记录不一致。'); const { data, ...meta } = asset, blobKey = id('blob'); assets.push({ ...meta, blobKey, bytes: blob.size }); blobs.push({ key: blobKey, blob }); }
        const project = validateProject({ pages: value.pages, assets });
        return transact(record => advance(record, project), blobs);
      },
      close() { closed = true; channel?.close(); root.removeEventListener('focus', focus); root.removeEventListener('storage', storage); document.removeEventListener('visibilitychange', visibility); urls.forEach(url => URL.revokeObjectURL(url)); db.close(); }
    };
  }
  root.CanvasStore = { open };
})(window);
