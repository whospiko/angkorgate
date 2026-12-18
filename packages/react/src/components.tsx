import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { useAngkorGate, useRequireAuth } from "./context";
import type { AngkorGateUser, SignInOptions, SignOutOptions } from "./types";

export interface SignInButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick">,
    SignInOptions {
  children?: ReactNode;
}

export function SignInButton({
  redirectTo,
  prompt,
  loginHint,
  maxAge,
  acrValues,
  scope,
  extraParams,
  children = "Sign In with AngkorGate",
  ...rest
}: SignInButtonProps) {
  const { signIn } = useAngkorGate();
  return (
    <button
      type="button"
      onClick={() =>
        void signIn({
          redirectTo,
          prompt,
          loginHint,
          maxAge,
          acrValues,
          scope,
          extraParams,
        })
      }
      {...rest}
    >
      {children}
    </button>
  );
}

export interface SignOutButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick">,
    SignOutOptions {
  children?: ReactNode;
}

export function SignOutButton({
  postLogoutRedirectUri,
  revokeTokens,
  disabled,
  children = "Sign Out",
  ...rest
}: SignOutButtonProps) {
  const { signOut, isSigningOut } = useAngkorGate();
  return (
    <button
      type="button"
      disabled={disabled ?? isSigningOut}
      onClick={() => void signOut({ postLogoutRedirectUri, revokeTokens })}
      {...rest}
    >
      {children}
    </button>
  );
}

export function SignedIn({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, isSigningOut } = useAngkorGate();
  if (!isLoaded || !isSignedIn || isSigningOut) return null;
  return <>{children}</>;
}

export function SignedOut({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, isSigningOut } = useAngkorGate();
  if (!isLoaded || isSignedIn || isSigningOut) return null;
  return <>{children}</>;
}

export function AuthLoading({ children }: { children: ReactNode }) {
  const { isLoaded } = useAngkorGate();
  if (isLoaded) return null;
  return <>{children}</>;
}

export interface RedirectToSignInProps extends SignInOptions {
  enabled?: boolean;
  redirectOnError?: boolean;
  children?: ReactNode;
}

export function RedirectToSignIn({
  enabled = true,
  redirectOnError = false,
  children = null,
  ...signInOptions
}: RedirectToSignInProps) {
  useRequireAuth({
    enabled,
    redirectOnError,
    ...signInOptions,
  });
  return <>{children}</>;
}

export interface OidcCallbackProps {
  loadingFallback?: ReactNode;
  errorFallback?: (error: string) => ReactNode;
  onSuccess?: () => void;
  onError?: (error: string) => void;
}

export function OidcCallback({
  loadingFallback,
  errorFallback,
  onSuccess,
  onError,
}: OidcCallbackProps) {
  const { isLoaded, isSignedIn, error } = useAngkorGate();
  const notifiedRef = useRef<"success" | "error" | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    if (error && notifiedRef.current !== "error") {
      notifiedRef.current = "error";
      onError?.(error);
    } else if (isSignedIn && !error && notifiedRef.current !== "success") {
      notifiedRef.current = "success";
      onSuccess?.();
    }
  }, [error, isLoaded, isSignedIn, onError, onSuccess]);

  if (error) {
    if (errorFallback) {
      return <>{errorFallback(error)}</>;
    }
    return (
      <div
        role="alert"
        style={{
          padding: 16,
          borderRadius: 10,
          border: "1px solid rgba(239,68,68,0.4)",
          background: "rgba(239,68,68,0.1)",
          color: "#fca5a5",
          fontFamily: "system-ui, sans-serif",
          fontSize: 14,
        }}
      >
        {error}
      </div>
    );
  }

  if (!isLoaded || !isSignedIn) {
    if (loadingFallback !== undefined) {
      return <>{loadingFallback}</>;
    }
    return (
      <div
        role="status"
        style={{
          fontFamily: "system-ui, sans-serif",
          fontSize: 14,
          color: "#a1a1aa",
        }}
      >
        Completing AngkorGate sign-in...
      </div>
    );
  }

  return null;
}

export interface ProtectProps {
  role?: string;
  permission?: string;
  anyRole?: string[];
  allRoles?: string[];
  anyPermission?: string[];
  allPermissions?: string[];
  condition?: (user: AngkorGateUser) => boolean;
  fallback?: ReactNode;
  loadingFallback?: ReactNode;
  children: ReactNode;
}

export function Protect({
  role,
  permission,
  anyRole,
  allRoles,
  anyPermission,
  allPermissions,
  condition,
  fallback = null,
  loadingFallback,
  children,
}: ProtectProps) {
  const {
    isLoaded,
    isSignedIn,
    user,
    hasRole,
    hasAnyRole,
    hasAllRoles,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
  } = useAngkorGate();

  if (!isLoaded) {
    return <>{loadingFallback !== undefined ? loadingFallback : fallback}</>;
  }

  if (!isSignedIn || !user) {
    return <>{fallback}</>;
  }

  if (role && !hasRole(role)) {
    return <>{fallback}</>;
  }

  if (permission && !hasPermission(permission)) {
    return <>{fallback}</>;
  }

  if (allRoles?.length && !hasAllRoles(allRoles)) {
    return <>{fallback}</>;
  }

  if (allPermissions?.length && !hasAllPermissions(allPermissions)) {
    return <>{fallback}</>;
  }

  const hasAnyRoleMatch = Boolean(anyRole?.length) && hasAnyRole(anyRole!);
  const hasAnyPermMatch =
    Boolean(anyPermission?.length) && hasAnyPermission(anyPermission!);

  if (
    (anyRole?.length || anyPermission?.length) &&
    !hasAnyRoleMatch &&
    !hasAnyPermMatch
  ) {
    return <>{fallback}</>;
  }

  if (condition && !condition(user)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

export interface UserProfileProps {
  showRoles?: boolean;
  showPermissions?: boolean;
  showAccountLink?: boolean;
  className?: string;
}

export function UserProfile({
  showRoles = true,
  showPermissions = false,
  showAccountLink = true,
  className,
}: UserProfileProps) {
  const { isLoaded, isSignedIn, isSigningOut, user, accountPortalUrl, signOut } =
    useAngkorGate();

  if (!isLoaded || !isSignedIn || !user) return null;

  const displayName = user.name || user.preferredUsername || user.email || user.id;
  const initials = getUserInitials(user);
  const avatarUrl =
    user.picture ??
    user.avatarUrl ??
    (typeof user.claims.picture === "string"
      ? user.claims.picture
      : typeof user.claims.avatarUrl === "string"
        ? user.claims.avatarUrl
        : null);

  return (
    <div
      className={className}
      style={
        className
          ? undefined
          : {
              border: "1px solid #27272a",
              borderRadius: 12,
              padding: 20,
              background: "#18181b",
              color: "#f4f4f5",
              fontFamily: "system-ui, sans-serif",
            }
      }
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              style={{
                width: 44,
                height: 44,
                borderRadius: "50%",
                objectFit: "cover",
                flexShrink: 0,
              }}
            />
          ) : (
            <span
              aria-hidden="true"
              style={{
                width: 44,
                height: 44,
                borderRadius: "50%",
                background: "#4f46e5",
                color: "#fff",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 15,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {initials}
            </span>
          )}
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{displayName}</div>
            {user.email && (
              <div style={{ fontSize: 13, color: "#a1a1aa", marginTop: 2 }}>
                {user.email}
              </div>
            )}
            {user.phone && (
              <div style={{ fontSize: 12, color: "#a1a1aa", marginTop: 2 }}>
                {user.phone}
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {showAccountLink && (
            <a
              href={accountPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontSize: 12,
                padding: "6px 10px",
                borderRadius: 8,
                border: "1px solid #3f3f46",
                color: "#c7d2fe",
                textDecoration: "none",
              }}
            >
              Manage Account ↗
            </a>
          )}
          <button
            type="button"
            disabled={isSigningOut}
            onClick={() => void signOut()}
            style={{
              fontSize: 12,
              padding: "6px 10px",
              borderRadius: 8,
              border: "none",
              background: "#dc2626",
              color: "#fff",
              cursor: isSigningOut ? "wait" : "pointer",
              opacity: isSigningOut ? 0.7 : 1,
            }}
          >
            {isSigningOut ? "Signing out..." : "Sign Out"}
          </button>
        </div>
      </div>

      {showRoles && user.roles.length > 0 && (
        <div style={{ marginTop: 12, display: "flex", gap: 6, flexWrap: "wrap" }}>
          {user.roles.map((r) => (
            <span
              key={r}
              style={{
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 999,
                background: "rgba(99,102,241,0.16)",
                border: "1px solid rgba(99,102,241,0.35)",
                color: "#a5b4fc",
              }}
            >
              {r}
            </span>
          ))}
        </div>
      )}

      {showPermissions && user.permissions.length > 0 && (
        <div style={{ marginTop: 12, display: "flex", gap: 6, flexWrap: "wrap" }}>
          {user.permissions.map((p) => (
            <code
              key={p}
              style={{
                fontSize: 11,
                padding: "2px 6px",
                borderRadius: 6,
                background: "#27272a",
                color: "#d4d4d8",
              }}
            >
              {p}
            </code>
          ))}
        </div>
      )}
    </div>
  );
}

function getUserInitials(user: AngkorGateUser): string {
  const source = (
    user.name ||
    user.preferredUsername ||
    user.email ||
    user.id
  ).trim();
  if (!source) return "?";
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export interface UserButtonProps {
  className?: string;
  afterSignOutUrl?: string;
  showAccountLink?: boolean;
  showRoles?: boolean;
}

export function UserButton({
  className,
  afterSignOutUrl,
  showAccountLink = true,
  showRoles = false,
}: UserButtonProps) {
  const { isLoaded, isSignedIn, isSigningOut, user, accountPortalUrl, signOut } =
    useAngkorGate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!isLoaded || !isSignedIn || !user) return null;

  const displayName = user.name || user.preferredUsername || user.email || user.id;
  const initials = getUserInitials(user);
  const avatarUrl =
    user.picture ??
    user.avatarUrl ??
    (typeof user.claims.picture === "string"
      ? user.claims.picture
      : typeof user.claims.avatarUrl === "string"
        ? user.claims.avatarUrl
        : null);

  return (
    <div
      ref={containerRef}
      className={className}
      style={
        className
          ? { position: "relative", display: "inline-block" }
          : {
              position: "relative",
              display: "inline-flex",
              alignItems: "center",
              fontFamily: "system-ui, sans-serif",
            }
      }
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`User menu for ${displayName}`}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 10px 4px 4px",
          borderRadius: 999,
          border: "1px solid #3f3f46",
          background: "rgba(24,24,27,0.85)",
          color: "#f4f4f5",
          cursor: "pointer",
          fontSize: 13,
        }}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            style={{
              width: 26,
              height: 26,
              borderRadius: "50%",
              objectFit: "cover",
            }}
          />
        ) : (
          <span
            aria-hidden="true"
            style={{
              width: 26,
              height: 26,
              borderRadius: "50%",
              background: "#4f46e5",
              color: "#fff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.02em",
            }}
          >
            {initials}
          </span>
        )}
        <span
          style={{
            maxWidth: 160,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {displayName}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account options"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 8px)",
            minWidth: 220,
            borderRadius: 12,
            border: "1px solid #27272a",
            background: "#18181b",
            color: "#f4f4f5",
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
            padding: 8,
            zIndex: 50,
          }}
        >
          <div
            style={{
              padding: "8px 10px",
              borderBottom: "1px solid #27272a",
              marginBottom: 6,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600 }}>{displayName}</div>
            {user.email && user.email !== displayName && (
              <div style={{ fontSize: 12, color: "#a1a1aa", marginTop: 2 }}>
                {user.email}
              </div>
            )}
            {showRoles && user.roles.length > 0 && (
              <div
                style={{
                  marginTop: 6,
                  display: "flex",
                  gap: 4,
                  flexWrap: "wrap",
                }}
              >
                {user.roles.map((r) => (
                  <span
                    key={r}
                    style={{
                      fontSize: 10,
                      padding: "1px 6px",
                      borderRadius: 999,
                      background: "rgba(99,102,241,0.16)",
                      color: "#a5b4fc",
                    }}
                  >
                    {r}
                  </span>
                ))}
              </div>
            )}
          </div>

          {showAccountLink && (
            <a
              role="menuitem"
              href={accountPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              style={{
                display: "block",
                padding: "8px 10px",
                borderRadius: 8,
                fontSize: 13,
                color: "#e4e4e7",
                textDecoration: "none",
              }}
            >
              Manage Account ↗
            </a>
          )}

          <button
            type="button"
            role="menuitem"
            disabled={isSigningOut}
            onClick={() => {
              setOpen(false);
              void signOut(afterSignOutUrl);
            }}
            style={{
              width: "100%",
              textAlign: "left",
              padding: "8px 10px",
              borderRadius: 8,
              border: "none",
              background: "transparent",
              color: "#f87171",
              fontSize: 13,
              cursor: isSigningOut ? "wait" : "pointer",
            }}
          >
            {isSigningOut ? "Signing out..." : "Sign Out"}
          </button>
        </div>
      )}
    </div>
  );
}
