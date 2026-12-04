import React, { Children, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

const previewCount = 3;

export function ResourceGrid({ label, children }) {
  const cards = Children.toArray(children);
  const [mode, setMode] = useState('closed');
  const expanded = mode !== 'closed';
  const gridId = useId();
  const grid = useRef(null);
  const toggle = useRef(null);
  const hoverTimer = useRef(null);
  const focusAfterToggle = useRef(null);

  function cancelHover() {
    clearTimeout(hoverTimer.current);
  }

  useEffect(() => cancelHover, []);

  useLayoutEffect(() => {
    const target = focusAfterToggle.current;
    focusAfterToggle.current = null;
    if (!target) return;
    const element = target === 'firstNewCard'
      ? grid.current.children[previewCount]?.querySelector('a')
      : toggle.current;
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [expanded]);

  function preview(event) {
    if (event.pointerType !== 'mouse' || expanded) return;
    // A quick click pins the list open. Pausing on the arrow previews it.
    cancelHover();
    hoverTimer.current = setTimeout(() => setMode('preview'), 180);
  }

  function leave() {
    cancelHover();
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
        focusAfterToggle.current = 'button';
        setMode('closed');
      }
    }}>
    <ul className="resource-grid" id={gridId} ref={grid}>
      {expanded ? cards : cards.slice(0, previewCount)}
    </ul>
    {cards.length > previewCount &&
      <button ref={toggle} type="button" className="asset-idle-hint resource-more"
        aria-expanded={expanded} aria-controls={gridId}
        onPointerEnter={preview} onPointerLeave={cancelHover} onPointerDown={cancelHover}
        onClick={event => {
          cancelHover();
          if (expanded) focusAfterToggle.current = 'button';
          else if (event.detail === 0) focusAfterToggle.current = 'firstNewCard';
          setMode(expanded ? 'closed' : 'open');
        }}>
        {expanded ? 'Show fewer ' + label : 'Show all ' + cards.length + ' ' + label}
      </button>}
  </div>;
}

export function ResourceCard({ title, detail, children }) {
  return <li className="nested-subcard resource-card">
    <div><h3>{title}</h3>{detail}</div>
    <div className="resource-actions">{children}</div>
  </li>;
}
