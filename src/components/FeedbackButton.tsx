'use client';

import { useEffect, useId, useRef, useState } from 'react';

export const OPEN_FEEDBACK_EVENT = 'wherenext:feedback';

export function openFeedback() {
  window.dispatchEvent(new Event(OPEN_FEEDBACK_EVENT));
}

export default function FeedbackButton() {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [showFloating, setShowFloating] = useState(false);
  const [message, setMessage] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const apply = () => setShowFloating(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    function onOpen() {
      setSent(false);
      setError('');
      setOpen(true);
    }
    window.addEventListener(OPEN_FEEDBACK_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_FEEDBACK_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    noteRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function close() {
    setOpen(false);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSending(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          rating,
          pageUrl: window.location.href,
          screenWidth: window.innerWidth,
          screenHeight: window.innerHeight,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.pendingSql) {
        setError('Feedback is not ready yet. The feedback table still needs to be created.');
        return;
      }
      if (!res.ok || !json.saved) {
        setError(typeof json.error === 'string' ? json.error : 'Could not send that. Try again.');
        return;
      }
      setSent(true);
      setMessage('');
      setRating(null);
    } catch {
      setError('Could not send that. Try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSent(false);
          setError('');
          setOpen(true);
        }}
        className={`${showFloating ? 'inline-flex' : 'hidden'} fixed left-4 bottom-4 z-30 items-center rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-md hover:bg-slate-50`}
      >
        Feedback
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Close feedback"
            onClick={close}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id={titleId} className="text-lg font-semibold text-slate-900">
                Feedback
              </h2>
              <button
                type="button"
                onClick={close}
                className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>

            {sent ? (
              <p className="mt-4 text-sm text-slate-700">Thanks. That note was saved.</p>
            ) : (
              <form onSubmit={submit} className="mt-4 space-y-4">
                <label className="block">
                  <span className="text-sm font-medium text-slate-800">What happened?</span>
                  <textarea
                    ref={noteRef}
                    required
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    rows={4}
                    maxLength={4000}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
                  />
                </label>

                <fieldset>
                  <legend className="text-sm font-medium text-slate-800">
                    How would you rate it? <span className="font-normal text-slate-500">optional</span>
                  </legend>
                  <div className="mt-2 flex gap-2">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={rating === value}
                        onClick={() => setRating((current) => (current === value ? null : value))}
                        className={`h-10 w-10 rounded-full border text-sm font-semibold ${
                          rating === value
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {error && <p className="text-sm text-rose-600">{error}</p>}

                <button
                  type="submit"
                  disabled={sending}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
                >
                  {sending ? 'Sending...' : 'Send feedback'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
