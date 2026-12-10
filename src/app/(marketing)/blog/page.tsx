'use client';

import Hero from '@/components/marketing/Hero';
import Section from '@/components/marketing/Section';
import blogData from '@/data/marketing/blog.sample.json';
import { 
  Calendar, 
  User, 
  Tag,
  ArrowRight,
  Mail,
  Search
} from 'lucide-react';

// Get featured post (first one)
const featuredPost = blogData[0];
const otherPosts = blogData.slice(1);

// Group posts by tag for categories
const categories = [...new Set(blogData.map(post => post.tag))];

export default function BlogPage() {
  return (
    <>
      <Hero
        title="Travel, tools, and the road ahead."
        subtitle="Stories and updates from the team and community."
        cta={{ label: "Subscribe to Updates", href: "#newsletter" }}
        secondaryCta={{ label: "Browse Categories", href: "#categories" }}
      />

      {/* Search Bar */}
      <Section>
        <div className="max-w-2xl mx-auto">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              type="text"
              placeholder="Search articles..."
              className="wn-input text-lg"
              style={{ paddingLeft: '3rem' }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  console.log('Search query:', e.currentTarget.value);
                  // TODO: Implement search functionality
                }
              }}
            />
          </div>
        </div>
      </Section>

      {/* Featured Post */}
      <Section title="Featured Article">
        <div className="bg-cream rounded-3xl p-8 md:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            <div>
              <span className="inline-block bg-cream text-ink text-sm font-semibold px-3 py-1 rounded-full mb-4">
                {featuredPost.tag}
              </span>
              <h2 className="font-serif font-medium text-2xl md:text-3xl text-ink mb-4">
                {featuredPost.title}
              </h2>
              <p className="text-lg text-body mb-6 leading-relaxed">
                {featuredPost.excerpt}
              </p>
              <div className="flex items-center text-sm text-muted mb-6">
                <User className="w-4 h-4 mr-2" />
                <span className="mr-4">{featuredPost.author}</span>
                <Calendar className="w-4 h-4 mr-2" />
                <span>{new Date(featuredPost.date).toLocaleDateString('en-US', { 
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric' 
                })}</span>
              </div>
              <a
                href={`/blog/${featuredPost.slug}`}
                className="wn-btn min-h-[44px] tap-lg inline-flex items-center px-6 py-3"
              >
                Read Full Article
                <ArrowRight className="w-4 h-4 ml-2" />
              </a>
            </div>
            <div className="bg-gradient-to-r from-cream to-ink rounded-2xl h-64 flex items-center justify-center">
              <span className="text-white text-lg font-bold">Featured Article Image</span>
            </div>
          </div>
        </div>
      </Section>

      {/* Categories */}
      <Section id="categories" title="Browse by Category">
        <div className="flex flex-wrap gap-3 justify-center mb-8">
          {categories.map((category) => (
            <button
              key={category}
              className="px-4 py-2 bg-white border border-line rounded-full hover:bg-cream hover:border-line transition-colors text-sm font-medium"
              onClick={() => {
                console.log('Filter by category:', category);
                // TODO: Implement category filtering
              }}
            >
              <Tag className="w-4 h-4 inline mr-2" />
              {category}
            </button>
          ))}
        </div>
      </Section>

      {/* Recent Posts Grid */}
      <Section title="Recent Articles">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {otherPosts.map((post) => (
            <article
              key={post.slug}
              className="bg-white card-spacing rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 group"
            >
              <div className="mb-4 flex h-48 items-center justify-center rounded-xl bg-cream">
                <span className="text-body font-medium">Article Image</span>
              </div>
              
              <span className="inline-block bg-cream text-ink text-xs font-semibold px-2 py-1 rounded-full mb-3">
                {post.tag}
              </span>
              
              <h3 className="font-serif font-medium text-xl text-ink mb-3 group-hover:text-ink transition-colors">
                {post.title}
              </h3>
              
              <p className="text-body leading-relaxed mb-4 text-sm">
                {post.excerpt}
              </p>
              
              <div className="flex items-center justify-between text-xs text-muted mb-4">
                <div className="flex items-center">
                  <User className="w-3 h-3 mr-1" />
                  <span>{post.author}</span>
                </div>
                <div className="flex items-center">
                  <Calendar className="w-3 h-3 mr-1" />
                  <span>{new Date(post.date).toLocaleDateString('en-US', { 
                    month: 'short', 
                    day: 'numeric' 
                  })}</span>
                </div>
              </div>
              
              <a
                href={`/blog/${post.slug}`}
                className="inline-flex items-center text-ink font-semibold hover:text-ink transition-colors text-sm"
              >
                Read More
                <ArrowRight className="w-4 h-4 ml-1" />
              </a>
            </article>
          ))}
        </div>
      </Section>

      {/* Newsletter Signup */}
      <Section id="newsletter">
        <div className="bg-white border border-line rounded-3xl p-8 md:p-12 text-center text-white">
          <h2 className="font-serif font-medium text-2xl md:text-3xl mb-4">
            Stay Updated
          </h2>
          <p className="text-lg text-ink mb-8 max-w-2xl mx-auto">
            Get the latest travel tips, product updates, and destination guides delivered to your inbox weekly.
          </p>
          <form 
            className="max-w-md mx-auto flex flex-col sm:flex-row gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const email = formData.get('email');
              console.log('Newsletter signup:', email);
              // TODO: Implement newsletter signup
              alert('Thanks for subscribing! (Demo mode)');
            }}
          >
            <input
              type="email"
              name="email"
              placeholder="Enter your email"
              required
              className="wn-input flex-1 px-4 py-3 rounded-xl text-ink focus:ring-2 focus:ring-white focus:outline-none"
            />
            <button
              type="submit"
              className="wn-btn min-h-[44px] tap-lg px-6 py-3 bg-white"
            >
              <Mail className="w-5 h-5 inline mr-2" />
              Subscribe
            </button>
          </form>
          <p className="text-sm text-ink mt-4">
            No spam, unsubscribe anytime. Read our privacy policy.
          </p>
        </div>
      </Section>
    </>
  );
}
