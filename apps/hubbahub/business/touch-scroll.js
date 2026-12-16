// Keep touch panning native. A short flick can still produce a compatibility
// mousedown and click, even when it starts in a note or on a day in the calendar.
(() => {
  const style = document.createElement('style');
  style.textContent = `
    @media (any-pointer: coarse) {
      /* A nested list at its limit should hand the swipe back to its page. */
      .widget :is(.quick-list,.rv-items,.op-agenda-items,.cal-hours,.task-items,
        .bc-people,.bc-profile,.jd-directory,.jd-list,.jd-detail,.jd-summary,
        .inline-host,.plan-page,.sticky-paper,.scrollable-list) {
        overscroll-behavior-y:auto!important;
      }
      /* Zero specificity keeps custom drag handles and horizontal swipes intact. */
      :where(button,a[href],summary,label,input,textarea,select,[role],[tabindex],
        .sticky-paper,.plan-page,.cal-cell) { touch-action:manipulation }
    }`;
  document.head.append(style);

  const capture = { capture:true, passive:true };
  let gesture = null, ignoreUntil = 0;

  // A new contact always gets its own chance to tap, including right after a swipe.
  addEventListener('pointerdown', () => { ignoreUntil = 0; }, capture);
  addEventListener('touchstart', e => {
    ignoreUntil = 0;
    const t = e.touches[0];
    gesture = { x:t.clientX, y:t.clientY, path:e.composedPath(), moved:e.touches.length > 1 };
  }, capture);
  function checkDistance(e) {
    if (!gesture || gesture.moved) return;
    const t = e.changedTouches[0];
    if (t && Math.hypot(t.clientX - gesture.x, t.clientY - gesture.y) >= 8) gesture.moved = true;
  }
  addEventListener('touchmove', checkDistance, capture);
  addEventListener('scroll', e => {
    if (gesture?.path.includes(e.target)) gesture.moved = true;
  }, capture);
  function release(e) {
    if (!gesture) return;
    checkDistance(e);
    if (gesture.moved || e.type === 'touchcancel') {
      ignoreUntil = performance.now() + 450;
      // These tabs translate touchend directly into a programmatic click.
      // Leave the calendar's horizontal month swipe and all drag handlers alone.
      if (e.type === 'touchend' && e.target.closest?.('[data-calendar-view]')) e.stopPropagation();
    }
    if (!e.touches.length) gesture = null;
  }
  addEventListener('touchend', release, capture);
  addEventListener('touchcancel', release, capture);

  function ignoreSwipeClick(e) {
    if (performance.now() >= ignoreUntil || !e.detail || !e.isTrusted) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  addEventListener('mousedown', ignoreSwipeClick, true);
  addEventListener('click', ignoreSwipeClick, true);
})();
