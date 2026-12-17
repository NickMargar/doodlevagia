/* Theme switch. The pick is remembered in this browser only (localStorage); nothing is sent anywhere. */
(function () {
  var root = document.documentElement;
  var buttons = document.querySelectorAll('[data-set-theme]');
  var bar = document.querySelector('meta[name="theme-color"]');

  function show(theme) {
    root.setAttribute('data-theme', theme);
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-set-theme') === theme ? 'true' : 'false');
    }
    if (bar) bar.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
  }

  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener('click', function () {
      var theme = this.getAttribute('data-set-theme');
      show(theme);
      try { localStorage.setItem('theme', theme); } catch (e) {}
    });
  }
  show(root.getAttribute('data-theme') || 'lavender');
})();

// Let a tap finish the same gesture as a mouse visit. Scrolling past on touch
// never starts it, and clicking during a greeting won't restart it halfway.
(function () {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const hover = matchMedia('(hover: hover)');
  const owl = document.querySelector('.hero-owl');
  let ready, onscreen, blinkTimer;
  function scheduleBlink() {
    clearTimeout(blinkTimer);
    owl.classList.remove('blinking');
    if (!ready || !onscreen || document.hidden || !motion.matches || owl.classList.contains('reacting')) return;
    blinkTimer = setTimeout(() => {
      owl.classList.add('blinking');
      blinkTimer = setTimeout(scheduleBlink, 120);
    }, 3000 + Math.random() * 4500);
  }
  if (owl) {
    new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting;
      scheduleBlink();
    }).observe(owl);
    document.addEventListener('visibilitychange', scheduleBlink);
    motion.addEventListener('change', scheduleBlink);
    Promise.all([...owl.querySelectorAll('img')].map(img => img.decode())).then(() => {
      ready = true;
      scheduleBlink();
    }).catch(() => {}); // Keep hello if any drawing is unavailable.
  }

  // Keep the generated total and the dialogue readable as whole phrases.
  function letters(node, digits) {
    if (!node) return;
    const text = [...node.childNodes].find(n => n.nodeType === 3 && n.data.trim());
    if (!text) return;
    let i = 0;
    text.replaceWith(...Array.from(text.data, char => {
      if (digits && !/\d/.test(char)) return char;
      const span = document.createElement('span');
      span.textContent = char;
      span.style.setProperty('--i', i++);
      return span;
    }));
    node.style.setProperty('--length', i);
  }
  letters(document.querySelector('.views b'), true);
  letters(document.querySelector('.who:last-child .bubble'));

  document.querySelectorAll('.hero-owl, .who, .box-owl, .studio, .numbers, .sw').forEach(item => {
    function react() {
      if ((item === owl && !ready) || !motion.matches || item.classList.contains('reacting')) return;
      item.classList.add('reacting');
      if (item === owl) scheduleBlink();
      const gestures = item.getAnimations({ subtree: true }).filter(a => a.animationName);
      Promise.allSettled(gestures.map(a => a.finished)).then(() => {
        item.classList.remove('reacting');
        if (item === owl) scheduleBlink();
      });
    }
    item.addEventListener('pointerenter', event => {
      if (!item.matches('.sw') && hover.matches && event.pointerType !== 'touch') react();
    });
    item.addEventListener('click', react);
  });
})();

// Keep each story's links immediately after its trigger in the tab order.
(function () {
  const template = document.querySelector('#platforms');
  if (!template) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.querySelector('.top');
  const viewport = window.visualViewport;
  const grid = document.querySelector('.shorts');
  const cards = [...grid.querySelectorAll('.short')];
  const button = document.querySelector('.shorts-next');
  const back = document.querySelector('.shorts-prev');
  cards.forEach((card, i) => card.classList.toggle('alt-tape', i % 2 === 1));
  let moved = 0, queued = 0, touching = false;
  let active, pending, destination, timer;

  function position(story) {
    const { card, group, links } = story;
    const rect = card.getBoundingClientRect();
    const pill = card.querySelector('.pill').getBoundingClientRect();
    const bounds = grid.getBoundingClientRect();
    const top = Math.max(header.getBoundingClientRect().bottom, viewport?.offsetTop || 0, bounds.top) + 10;
    const bottom = Math.min(viewport ? viewport.offsetTop + viewport.height : innerHeight, bounds.bottom) - 12;
    const edge = viewport?.offsetLeft || 0;
    const left = Math.max(edge + 10, bounds.left + 6);
    const right = Math.min(edge + (viewport?.width || document.documentElement.clientWidth) - 10, bounds.right - 6);
    const narrow = links.length === 4 && rect.width < 200;
    group.classList.toggle('compact', narrow);
    const w = group.offsetWidth, h = group.offsetHeight;
    if (rect.bottom < top || rect.top > bottom || rect.right < left || rect.left > right ||
        w > right - left || h > bottom - top) return false;

    const clamp = (x, min, max) => Math.min(Math.max(x, min), max);
    const x = clamp(rect.left + (rect.width - w) / 2, left, right - w);
    const below = card.querySelector('.vid-title').getBoundingClientRect().top - 8;
    const above = pill.top - h - 10;
    const y = clamp(below + h <= bottom ? below : above, top, bottom - h);
    group.style.left = (x - rect.left) + 'px';
    group.style.top = (y - rect.top) + 'px';
    card.classList.toggle('covered', y + h >= below);
    return {
      x: clamp(pill.left + pill.width / 2, left + 22, right - 22) - x,
      y: clamp(pill.top + pill.height / 2, top + 22, bottom - 22) - y
    };
  }

  function close(instant = false) {
    const story = active;
    if (!story) return;
    active = null;
    const { card, group, motions } = story;
    card.setAttribute('aria-expanded', 'false');
    group.inert = true;
    function finish() {
      if (active === story) return;
      group.hidden = true;
      card.classList.remove('covered');
      motions.forEach(m => m.cancel());
    }
    if (instant || reduced.matches || !motions.length) return finish();
    motions.forEach(m => { m.playbackRate = -2; m.play(); });
    motions[motions.length - 1].onfinish = finish;
  }

  function open(story) {
    close(true);
    const { card, group, links } = story;
    story.motions.forEach(m => m.cancel());
    story.motions = [];
    group.hidden = false;
    group.inert = false;
    active = story;
    const origin = position(story);
    if (!origin) return close(true);
    card.setAttribute('aria-expanded', 'true');
    if (!reduced.matches && group.animate) {
      story.motions = links.map((link, i) => {
        const dx = origin.x - link.offsetLeft - 22;
        const dy = origin.y - link.offsetTop - 22;
        const bend = dy < 0 ? -9 : 9;
        return link.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.24)', opacity: 0 },
          { transform: 'translate(' + dx * .32 + 'px,' + (dy * .55 + bend) + 'px) scale(.78)', opacity: 1, offset: .42 },
          { transform: 'translate(0,0) scale(1.065)', opacity: 1, offset: .78 },
          { transform: 'translate(0,0) scale(1)', opacity: 1 }
        ], { duration: 290, delay: i * 28, easing: 'ease-out', fill: 'both' });
      });
    }
    links[0].focus({ preventScroll: true });
  }

  document.querySelectorAll('.shorts .vid').forEach((card, i) => {
    const group = template.content.firstElementChild.cloneNode(true);
    for (const link of [...group.children]) {
      const url = card.dataset[link.dataset.platform];
      if (url) link.href = url;
      else link.remove();
    }
    if (!group.childElementCount) return;
    group.id = 'platforms-' + i;
    group.hidden = true;
    card.after(group);
    card.setAttribute('aria-controls', group.id);
    card.setAttribute('aria-expanded', 'false');
    card.setAttribute('role', 'button');
    const story = { card, group, links: [...group.children], motions: [] };
    card.addEventListener('keydown', event => {
      if (event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) card.click();
      }
    });
    card.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button) return;
      event.preventDefault();
      if (active === story) close();
      else if (visible(card)) open(story);
      else {
        // Reveal a sliver at the nearest edge without skipping the other visible stories.
        const index = cards.indexOf(card.parentElement);
        slide(index > grid.scrollLeft / step ? index - count + 1 : index, story);
      }
    });
  });

  let step, count, last, warmed, previous = grid.scrollLeft;
  function visible(card) {
    const rect = card.getBoundingClientRect();
    const bounds = grid.getBoundingClientRect();
    return rect.left >= bounds.left + 9 && rect.right <= bounds.right - 9;
  }

  function update() {
    const index = Math.round(grid.scrollLeft / step);
    back.inert = !last || moved + index <= 0;
    if (warmed === index) return;
    warmed = index;
    // Warm two more covers in either direction, using the existing local images.
    cards.slice(Math.max(0, index - 2), index + count + 2).forEach(item => {
      const img = item.querySelector('img');
      if (img?.loading === 'lazy') {
        img.fetchPriority = 'low';
        img.loading = 'eager';
      }
    });
  }

  function measure() {
    if (!cards.length) return;
    const width = cards[0].getBoundingClientRect().width + parseFloat(getComputedStyle(grid).columnGap);
    if (step && step !== width) interrupt();
    step = width;
    count = Number(getComputedStyle(grid).getPropertyValue('--count'));
    last = Math.max(0, cards.length - count);
    warmed = null;
    button.hidden = back.hidden = !last;
    previous = grid.scrollLeft;
    update();
  }

  // Logical position = moved + local snap. Refill from the opposite end
  // with offscreen stories only, keeping the same anchor under the eye.
  function refill(direction = 0) {
    const index = Math.round(grid.scrollLeft / step);
    // Tiny sets have no room for a buffer on both sides.
    if (!direction && last < 4) return index;
    const middle = Math.floor(last / 2);
    let shift = 0;
    if (last && last - index < 2 && direction >= 0) {
      shift = Math.min(index, Math.max(1, index - middle));
    } else if (index < 2 && moved && direction <= 0) {
      shift = -Math.min(moved, last - index, Math.max(1, middle - index));
    }
    if (!shift) return index;
    for (let n = 0; n < Math.abs(shift); n++) {
      if (shift > 0) {
        const card = cards.shift();
        grid.append(card);
        cards.push(card);
      } else {
        const card = cards.pop();
        grid.prepend(card);
        cards.unshift(card);
      }
    }
    moved += shift;
    warmed = null;
    grid.scrollTo({ left: (index - shift) * step, behavior: 'instant' });
    previous = grid.scrollLeft;
    update();
    return index - shift;
  }

  function settle() {
    if (touching) return;
    destination = null;
    refill();
    if (queued) {
      const delta = queued;
      queued = 0;
      return advance(delta);
    }
    const story = pending;
    pending = null;
    if (story && visible(story.card)) open(story);
  }

  function slide(index, story = null) {
    close(true);
    clearTimeout(timer);
    pending = story;
    destination = Math.max(0, Math.min(index, last));
    if (Math.abs(grid.scrollLeft - destination * step) < 1) {
      grid.scrollTo({ left: destination * step, behavior: 'instant' });
      return settle();
    }
    grid.scrollTo({ left: destination * step, behavior: reduced.matches ? 'instant' : 'smooth' });
  }

  // The bottom trails the moving tape, swings past centre and loses energy.
  // Independent rotate leaves the resting tilt and hover lift intact.
  let nextSwing = 0;
  function swing(direction) {
    if (reduced.matches || performance.now() < nextSwing) return;
    nextSwing = performance.now() + 430;
    const first = Math.max(0, Math.floor(grid.scrollLeft / step) - 1);
    cards.slice(first, first + count + 3).forEach((item, i) => {
      const pic = item.querySelector('.vid-pic');
      const angle = -direction * (i % 2 ? 3.6 : 3.1);
      pic.animate?.([0, 1, -.62, .32, -.12, 0].map((factor, j) => ({
        rotate: angle * factor + 'deg', offset: [0, .17, .42, .65, .84, 1][j],
        easing: j ? 'ease-in-out' : 'ease-out'
      })), { duration: 640 + i % 3 * 32, delay: i * 15 });
    });
  }

  function advance(delta) {
    const direction = Math.sign(delta);
    const current = destination ?? refill(direction);
    const target = Math.max(-moved, current + delta);
    // Rapid presses can outrun the available snaps. Carry remaining steps
    // across the next refill instead of recycling a moving card.
    queued = target - Math.min(last, Math.max(0, target));
    nextSwing = 0;
    slide(target);
  }
  button.addEventListener('click', () => advance(queued + 1));
  back.addEventListener('click', () => advance(queued - 1));
  grid.addEventListener('scroll', () => {
    if (grid.scrollLeft === previous) return; // our own anchor correction
    close(true);
    swing(Math.sign(grid.scrollLeft - previous));
    previous = grid.scrollLeft;
    update();
    clearTimeout(timer);
    if (!('onscrollend' in grid)) timer = setTimeout(settle, 160);
  }, { passive: true });
  grid.addEventListener('scrollend', () => {
    if (destination == null || Math.abs(grid.scrollLeft - destination * step) < 1) settle();
  });
  function interrupt() {
    pending = destination = null;
    queued = 0;
  }
  grid.addEventListener('pointerdown', interrupt);
  grid.addEventListener('wheel', interrupt, { passive: true });
  grid.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) {
    grid.addEventListener(type, () => { touching = false; }, { passive: true });
  }
  grid.addEventListener('focusin', event => {
    if (event.target.matches('.vid:focus-visible') && !visible(event.target)) {
      slide(cards.indexOf(event.target.parentElement));
    }
  });
  grid.classList.add('ready');
  measure();
  new ResizeObserver(measure).observe(grid);
  reduced.addEventListener('change', () => {
    if (reduced.matches) grid.querySelectorAll('.vid-pic').forEach(pic => pic.getAnimations().forEach(a => a.cancel()));
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') pending = null;
    if (active && event.key === 'Escape') {
      const card = active.card;
      close();
      card.focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', event => {
    if (pending && !pending.card.contains(event.target)) pending = null;
    if (active && !active.card.parentElement.contains(event.target)) close();
  });
  document.addEventListener('focusin', event => {
    if (pending && pending.card !== event.target) pending = null;
    if (active && !active.card.parentElement.contains(event.target)) close(true);
  });
  function reposition() {
    if (active && !position(active)) close(true);
  }
  for (const target of [window, viewport]) {
    target?.addEventListener('resize', reposition);
    target?.addEventListener('scroll', reposition, { passive: true });
  }
})();
