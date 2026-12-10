interface HeroProps {
  title: string;
  subtitle?: string;
  cta?: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  eyebrow?: string;
  align?: "left" | "center";
}

export default function Hero({
  title,
  subtitle,
  cta,
  secondaryCta,
  eyebrow,
  align = "center"
}: HeroProps) {
  return (
    <section className={`py-12 md:py-20 lg:py-24 ${align === "center" ? "text-center" : "text-left"}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {eyebrow && (
          <p className="mb-4 font-mono text-[11px] font-semibold uppercase tracking-wide text-muted">
            {eyebrow}
          </p>
        )}
        <h1 className="mb-6 font-serif text-3xl font-medium leading-tight tracking-tight text-ink md:text-5xl lg:text-6xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mb-8 max-w-3xl text-lg text-body md:text-xl mx-auto">
            {subtitle}
          </p>
        )}
        {(cta || secondaryCta) && (
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            {cta && (
              <a href={cta.href} className="wn-btn min-h-[44px] w-full sm:w-auto">
                {cta.label}
              </a>
            )}
            {secondaryCta && (
              <a href={secondaryCta.href} className="wn-btn-outline min-h-[44px] w-full sm:w-auto">
                {secondaryCta.label}
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
