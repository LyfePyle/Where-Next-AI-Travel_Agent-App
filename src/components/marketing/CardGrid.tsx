interface CardGridItem {
  title: string;
  body?: string;
  href?: string;
  icon?: React.ReactNode;
  badge?: string;
}

interface CardGridProps {
  items: CardGridItem[];
  cols?: { base?: number; md?: number; lg?: number };
}

export default function CardGrid({
  items,
  cols = { base: 1, md: 2, lg: 3 }
}: CardGridProps) {
  const getGridCols = () => {
    const baseCol = cols.base === 1 ? "grid-cols-1" : `grid-cols-${cols.base}`;
    const mdCol = cols.md ? `md:grid-cols-${cols.md}` : "";
    const lgCol = cols.lg ? `lg:grid-cols-${cols.lg}` : "";
    return `grid ${baseCol} ${mdCol} ${lgCol} gap-6`;
  };

  return (
    <div className={getGridCols()}>
      {items.map((item, index) => (
        <div
          key={index}
          className="rounded-2xl border border-line bg-white p-6"
        >
          {item.badge && (
            <span className="mb-3 inline-block rounded-full border border-line bg-cream px-2 py-1 text-xs font-semibold text-ink">
              {item.badge}
            </span>
          )}

          {item.icon && (
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-cream text-ink">
              {item.icon}
            </div>
          )}

          <h3 className="mb-3 font-serif text-lg font-medium text-ink md:text-xl">
            {item.title}
          </h3>

          {item.body && (
            <p className="leading-relaxed text-body">
              {item.body}
            </p>
          )}

          {item.href && (
            <a
              href={item.href}
              className="mt-4 inline-flex items-center font-medium text-ink underline underline-offset-2"
            >
              Learn more →
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
