export function isMissingAgeColumn(
  error: { message?: string; code?: string } | null | undefined
): boolean {
  if (!error) return false;
  if (error.code === '42703' || error.code === 'PGRST204') return true;
  const message = error.message ?? '';
  return /age_confirmed_at/i.test(message) && /does not exist|schema cache|could not find/i.test(message);
}

export function needsAgeConfirmation(pathname: string): boolean {
  if (pathname.startsWith('/auth') || pathname.startsWith('/api')) return false;
  if (pathname === '/privacy' || pathname.startsWith('/privacy/')) return false;
  if (pathname === '/terms' || pathname.startsWith('/terms/')) return false;
  return true;
}

/** True only when the register checkbox stored age_confirmed on the auth user. */
export function metadataSaysAgeConfirmed(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== 'object') return false;
  return (metadata as { age_confirmed?: unknown }).age_confirmed === true;
}

export type AgeCheck =
  | { status: 'confirmed' }
  | { status: 'needs' }
  | { status: 'pending' }
  | { status: 'error' };

type AgeWriter = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => Promise<{
          data: { age_confirmed_at?: string | null } | null;
          error: { message?: string; code?: string } | null;
        }>;
      };
    };
    update: (values: { age_confirmed_at: string }) => {
      eq: (column: string, value: string) => PromiseLike<{
        error: { message?: string; code?: string } | null;
      }>;
    };
    insert: (row: { id: string; email: string | null; age_confirmed_at: string }) => PromiseLike<{
      error: { message?: string; code?: string } | null;
    }>;
  };
};

/**
 * If this person already checked the 18+ box at email signup, store the
 * timestamp and let them through. Google and older accounts still need
 * the one-time confirm-age page. Does not change the signup database function.
 */
export async function resolveAgeConfirmation(
  supabase: AgeWriter,
  user: { id: string; email?: string | null; user_metadata?: unknown }
): Promise<AgeCheck> {
  const { data, error } = await supabase
    .from('profiles')
    .select('age_confirmed_at')
    .eq('id', user.id)
    .maybeSingle();

  if (isMissingAgeColumn(error)) return { status: 'pending' };
  if (error) return { status: 'error' };
  if (data?.age_confirmed_at) return { status: 'confirmed' };
  if (!metadataSaysAgeConfirmed(user.user_metadata)) return { status: 'needs' };

  const confirmedAt = new Date().toISOString();
  const write = data
    ? await supabase.from('profiles').update({ age_confirmed_at: confirmedAt }).eq('id', user.id)
    : await supabase.from('profiles').insert({
        id: user.id,
        email: user.email ?? null,
        age_confirmed_at: confirmedAt,
      });

  if (!write.error) return { status: 'confirmed' };
  if (isMissingAgeColumn(write.error)) return { status: 'pending' };

  const duplicate = /duplicate|already exists|unique/i.test(write.error.message ?? '');
  if (duplicate) {
    const retry = await supabase
      .from('profiles')
      .update({ age_confirmed_at: confirmedAt })
      .eq('id', user.id);
    if (!retry.error) return { status: 'confirmed' };
    if (isMissingAgeColumn(retry.error)) return { status: 'pending' };
  }

  return { status: 'needs' };
}
