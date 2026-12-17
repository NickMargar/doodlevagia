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

// Keep each story's links immediately after its trigger in the tab order.
(function () {
  const template = document.querySelector('#platforms');
  if (!template) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.querySelector('.top');
  const viewport = window.visualViewport;
  let active;

  function position(story) {
    const { card, group, links } = story;
    const rect = card.getBoundingClientRect();
    const pill = card.querySelector('.pill').getBoundingClientRect();
    const top = Math.max(header.getBoundingClientRect().bottom, viewport?.offsetTop || 0) + 10;
    const bottom = (viewport ? viewport.offsetTop + viewport.height : innerHeight) - 12;
    const left = (viewport?.offsetLeft || 0) + 10;
    const right = left + (viewport?.width || document.documentElement.clientWidth) - 20;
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
      else open(story);
    });
  });

  const grid = document.querySelector('.shorts');
  const cards = [...grid.querySelectorAll('.short')];
  const size = 6;
  if (cards.length > size) {
    const nav = document.querySelector('.shorts-nav');
    const button = nav.querySelector('button');
    const status = document.querySelector('.shorts-head [role="status"]');
    const pages = [];
    for (let i = 0; i < cards.length; i += size) {
      const page = document.createElement('div');
      page.className = 'grid shorts-page';
      page.toggleAttribute('inert', i > 0);
      page.append(...cards.slice(i, i + size));
      grid.append(page);
      pages.push(page);
    }

    let current = 0;
    function update() {
      nav.querySelector('span').textContent = (current + 1) + ' / ' + pages.length;
      const next = pages[(current + 1) % pages.length];
      next.querySelectorAll('img[loading="lazy"]').forEach(img => {
        img.fetchPriority = 'low';
        img.loading = 'eager';
      });
    }
    button.addEventListener('click', () => {
      close(true);
      pages[current].setAttribute('inert', '');
      current = (current + 1) % pages.length;
      pages[current].removeAttribute('inert');
      update();
      status.textContent = 'Βίντεο, σελίδα ' + (current + 1) + ' από ' + pages.length;
    });
    update();
    nav.hidden = false;
  }

  document.addEventListener('keydown', event => {
    if (active && event.key === 'Escape') {
      const card = active.card;
      close();
      card.focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', event => {
    if (active && !active.card.parentElement.contains(event.target)) close();
  });
  document.addEventListener('focusin', event => {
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
