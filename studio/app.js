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

const tabs = [...document.querySelectorAll('[role="tab"]')];
function activateTab(tab, moveFocus = false) {
  tabs.forEach(item => {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
  });
  if (moveFocus) tab.focus();
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activateTab(tab));
  tab.addEventListener('keydown', event => {
    let next;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      activateTab(tabs[next], true);
    }
  });
});

const dialog = document.querySelector('#wechat-dialog');
const wechatOpeners = document.querySelectorAll('[data-wechat]');
const wechatNote = document.querySelector('#wechat-note');
const closeWechat = document.querySelector('.dialog-close');
const copyButton = document.querySelector('#copy-wechat');
const copyStatus = document.querySelector('#copy-status');
let activeWechatOpener = null;
wechatOpeners.forEach(opener => {
  opener.addEventListener('click', () => {
    activeWechatOpener = opener;
    wechatNote.textContent = opener.dataset.wechat === 'assessment'
      ? '添加时请备注「测评解读」，并把保存的报告发给我。'
      : '添加时请备注：你的名字 + 想聊的问题';
    copyStatus.textContent = '';
    copyButton.textContent = '复制微信号';
    dialog.showModal();
  });
});
closeWechat.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  const bounds = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
});
dialog.addEventListener('close', () => activeWechatOpener?.focus());
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('ganenlyx');
    copyButton.textContent = '已复制';
    copyStatus.textContent = '微信号已复制，可以前往微信添加好友。';
  } catch {
    copyButton.textContent = '复制微信号';
    copyStatus.textContent = '暂时无法自动复制，请长按或选中微信号 ganenlyx 手动复制。';
  }
});

// The portrait route is independent of the service tabs below it.
const routeNodes = [...document.querySelectorAll('[data-route]')];
function selectRoute(node) {
  routeNodes.forEach(item => {
    const selected = item === node;
    item.setAttribute('aria-pressed', String(selected));
    document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
  });
}
routeNodes.forEach((node, index) => {
  node.addEventListener('click', () => selectRoute(node));
  node.addEventListener('keydown', event => {
    let next;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % routeNodes.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + routeNodes.length - 1) % routeNodes.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = routeNodes.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      selectRoute(routeNodes[next]);
      routeNodes[next].focus();
    }
  });
});
