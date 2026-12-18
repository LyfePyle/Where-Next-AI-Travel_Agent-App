'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** A choice that must not sit inside a card. Phones get a sheet from the bottom. */
export default function ChoiceSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const [sheet, setSheet] = useState(true);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)');
    const apply = () => setSheet(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(28, 25, 23, 0.45)',
      }}
    >
      <div
        role="dialog"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        style={
          sheet
            ? {
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                maxHeight: '85vh',
                overflow: 'auto',
                background: '#fff',
                borderRadius: '16px 16px 0 0',
                padding: '16px 16px calc(16px + env(safe-area-inset-bottom))',
                boxSizing: 'border-box',
              }
            : {
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                width: 'min(440px, calc(100% - 32px))',
                maxHeight: '85vh',
                overflow: 'auto',
                background: '#fff',
                borderRadius: 16,
                padding: 16,
                boxSizing: 'border-box',
              }
        }
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
