type TokenUser = { uid: string; getIdToken: (forceRefresh?: boolean) => Promise<string> };

const refreshes = new WeakMap<TokenUser, Promise<string>>();

export function requestToken(user: TokenUser, refresh = false): Promise<string> {
  if (!refresh) return user.getIdToken();
  const existing = refreshes.get(user);
  if (existing) return existing;
  const pending = user.getIdToken(true).finally(() => refreshes.delete(user));
  refreshes.set(user, pending);
  return pending;
}
