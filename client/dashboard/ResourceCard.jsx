import React, { Children, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

const initialCardCount = 3;

function ExpandableResourceGrid({ label, cards }) {
  const [mode, setMode] = useState('closed');
  const expanded = mode !== 'closed';
  const gridId = useId();
  const grid = useRef(null);
  const toggle = useRef(null);
  const hoverTimer = useRef(null);
  const nextFocus = useRef(null);

  function cancelHoverTimer() {
    clearTimeout(hoverTimer.current);
  }

  useEffect(() => cancelHoverTimer, []);

  useLayoutEffect(() => {
    const target = nextFocus.current;
    nextFocus.current = null;
    if (!target) return;
    const element = target === 'firstNewCard'
      ? grid.current.children[initialCardCount]?.querySelector('a')
      : toggle.current;
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [expanded]);

  function preview(event) {
    if (event.pointerType !== 'mouse' || expanded) return;
    // A quick click pins the list open. Pausing on the arrow previews it.
    cancelHoverTimer();
    hoverTimer.current = setTimeout(() => setMode('preview'), 180);
  }

  function leave() {
    cancelHoverTimer();
    if (mode === 'preview' && !grid.current.contains(document.activeElement)) setMode('closed');
  }

  return <div onPointerLeave={leave}
    onBlur={event => {
      if (mode === 'preview' && !event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(':hover')) {
        setMode('closed');
      }
    }}
    onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        nextFocus.current = 'button';
        setMode('closed');
      }
    }}>
    <ul className="resource-grid" id={gridId} ref={grid}>
      {expanded ? cards : cards.slice(0, initialCardCount)}
    </ul>
    {cards.length > initialCardCount &&
      <button ref={toggle} type="button" className="show-more-hint resource-more"
        aria-expanded={expanded} aria-controls={gridId}
        onPointerEnter={preview} onPointerLeave={cancelHoverTimer} onPointerDown={cancelHoverTimer}
        onClick={event => {
          cancelHoverTimer();
          if (expanded) nextFocus.current = 'button';
          else if (event.detail === 0) nextFocus.current = 'firstNewCard';
          setMode(expanded ? 'closed' : 'open');
        }}>
        {expanded ? 'Show fewer ' + label : 'Show all ' + cards.length + ' ' + label}
      </button>}
  </div>;
}

const phoneScreen = window.matchMedia('(max-width: 768px)');

function watchPhoneScreen(update) {
  phoneScreen.addEventListener('change', update);
  return () => phoneScreen.removeEventListener('change', update);
}

export function ResourceGrid({ label, children }) {
  const cards = Children.toArray(children);
  const onPhone = useSyncExternalStore(watchPhoneScreen, () => phoneScreen.matches);
  const [page, setPage] = useState(1);
  const grid = useRef(null);
  const gridId = useId();
  const pageSize = 4;
  const pageCount = Math.max(1, Math.ceil(cards.length / pageSize));
  // A refreshed feed can lose its last page.
  if (page > pageCount) setPage(pageCount);

  if (!onPhone) return <ExpandableResourceGrid label={label} cards={cards} />;

  function goToPage(number) {
    setPage(number);
    grid.current.focus({ preventScroll: true });
    grid.current.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  const start = (page - 1) * pageSize;
  return <>
    <ul className="resource-grid" id={gridId} ref={grid} tabIndex={-1} aria-label={label}>
      {cards.slice(start, start + pageSize)}
    </ul>
    {pageCount > 1 && <nav className="results-pager" aria-label={'Pages of ' + label}>
      <button type="button" aria-controls={gridId} disabled={page === 1}
        onClick={() => goToPage(page - 1)}>Previous</button>
      <span aria-live="polite">Page {page} of {pageCount}</span>
      <button type="button" aria-controls={gridId} disabled={page === pageCount}
        onClick={() => goToPage(page + 1)}>Next</button>
    </nav>}
  </>;
}

export function ResourceCard({ title, detail, children }) {
  return <li className="detail-card resource-card">
    <div><h3>{title}</h3>{detail}</div>
    <div className="resource-actions">{children}</div>
  </li>;
}
