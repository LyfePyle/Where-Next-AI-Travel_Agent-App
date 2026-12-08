import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
interface AppLayoutProps {
  children: React.ReactNode;
}

export default async function AppLayout({ children }: AppLayoutProps) {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(_cookiesToSet) {
          // No-op: Next.js 15 layouts cannot write cookies (only Route Handlers / Server Actions).
          // Session refresh is handled in middleware.ts before this layout runs.
        },
      },
    }
  );

  const { data } = await supabase.auth.getUser();
  const authed = !!data.user;

  if (!authed) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <h2 className="text-lg font-semibold mb-2">Sign in to continue</h2>
        <p className="text-sm mb-4">Or use the guest preview button on the login page.</p>
        <a className="underline" href="/auth/login">Go to Login</a>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: '#F5F0E8' }}>
      {/* Demo Mode Banner */}
      {process.env.NEXT_PUBLIC_DEMO_MODE === "true" && (
        <div className="w-full bg-amber-500 text-black text-sm text-center py-2 font-semibold z-50 relative">
          🚧 DEMO MODE — Sample data only, purchases are disabled for demonstration purposes
        </div>
      )}
      
      {/* Nav is rendered globally by the root layout's <GlobalNav />. */}

      {/* Main Content */}
      <main className="flex-1">
        {children}
      </main>
    </div>
  );
}
