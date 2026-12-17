import type { Metadata } from 'next';
import {
  ContactEmail,
  EFFECTIVE_DATE,
  LegalCrossLink,
  LegalList,
  LegalPage,
  LegalSection,
  OPERATOR_NAME,
} from '@/components/legal/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'How Where Next collects, uses, and shares personal information.',
  alternates: { canonical: '/privacy' },
};

const PROVIDERS: Array<[string, string, string]> = [
  ['Supabase', 'Database and sign-in', 'Account details and trip content'],
  ['Vercel', 'Hosting and analytics', 'Usage and technical data'],
  ['OpenAI', 'AI trip suggestions and chat', 'Trip details and chat messages'],
  ['Mapbox', 'Walking-tour maps', 'Map locations'],
  ['OpenStreetMap (Nominatim)', 'Finding places on the map', 'Destination names'],
  ['OpenWeather', 'Weather for your stops', 'Destination names'],
  ['Unsplash', 'Place photos', 'Place names, and the image request when a photo loads in your browser'],
  ['Wikipedia', 'Place photos', 'Place names'],
  ['Google', 'Optional sign-in', 'Sign-in request'],
];

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        Where Next (&quot;we,&quot; &quot;us&quot;) is an AI-powered travel planning service at wherenextai.com,
        operated by {OPERATOR_NAME} in North Vancouver, British Columbia, Canada. This policy explains what
        personal information we collect, how we use it, and the choices you have. We never sell your personal
        information.
      </p>

      <LegalSection heading="1. Information we collect">
        <h3 className="font-serif font-medium font-semibold text-ink">Information you give us</h3>
        <LegalList
          items={[
            'Account details: your email address and password, or your name, email address and profile photo if you sign in with Google. Passwords are hashed by our authentication provider. We never see them in plain text.',
            'Trip content: destinations, dates, number of travellers, budgets, preferences, saved itineraries, walking tours and expenses you log.',
            'Chat messages: what you type to the AI trip assistant.',
            'Messages to us: anything you send when you contact us.',
          ]}
        />
        <p>
          If you upload a booking confirmation, we store the file privately for you. We remove location (GPS) and
          camera data from photos before storing them.
        </p>
        <h3 className="font-serif font-medium font-semibold text-ink">Information collected automatically</h3>
        <LegalList
          items={[
            'Usage data: pages visited, device and browser type, approximate location from your IP address, and referring site, collected through Vercel Analytics in aggregate form.',
            'Technical data: server logs (IP address, timestamps, errors) kept by our hosting provider for security and troubleshooting.',
          ]}
        />
        <p>
          We do not knowingly collect sensitive information such as health data or government ID numbers, and we
          ask that you don&apos;t enter it into trip notes or chat.
        </p>
      </LegalSection>

      <LegalSection heading="2. How we use your information">
        <LegalList
          items={[
            'To create and secure your account, and keep you signed in.',
            'To generate, save and update your trips, itineraries, maps, budgets and walking tours.',
            'To send your trip details and chat messages to our AI provider so it can produce suggestions.',
            'To show you relevant booking links for your destinations.',
            'To fix bugs, prevent abuse and improve the service.',
            'To reply when you contact us, and to send essential service notices such as password resets.',
          ]}
        />
        <p>We do not send marketing email unless you opt in.</p>
        <p>
          Legal bases (EU/UK): running your account and trips (contract); keeping the service secure, preventing
          abuse and fixing bugs (legitimate interests); optional analytics and marketing email (consent); legal
          requirements (legal obligation).
        </p>
      </LegalSection>

      <LegalSection heading="3. Google sign-in">
        <p>
          If you sign in with Google, we receive only your basic profile (name, email address, profile photo) and
          Google&apos;s confirmation of who you are. We use this only to create and sign in to your Where Next
          account. We do not access your Gmail, Drive, Calendar or contacts. We do not use Google user data for
          advertising or to train AI models, and we do not transfer it to others except as needed to run the
          service. Our use of information received from Google APIs follows the Google API Services User Data
          Policy, including its Limited Use requirements.
        </p>
      </LegalSection>

      <LegalSection heading="4. Who we share information with">
        <p>
          We share personal information only with service providers that help us run Where Next, and only as much
          as each needs:
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="py-2 pr-4 font-semibold" scope="col">Provider</th>
                <th className="py-2 pr-4 font-semibold" scope="col">Purpose</th>
                <th className="py-2 font-semibold" scope="col">What it receives</th>
              </tr>
            </thead>
            <tbody>
              {PROVIDERS.map(([provider, purpose, receives]) => (
                <tr key={provider} className="border-b border-line align-top">
                  <th className="py-2 pr-4 font-medium" scope="row">{provider}</th>
                  <td className="py-2 pr-4">{purpose}</td>
                  <td className="py-2">{receives}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          OpenAI processes your trip details under its API terms, which do not allow it to use API data to train
          its models by default. We do not sell your personal information or share it for cross-context behavioural
          advertising.
        </p>
        <p>
          We may also disclose information if required by law, to protect the rights or safety of users or others,
          or as part of a sale or transfer of the service (you would be notified).
        </p>
      </LegalSection>

      <LegalSection heading="5. Affiliate links">
        <p>
          Where Next may earn a commission when you book through partner links. The partners we link to are Expedia
          (including Expedia Canada through Commission Junction), Booking.com, World Nomads, and Carla through
          Commission Junction, Viator, and, through Travelpayouts, Klook, Airalo and Aviasales. We log that a
          booking link was clicked (partner,
          page and trip) so we can see what&apos;s useful; we don&apos;t receive your payment or booking details.
          When you click a partner link, that site may use cookies to record that you came from Where Next. Anything
          you book is governed by that site&apos;s own terms and privacy policy.
        </p>
      </LegalSection>

      <LegalSection heading="6. Cookies">
        <p>
          Essential sign-in cookies are the only cookies we set by default. Vercel Analytics is cookieless. Optional
          analytics (Google Analytics and Mixpanel) load only if you turn them on in Privacy choices. Session
          recording is never used.
        </p>
      </LegalSection>

      <LegalSection heading="6a. Browser opt-out signals">
        <p>
          We honour Global Privacy Control. If your browser sends it, optional analytics stay off and Privacy
          choices shows &quot;Opt-out preference signal honored.&quot;
        </p>
      </LegalSection>

      <LegalSection heading="7. Where your information is stored">
        <p>
          Our providers may store and process your information outside Canada, including in the United States. When
          that happens, it is subject to the laws of that country, and authorities there may be able to access it.
          We choose providers that protect information to industry standards.
        </p>
      </LegalSection>

      <LegalSection heading="8. How long we keep it">
        <p>
          We keep your account and trips for as long as your account is open. If you delete your account, we delete
          your personal information within 30 days, except where we must keep it for legal reasons. Server logs and
          backups held by our providers are deleted on their normal cycles. To limit abuse we use a one-way hash of
          your IP address for short-term rate limits; we don&apos;t store your raw IP in our database. Our hosting
          and database providers keep IP addresses in their own security logs.
        </p>
      </LegalSection>

      <LegalSection heading="9. Your choices and rights">
        <p>Under Canadian privacy law (PIPEDA and BC&apos;s Personal Information Protection Act), you can:</p>
        <LegalList
          items={[
            'Download your data, or delete your account, yourself from Profile. You can also email us to do either.',
            'Ask for a copy of the personal information we hold about you.',
            'Ask us to correct it.',
            'Withdraw consent and ask us to delete your account and data.',
          ]}
        />
        <p>
          Depending on where you live (for example the EU/UK, Quebec or California), you may also have the right to
          object, restrict processing, or port your data, and to complain to your local regulator. We won&apos;t
          treat you differently for using these rights.
        </p>
        <p>
          Email <ContactEmail />. We&apos;ll respond within 30 days. If you&apos;re not satisfied with our answer,
          you can complain to the Office of the Privacy Commissioner of Canada or the Office of the Information and
          Privacy Commissioner for British Columbia.
        </p>
      </LegalSection>

      <LegalSection heading="10. Security">
        <p>
          We use encrypted connections (HTTPS), hashed passwords and access controls to protect your information. No
          system is perfectly secure. If a breach poses a real risk of significant harm to you, we will notify you
          and the regulators as the law requires.
        </p>
      </LegalSection>

      <LegalSection heading="11. Children">
        <p>
          Where Next is for adults 18 and over. We ask for your date of birth to confirm you&apos;re 18 or older,
          and we don&apos;t keep it. If we learn someone under 18 has an account, we delete it.
        </p>
      </LegalSection>

      <LegalSection heading="12. Changes to this policy">
        <p>
          We may update this policy as the service changes. We will post the new version here with a new effective
          date. If the changes are significant, we&apos;ll notify signed-in users by email or in the app. This
          version is effective {EFFECTIVE_DATE}.
        </p>
      </LegalSection>

      <LegalSection heading="13. Contact">
        <p>
          Privacy officer: {OPERATOR_NAME}, <ContactEmail />.
        </p>
        <p>
          Questions about this policy or your information: <ContactEmail />, or {OPERATOR_NAME}, North Vancouver, BC,
          Canada.
        </p>
        <LegalCrossLink href="/terms" label="Read the Terms of Service" />
      </LegalSection>
    </LegalPage>
  );
}
