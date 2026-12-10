/* Stable element names, kept separate from user-supplied layout values. */
(function (root) {
  const entries = [];
  const add = (id, group, label, selector, kind = 'block') => entries.push({ id, group, label, selector, kind });
  add('logo', '首页', 'LYX 标志', '.header .brand-logo', 'art');
  add('navigation', '首页', '顶部导航', '#nav');
  add('home', '首页', '首页整体留白', '#home');
  add('eyebrow', '首页', '个人商业 × AI 实践', '.cover-heading .eyebrow', 'text');
  add('title', '首页', '首页大标题', '#hero-title', 'text');
  add('intro', '首页', '自我介绍', '.hero-intro', 'text');
  add('actions', '首页', '两个行动按钮', '.hero-copy .actions');
  add('contact-button', '首页', '聊聊你的业务', '.hero-copy .actions .button', 'text');
  add('gift-button', '首页', '领取免费测评', '.hero-copy .actions .text-link', 'text');
  add('hero-note', '首页', '标题下方的小字', '.hero-note', 'text');
  add('visual', '首页', '人物与业务图整体', '#summer-portrait');
  add('portrait', '首页', '全身人物', '#portrait-image', 'art');
  add('loop', '首页', '人物后面的回环线', '.route-loop', 'art');
  ['service', 'content', 'conversation', 'delivery'].forEach((name, i) => add('route-' + name, '首页', ['服务方案标签', '获客内容标签', '客户沟通标签', '交付流程标签'][i], '.route-node.route-' + name));
  add('route-details', '首页', '业务图下方说明', '.route-details');
  add('values', '首页', '名字与价值观', '.cover-aside');
  add('values-text', '首页', '价值观文字', '.cover-location', 'text');
  add('practice-strip', '首页', '工作方向横栏', '.practice-strip');
  const sections = [['services', '能帮你什么'], ['work', '我的作品'], ['skills', 'AI 工具'], ['about', '关于我'], ['together', '合作方式'], ['gift', '免费测评'], ['contact', '联系我']];
  sections.forEach(([id, group]) => {
    const selector = { work: '#work > .wrap', about: '#about > .wrap', gift: '#gift > .wrap', contact: '#contact .contact-inner' }[id] || '#' + id;
    add(id + '-section', group, '区块整体 / 留白', selector);
    add(id + '-title', group, '区块标题', '#' + id + '-title', 'text');
    if (['services', 'work', 'skills', 'together'].includes(id)) add(id + '-intro', group, '区块介绍', '#' + id + ' .section-intro', 'text');
  });
  add('service-tabs', '能帮你什么', '左侧问题列表', '.service-tabs');
  add('service-panels', '能帮你什么', '右侧服务说明', '.service-panels');
  add('work-product', '我的作品', '悟小空作品卡片', '.work-feature');
  add('work-photo', '我的作品', '工作坊作品卡片', '.work-secondary');
  add('work-product-image', '我的作品', '悟小空项目图片', '.product-image', 'art');
  add('work-photo-image', '我的作品', '工作坊照片', '.workshop-image', 'art');
  ['小红书封面', '视频剪辑', '朋友圈写作', '选题表', '视频资料库', '工作看板'].forEach((label, i) => add('tool-' + (i + 1), 'AI 工具', label + '卡片', '.personal-tool:nth-child(' + (i + 1) + ')'));
  add('tools-footer', 'AI 工具', '全部工具入口', '.personal-tools-footer');
  add('about-photo', '关于我', '分享现场照片', '.about-large', 'art');
  add('about-photo-small', '关于我', '圆桌交流照片', '.about-small', 'art');
  add('about-copy', '关于我', '关于我的文字', '.about-copy');
  add('community', '合作方式', 'BiStar 社群', '.community-offer');
  add('mentorship', '合作方式', '年度陪跑', '.mentorship-offer');
  add('gift-copy', '免费测评', '测评说明', '.gift-copy');
  add('gift-report', '免费测评', '测评介绍卡片', '.gift-report');
  add('contact-copy', '联系我', '联系说明与按钮', '.contact-copy');
  add('contact-note', '联系我', '右侧手写寄语', '.contact-note');
  add('footer', '联系我', '页脚', '.footer');

  const ranges = { x: [-1000, 1000], y: [-1000, 1000], width: [20, 1800], fontSize: [10, 150], scale: [30, 200], marginTop: [-300, 500], marginBottom: [-300, 500], paddingTop: [0, 500], paddingBottom: [0, 500] };
  const fieldsFor = entry => ['x', 'y', 'marginTop', 'marginBottom', ...(entry.kind === 'art' ? ['scale'] : ['width', ...(entry.kind === 'text' ? ['fontSize'] : ['paddingTop', 'paddingBottom'])])];
  const empty = () => ({ version: 1, site: 'summer-studio', layouts: { desktop: {}, mobile: {} } });
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  function validate(value) {
    if (!isObject(value) || value.version !== 1 || value.site !== 'summer-studio' || !isObject(value.layouts) || Object.keys(value).some(key => !['version', 'site', 'layouts'].includes(key))) throw new Error('请使用从这个编辑器导出的布局文件。');
    if (Object.keys(value.layouts).length !== 2 || !isObject(value.layouts.desktop) || !isObject(value.layouts.mobile)) throw new Error('布局文件缺少电脑版或手机版。');
    const clean = empty();
    for (const mode of ['desktop', 'mobile']) {
      for (const [id, props] of Object.entries(value.layouts[mode])) {
        const entry = entries.find(item => item.id === id);
        if (!entry || !isObject(props)) throw new Error('布局文件包含无法识别的页面元素。');
        const allowed = fieldsFor(entry);
        const next = {};
        for (const [key, number] of Object.entries(props)) {
          if (!allowed.includes(key) || typeof number !== 'number' || !Number.isFinite(number) || number < ranges[key][0] || number > ranges[key][1]) throw new Error('布局文件中的尺寸或位置超出可用范围。');
          next[key] = Math.round(number * 10) / 10;
        }
        if (Object.keys(next).length) clean.layouts[mode][id] = next;
      }
    }
    return clean;
  }
  const model = { entries, ranges, fieldsFor, empty, validate };
  if (typeof module !== 'undefined' && module.exports) module.exports = model;
  else root.SummerLayout = model;
})(typeof window !== 'undefined' ? window : globalThis);
