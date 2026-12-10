const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#nav');
function closeMenu() {
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', '打开导航');
  navigation.classList.remove('is-open');
}
menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') !== 'true';
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
  navigation.classList.toggle('is-open', open);
});
navigation.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuButton.focus();
  }
});
window.matchMedia('(min-width: 761px)').addEventListener('change', closeMenu);

const typeNames = { skill: '专项工具', agent: '业务助手', workflow: '组合流程' };
const typeDescriptions = { skill: '给 AI 的任务说明', agent: '协助处理任务', workflow: '把几项任务连起来' };
const audienceNames = { client: '业务工具', internal: '研发辅助', historical: '历史方案' };
const viewNames = { client: '业务工具', research: '研发记录', all: '全部记录' };
const viewDescriptions = {
  client: '先看能帮助梳理具体业务问题的工具。后台协作步骤和旧版尝试，放在研发记录里。',
  research: '这里保留后台协作步骤和历史尝试，用来了解研发过程；通常需要配套软件与设置，不能当作独立成品使用。',
  all: '这里包含所有业务工具、研发辅助和历史方案。旧名称也能搜索，点开详情可以了解来源与使用条件。'
};
const pageSize = 24;
let categories = [];
let items = [];
let ready = false;
let selectedAudience = 'client';
let selectedCategory = 'all';
let selectedType = 'all';
let visibleLimit = pageSize;
let activeTool = null;
let detailTrigger = null;
let contactTrigger = null;
let skipWechatReturnFocus = false;
const search = document.querySelector('#tool-search');
const audienceSelector = document.querySelector('.audience-selector');
const categoryFilters = document.querySelector('#category-filters');
const typeFilters = document.querySelector('#type-filters');
const grid = document.querySelector('#tool-grid');
const resultCount = document.querySelector('#result-count');
const clearButton = document.querySelector('#clear-filters');
const loading = document.querySelector('#catalog-loading');
const loadError = document.querySelector('#catalog-error');
const empty = document.querySelector('#catalog-empty');
const pagination = document.querySelector('#catalog-pagination');
const loadMore = document.querySelector('#load-more');
const detail = document.querySelector('#tool-detail');
const detailBody = document.querySelector('#tool-detail-body');
const detailContact = document.querySelector('#tool-detail-contact');
const contactButton = document.querySelector('#detail-contact-button');
const wechat = document.querySelector('#tool-wechat');
const copyButton = document.querySelector('#copy-tool-wechat');
const copyStatus = document.querySelector('#tool-copy-status');

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function listValues(value) {
  return Array.isArray(value) ? value.filter(entry => typeof entry === 'string' && entry.trim()) : [];
}
function categoryName(id) {
  return categories.find(category => category.id === id)?.name || '其他作品';
}
function itemHash(id) {
  return `#tool/${encodeURIComponent(id)}`;
}
function availabilityLabel(item) {
  if (item.availability === 'third_party') return '第三方工具与方法';
  if (item.availability === 'system_only') return '需要配套软件与设置';
  return '了解使用条件';
}
function contactLabel(item) {
  if (item.audience === 'historical') return '联系夏天，了解这个历史方案';
  if (item.audience === 'internal') return '联系夏天，了解这个配套方案';
  return '联系夏天，了解这个工具';
}
function searchText(item) {
  return [item.name, item.summary, ...listValues(item.aliases), ...listValues(item.inputs), ...listValues(item.outputs)].join(' ').toLocaleLowerCase();
}
function scopedItems() {
  return items.filter(item => selectedAudience === 'all' || (selectedAudience === 'research' ? item.audience !== 'client' : item.audience === 'client'));
}
function filteredItems() {
  const query = search.value.trim().toLocaleLowerCase();
  return scopedItems().filter(item =>
    (selectedCategory === 'all' || item.category === selectedCategory) &&
    (selectedType === 'all' || item.type === selectedType) &&
    (!query || searchText(item).includes(query))
  );
}
function renderCategories() {
  categoryFilters.replaceChildren();
  [{ id: 'all', name: '全部场景' }, ...categories].forEach(category => {
    const scoped = scopedItems();
    const count = category.id === 'all' ? scoped.length : scoped.filter(item => item.category === category.id).length;
    const button = element('button', 'filter-button');
    button.type = 'button';
    button.dataset.category = category.id;
    button.setAttribute('aria-pressed', String(selectedCategory === category.id));
    button.append(element('span', '', category.name), element('span', 'filter-count', String(count)));
    categoryFilters.append(button);
  });
}
function makeCard(item) {
  const article = element('article', 'tool-card');
  const link = element('a', 'tool-card-link');
  link.href = itemHash(item.id);
  link.addEventListener('click', () => { detailTrigger = link; });
  const meta = element('div', 'tool-card-meta');
  meta.append(element('span', 'tool-type', typeNames[item.type] || '工具'), element('span', 'tool-category', categoryName(item.category)));
  const title = element('h3', '', item.name);
  const status = element('p', 'tool-status', audienceNames[item.audience] || '业务工具');
  const summary = element('p', 'tool-summary', item.summary);
  const bottom = element('div', 'tool-card-bottom');
  const open = element('span', 'tool-open-label', '查看详情');
  const arrow = element('span', '', '↗');
  arrow.setAttribute('aria-hidden', 'true');
  open.append(arrow);
  bottom.append(element('span', 'tool-availability', availabilityLabel(item)), open);
  link.append(meta, title);
  if (selectedAudience !== 'client') link.append(status);
  link.append(summary);
  if (item.example) {
    const example = element('p', 'tool-example');
    example.append(element('span', '', '用途示例'), document.createTextNode(item.example));
    link.append(example);
  }
  link.append(bottom);
  article.append(link);
  return article;
}
function renderList() {
  if (!ready) return;
  document.querySelector('#catalog-total').textContent = String(scopedItems().length);
  document.querySelector('#catalog-total-label').textContent = `件${viewNames[selectedAudience]}`;
  document.querySelector('#audience-description').textContent = viewDescriptions[selectedAudience];
  document.querySelector('#search-help').textContent = selectedAudience === 'all'
    ? '正在搜索全部记录，工具旧名称也能找到。'
    : `当前搜索${viewNames[selectedAudience]}。查找其他记录或旧名称，可以切换「全部记录」。`;
  audienceSelector.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.audience === selectedAudience)));
  document.querySelector('#search-all').hidden = selectedAudience === 'all';
  const matches = filteredItems();
  const shown = matches.slice(0, visibleLimit);
  grid.replaceChildren(...shown.map(makeCard));
  empty.hidden = matches.length !== 0;
  pagination.hidden = matches.length === 0;
  loadMore.hidden = shown.length >= matches.length;
  document.querySelector('#shown-count').textContent = `已展示 ${shown.length} / ${matches.length} 件作品`;
  resultCount.textContent = `找到 ${matches.length} 件作品`;
  clearButton.hidden = selectedCategory === 'all' && selectedType === 'all' && !search.value.trim();
  const category = categories.find(entry => entry.id === selectedCategory);
  document.querySelector('#results-title').textContent = category?.name || viewNames[selectedAudience];
  document.querySelector('#category-description').textContent = category?.description || viewDescriptions[selectedAudience];
  categoryFilters.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category === selectedCategory)));
  typeFilters.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.type === selectedType)));
}
function clearFilters() {
  selectedCategory = 'all';
  selectedType = 'all';
  search.value = '';
  visibleLimit = pageSize;
  renderList();
  search.focus();
}
function selectAudience(audience) {
  selectedAudience = audience;
  selectedCategory = 'all';
  selectedType = 'all';
  visibleLimit = pageSize;
  renderCategories();
  renderList();
}
audienceSelector.addEventListener('click', event => {
  const button = event.target.closest('button[data-audience]');
  if (button) selectAudience(button.dataset.audience);
});
document.querySelector('#search-all').addEventListener('click', () => selectAudience('all'));
search.addEventListener('input', () => { visibleLimit = pageSize; renderList(); });
categoryFilters.addEventListener('click', event => {
  const button = event.target.closest('button[data-category]');
  if (!button) return;
  selectedCategory = button.dataset.category;
  visibleLimit = pageSize;
  renderList();
});
typeFilters.addEventListener('click', event => {
  const button = event.target.closest('button[data-type]');
  if (!button) return;
  selectedType = button.dataset.type;
  visibleLimit = pageSize;
  renderList();
});
clearButton.addEventListener('click', clearFilters);
document.querySelector('#clear-empty').addEventListener('click', clearFilters);
loadMore.addEventListener('click', () => {
  const firstNew = Math.min(visibleLimit, filteredItems().length);
  visibleLimit += pageSize;
  renderList();
  grid.querySelectorAll('.tool-card-link')[firstNew]?.focus();
});

function addField(parent, title, values, className = '') {
  const entries = listValues(values);
  if (!entries.length) return;
  const field = element('section', `detail-field ${className}`.trim());
  const list = element('ul');
  entries.forEach(value => list.append(element('li', '', value)));
  field.append(element('h3', '', title), list);
  parent.append(field);
}
function externalURL(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}
function renderValueDetail(item) {
  const value = item.detail;
  const introduction = element('div', 'detail-introduction');
  const when = element('section', 'detail-field');
  when.append(element('h3', '', '什么时候适合用'), element('p', '', value.whenToUse));
  introduction.append(when);
  addField(introduction, '你需要提供什么', value.inputs);
  detailBody.append(introduction);

  const work = element('section', 'detail-work');
  work.append(element('h3', '', '它能替你做哪些工作'));
  const table = element('table', 'work-comparison');
  const head = element('thead');
  const headings = element('tr');
  ['原本需要你自己做', '它可以帮你完成'].forEach(label => {
    const cell = element('th', '', label);
    cell.scope = 'col';
    headings.append(cell);
  });
  head.append(headings);
  const body = element('tbody');
  value.work.forEach(pair => {
    const row = element('tr');
    [['原本需要你自己做', pair.before], ['它可以帮你完成', pair.after]].forEach(([label, text]) => {
      const cell = element('td');
      const mobileLabel = element('span', 'comparison-mobile-label', label);
      mobileLabel.setAttribute('aria-hidden', 'true');
      cell.append(mobileLabel, document.createTextNode(text));
      row.append(cell);
    });
    body.append(row);
  });
  table.append(head, body);
  work.append(table);
  detailBody.append(work);

  const outcome = element('section', 'detail-outcome');
  outcome.append(element('h3', '', '你会得到什么'), element('p', 'detail-result-title', value.resultTitle));
  const outputs = element('ul');
  listValues(value.outputs).forEach(output => outputs.append(element('li', '', output)));
  outcome.append(outputs);
  const humanRole = element('p', 'detail-human-role');
  humanRole.append(element('strong', '', '仍需要你来确认与执行'), document.createTextNode(value.humanRole));
  outcome.append(humanRole);
  detailBody.append(outcome);
}
function showTool(item) {
  activeTool = item;
  document.querySelector('#tool-detail-title').textContent = item?.name || '暂时找不到这件工具';
  document.querySelector('#tool-detail-summary').textContent = item?.summary || '这条工具目前不在目录里。关闭详情后，可以搜索工具名称，或查看完整目录。';
  const meta = document.querySelector('#tool-detail-meta');
  const notice = document.querySelector('#tool-detail-notice');
  const extra = document.querySelector('#tool-detail-extra');
  meta.textContent = '';
  notice.textContent = '';
  extra.replaceChildren();
  detailBody.replaceChildren();
  detailContact.hidden = !item;
  if (item) {
    meta.textContent = `${categoryName(item.category)}${item.availability === 'third_party' ? ' · 第三方来源' : ''}`;
    const limitations = [item.status || '独立使用效果待逐项验证'];
    if (item.audience === 'historical') limitations.push('旧版方案，使用前需确认是否仍适用');
    else if (item.availability === 'system_only' || item.audience === 'internal') limitations.push('需要配套软件与设置，不能独立使用');
    if (item.availability === 'third_party') limitations.push('使用须遵循原作者许可');
    notice.textContent = limitations.join('。') + '。';
    renderValueDetail(item);
    const more = element('details', 'detail-more');
    more.append(element('summary', '', '更多信息'));
    const moreBody = element('div', 'detail-more-body');
    moreBody.append(element('p', 'detail-kind', `${typeNames[item.type] || '工具'} · ${typeDescriptions[item.type] || '作品介绍'}`));
    addField(moreBody, '使用条件', item.requirements);
    const source = element('section', 'detail-source');
    const sourceTitle = item.availability === 'third_party' ? '来源与使用方式' : item.availability === 'system_only' ? '需要的配套软件与设置' : '来源与适用说明';
    source.append(element('h3', '', sourceTitle));
    if (item.sourceNote) source.append(element('p', '', item.sourceNote));
    const oldNames = listValues(item.aliases).filter(name => name !== item.name);
    if (oldNames.length) source.append(element('p', 'detail-old-names', `原记录名称：${oldNames.join('、')}`));
    const usageNote = item.availability === 'third_party'
      ? '使用前请先了解原作者的许可、所需工具和适用场景。'
      : item.availability === 'system_only'
        ? '这类流程需要配套软件、资料和设置，不能直接当作独立工具使用。'
        : '如有兴趣，先和我确认适用场景、所需工具与使用方式。';
    source.append(element('p', '', `独立使用效果待逐项验证。${usageNote}`));
    const links = element('div', 'source-links');
    const sources = Array.isArray(item.sources) ? [...item.sources] : [];
    if (item.sourceUrl) sources.push({ label: '查看原始来源', url: item.sourceUrl });
    const usedURLs = new Set();
    sources.forEach(entry => {
      const url = externalURL(typeof entry === 'string' ? entry : entry?.url);
      if (!url || usedURLs.has(url)) return;
      usedURLs.add(url);
      const link = element('a', '', `${typeof entry === 'string' ? '查看原始来源' : entry.label || '查看原始来源'} ↗`);
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      links.append(link);
    });
    if (links.children.length) source.append(links);
    moreBody.append(source);
    const related = listValues(item.related).map(id => items.find(entry => entry.id === id)).filter(Boolean);
    if (related.length) {
      const section = element('section', 'detail-related');
      const relatedLinks = element('div', 'related-links');
      related.forEach(entry => {
        const link = element('a', '', `${entry.name} ↗`);
        link.href = itemHash(entry.id);
        relatedLinks.append(link);
      });
      section.append(element('h3', '', item.type === 'workflow' ? '包含这些工具' : '也可以继续了解'), relatedLinks);
      moreBody.append(section);
    }
    more.append(moreBody);
    extra.append(more);
    contactButton.replaceChildren(document.createTextNode(contactLabel(item)));
    const arrow = element('span', '', '↗');
    arrow.setAttribute('aria-hidden', 'true');
    contactButton.append(arrow);
  }
  if (!detail.open) detail.showModal();
  detail.scrollTop = 0;
  document.querySelector('#tool-detail-title').focus({ preventScroll: true });
}
function routeHash() {
  if (!ready) return;
  if (wechat.open) {
    skipWechatReturnFocus = true;
    wechat.close();
  }
  if (!location.hash.startsWith('#tool/')) {
    if (detail.open) detail.close();
    return;
  }
  let id;
  try { id = decodeURIComponent(location.hash.slice(6)); } catch { id = ''; }
  const item = items.find(item => item.id === id);
  if (item && !filteredItems().some(entry => entry.id === item.id)) {
    selectedAudience = item.audience === 'client' ? 'client' : 'research';
    selectedCategory = 'all';
    selectedType = 'all';
    search.value = '';
    visibleLimit = pageSize;
    renderCategories();
    const index = filteredItems().findIndex(entry => entry.id === item.id);
    visibleLimit = Math.max(pageSize, Math.ceil((index + 1) / pageSize) * pageSize);
    renderList();
    detailTrigger = [...grid.querySelectorAll('.tool-card-link')].find(link => link.getAttribute('href') === itemHash(item.id)) || null;
  }
  showTool(item);
}
window.addEventListener('hashchange', routeHash);
document.querySelector('#close-detail').addEventListener('click', () => detail.close());
detail.addEventListener('close', () => {
  if (location.hash.startsWith('#tool/')) history.replaceState(null, '', location.pathname + location.search);
  if (detailTrigger?.isConnected) detailTrigger.focus();
  else search.focus();
  activeTool = null;
});
function closeOnBackdrop(dialog, event) {
  const bounds = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
}
detail.addEventListener('click', event => closeOnBackdrop(detail, event));
contactButton.addEventListener('click', () => {
  if (!activeTool) return;
  contactTrigger = contactButton;
  const purpose = activeTool.audience === 'historical' ? '了解历史方案' : activeTool.audience === 'internal' ? '了解配套方案' : '了解工具';
  document.querySelector('#tool-wechat-note').textContent = `添加时请备注「${purpose}：${activeTool.name}」，告诉我你想用它解决什么问题。`;
  copyButton.textContent = '复制微信号';
  copyStatus.textContent = '';
  wechat.showModal();
});
document.querySelector('#close-tool-wechat').addEventListener('click', () => wechat.close());
wechat.addEventListener('click', event => closeOnBackdrop(wechat, event));
wechat.addEventListener('close', () => {
  if (skipWechatReturnFocus) {
    skipWechatReturnFocus = false;
    return;
  }
  if (detail.open && contactTrigger?.isConnected) contactTrigger.focus();
  else search.focus();
});
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('ganenlyx');
    copyButton.textContent = '已复制';
    copyStatus.textContent = '微信号已复制，可以前往微信添加好友。';
  } catch {
    copyButton.textContent = '复制微信号';
    copyStatus.textContent = '暂时无法自动复制，请长按或选中 ganenlyx 手动复制。';
  }
});

async function loadCatalog() {
  ready = false;
  loading.hidden = false;
  loadError.hidden = true;
  empty.hidden = true;
  pagination.hidden = true;
  grid.replaceChildren();
  resultCount.textContent = '正在读取目录…';
  try {
    const response = await fetch('tools-data.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Catalog unavailable');
    const data = await response.json();
    if (!Array.isArray(data.categories) || !Array.isArray(data.items) || !data.items.length) throw new Error('Catalog empty');
    const ids = new Set();
    for (const item of data.items) {
      if (!item.id || !item.name || !item.summary || ids.has(item.id)) throw new Error('Catalog invalid');
      ids.add(item.id);
    }
    categories = data.categories;
    items = data.items;
    ready = true;
    document.querySelector('#client-count').textContent = String(items.filter(item => item.audience === 'client').length);
    document.querySelector('#research-count').textContent = String(items.filter(item => item.audience !== 'client').length);
    document.querySelector('#all-count').textContent = String(items.length);
    renderCategories();
    typeFilters.querySelectorAll('[data-type]').forEach(button => {
      button.hidden = button.dataset.type !== 'all' && !items.some(item => item.type === button.dataset.type);
    });
    document.querySelectorAll('[data-description-type]').forEach(label => {
      label.hidden = !items.some(item => item.type === label.dataset.descriptionType);
    });
    if (selectedType !== 'all' && !items.some(item => item.type === selectedType)) selectedType = 'all';
    renderList();
    routeHash();
  } catch {
    loadError.hidden = false;
    resultCount.textContent = '目录暂时无法加载';
    document.querySelector('#catalog-total').textContent = '—';
  } finally {
    loading.hidden = true;
  }
}
document.querySelector('#retry-load').addEventListener('click', loadCatalog);
loadCatalog();
