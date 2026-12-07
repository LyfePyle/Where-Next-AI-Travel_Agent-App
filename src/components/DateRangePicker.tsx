'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { DateRange } from 'react-day-picker';
import { Calendar } from '@/components/ui/calendar';
import { useIsMobile } from '@/components/ui/use-mobile';
import {
  dateFieldLabel,
  flexibleSummary,
  initialCalendarMonth,
  nightsForLength,
  parseIsoDate,
  startOfLocalDay,
  toIsoDate,
  upcomingMonths,
  type AppliedDates,
  type FlexibleLength,
} from '@/lib/date-range';
import { nightsBetween } from '@/lib/trip-stops';

type Tab = 'dates' | 'flexible';

type Props = {
  startDate: string;
  endDate: string;
  flexibleMonths: string[];
  flexibleLength: FlexibleLength | null;
  nights: number | null;
  onApply: (next: AppliedDates) => void;
  tone?: 'light' | 'dark';
};

const LENGTHS: { id: Exclude<FlexibleLength, 'custom'>; label: string }[] = [
  { id: 'weekend', label: 'Weekend' },
  { id: 'week', label: '1 week' },
  { id: 'two-weeks', label: '2 weeks' },
];

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export default function DateRangePicker({
  startDate,
  endDate,
  flexibleMonths,
  flexibleLength,
  nights,
  onApply,
  tone = 'light',
}: Props) {
  const mobile = useIsMobile();
  const labelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('dates');
  const [draft, setDraft] = useState<DateRange | undefined>();
  const [viewMonth, setViewMonth] = useState(() => initialCalendarMonth(startDate, flexibleMonths));
  const [calendarKey, setCalendarKey] = useState(0);
  const [hover, setHover] = useState<Date | undefined>();
  const [months, setMonths] = useState<string[]>([]);
  const [length, setLength] = useState<FlexibleLength>('week');
  const [customNights, setCustomNights] = useState(7);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 680, maxHeight: 560 });
  const [mounted, setMounted] = useState(false);

  const label =
    dateFieldLabel({
      startDate,
      endDate,
      flexibleMonths,
      flexibleLength,
      nights,
    }) || 'Add dates';
  const empty = label === 'Add dates';

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open || !mobile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, mobile]);

  useEffect(() => {
    if (!open || mobile) return;
    function place() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(680, window.innerWidth - 24);
      let left = rect.left;
      if (left + width > window.innerWidth - 12) left = Math.max(12, window.innerWidth - width - 12);
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openBelow = spaceBelow >= 420 || spaceBelow >= spaceAbove;
      const maxHeight = Math.min(640, Math.max(320, openBelow ? spaceBelow : spaceAbove));
      const top = openBelow ? rect.bottom + 8 : Math.max(8, rect.top - maxHeight - 8);
      setPos({ top, left, width, maxHeight });
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, mobile]);

  const today = startOfLocalDay(new Date());
  const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const listStart = viewMonth.getTime() < currentMonth.getTime() ? viewMonth : currentMonth;
  const monthOffset =
    (viewMonth.getFullYear() - listStart.getFullYear()) * 12 + (viewMonth.getMonth() - listStart.getMonth());
  const shownMonths = mobile ? Math.max(12, monthOffset + 1) : 2;
  const calendarMonth = mobile ? listStart : viewMonth;
  const horizon = new Date(today.getFullYear() + 2, today.getMonth(), 1);
  const lastShown = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + shownMonths - 1, 1);
  const toMonth = lastShown.getTime() > horizon.getTime() ? lastShown : horizon;

  useEffect(() => {
    if (!open || !mobile || tab !== 'dates') return;
    const root = scrollRef.current;
    if (!root) return;
    const label = viewMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const frame = requestAnimationFrame(() => {
      const caption = Array.from(root.querySelectorAll('div')).find(
        (el) => el.textContent === label && el.classList.contains('font-medium')
      );
      if (!caption) return;
      const rootTop = root.getBoundingClientRect().top;
      const captionTop = caption.getBoundingClientRect().top;
      root.scrollTop += captionTop - rootTop;
    });
    return () => cancelAnimationFrame(frame);
  }, [open, mobile, tab, calendarKey, viewMonth]);

  function openPicker() {
    const hasFlexible = flexibleMonths.length > 0 && !startDate;
    setTab(hasFlexible ? 'flexible' : 'dates');
    setViewMonth(initialCalendarMonth(startDate, flexibleMonths));
    setCalendarKey((key) => key + 1);
    setDraft({
      from: parseIsoDate(startDate),
      to: parseIsoDate(endDate),
    });
    setHover(undefined);
    setMonths(flexibleMonths);
    setLength(flexibleLength ?? 'week');
    setCustomNights(nights && nights > 0 ? nights : 7);
    setOpen(true);
  }

  function toggleMonth(value: string) {
    setMonths((prev) => (prev.includes(value) ? prev.filter((m) => m !== value) : [...prev, value]));
  }

  function clearDraft() {
    setDraft(undefined);
    setHover(undefined);
    setMonths([]);
    setLength('week');
    setCustomNights(7);
    onApply({
      startDate: '',
      endDate: '',
      flexibleMonths: [],
      flexibleLength: null,
      nights: null,
    });
    setOpen(false);
  }

  const flexibleNights = nightsForLength(length, customNights);
  const exactNights =
    draft?.from && draft.to ? nightsBetween(toIsoDate(draft.from), toIsoDate(draft.to)) : 0;
  const canApply =
    tab === 'flexible' ? months.length > 0 && flexibleNights >= 1 : !!(draft?.from && draft.to);

  function apply() {
    if (!canApply) return;
    if (tab === 'flexible') {
      onApply({
        startDate: '',
        endDate: '',
        flexibleMonths: [...months].sort(),
        flexibleLength: length,
        nights: flexibleNights,
      });
    } else if (draft?.from && draft.to) {
      const start = toIsoDate(draft.from);
      const end = toIsoDate(draft.to);
      onApply({
        startDate: start,
        endDate: end,
        flexibleMonths: [],
        flexibleLength: null,
        nights: nightsBetween(start, end),
      });
    } else {
      return;
    }
    setOpen(false);
  }

  const preview =
    !mobile && tab === 'dates' && draft?.from && !draft.to && hover && !sameDay(draft.from, hover)
      ? hover
      : undefined;

  const footer =
    tab === 'flexible'
      ? months.length
        ? flexibleSummary(months, flexibleNights, length)
        : 'Pick a month'
      : draft?.from && draft.to
        ? `${exactNights} night${exactNights === 1 ? '' : 's'}`
        : draft?.from
          ? 'Select an end date'
          : 'Add dates';

  const panel = open ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelId}
      style={
        mobile
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 80,
              background: '#F8F7F4',
              display: 'flex',
              flexDirection: 'column',
            }
          : {
              position: 'fixed',
              zIndex: 80,
              top: pos.top,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
              background: '#fff',
              border: '1px solid #EAE3D5',
              borderRadius: 16,
              boxShadow: '0 18px 50px rgba(28, 25, 23, 0.16)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }
      }
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: mobile ? '16px 16px 8px' : '14px 16px 0',
        }}
      >
        <div id={labelId} style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: mobile ? 26 : 18, color: '#1C1917' }}>
          When
        </div>
        {mobile && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            style={{
              border: 'none',
              background: 'transparent',
              fontSize: 28,
              lineHeight: 1,
              cursor: 'pointer',
              color: '#1C1917',
            }}
          >
            ×
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, padding: '10px 16px 0' }} role="tablist">
        {(['dates', 'flexible'] as const).map((id) => {
          const selected = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(id)}
              style={{
                borderRadius: 999,
                border: selected ? '1px solid #1C1917' : '1px solid #EAE3D5',
                background: selected ? '#1C1917' : '#fff',
                color: selected ? '#F5F0E8' : '#1C1917',
                padding: '6px 14px',
                fontSize: 13,
                cursor: 'pointer',
                fontFamily: "Georgia, 'Times New Roman', serif",
              }}
            >
              {id === 'dates' ? 'Dates' : 'Flexible'}
            </button>
          );
        })}
      </div>

      <div ref={scrollRef} style={{ overflow: 'auto', flex: 1, padding: mobile ? '8px 8px 0' : '4px 8px 0' }}>
        {tab === 'dates' ? (
          <Calendar
            key={calendarKey}
            mode="range"
            showOutsideDays={false}
            selected={draft}
            onSelect={(range) => {
              setDraft(range);
              setHover(undefined);
            }}
            onDayMouseEnter={(day) => {
              if (!mobile && draft?.from && !draft.to) setHover(day);
            }}
            onDayMouseLeave={() => setHover(undefined)}
            month={calendarMonth}
            onMonthChange={(next) => {
              if (mobile) return;
              setViewMonth(new Date(next.getFullYear(), next.getMonth(), 1));
            }}
            numberOfMonths={shownMonths}
            disableNavigation={mobile}
            disabled={{ before: today }}
            fromMonth={listStart.getTime() < currentMonth.getTime() ? listStart : currentMonth}
            toMonth={toMonth}
            modifiers={{
              preview: (day) => {
                if (!preview || !draft?.from) return false;
                const t = startOfLocalDay(day).getTime();
                const a = startOfLocalDay(draft.from).getTime();
                const b = startOfLocalDay(preview).getTime();
                const lo = Math.min(a, b);
                const hi = Math.max(a, b);
                return t > lo && t < hi;
              },
            }}
            modifiersClassNames={{ preview: 'wn-preview' }}
            classNames={mobile ? mobileCalendarClassNames : desktopCalendarClassNames}
          />
        ) : (
          <div style={{ padding: '8px 8px 16px' }}>
            <div style={{ fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#78716C', marginBottom: 8 }}>
              How long
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {LENGTHS.map((item) => (
                <Chip key={item.id} selected={length === item.id} onClick={() => setLength(item.id)}>
                  {item.label}
                </Chip>
              ))}
              <Chip selected={length === 'custom'} onClick={() => setLength('custom')}>
                Custom
              </Chip>
            </div>
            {length === 'custom' && (
              <label style={{ display: 'block', marginTop: 12, fontSize: 13, color: '#1C1917' }}>
                Nights
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={customNights}
                  aria-label="Custom nights"
                  onChange={(e) => setCustomNights(Number(e.target.value))}
                  style={{
                    display: 'block',
                    marginTop: 6,
                    width: 96,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid #EAE3D5',
                    fontSize: 14,
                  }}
                />
              </label>
            )}
            <div style={{ fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#78716C', margin: '18px 0 8px' }}>
              Which month
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              {upcomingMonths().map((month) => (
                <button
                  key={month.value}
                  type="button"
                  aria-pressed={months.includes(month.value)}
                  onClick={() => toggleMonth(month.value)}
                  style={{
                    borderRadius: 12,
                    border: months.includes(month.value) ? '1px solid #1C1917' : '1px solid #EAE3D5',
                    background: months.includes(month.value) ? '#1C1917' : '#fff',
                    color: months.includes(month.value) ? '#F5F0E8' : '#1C1917',
                    padding: '10px 8px',
                    cursor: 'pointer',
                    fontFamily: "Georgia, 'Times New Roman', serif",
                  }}
                >
                  <div style={{ fontSize: 15 }}>{month.label}</div>
                  <div style={{ fontSize: 11, opacity: 0.7 }}>{month.year}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 16px',
          borderTop: '1px solid #EAE3D5',
          background: '#fff',
        }}
      >
        <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 14, color: '#1C1917' }}>{footer}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={clearDraft} style={ghostBtn}>
            Clear
          </button>
          <button type="button" onClick={apply} disabled={!canApply} style={{ ...solidBtn, opacity: canApply ? 1 : 0.4 }}>
            Apply
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const dark = tone === 'dark';

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Travel dates"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPicker())}
        style={{
          width: '100%',
          minWidth: dark ? 220 : 0,
          textAlign: 'left',
          padding: dark ? '6px 8px' : '12px 14px',
          borderRadius: dark ? 8 : 10,
          border: dark ? '1px solid rgba(255,255,255,0.2)' : '1.5px solid #E2DDD6',
          background: dark ? 'rgba(255,255,255,0.08)' : '#fff',
          color: empty ? (dark ? 'rgba(255,255,255,0.45)' : '#9CA3AF') : dark ? '#fff' : '#1C1917',
          fontFamily: "Georgia, 'Times New Roman', serif",
          fontSize: dark ? 14 : 15,
          cursor: 'pointer',
        }}
      >
        {label}
      </button>
      {mounted && open && panel
        ? createPortal(
            <>
              {!mobile && (
                <div
                  onClick={() => setOpen(false)}
                  style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'transparent' }}
                />
              )}
              {panel}
            </>,
            document.body
          )
        : null}
      <style>{`.wn-preview { background: #F5F0E8; border-radius: 0; }`}</style>
    </div>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      style={{
        borderRadius: 999,
        border: selected ? '1px solid #1C1917' : '1px solid #EAE3D5',
        background: selected ? '#1C1917' : '#fff',
        color: selected ? '#F5F0E8' : '#1C1917',
        padding: '8px 14px',
        cursor: 'pointer',
        fontSize: 13,
        fontFamily: "Georgia, 'Times New Roman', serif",
      }}
    >
      {children}
    </button>
  );
}

const ghostBtn: React.CSSProperties = {
  border: '1px solid #EAE3D5',
  background: '#fff',
  color: '#1C1917',
  borderRadius: 999,
  padding: '8px 14px',
  cursor: 'pointer',
  fontSize: 13,
};

const solidBtn: React.CSSProperties = {
  border: '1px solid #1C1917',
  background: '#1C1917',
  color: '#F5F0E8',
  borderRadius: 999,
  padding: '8px 16px',
  cursor: 'pointer',
  fontSize: 13,
};

const dayClassNames = {
  caption: 'flex justify-center pt-1 relative items-center w-full',
  caption_label: "text-base font-medium text-[#1C1917] font-['Georgia',serif]",
  nav: 'flex items-center gap-1',
  nav_button:
    'inline-flex size-8 items-center justify-center rounded-full border border-[#EAE3D5] bg-white text-[#1C1917] hover:bg-[#F5F0E8]',
  nav_button_previous: 'absolute left-1',
  nav_button_next: 'absolute right-1',
  head_cell: 'text-[#78716C] rounded-md w-10 shrink-0 font-normal text-[11px]',
  row: 'flex w-full mt-1 flex-nowrap',
  cell: 'relative w-10 shrink-0 p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([aria-selected])]:bg-[#F5F0E8] [&:has(>.day-range-start)]:rounded-l-full [&:has(>.day-range-end)]:rounded-r-full',
  day: 'inline-flex size-10 items-center justify-center rounded-full p-0 text-sm font-normal text-[#1C1917] hover:bg-[#F5F0E8] aria-selected:opacity-100',
  day_range_start: 'day-range-start !bg-[#1C1917] !text-[#F5F0E8] hover:!bg-[#1C1917]',
  day_range_end: 'day-range-end !bg-[#1C1917] !text-[#F5F0E8] hover:!bg-[#1C1917]',
  day_selected: '!bg-[#1C1917] !text-[#F5F0E8] hover:!bg-[#1C1917] hover:!text-[#F5F0E8]',
  day_today: 'ring-1 ring-[#1C1917]',
  day_outside: 'text-[#C4BDB2] aria-selected:text-[#F5F0E8]',
  day_disabled: '!text-[#C4BDB2] opacity-100 hover:bg-transparent',
  day_range_middle: '!bg-transparent !text-[#1C1917] rounded-none',
};

const desktopCalendarClassNames = {
  ...dayClassNames,
  months: 'flex flex-row flex-nowrap gap-6',
  month: 'flex flex-col gap-3 w-[280px] shrink-0',
};

const mobileCalendarClassNames = {
  ...dayClassNames,
  months: 'flex flex-col gap-8 items-center',
  month: 'flex flex-col gap-3 items-center w-full',
};
