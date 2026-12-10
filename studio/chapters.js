/* Scroll typography inspired by Antoine Wodniack's Codrops-GSAP-Scroll.
   Native scrolling stays in charge; motion is confined to chapter openings. */
(() => {
  const chapters = [...document.querySelectorAll('.kinetic-chapter')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionEnabled = () => !reducedMotion.matches && !document.documentElement.hasAttribute('data-summer-editing');
  const clamp = value => Math.min(1, Math.max(0, value));
  const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
  let frame = 0;
  let previousTime = 0;
  const states = chapters.map(section => {
    const words = [...section.querySelectorAll('.chapter-word')];
    const letters = words.flatMap((word, row) => {
      const text = word.textContent;
      const accessible = document.createElement('span');
      accessible.className = 'chapter-accessible';
      accessible.textContent = text;
      const visual = document.createElement('span');
      visual.className = 'chapter-letters';
      visual.setAttribute('aria-hidden', 'true');
      const chars = [...text].map((char, index) => {
        const element = document.createElement('span');
        element.className = 'chapter-char';
        const ghosts = Array.from({ length: 6 }, () => {
          const ghost = document.createElement('span');
          ghost.className = 'chapter-ghost';
          ghost.textContent = char;
          element.append(ghost);
          return ghost;
        });
        visual.append(element);
        return { element, ghosts, index, row };
      });
      word.replaceChildren(accessible, visual);
      return chars;
    });
    return { section, stage: section.querySelector('.chapter-stage'), letters, progress: null, tossed: false, flights: new Set() };
  });

  function toss(state) {
    state.letters.filter(letter => letter.row === 0).forEach((letter, index) => {
      const rect = letter.element.getBoundingClientRect();
      const stageRect = state.stage.getBoundingClientRect();
      const spark = document.createElement('span');
      spark.className = 'chapter-spark';
      spark.setAttribute('aria-hidden', 'true');
      spark.textContent = letter.ghosts[0].textContent;
      Object.assign(spark.style, { left: `${rect.left - stageRect.left}px`, top: `${rect.top - stageRect.top}px`, fontSize: `${rect.width}px` });
      state.stage.append(spark);
      const direction = (index - 1) * Math.min(170, stageRect.width * 0.23);
      const flight = spark.animate([
        { transform: 'translate(0,0) scale(.65)', opacity: 0 },
        { transform: `translate(${direction * .5}px,${-stageRect.height * .22}px) rotate(${direction * .12}deg) scale(.85)`, opacity: 1, offset: .32 },
        { transform: `translate(${direction}px,${stageRect.height * .6}px) rotate(${direction * .35}deg) scale(.4)`, opacity: 0 }
      ], { duration: 1100, delay: index * 65, easing: 'cubic-bezier(.2,.6,.55,1)' });
      state.flights.add(flight);
      const remove = () => { spark.remove(); state.flights.delete(flight); };
      flight.onfinish = remove;
      flight.oncancel = remove;
    });
  }

  function render(time) {
    frame = 0;
    if (!motionEnabled() || document.hidden) return;
    const delta = Math.min(64, time - (previousTime || time - 16));
    previousTime = time;
    const viewport = window.innerHeight;
    let settling = false;
    states.forEach(state => {
      const rect = state.section.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > viewport) { state.progress = null; return; }
      const target = clamp((viewport - rect.top) / (rect.height + viewport));
      state.progress = state.progress === null ? target : state.progress + (target - state.progress) * (1 - Math.exp(-delta / 75));
      const p = state.progress;
      if (Math.abs(p - target) > .0001) settling = true;
      state.section.style.setProperty('--grid-y', `${p * -100}px`);
      state.section.style.setProperty('--progress', clamp((p - .15) / .65));
      state.section.style.setProperty('--copy-opacity', smooth((p - .34) / .1));
      const travel = state.stage.clientHeight * .58;
      state.letters.forEach(({ element, ghosts, index, row }) => {
        const width = element.clientWidth;
        ghosts.forEach((ghost, layer) => {
          const delay = index * .018 + row * .035 + layer * .022;
          const enter = smooth((p - .045 - delay) / .3);
          const leave = smooth((p - .66 - delay * .4) / .22);
          const scale = .3 + enter * .7 - leave * .2;
          const y = (1 - enter) * travel - leave * travel;
          const x = (index - 1) * width * (1 - enter) * -.3;
          const rotate = (1 - enter) * (index - 1) * 9 + leave * (index - 1) * -6;
          ghost.style.transform = `translate3d(${x}px,${y}px,0) rotate(${rotate}deg) scale(${scale})`;
        });
      });
      if (p > .62 && p < .78 && !state.tossed) { state.tossed = true; toss(state); }
      if (p < .48) state.tossed = false;
    });
    if (settling) schedule();
  }

  function schedule() {
    if (!frame && motionEnabled() && !document.hidden) frame = requestAnimationFrame(render);
  }

  function updateMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
    states.forEach(state => {
      state.section.classList.toggle('motion-ready', motionEnabled());
      state.progress = null;
      state.tossed = false;
      state.flights.forEach(flight => flight.cancel());
      state.letters.forEach(({ ghosts }) => ghosts.forEach(ghost => ghost.style.transform = ''));
    });
    schedule();
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', schedule);
  reducedMotion.addEventListener('change', updateMotion);
  new MutationObserver(updateMotion).observe(document.documentElement, { attributes: true, attributeFilter: ['data-summer-editing'] });
  updateMotion();
})();
