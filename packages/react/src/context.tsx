import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  buildAuthorizationUrl,
  createAuthFetch,
  createTokenStore,
  DEFAULT_OIDC_SCOPE,
  exchangeAuthorizationCode,
  fetchOidcUser,
  isJwtUnexpired,
  normalizePathname,
  parseUserFromJwt,
  refreshAccessToken,
  revokeOidcToken,
  sanitizeRedirectTo,
} from "./oidc-client";
import type {
  AngkorGateConfig,
  AngkorGateContextValue,
  AngkorGateUser,
  AuthFetchFn,
  OidcTokenSet,
  SignInOptions,
  SignOutOptions,
  UseAuthResult,
  UseRequireAuthOptions,
  UseRequireAuthResult,
  UseSessionResult,
  UseUserResult,
} from "./types";

const AngkorGateContext = createContext<AngkorGateContextValue | null>(null);

const OIDC_CALLBACK_QUERY_PARAMS = [
  "code",
  "state",
  "session_state",
  "iss",
  "error",
  "error_description",
  "error_uri",
];

function stripOidcQueryParams(url: URL): string {
  const cleaned = new URL(url.toString());
  for (const param of OIDC_CALLBACK_QUERY_PARAMS) {
    cleaned.searchParams.delete(param);
  }
  const search = cleaned.searchParams.toString();
  return `${cleaned.pathname}${search ? `?${search}` : ""}${cleaned.hash}`;
}

async function withCrossTabLock<T>(
  lockName: string,
  fn: () => Promise<T>
): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    navigator.locks &&
    typeof navigator.locks.request === "function"
  ) {
    return navigator.locks.request(lockName, { mode: "exclusive" }, fn);
  }
  return fn();
}

export interface AngkorGateProviderProps extends AngkorGateConfig {
  children: ReactNode;
  onNavigate?: (path: string) => void;
}

export function AngkorGateProvider({
  clientId,
  baseUrl,
  consoleUrl = "http://localhost:4000",
  issuer,
  redirectUri,
  callbackPath,
  postLogoutRedirectUri,
  scope = DEFAULT_OIDC_SCOPE,
  persistCookie = true,
  storagePrefix = "angkorgate",
  cookiePrefix,
  revokeTokensOnSignOut = false,
  tokenRefreshLeewaySeconds = 30,
  onNavigate,
  children,
}: AngkorGateProviderProps) {
  const store = useMemo(
    () => createTokenStore(storagePrefix, persistCookie, cookiePrefix),
    [storagePrefix, persistCookie, cookiePrefix]
  );

  const [isLoaded, setIsLoaded] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [user, setUser] = useState<AngkorGateUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const callbackPromiseRef = useRef<Promise<void> | null>(null);
  const signInPromiseRef = useRef<Promise<void> | null>(null);
  const refreshPromiseRef = useRef<Promise<OidcTokenSet | null> | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  accessTokenRef.current = accessToken;
  const userRef = useRef<AngkorGateUser | null>(null);
  userRef.current = user;
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const cleanBaseUrl = baseUrl.replace(/\/+$/, "");
  const cleanConsoleUrl = consoleUrl.replace(/\/+$/, "");
  const accountPortalUrl = `${cleanConsoleUrl}/account`;
  const expectedIssuer = (
    issuer ||
    (cleanBaseUrl.endsWith("/oidc") ? cleanBaseUrl : `${cleanBaseUrl}/oidc`)
  ).replace(/\/+$/, "");

  const expectedCallbackPath = useMemo(() => {
    if (callbackPath) return normalizePathname(callbackPath);
    if (redirectUri) {
      try {
        return normalizePathname(
          new URL(redirectUri, "http://angkorgate.local").pathname
        );
      } catch {
        return "/callback";
      }
    }
    return "/callback";
  }, [callbackPath, redirectUri]);

  const applyTokensAndUser = useCallback(
    async (tokens: OidcTokenSet): Promise<AngkorGateUser | null> => {
      store.saveTokens(tokens);
      setAccessToken(tokens.access_token);
      const nextIdToken = tokens.id_token ?? store.getIdToken();
      setIdToken(nextIdToken);

      let resolvedUser: AngkorGateUser | null = null;
      try {
        resolvedUser = await fetchOidcUser(cleanBaseUrl, tokens.access_token);
      } catch {
        resolvedUser = null;
      }

      if (!resolvedUser) {
        resolvedUser =
          parseUserFromJwt(nextIdToken) ??
          parseUserFromJwt(tokens.access_token);
      }

      setUser(resolvedUser);
      return resolvedUser;
    },
    [cleanBaseUrl, store]
  );

  const performRefresh = useCallback(
    async (silent = false): Promise<OidcTokenSet | null> => {
      if (refreshPromiseRef.current) {
        return refreshPromiseRef.current;
      }

      const tokenBeforeLock = store.getRefreshToken();
      if (!tokenBeforeLock) return null;

      const lockKey = `angkorgate_oidc_refresh:${cleanBaseUrl}:${clientId}`;
      const promise: Promise<OidcTokenSet | null> = withCrossTabLock(
        lockKey,
        async (): Promise<OidcTokenSet | null> => {
          const currentRefresh = store.getRefreshToken();
          if (!currentRefresh) return null;

          // Another tab or server middleware already rotated the refresh token.
          if (currentRefresh !== tokenBeforeLock) {
            const latestAccess = store.getAccessToken();
            if (latestAccess) {
              const adopted: OidcTokenSet = {
                access_token: latestAccess,
                refresh_token: currentRefresh,
                id_token: store.getIdToken() ?? undefined,
                token_type: "Bearer",
              };
              await applyTokensAndUser(adopted);
              setError(null);
              return adopted;
            }
          }

          try {
            const tokens = await refreshAccessToken({
              baseUrl: cleanBaseUrl,
              clientId,
              refreshToken: currentRefresh,
            });
            await applyTokensAndUser(tokens);
            setError(null);
            return tokens;
          } catch (err) {
            const latestRefresh = store.getRefreshToken();
            if (latestRefresh && latestRefresh !== currentRefresh) {
              const latestAccess = store.getAccessToken();
              if (latestAccess) {
                const adopted: OidcTokenSet = {
                  access_token: latestAccess,
                  refresh_token: latestRefresh,
                  id_token: store.getIdToken() ?? undefined,
                  token_type: "Bearer",
                };
                await applyTokensAndUser(adopted);
                setError(null);
                return adopted;
              }
            }

            const msg =
              err instanceof Error ? err.message : "Session refresh failed";
            const isAuthRejection = /\((400|401|403)\)/.test(msg);
            if (isAuthRejection) {
              store.clear();
              setAccessToken(null);
              setIdToken(null);
              setUser(null);
              if (!silent) {
                setError(msg);
              } else {
                setError(null);
              }
            } else if (!silent) {
              setError(msg);
            }
            return null;
          }
        }
      ).finally(() => {
        if (refreshPromiseRef.current === promise) {
          refreshPromiseRef.current = null;
        }
      });

      refreshPromiseRef.current = promise;
      return promise;
    },
    [applyTokensAndUser, cleanBaseUrl, clientId, store]
  );

  const refreshSession = useCallback(
    () => performRefresh(false),
    [performRefresh]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;

    async function initSession() {
      const url = new URL(window.location.href);
      const currentPath = normalizePathname(url.pathname);
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const oidcError = url.searchParams.get("error");
      const pendingTx = store.getTransaction();

      let txCallbackPath: string | null = null;
      if (pendingTx?.redirectUri) {
        try {
          txCallbackPath = normalizePathname(
            new URL(pendingTx.redirectUri, window.location.origin).pathname
          );
        } catch {
          txCallbackPath = null;
        }
      }

      const isCallbackRequest =
        Boolean(code || oidcError) &&
        (currentPath === expectedCallbackPath ||
          (pendingTx !== null &&
            txCallbackPath === currentPath &&
            (!state || state === pendingTx.state)));

      if (isCallbackRequest && oidcError) {
        store.clearTransaction();
        window.history.replaceState({}, "", stripOidcQueryParams(url));
        if (active) {
          setError(url.searchParams.get("error_description") || oidcError);
          setIsLoaded(true);
        }
        return;
      }

      if (isCallbackRequest && code) {
        if (!callbackPromiseRef.current) {
          const tx = pendingTx;
          if (!tx || !state || state !== tx.state) {
            if (tx && state && state !== tx.state) {
              store.clearTransaction();
            }
            window.history.replaceState({}, "", stripOidcQueryParams(url));
            if (active) {
              setError("Invalid or expired OIDC login state.");
              setIsLoaded(true);
            }
            return;
          }

          callbackPromiseRef.current = (async () => {
            const tokens = await exchangeAuthorizationCode({
              baseUrl: cleanBaseUrl,
              clientId,
              code,
              redirectUri: tx.redirectUri,
              codeVerifier: tx.codeVerifier,
              expectedNonce: tx.nonce,
              expectedIssuer,
            });
            store.clearTransaction();
            await applyTokensAndUser(tokens);
            setError(null);

            const target = sanitizeRedirectTo(tx.redirectTo, "/");
            if (onNavigateRef.current) {
              onNavigateRef.current(target);
            } else {
              window.history.replaceState({}, "", target);
            }
          })();
        }

        try {
          await callbackPromiseRef.current;
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "OIDC token exchange failed.";
          if (/\((400|401|403)\)|OIDC id_token/i.test(msg)) {
            store.clearTransaction();
          }
          window.history.replaceState({}, "", stripOidcQueryParams(url));
          if (active) {
            setError(msg);
          }
        } finally {
          if (active) setIsLoaded(true);
        }
        return;
      }

      const existingAccess = store.getAccessToken();
      if (!existingAccess) {
        try {
          if (store.getRefreshToken()) {
            await performRefresh(true);
          }
        } finally {
          if (active) setIsLoaded(true);
        }
        return;
      }

      const existingId = store.getIdToken();
      const fallbackUser =
        parseUserFromJwt(existingId) ?? parseUserFromJwt(existingAccess);
      const accessUnexpired =
        existingAccess.split(".").length === 3
          ? isJwtUnexpired(existingAccess)
          : !store.isAccessTokenExpiring(0);

      try {
        const fetchedUser = await fetchOidcUser(cleanBaseUrl, existingAccess);
        if (!active) return;

        if (fetchedUser) {
          setAccessToken(existingAccess);
          setIdToken(existingId);
          setUser(fetchedUser);
        } else {
          await performRefresh(true);
        }
      } catch {
        if (!active) return;
        if (accessUnexpired && fallbackUser) {
          // Transient error (e.g. 429 rate limit on rapid refresh): keep valid session
          setAccessToken(existingAccess);
          setIdToken(existingId);
          setUser(fallbackUser);
        } else {
          await performRefresh(true);
        }
      } finally {
        if (active) setIsLoaded(true);
      }
    }

    void initSession();

    return () => {
      active = false;
    };
  }, [
    applyTokensAndUser,
    cleanBaseUrl,
    clientId,
    expectedCallbackPath,
    expectedIssuer,
    performRefresh,
    store,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;

    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage) return;
      if (event.key !== null && !event.key.startsWith(`${storagePrefix}_`)) {
        return;
      }

      const nextAccess = store.getAccessToken();
      const nextId = store.getIdToken();

      if (!nextAccess) {
        setAccessToken(null);
        setIdToken(null);
        setUser(null);
        return;
      }

      if (nextAccess !== accessTokenRef.current) {
        setAccessToken(nextAccess);
        setIdToken(nextId);
        const fallback =
          parseUserFromJwt(nextId) ?? parseUserFromJwt(nextAccess);
        if (fallback) {
          setUser(fallback);
        }
        void fetchOidcUser(cleanBaseUrl, nextAccess)
          .then((fetched) => {
            if (active && fetched && accessTokenRef.current === nextAccess) {
              setUser(fetched);
            }
          })
          .catch(() => {
            // Keep JWT-derived user on transient network errors
          });
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", handleStorage);
    };
  }, [cleanBaseUrl, storagePrefix, store]);

  const signIn = useCallback(
    async (redirectToOrOptions?: string | SignInOptions) => {
      if (typeof window === "undefined") return;
      if (signInPromiseRef.current) {
        return signInPromiseRef.current;
      }

      const opts: SignInOptions =
        typeof redirectToOrOptions === "string"
          ? { redirectTo: redirectToOrOptions }
          : (redirectToOrOptions ?? {});

      setError(null);
      setIsSigningOut(false);

      const promise = (async () => {
        const effectiveRedirectUri =
          redirectUri || `${window.location.origin}/callback`;
        const currentRelativeUrl = `${window.location.pathname || "/"}${window.location.search || ""}`;
        const safeRedirectTo = sanitizeRedirectTo(
          opts.redirectTo ?? currentRelativeUrl,
          "/"
        );

        const { url, transaction } = await buildAuthorizationUrl({
          baseUrl: cleanBaseUrl,
          clientId,
          redirectUri: effectiveRedirectUri,
          scope: opts.scope || scope,
          redirectTo: safeRedirectTo,
          prompt: opts.prompt,
          loginHint: opts.loginHint,
          maxAge: opts.maxAge,
          acrValues: opts.acrValues,
          extraParams: opts.extraParams,
        });
        store.saveTransaction(transaction);
        window.location.replace(url);
      })();

      signInPromiseRef.current = promise;
      try {
        await promise;
      } catch (err) {
        signInPromiseRef.current = null;
        throw err;
      }
    },
    [cleanBaseUrl, clientId, redirectUri, scope, store]
  );

  const signOut = useCallback(
    async (overrideOrOptions?: string | SignOutOptions): Promise<void> => {
      if (typeof window === "undefined") return;

      const opts: SignOutOptions =
        typeof overrideOrOptions === "string"
          ? { postLogoutRedirectUri: overrideOrOptions }
          : (overrideOrOptions ?? {});

      setIsSigningOut(true);

      const currentIdToken = idToken || store.getIdToken();
      const currentRefreshToken = store.getRefreshToken();
      const currentAccessToken = accessTokenRef.current || store.getAccessToken();

      store.clear();
      setAccessToken(null);
      setIdToken(null);
      setUser(null);

      const shouldRevoke = opts.revokeTokens ?? revokeTokensOnSignOut;
      if (shouldRevoke) {
        const revocations: Promise<void>[] = [];
        if (currentRefreshToken) {
          revocations.push(
            revokeOidcToken({
              baseUrl: cleanBaseUrl,
              clientId,
              token: currentRefreshToken,
              tokenTypeHint: "refresh_token",
            })
          );
        }
        if (currentAccessToken) {
          revocations.push(
            revokeOidcToken({
              baseUrl: cleanBaseUrl,
              clientId,
              token: currentAccessToken,
              tokenTypeHint: "access_token",
            })
          );
        }
        await Promise.allSettled(revocations);
      }

      const postLogout =
        opts.postLogoutRedirectUri ||
        postLogoutRedirectUri ||
        window.location.origin;
      const params = new URLSearchParams({
        post_logout_redirect_uri: postLogout,
      });
      if (currentIdToken) {
        params.set("id_token_hint", currentIdToken);
      }
      window.location.replace(
        `${cleanBaseUrl}/oidc/session/end?${params.toString()}`
      );
    },
    [
      cleanBaseUrl,
      clientId,
      idToken,
      postLogoutRedirectUri,
      revokeTokensOnSignOut,
      store,
    ]
  );

  const getToken = useCallback(async (): Promise<string | null> => {
    const current = store.getAccessToken() || accessTokenRef.current;
    if (
      current &&
      !store.isAccessTokenExpiring(tokenRefreshLeewaySeconds)
    ) {
      if (current !== accessTokenRef.current) {
        setAccessToken(current);
        setIdToken(store.getIdToken());
      }
      return current;
    }
    const refreshed = await performRefresh(true);
    return refreshed?.access_token ?? null;
  }, [performRefresh, store, tokenRefreshLeewaySeconds]);

  const refreshUser = useCallback(async (): Promise<AngkorGateUser | null> => {
    const token = await getToken();
    if (!token) {
      setUser(null);
      return null;
    }

    try {
      const fetched = await fetchOidcUser(cleanBaseUrl, token);
      if (fetched) {
        setUser(fetched);
        setError(null);
        return fetched;
      }
      const refreshed = await performRefresh(true);
      if (!refreshed) return null;
      return userRef.current;
    } catch {
      return userRef.current;
    }
  }, [cleanBaseUrl, getToken, performRefresh]);

  const hasRole = useCallback(
    (role: string) => {
      if (!user) return false;
      const target = role.toUpperCase();
      return user.roles.some((r) => r.toUpperCase() === target);
    },
    [user]
  );

  const hasAnyRole = useCallback(
    (roles: string[]) => {
      if (!user || roles.length === 0) return false;
      return roles.some((role) => hasRole(role));
    },
    [hasRole, user]
  );

  const hasAllRoles = useCallback(
    (roles: string[]) => {
      if (!user) return false;
      return roles.every((role) => hasRole(role));
    },
    [hasRole, user]
  );

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      return user.permissions.includes(permission);
    },
    [user]
  );

  const hasAnyPermission = useCallback(
    (permissions: string[]) => {
      if (!user || permissions.length === 0) return false;
      return permissions.some((permission) => hasPermission(permission));
    },
    [hasPermission, user]
  );

  const hasAllPermissions = useCallback(
    (permissions: string[]) => {
      if (!user) return false;
      return permissions.every((permission) => hasPermission(permission));
    },
    [hasPermission, user]
  );

  const value = useMemo<AngkorGateContextValue>(
    () => ({
      isLoaded,
      isSignedIn: Boolean(user && accessToken),
      isSigningOut,
      user,
      accessToken,
      idToken,
      error,
      accountPortalUrl,
      signIn,
      signOut,
      refreshSession,
      refreshUser,
      getToken,
      hasRole,
      hasAnyRole,
      hasAllRoles,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
    }),
    [
      isLoaded,
      isSigningOut,
      user,
      accessToken,
      idToken,
      error,
      accountPortalUrl,
      signIn,
      signOut,
      refreshSession,
      refreshUser,
      getToken,
      hasRole,
      hasAnyRole,
      hasAllRoles,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
    ]
  );

  return (
    <AngkorGateContext.Provider value={value}>
      {children}
    </AngkorGateContext.Provider>
  );
}

export function useAngkorGate(): AngkorGateContextValue {
  const ctx = useContext(AngkorGateContext);
  if (!ctx) {
    throw new Error("useAngkorGate must be used inside <AngkorGateProvider>");
  }
  return ctx;
}

export function useAuth(): UseAuthResult {
  const ctx = useAngkorGate();
  return {
    isLoaded: ctx.isLoaded,
    isSignedIn: ctx.isSignedIn,
    isSigningOut: ctx.isSigningOut,
    userId: ctx.user?.id ?? null,
    accessToken: ctx.accessToken,
    signIn: ctx.signIn,
    signOut: ctx.signOut,
    getToken: ctx.getToken,
    hasRole: ctx.hasRole,
    hasAnyRole: ctx.hasAnyRole,
    hasAllRoles: ctx.hasAllRoles,
    hasPermission: ctx.hasPermission,
    hasAnyPermission: ctx.hasAnyPermission,
    hasAllPermissions: ctx.hasAllPermissions,
  };
}

export function useUser(): UseUserResult {
  const ctx = useAngkorGate();
  return {
    isLoaded: ctx.isLoaded,
    isSignedIn: ctx.isSignedIn,
    user: ctx.user,
    refreshUser: ctx.refreshUser,
  };
}

export function useSession(): UseSessionResult {
  const ctx = useAngkorGate();
  return {
    isLoaded: ctx.isLoaded,
    isSignedIn: ctx.isSignedIn,
    isSigningOut: ctx.isSigningOut,
    user: ctx.user,
    accessToken: ctx.accessToken,
    idToken: ctx.idToken,
    error: ctx.error,
    refreshSession: ctx.refreshSession,
    refreshUser: ctx.refreshUser,
    getToken: ctx.getToken,
    signOut: ctx.signOut,
  };
}

export function useRequireAuth(
  options: UseRequireAuthOptions = {}
): UseRequireAuthResult {
  const {
    enabled = true,
    redirectOnError = false,
    onUnauthenticated,
    redirectTo,
    prompt,
    loginHint,
    maxAge,
    acrValues,
    scope,
    extraParams,
  } = options;

  const { isLoaded, isSignedIn, isSigningOut, user, error, signIn } =
    useAngkorGate();
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (isSignedIn) {
      triggeredRef.current = false;
      return;
    }
    if (!enabled || !isLoaded || isSigningOut) return;
    if (error && !redirectOnError) return;
    if (triggeredRef.current) return;

    triggeredRef.current = true;
    if (onUnauthenticated) {
      onUnauthenticated();
    } else {
      void signIn({
        redirectTo,
        prompt,
        loginHint,
        maxAge,
        acrValues,
        scope,
        extraParams,
      });
    }
  }, [
    acrValues,
    enabled,
    error,
    extraParams,
    isLoaded,
    isSignedIn,
    isSigningOut,
    loginHint,
    maxAge,
    onUnauthenticated,
    prompt,
    redirectOnError,
    redirectTo,
    scope,
    signIn,
  ]);

  return {
    isLoaded,
    isSignedIn,
    isSigningOut,
    user,
    error,
  };
}

export function useAuthFetch(options?: {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  onUnauthorized?: () => void;
}): AuthFetchFn {
  const { getToken, refreshSession } = useAngkorGate();
  const baseUrl = options?.baseUrl;
  const fetchImpl = options?.fetchImpl;
  const onUnauthorized = options?.onUnauthorized;

  return useMemo(
    () =>
      createAuthFetch({
        baseUrl,
        getToken,
        refreshSession,
        fetchImpl,
        onUnauthorized,
      }),
    [baseUrl, fetchImpl, getToken, onUnauthorized, refreshSession]
  );
}
