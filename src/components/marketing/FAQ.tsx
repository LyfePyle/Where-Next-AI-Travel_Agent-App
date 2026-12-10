'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface FAQItem {
  q: string;
  a: string;
}

interface FAQProps {
  items: FAQItem[];
}

export default function FAQ({ items }: FAQProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const toggleItem = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className="space-y-4">
      {items.map((item, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl border border-line bg-white"
        >
          <button
            type="button"
            onClick={() => toggleItem(index)}
            className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-cream"
            aria-expanded={openIndex === index}
            aria-label={`Toggle FAQ: ${item.q}`}
          >
            <h3 className="pr-4 font-serif text-lg font-medium text-ink">
              {item.q}
            </h3>
            {openIndex === index ? (
              <ChevronUp className="h-5 w-5 shrink-0 text-muted" />
            ) : (
              <ChevronDown className="h-5 w-5 shrink-0 text-muted" />
            )}
          </button>

          {openIndex === index && (
            <div className="px-6 pb-4">
              <p className="leading-relaxed text-body">
                {item.a}
              </p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
