/**
 * Realtime channel names must be unique per subscription: supabase-js returns the
 * already-joined channel when the same topic is requested twice, and adding
 * `postgres_changes` listeners to it throws ("cannot add callbacks after subscribe()").
 * That crashed pages whenever two components (or a remount) used the same topic.
 */
export function uniqueChannelName(base: string): string {
  return `${base}-${Math.random().toString(36).slice(2, 10)}`;
}
