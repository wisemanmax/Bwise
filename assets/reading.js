/* Case studies and code pages: marks the section being read in the contents
   strip, and adds a copy button to each code sample. The pages work without it. */
(function () {
  'use strict';

  var toc = document.querySelector('.page-toc');
  if (toc) {
    var strip = toc.querySelector('ol');
    var links = Array.prototype.slice.call(toc.querySelectorAll('a'));
    var heads = links.map(function (a) { return document.getElementById(a.hash.slice(1)); });
    var queued = false;
    var current;

    var mark = function () {
      queued = false;
      var line = toc.getBoundingClientRect().bottom + 80;
      var at = -1;
      heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top <= line) at = i; });
      // The last section can be too short to ever reach the line
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) at = links.length - 1;
      if (at === current) return;
      current = at;
      links.forEach(function (a, i) {
        if (i === at) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
      if (at >= 0) strip.scrollLeft = links[at].offsetLeft - strip.clientWidth / 2 + links[at].offsetWidth / 2;
    };
    window.addEventListener('scroll', function () {
      if (!queued) { queued = true; requestAnimationFrame(mark); }
    }, { passive: true });
    window.addEventListener('resize', mark);
    mark();
  }

  // The button sits outside the scrolling box, so it stays put on long lines
  Array.prototype.forEach.call(document.querySelectorAll('pre.code-block, .pattern-code, .animation-code, .component-code'), function (box) {
    if (box.hasAttribute('data-no-copy')) return;
    var wrap = document.createElement('div');
    var btn = document.createElement('button');
    var heading = box.closest('article, section');
    heading = heading && heading.querySelector('h2, h3');
    wrap.className = 'has-copy';
    btn.className = 'copy-btn';
    btn.type = 'button';
    btn.textContent = 'Copy';
    btn.setAttribute('aria-label', 'Copy code' + (heading ? ': ' + heading.textContent.trim() : ''));
    box.parentNode.insertBefore(wrap, box);
    wrap.appendChild(box);
    wrap.appendChild(btn);
    btn.addEventListener('click', function () {
      var code = (box.querySelector('code') || box).textContent.trim() + '\n';
      var say = function (text) {
        btn.textContent = text;
        // The button keeps its full name, so the result is announced separately
        if (window.announceToScreenReader) window.announceToScreenReader('Code ' + text.toLowerCase());
        clearTimeout(btn.reset);
        btn.reset = setTimeout(function () { btn.textContent = 'Copy'; }, 2000);
      };
      var select = function () {
        var range = document.createRange();
        range.selectNodeContents(box);
        var selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        say('Selected');
      };
      if (!navigator.clipboard) return select();
      navigator.clipboard.writeText(code).then(function () { say('Copied'); }, select);
    });
  });
})();
