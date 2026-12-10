interface SectionProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  id?: string;
}

export default function Section({ title, subtitle, children, id }: SectionProps) {
  return (
    <section id={id} className="py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {(title || subtitle) && (
          <div className="mb-12 text-center">
            {title && (
              <h2 className="mb-4 font-serif text-2xl font-medium tracking-tight text-ink md:text-4xl">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mx-auto max-w-3xl text-lg text-body md:text-xl">
                {subtitle}
              </p>
            )}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}
