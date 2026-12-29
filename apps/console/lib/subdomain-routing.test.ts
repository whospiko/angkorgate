import test, { describe } from "node:test"
import assert from "node:assert/strict"
import {
  getConsolePortalHref,
  getProfilePortalHref,
  getSigninPortalHref,
  resolveSafePortalRedirect,
  resolveTrustedRequestOrigin,
} from "./env"
import { resolveSubdomainRouteDecision } from "./subdomain-routing"

describe("lib/subdomain-routing & cross-subdomain redirects", () => {
  const baseCfg = {
    consoleUrl: "https://auth.example.com",
    signinUrl: "https://signin.example.com",
    profileUrl: "https://profile.example.com",
  }

  test("returns null in single-domain or localhost setups", () => {
    const decision = resolveSubdomainRouteDecision({
      requestUrl: "http://localhost:4000/dashboard",
      pathname: "/dashboard",
      search: "",
      isValidToken: false,
      isProtected: true,
      hasInteraction: false,
      hasOidcError: false,
      consoleUrl: "http://localhost:4000",
      signinUrl: "http://localhost:4000",
      profileUrl: "http://localhost:4000",
    })
    assert.strictEqual(decision, null)
  })

  test("routes unauthenticated dashboard requests on auth.example.com to signin.example.com", () => {
    const decision = resolveSubdomainRouteDecision({
      requestUrl: "https://auth.example.com/apps/clinic-app",
      requestHost: "auth.example.com",
      requestProto: "https",
      pathname: "/apps/clinic-app",
      search: "",
      isValidToken: false,
      isProtected: true,
      hasInteraction: false,
      hasOidcError: false,
      ...baseCfg,
    })
    assert.strictEqual(
      decision?.redirectTo,
      "https://signin.example.com/login?redirect=https%3A%2F%2Fauth.example.com%2Fapps%2Fclinic-app&unauthorized=1"
    )
  })

  test("routes profile.example.com root & unauthenticated /account cleanly", () => {
    const authedRoot = resolveSubdomainRouteDecision({
      requestUrl: "https://profile.example.com/",
      requestHost: "profile.example.com",
      requestProto: "https",
      pathname: "/",
      search: "",
      isValidToken: true,
      isProtected: false,
      hasInteraction: false,
      hasOidcError: false,
      ...baseCfg,
    })
    assert.strictEqual(authedRoot?.redirectTo, "https://profile.example.com/account")

    const unauthedAccount = resolveSubdomainRouteDecision({
      requestUrl: "https://profile.example.com/account",
      requestHost: "profile.example.com",
      requestProto: "https",
      pathname: "/account",
      search: "",
      isValidToken: false,
      isProtected: false,
      hasInteraction: false,
      hasOidcError: false,
      ...baseCfg,
    })
    assert.strictEqual(
      unauthedAccount?.redirectTo,
      "https://signin.example.com/login?redirect=https%3A%2F%2Fprofile.example.com%2Faccount&unauthorized=1"
    )
  })

  test("routes dashboard access on signin.example.com to auth.example.com", () => {
    const decision = resolveSubdomainRouteDecision({
      requestUrl: "https://signin.example.com/dashboard",
      requestHost: "signin.example.com",
      requestProto: "https",
      pathname: "/dashboard",
      search: "",
      isValidToken: true,
      isProtected: true,
      hasInteraction: false,
      hasOidcError: false,
      ...baseCfg,
    })
    assert.strictEqual(decision?.redirectTo, "https://auth.example.com/dashboard")
  })

  test("resolveSafePortalRedirect permits configured subdomains and blocks external hosts", () => {
    const allowed = resolveSafePortalRedirect(
      "https://profile.example.com/account?tab=security",
      "/account",
      ["https://profile.example.com", "https://auth.example.com"]
    )
    assert.strictEqual(allowed, "https://profile.example.com/account?tab=security")

    const blocked = resolveSafePortalRedirect(
      "https://evil.example.net/phish",
      "/account",
      ["https://profile.example.com", "https://auth.example.com"]
    )
    assert.strictEqual(blocked, "/account")

    assert.strictEqual(resolveSafePortalRedirect("//evil.example.net", "/account"), "/account")
    assert.strictEqual(resolveSafePortalRedirect("/\\evil.example.net", "/account"), "/account")
    assert.strictEqual(resolveSafePortalRedirect("/foo\\bar", "/account"), "/account")
    assert.strictEqual(resolveSafePortalRedirect("/foo\r\nbar", "/account"), "/account")
    assert.strictEqual(resolveSafePortalRedirect("/%5cevil.com", "/account"), "/account")
    assert.strictEqual(resolveSafePortalRedirect("/%2f/evil.com", "/account"), "/account")
    assert.strictEqual(resolveSafePortalRedirect("/%252f/evil.com", "/account"), "/account")
    assert.strictEqual(resolveSafePortalRedirect("/foo%0d%0abar", "/account"), "/account")
    assert.strictEqual(
      resolveSafePortalRedirect("/login?next=%2Fdashboard", "/account"),
      "/login?next=%2Fdashboard"
    )
  })

  test("resolveTrustedRequestOrigin ignores untrusted forwarded host, port mismatch, prod localhost, and invalid proto", () => {
    const trusted = resolveTrustedRequestOrigin({
      forwardedHost: "evil.attacker.com",
      forwardedProto: "javascript",
      host: "auth.example.com",
      requestUrl: "https://auth.example.com/auth/sso",
      extraAllowedUrls: ["https://auth.example.com"],
    })
    assert.strictEqual(trusted, "https://auth.example.com")

    const wrongPort = resolveTrustedRequestOrigin({
      forwardedHost: "auth.example.com:9999",
      forwardedProto: "https",
      host: "auth.example.com",
      requestUrl: "https://auth.example.com/auth/sso",
      extraAllowedUrls: ["https://auth.example.com"],
    })
    assert.strictEqual(wrongPort, "https://auth.example.com")

    const validForwarded = resolveTrustedRequestOrigin({
      forwardedHost: "profile.example.com",
      forwardedProto: "https",
      host: "auth.example.com",
      requestUrl: "http://127.0.0.1:4000/auth/sso",
      extraAllowedUrls: ["https://auth.example.com", "https://profile.example.com"],
    })
    assert.strictEqual(validForwarded, "https://profile.example.com")

    const prevNodeEnv = process.env.NODE_ENV
    const prevConsole = process.env.CONSOLE_URL
    const prevPubConsole = process.env.NEXT_PUBLIC_CONSOLE_URL
    const prevAg = process.env.AG_PUBLIC_URL
    const prevCore = process.env.PUBLIC_CORE_URL
    try {
      ;(process.env as Record<string, string | undefined>).NODE_ENV = "production"
      delete process.env.CONSOLE_URL
      delete process.env.NEXT_PUBLIC_CONSOLE_URL
      delete process.env.AG_PUBLIC_URL
      delete process.env.PUBLIC_CORE_URL
      const prodLocalhost = resolveTrustedRequestOrigin({
        forwardedHost: "localhost:4000",
        forwardedProto: "https",
        host: "internal:4000",
        requestUrl: "http://internal:4000/auth/sso",
      })
      assert.strictEqual(prodLocalhost, "http://internal:4000")
    } finally {
      ;(process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv
      if (prevConsole !== undefined) process.env.CONSOLE_URL = prevConsole
      if (prevPubConsole !== undefined) process.env.NEXT_PUBLIC_CONSOLE_URL = prevPubConsole
      if (prevAg !== undefined) process.env.AG_PUBLIC_URL = prevAg
      if (prevCore !== undefined) process.env.PUBLIC_CORE_URL = prevCore
    }
  })

  test("routes /account on auth.example.com to profile.example.com/account", () => {
    const decision = resolveSubdomainRouteDecision({
      requestUrl: "https://auth.example.com/account?tab=security",
      requestHost: "auth.example.com",
      requestProto: "https",
      pathname: "/account",
      search: "?tab=security",
      isValidToken: true,
      isProtected: false,
      hasInteraction: false,
      hasOidcError: false,
      ...baseCfg,
    })
    assert.strictEqual(decision?.redirectTo, "https://profile.example.com/account?tab=security")
  })

  test("portal href helpers resolve cross-subdomain URLs only when separated", () => {
    const prev = {
      CONSOLE_URL: process.env.CONSOLE_URL,
      SIGNIN_URL: process.env.SIGNIN_URL,
      PROFILE_URL: process.env.PROFILE_URL,
    }
    try {
      delete process.env.CONSOLE_URL
      delete process.env.SIGNIN_URL
      delete process.env.PROFILE_URL
      assert.strictEqual(getProfilePortalHref("/account"), "/account")
      assert.strictEqual(getConsolePortalHref("/dashboard"), "/dashboard")
      assert.strictEqual(getSigninPortalHref("/login"), "/login")

      process.env.CONSOLE_URL = "https://auth.example.com"
      process.env.SIGNIN_URL = "https://signin.example.com"
      process.env.PROFILE_URL = "https://profile.example.com"
      assert.strictEqual(getProfilePortalHref("/account"), "https://profile.example.com/account")
      assert.strictEqual(getConsolePortalHref("/dashboard"), "https://auth.example.com/dashboard")
      assert.strictEqual(getSigninPortalHref("/login"), "https://signin.example.com/login")
    } finally {
      if (prev.CONSOLE_URL === undefined) delete process.env.CONSOLE_URL
      else process.env.CONSOLE_URL = prev.CONSOLE_URL
      if (prev.SIGNIN_URL === undefined) delete process.env.SIGNIN_URL
      else process.env.SIGNIN_URL = prev.SIGNIN_URL
      if (prev.PROFILE_URL === undefined) delete process.env.PROFILE_URL
      else process.env.PROFILE_URL = prev.PROFILE_URL
    }
  })
})
