import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { authSuccessUrl, safeNextPath, signInErrorUrl } from '@/lib/auth-return'
import { resolveAgeConfirmation } from '@/lib/age-confirmation'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next =
    searchParams.get('next') ??
    searchParams.get('redirectTo') ??
    searchParams.get('redirect')

  if (code) {
    try {
      const cookieStore = await cookies()
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            get(name: string) {
              return cookieStore.get(name)?.value
            },
            set(name: string, value: string, options: any) {
              try {
                cookieStore.set({ name, value, ...options })
              } catch (error) {
                // The `set` method was called from a Server Component.
                // This can be ignored if you have middleware refreshing
                // user sessions.
              }
            },
            remove(name: string, options: any) {
              try {
                cookieStore.set({ name, value: '', ...options })
              } catch (error) {
                // Same as above
              }
            },
          },
        }
      )

      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (user) {
          const age = await resolveAgeConfirmation(supabase, user)
          if (age.status === 'needs') {
            const confirmUrl = new URL('/auth/confirm-age', origin)
            confirmUrl.searchParams.set('next', safeNextPath(next))
            return NextResponse.redirect(confirmUrl)
          }
        }
        return NextResponse.redirect(authSuccessUrl(origin, next))
      }
    } catch {
      // Supabase paused or still waking up. The login page explains it.
    }
  }

  return NextResponse.redirect(signInErrorUrl(origin, next))
}
