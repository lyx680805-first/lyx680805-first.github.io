/* Illustrated joints keep their length; hands cause each prop's movement. */
(() => {
  const art = document.querySelector('#portrait-image.character-art');
  if (!art) return;
  const visual = document.querySelector('#summer-portrait');
  const rig = art.querySelector('.character-rig');
  const foreground = art.querySelector('.character-hands');
  const body = art.querySelector('.character-body');
  const head = art.querySelector('.character-head');
  const parts = Object.fromEntries([...art.querySelectorAll('[data-part]')].map(node => [node.dataset.part, node]));
  const limbs = Object.fromEntries([...art.querySelectorAll('[data-limb]')].map(node => [node.dataset.limb, node]));
  const groups = [...art.querySelectorAll('[data-props]')];
  const routes = [...visual.querySelectorAll('[data-route]')];
  const toolbar = visual.querySelector('.character-toolbar');
  const pause = toolbar.querySelector('.character-pause');
  const caption = toolbar.querySelector('.character-caption');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 6000;
  const order = ['service', 'content', 'conversation', 'delivery'];
  const captions = { service: '把经验，捏成产品。', content: '等等，灵感别跑！', conversation: '接住问题，找到下一步。', delivery: '这份成果，我来扛。' };
  const descriptions = { service: '屈膝收拢经验卡片，双手挤两次，让产品弹出来', content: '迈步追纸飞机，轻跳接住，落地后再放飞', conversation: '双手接住问题，屈膝缓冲，再把它展开成下一步', delivery: '先试提箱子，再屈膝抱起，走到交付台放下并庆祝' };
  let scene = 'service', elapsed = 0, previous = 0, frame = 0;
  let touring = true, paused = false, visible = false, syncing = false, ready = false;
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => { const v = clamp(x); return v * v * (3 - 2 * v); };
  const segment = (t, a, b) => ease((t - a) / (b - a));
  const mix = (a, b, p) => a + (b - a) * p;
  const editing = () => document.documentElement.hasAttribute('data-summer-editing');
  const canMove = () => ready && !paused && !reduced.matches && !editing() && visible && !document.hidden;
  const base = { x:174, y:176, r:0, lx:-48, ly:-14, rx:54, ry:-25, lfx:-18, lfy:106, rfx:18, rfy:106 };
  const set = (node, name, value) => node.setAttribute(name, value);
  function move(node, x, y, r = 0, sx = 1, sy = sx) { set(node, 'transform', `translate(${x} ${y}) rotate(${r}) scale(${sx} ${sy})`); }
  function opacity(node, value) { set(node, 'opacity', clamp(value)); }
  function actor(t, keys) {
    let index = 0;
    while (index < keys.length - 2 && t > keys[index + 1][0]) index++;
    const [a, first] = keys[index], [b, second] = keys[index + 1];
    const p = segment(t, a, b), start = { ...base, ...first }, end = { ...base, ...second };
    return Object.fromEntries(Object.keys(base).map(key => [key, mix(start[key], end[key], p)]));
  }
  // Two fixed-length segments meet a reachable target, without stretching clothing.
  function joint(start, target, a, b, bend) {
    const dx = target[0] - start[0], dy = target[1] - start[1];
    const distance = Math.max(.01, Math.hypot(dx, dy));
    const reach = Math.max(Math.abs(a-b)+.01, Math.min(a+b-.05, distance));
    const angle = Math.atan2(dy, dx);
    const turn = Math.acos(Math.max(-1, Math.min(1, (a*a + reach*reach - b*b)/(2*a*reach))));
    return { start, middle: [start[0]+a*Math.cos(angle+bend*turn),start[1]+a*Math.sin(angle+bend*turn)], end: [start[0]+dx*reach/distance,start[1]+dy*reach/distance] };
  }
  function bone(node, a, b) { set(node, 'transform', `translate(${a[0]} ${a[1]}) rotate(${Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI-90})`); }
  function drawActor(p) {
    move(rig, p.x, p.y); move(foreground, p.x, p.y);
    set(body, 'transform', `rotate(${p.r})`);
    set(head, 'transform', `rotate(${-p.r*.18} 0 -85)`);
    const angle = p.r*Math.PI/180;
    const anchor = (x,y) => [x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle)];
    const contact = {};
    for (const [side, sign] of [['left', -1], ['right', 1]]) {
      const prefix = side[0];
      const arm = joint(anchor(sign*27,-81),[p[prefix+'x'],p[prefix+'y']],41,41,1);
      const leg = joint(anchor(sign*12,0),[p[prefix+'fx'],p[prefix+'fy']],54,52,-1);
      bone(parts[side+'-upper-arm'],arm.start,arm.middle); bone(parts[side+'-forearm'],arm.middle,arm.end);
      bone(parts[side+'-thigh'],leg.start,leg.middle); bone(parts[side+'-shin'],leg.middle,leg.end);
      move(art.querySelector('[data-knee="'+side+'"]'),...leg.middle);
      move(art.querySelector('[data-elbow="'+side+'"]'),...arm.middle);
      const lift=Math.max(0,282-p.y-leg.end[1]);
      move(art.querySelector('[data-foot="'+side+'"]'),...leg.end,lift>5?Math.min(12,lift*.4)*sign:0);
      limbs[side+'-arm'].dataset.joints = JSON.stringify(arm);
      limbs[side+'-leg'].dataset.joints = JSON.stringify(leg);
      contact[side] = [p.x+arm.end[0],p.y+arm.end[1]];
    }
    return contact;
  }
  const blocks = [...art.querySelectorAll('.idea-block')];
  const product = art.querySelector('.product-box');
  const plane = art.querySelector('.idea-plane');
  const page = art.querySelector('.content-page');
  const bubble = art.querySelector('.question-bubble');
  const card = art.querySelector('.next-card');
  const box = art.querySelector('.delivery-box');
  const spark = art.querySelector('.delivery-spark');
  const effort = art.querySelector('.scene-effort');
  const midpoint = hands => [(hands.left[0]+hands.right[0])/2,(hands.left[1]+hands.right[1])/2];
  function walk(p, phase, lift = 18) {
    const stride = Math.sin(phase);
    p.lfx=-18+stride*24;p.rfx=18-stride*24;
    p.lfy=106-Math.max(0,stride)*lift;p.rfy=106-Math.max(0,-stride)*lift;
    p.y-=Math.abs(stride)*3;
  }
  function render(t) {
    set(art, 'data-progress', t.toFixed(3)); opacity(effort,0);
    let p, hands;
    if (scene === 'service') {
      p = actor(t, [
        [0,{}],[.16,{x:210,y:190,r:9,lx:4,ly:-14,rx:72,ry:-22,lfx:-24,lfy:92,rfx:26,rfy:92}],
        [.32,{x:236,y:194,r:11,lx:4,ly:-20,rx:70,ry:-20,lfx:-22,lfy:88,rfx:32,rfy:88}],
        [.42,{x:236,y:190,r:8,lx:20,ly:-17,rx:54,ry:-17,lfx:-22,lfy:92,rfx:32,rfy:92}],
        [.5,{x:236,y:194,r:11,lx:6,ly:-20,rx:68,ry:-20,lfx:-22,lfy:88,rfx:32,rfy:88}],
        [.61,{x:238,y:190,r:8,lx:23,ly:-17,rx:53,ry:-17,lfx:-22,lfy:92,rfx:32,rfy:92}],
        [.74,{x:221,y:183,r:-9,lx:-40,ly:-30,rx:71,ry:-81,lfx:-24,lfy:99,rfx:24,rfy:99}],
        [.86,{x:214,y:176,r:-3,lx:-52,ly:-24,rx:73,ry:-48}],[1,{x:214,lx:-52,ly:-22,rx:73,ry:-46}]
      ]);
      hands=drawActor(p);
      const center=midpoint(hands), gather=segment(t,.14,.32), squeeze=segment(t,.32,.63);
      [[285,231,-12],[347,251,9],[326,189,17]].forEach(([x,y,r],i)=>{
        move(blocks[i],mix(x,center[0],gather),mix(y,center[1]+(i-1)*5,gather),r*(1-gather),1-squeeze*.4,1-squeeze*.5);
        opacity(blocks[i],1-segment(t,.61,.69));
      });
      const pop=segment(t,.63,.9);
      move(product,mix(276,338,pop),mix(173,251,pop)-Math.sin(pop*Math.PI)*64,Math.sin(pop*Math.PI)*-9,.78);
      opacity(product,segment(t,.63,.7));
      if(t>.33&&t<.64){move(effort,p.x+80,p.y-80);opacity(effort,Math.sin((t-.33)*40)**2);}
    } else if(scene==='content') {
      p=actor(t,[
        [0,{x:96,r:5,lx:-48,ly:-5,rx:66,ry:-65}],
        [.37,{x:223,r:10,lx:-54,ly:-7,rx:74,ry:-78}],
        [.45,{x:242,y:157,r:8,lx:-52,ly:-46,rx:78,ry:-87,lfx:-28,lfy:102,rfx:25,rfy:99}],
        [.56,{x:245,y:188,r:2,lx:-47,ly:-28,rx:79,ry:-87,lfx:-26,lfy:94,rfx:26,rfy:94}],
        [.68,{x:239,r:-7,lx:-49,ly:-15,rx:62,ry:-59}],
        [.78,{x:238,r:12,lx:-43,ly:-17,rx:78,ry:-85}],
        [.88,{x:219,r:1,lx:-50,ly:-18,rx:77,ry:-66}],[1,{x:219,lx:-50,ly:-18,rx:73,ry:-59}]
      ]);
      if(t<.38)walk(p,t*64,22);
      hands=drawActor(p);
      let px,py,pr;
      if(t<.42){const chase=segment(t,0,.42);px=mix(229,330,chase);py=mix(115,66,chase)+Math.sin(t*25)*8;pr=-14+Math.sin(t*19)*7;}
      else if(t<.78){px=hands.right[0]+10;py=hands.right[1]-4;pr=-18;}
      else{const launch=segment(t,.78,.98);px=mix(326,422,launch);py=mix(87,205,launch)-Math.sin(launch*Math.PI)*53;pr=mix(-18,18,launch);}
      move(plane,px,py,pr,.62);opacity(plane,1-segment(t,.94,1));
      move(page,383,246,0,mix(.6,.95,segment(t,.92,1)));opacity(page,segment(t,.92,1));
      if(t>.42&&t<.51){move(effort,p.x-43,p.y-121);opacity(effort,1);}
    } else if(scene==='conversation') {
      p=actor(t,[
        [0,{x:205,r:4,lx:50,ly:-60,rx:104,ry:-60}],
        [.21,{x:205,y:182,r:4,lx:50,ly:-63,rx:104,ry:-63,lfx:-18,lfy:100,rfx:27,rfy:100}],
        [.34,{x:205,y:192,r:4,lx:50,ly:-65,rx:104,ry:-65,lfx:-21,lfy:90,rfx:29,rfy:90}],
        [.46,{x:208,y:187,r:5,lx:45,ly:-54,rx:109,ry:-54,lfx:-20,lfy:95,rfx:28,rfy:95}],
        [.65,{x:211,y:184,r:5,lx:38,ly:-35,rx:112,ry:-36,lfx:-21,lfy:98,rfx:21,rfy:98}],
        [.8,{x:208,r:2,lx:-42,ly:-12,rx:76,ry:-31}],[1,{x:208,lx:-49,ly:-18,rx:74,ry:-32}]
      ]);
      hands=drawActor(p);const center=midpoint(hands);
      if(t<.4){move(bubble,center[0],mix(-29,center[1]-24,segment(t,0,.21)),0,.55);opacity(bubble,1);}
      else{const fold=segment(t,.4,.72);move(bubble,mix(center[0],329,fold),mix(center[1]-24,209,fold),Math.sin(fold*Math.PI)*7,.55,mix(.55,.04,fold));opacity(bubble,1-segment(t,.64,.76));}
      move(card,329,209,0,.82,mix(.08,.82,segment(t,.66,.84)));opacity(card,segment(t,.66,.78));
      if(t>.21&&t<.38){move(effort,336,119);opacity(effort,1);}
    } else {
      p=actor(t,[
        [0,{x:165}],
        [.15,{x:155,y:217,r:38,lx:46,ly:16,rx:114,ry:16,lfx:-18,lfy:65,rfx:42,rfy:65}],
        [.24,{x:155,y:225,r:45,lx:46,ly:8,rx:114,ry:8,lfx:-18,lfy:57,rfx:42,rfy:57}],
        [.33,{x:178,y:201,r:25,lx:30,ly:-1,rx:99,ry:-1,lfx:-20,lfy:81,rfx:32,rfy:81}],
        [.43,{x:205,r:-4,lx:25,ly:-45,rx:94,ry:-45}],
        [.67,{x:282,r:-4,lx:25,ly:-45,rx:94,ry:-45}],
        [.82,{x:287,y:218,r:30,lx:64,ly:-24,rx:134,ry:-24,lfx:-22,lfy:64,rfx:36,rfy:64}],
        [.88,{x:273,y:185,r:0,lx:-56,ly:-53,rx:72,ry:-55,lfx:-24,lfy:97,rfx:24,rfy:97}],
        [.94,{x:255,y:158,r:-2,lx:-82,ly:-137,rx:82,ry:-137,lfx:-29,lfy:104,rfx:29,rfy:104}],
        [1,{x:255,lx:-82,ly:-137,rx:82,ry:-137}]
      ]);
      if(t>.43&&t<.67)walk(p,(t-.43)*83,13);
      hands=drawActor(p);const center=midpoint(hands);
      if(t<.24){move(box,236,257,t>.15?Math.sin(t*120)*.6:0,.62);}
      else if(t<.82){move(box,center[0],center[1]+24,0,.62);}
      else{move(box,386,219,0,.62);}
      opacity(spark,segment(t,.84,.91));
      if(t>.16&&t<.32){move(effort,p.x-47,p.y-110);opacity(effort,1);}
    }
  }
  function setScene(name, syncRoute = false) {
    scene=name;elapsed=0;previous=0;art.dataset.scene=name;
    art.setAttribute('aria-label',`穿浅色西装、细高跟的夏天，${descriptions[name]}`);
    groups.forEach(group=>{group.style.display=group.dataset.props===name?'':'none';});
    caption.textContent=captions[name];
    if(syncRoute){syncing=true;selectRoute(routes.find(node=>node.dataset.route===name));queueMicrotask(()=>{syncing=false;});}
    render(reduced.matches||editing()?1:0);schedule();
  }
  function schedule(){const playing=canMove()&&elapsed<duration;art.dataset.playing=String(playing);if(playing&&!frame)frame=requestAnimationFrame(tick);}
  function tick(now){
    frame=0;if(!canMove()){previous=0;schedule();return;}
    elapsed=Math.min(duration,elapsed+(previous?Math.min(now-previous,64):0));previous=now;
    render(Math.min(1,elapsed/(duration-600)));
    if(elapsed===duration&&touring){const next=order[order.indexOf(scene)+1];if(next)setScene(next,true);else touring=false;}
    schedule();
  }
  function updateMotion(){cancelAnimationFrame(frame);frame=0;previous=0;render(reduced.matches||editing()?1:Math.min(1,elapsed/(duration-600)));schedule();}
  function choose(name,replay=false){if(editing())return;touring=false;if(name!==scene||replay)setScene(name,true);}
  routes.forEach(node=>{
    node.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')choose(node.dataset.route);});
    node.addEventListener('focus',()=>choose(node.dataset.route));
    node.addEventListener('click',()=>choose(node.dataset.route,true));
  });
  new MutationObserver(()=>{if(syncing||editing())return;choose(routes.find(node=>node.getAttribute('aria-pressed')==='true').dataset.route);}).observe(visual.querySelector('.route-controls'),{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
  toolbar.querySelector('.character-replay').addEventListener('click',()=>{if(editing())return;touring=true;paused=false;pause.setAttribute('aria-pressed','false');pause.textContent='暂停动效';setScene('service',true);});
  pause.addEventListener('click',()=>{if(editing())return;paused=!paused;pause.setAttribute('aria-pressed',String(paused));pause.textContent=paused?'继续动效':'暂停动效';updateMotion();});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updateMotion();},{threshold:.2}).observe(art);
  new MutationObserver(updateMotion).observe(document.documentElement,{attributes:true,attributeFilter:['data-summer-editing']});
  document.addEventListener('visibilitychange',updateMotion);reduced.addEventListener('change',updateMotion);
  setScene('service');
  Promise.all(['core.png','limbs.png'].map(file=>new Promise((resolve,reject)=>{const image=new Image();image.onload=resolve;image.onerror=reject;image.src='assets/summer-human/'+file;}))).then(()=>{
    ready=true;art.dataset.ready='true';art.classList.add('is-rigged');toolbar.hidden=false;updateMotion();
  }).catch(()=>{art.dataset.ready='false';});
})();
