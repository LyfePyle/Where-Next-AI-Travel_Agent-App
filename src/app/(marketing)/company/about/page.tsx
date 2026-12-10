import { Metadata } from 'next';
import Hero from '@/components/marketing/Hero';
import Section from '@/components/marketing/Section';
import CardGrid from '@/components/marketing/CardGrid';
import { 
  Heart, 
  Shield, 
  Users, 
  Leaf,
  MapPin,
  Lightbulb,
  Globe,
  Award
} from 'lucide-react';

export const metadata: Metadata = {
  title: "About | Where Next",
  description: "We're travelers and builders making planning effortless.",
};

const values = [
  {
    title: "Clarity",
    body: "No hidden fees, no confusing interfaces, no fine print tricks. What you see is what you get, always.",
    icon: <Lightbulb className="w-6 h-6 text-ink" />
  },
  {
    title: "Privacy", 
    body: "Your travel data belongs to you. We protect it with row-level security and never sell it to third parties.",
    icon: <Shield className="w-6 h-6 text-ink" />
  },
  {
    title: "Accessibility",
    body: "Travel planning should be easy for everyone, regardless of technical skill, budget, or physical ability.",
    icon: <Users className="w-6 h-6 text-ink" />
  },
  {
    title: "Sustainability",
    body: "We highlight eco-friendly options and help you make informed choices about your environmental impact.",
    icon: <Leaf className="w-6 h-6 text-ink" />
  }
];

const team = [
  {
    title: "Sarah Chen",
    body: "Co-Founder & CEO. Former product lead at Airbnb. Passionate about making travel accessible to everyone.",
    href: "https://linkedin.com/in/sarahchen",
    badge: "CEO"
  },
  {
    title: "Marcus Rodriguez",
    body: "Co-Founder & CTO. Ex-Google engineer specializing in AI and travel APIs. Digital nomad for 5+ years.",
    href: "https://linkedin.com/in/marcusrodriguez",
    badge: "CTO"
  },
  {
    title: "Emma Thompson",
    body: "Head of Product. Former UX lead at Booking.com. Expert in travel user experience and mobile design.",
    href: "https://linkedin.com/in/emmathompson",
    badge: "Product"
  },
  {
    title: "Alex Park",
    body: "Lead Engineer. Full-stack developer with expertise in Next.js, React, and travel industry integrations.",
    href: "https://linkedin.com/in/alexpark",
    badge: "Engineering"
  },
  {
    title: "Jordan Kim",
    body: "Head of Partnerships. 10+ years in travel industry building relationships with airlines and hotels.",
    href: "https://linkedin.com/in/jordankim",
    badge: "Partnerships"
  },
  {
    title: "Maya Patel",
    body: "Customer Success Lead. Former travel blogger and customer support expert. Speaks 6 languages.",
    href: "https://linkedin.com/in/mayapatel",
    badge: "Customer Success"
  }
];

export default function AboutPage() {
  return (
    <>
      <Hero
        title="We believe planning should feel like possibility—not paperwork."
        subtitle="Where Next started with a simple idea: travel tools should help you travel, not slow you down."
        cta={{ label: "Start Planning", href: "/plan-trip" }}
      />

      {/* Our Story */}
      <Section title="Our Story" subtitle="From frustration to solution">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <h3 className="font-serif font-medium text-2xl md:text-3xl text-ink mb-6">
              The Problem We Solved
            </h3>
            <div className="space-y-4 text-body">
              <p>
                We were tired of juggling 15 browser tabs just to plan a simple weekend trip. Flight comparison sites that didn't show baggage fees. Budget trackers that couldn't handle multiple currencies. AI assistants that gave generic recommendations.
              </p>
              <p>
                The tools existed, but they didn't talk to each other. Planning felt like work, not excitement.
              </p>
              <p>
                So we built the travel platform we wished existed: AI-powered, honest about pricing, privacy-focused, and designed for real travelers.
              </p>
            </div>
          </div>
          <div className="bg-cream rounded-3xl p-8">
            <div className="grid grid-cols-2 gap-6 text-center">
              <div>
                <div className="text-3xl font-black text-ink">50K+</div>
                <div className="text-sm text-body">Trips Planned</div>
              </div>
              <div>
                <div className="text-3xl font-black text-green-600">$2M+</div>
                <div className="text-sm text-body">Saved by Users</div>
              </div>
              <div>
                <div className="text-3xl font-black text-ink">150+</div>
                <div className="text-sm text-body">Countries</div>
              </div>
              <div>
                <div className="text-3xl font-black text-orange-600">4.9★</div>
                <div className="text-sm text-body">User Rating</div>
              </div>
            </div>
          </div>
        </div>
      </Section>

      {/* Values */}
      <Section title="Our Values" subtitle="What guides everything we build">
        <CardGrid items={values} cols={{ base: 1, md: 2, lg: 4 }} />
      </Section>

      {/* Team */}
      <Section title="Meet the Team" subtitle="Travelers and builders from around the world">
        <CardGrid items={team} cols={{ base: 1, md: 2, lg: 3 }} />
      </Section>

      {/* Partners */}
      <Section title="Trusted Partners">
        <div className="bg-white rounded-3xl shadow-xl p-8 md:p-12">
          <div className="text-center mb-8">
            <h3 className="font-serif font-medium text-2xl text-ink mb-4">
              Powered by Industry Leaders
            </h3>
            <p className="text-body max-w-2xl mx-auto">
              We partner with the best in travel technology to bring you reliable data, secure payments, and cutting-edge AI.
            </p>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 items-center">
            <div className="text-center">
              <div className="w-16 h-16 bg-cream rounded-xl flex items-center justify-center mx-auto mb-3">
                <span className="text-xl font-bold text-ink">S</span>
              </div>
              <div className="font-semibold text-ink">Stripe</div>
              <div className="text-sm text-body">Payments</div>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-cream rounded-xl flex items-center justify-center mx-auto mb-3">
                <span className="text-xl font-bold text-ink">A</span>
              </div>
              <div className="font-semibold text-ink">Amadeus</div>
              <div className="text-sm text-body">Travel Data</div>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-xl flex items-center justify-center mx-auto mb-3">
                <span className="text-xl font-bold text-green-600">⚡</span>
              </div>
              <div className="font-semibold text-ink">OpenAI</div>
              <div className="text-sm text-body">AI Engine</div>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-orange-100 rounded-xl flex items-center justify-center mx-auto mb-3">
                <span className="text-xl font-bold text-orange-600">V</span>
              </div>
              <div className="font-semibold text-ink">Vercel</div>
              <div className="text-sm text-body">Platform</div>
            </div>
          </div>
        </div>
      </Section>

      {/* Mission Statement */}
      <Section>
        <div className="rounded-3xl border border-line bg-white p-8 text-center text-ink md:p-12">
          <div className="max-w-3xl mx-auto">
            <h2 className="font-serif font-medium text-2xl md:text-3xl mb-6">
              Our Mission
            </h2>
            <p className="text-lg md:text-xl text-ink mb-8 leading-relaxed">
              To make travel planning as exciting as the trip itself. We believe everyone deserves access to smart, honest, and beautifully designed travel tools that respect their time, money, and privacy.
            </p>
            <a
              href="/plan-trip"
              className="wn-btn min-h-[44px] tap-lg inline-flex items-center px-8 py-4 bg-white"
            >
              Start Planning
            </a>
          </div>
        </div>
      </Section>
    </>
  );
}
