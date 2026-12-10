'use client';

import Hero from '@/components/marketing/Hero';
import Section from '@/components/marketing/Section';
import helpData from '@/data/marketing/help.sample.json';
import { CONTACT_EMAIL } from '@/lib/contact';
import { 
  Search, 
  BookOpen, 
  MessageCircle, 
  Phone,
  ArrowRight,
  Star,
  Clock
} from 'lucide-react';

// Get popular articles
const popularArticles = helpData.filter(article => article.popular);
const categories = [...new Set(helpData.map(article => article.category))];

export default function SupportPage() {
  return (
    <>
      <Hero
        title="Find answers fast."
        subtitle="Search articles or contact support."
        cta={{ label: "Contact Support", href: "/support/contact" }}
        secondaryCta={{ label: "Browse All Articles", href: "#all-articles" }}
      />

      {/* Search Bar */}
      <Section>
        <div className="max-w-2xl mx-auto">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-6 h-6 text-muted" />
            <input
              type="text"
              placeholder="Search help articles..."
              className="wn-input text-lg"
              style={{ paddingLeft: '3.25rem' }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  console.log('Search query:', e.currentTarget.value);
                  // TODO: Implement search functionality
                }
              }}
            />
          </div>
          <p className="text-center text-body mt-4">
            Try searching for "getting started", "payments", or "booking flights"
          </p>
        </div>
      </Section>

      {/* Popular Articles */}
      <Section title="Popular Articles" subtitle="Most helpful guides">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {popularArticles.map((article) => (
            <div
              key={article.id}
              className="bg-white card-spacing rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 group cursor-pointer"
              onClick={() => {
                console.log('Open article:', article.id);
                // TODO: Navigate to article detail
              }}
            >
              <div className="flex items-start justify-between mb-3">
                <span className="inline-block bg-cream text-ink text-xs font-semibold px-2 py-1 rounded-full">
                  {article.category}
                </span>
                <Star className="w-5 h-5 text-yellow-500" />
              </div>
              
              <h3 className="font-serif font-medium text-lg text-ink mb-3 group-hover:text-ink transition-colors">
                {article.title}
              </h3>
              
              <p className="text-body text-sm leading-relaxed mb-4">
                {article.content}
              </p>
              
              <div className="flex items-center text-ink font-semibold text-sm">
                <span>Read Article</span>
                <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Categories */}
      <Section title="Browse by Category" subtitle="Find articles organized by topic">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {categories.map((category) => {
            const categoryArticles = helpData.filter(article => article.category === category);
            const categoryIcons = {
              'Basics': <BookOpen className="w-8 h-8 text-ink" />,
              'Billing': <Phone className="w-8 h-8 text-green-600" />,
              'Trips': <ArrowRight className="w-8 h-8 text-ink" />,
              'Budget': <Star className="w-8 h-8 text-orange-600" />,
              'AI': <Clock className="w-8 h-8 text-red-600" />,
              'Bookings': <MessageCircle className="w-8 h-8 text-ink" />,
              'Security': <Search className="w-8 h-8 text-pink-600" />,
              'Mobile': <BookOpen className="w-8 h-8 text-teal-600" />,
              'Tools': <Star className="w-8 h-8 text-amber-600" />,
              'Support': <MessageCircle className="w-8 h-8 text-cyan-600" />
            };
            
            return (
              <div
                key={category}
                className="bg-white card-spacing rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 group cursor-pointer"
                onClick={() => {
                  console.log('Browse category:', category);
                  // TODO: Filter articles by category
                }}
              >
                <div className="text-center">
                  <div className="w-16 h-16 bg-cream rounded-full flex items-center justify-center mx-auto mb-4 group-hover:bg-cream transition-colors">
                    {categoryIcons[category as keyof typeof categoryIcons] || <BookOpen className="w-8 h-8 text-body" />}
                  </div>
                  <h3 className="font-serif font-medium text-lg text-ink mb-2 group-hover:text-ink transition-colors">
                    {category}
                  </h3>
                  <p className="text-body text-sm mb-3">
                    {categoryArticles.length} article{categoryArticles.length !== 1 ? 's' : ''}
                  </p>
                  <div className="text-ink font-semibold text-sm">
                    Browse →
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      {/* All Articles */}
      <Section id="all-articles" title="All Help Articles">
        <div className="space-y-4">
          {helpData.map((article) => (
            <div
              key={article.id}
              className="bg-white card-spacing rounded-xl shadow-sm hover:shadow-md transition-all duration-300 border border-line group cursor-pointer"
              onClick={() => {
                console.log('Open article:', article.id);
                // TODO: Navigate to article detail
              }}
            >
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center mb-2">
                    <span className="inline-block bg-cream text-ink text-xs font-semibold px-2 py-1 rounded-full mr-3">
                      {article.category}
                    </span>
                    {article.popular && (
                      <Star className="w-4 h-4 text-yellow-500" />
                    )}
                  </div>
                  <h3 className="font-serif font-medium text-lg font-semibold text-ink group-hover:text-ink transition-colors">
                    {article.title}
                  </h3>
                  <p className="text-body text-sm mt-1">
                    {article.content.substring(0, 120)}...
                  </p>
                </div>
                <ArrowRight className="w-5 h-5 text-muted group-hover:text-ink group-hover:translate-x-1 transition-all flex-shrink-0 ml-4" />
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Contact Support */}
      <Section>
        <div className="bg-white border border-line rounded-3xl p-8 md:p-12 text-center text-white">
          <h2 className="font-serif font-medium text-2xl md:text-3xl mb-4">
            Still Need Help?
          </h2>
          <p className="text-lg text-ink mb-8 max-w-2xl mx-auto">
            Can't find what you're looking for? Our support team is here to help you get the most out of Where Next.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="/support/contact"
              className="wn-btn min-h-[44px] tap-lg inline-flex items-center px-8 py-4 bg-white"
            >
              <MessageCircle className="w-5 h-5 mr-2" />
              Contact Support
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="wn-btn min-h-[44px] tap-lg inline-flex items-center px-8 py-4"
            >
              <Phone className="w-5 h-5 mr-2" />
              {CONTACT_EMAIL}
            </a>
          </div>
          <p className="text-sm text-ink mt-6">
            We usually reply within a couple of days.
          </p>
        </div>
      </Section>
    </>
  );
}
