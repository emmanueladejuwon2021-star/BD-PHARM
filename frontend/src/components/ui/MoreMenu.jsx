import React, { useState, useRef, useEffect } from 'react';
import { MoreHorizontal } from 'lucide-react';

/**
 * Compact 3-dot popover menu for secondary card/row actions.
 * Keeps cards calm and scannable while keeping every action one tap away.
 */
export default function MoreMenu({ label = 'More actions', items = [], align = 'right', testId }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const visibleItems = items.filter(Boolean);
  if (visibleItems.length === 0) return null;

  return (
    <div className="more-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="more-menu-trigger"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId}
        title={label}
      >
        <MoreHorizontal size={15} />
      </button>

      {open && (
        <div
          className={`more-menu-popover ${align === 'left' ? 'left' : ''}`}
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          {visibleItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key || item.label || idx}
                type="button"
                role="menuitem"
                className={`more-menu-item${item.danger ? ' danger' : ''}${item.active ? ' active' : ''}`}
                disabled={item.disabled}
                data-testid={item.testId}
                onClick={() => {
                  setOpen(false);
                  if (item.onClick) item.onClick();
                }}
              >
                {Icon && <Icon size={13} />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
