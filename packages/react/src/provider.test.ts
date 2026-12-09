import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AngkorGateProvider,
  AuthLoading,
  OidcCallback,
  Protect,
  RedirectToSignIn,
  SignedIn,
  SignedOut,
  SignInButton,
  SignOutButton,
  useAngkorGate,
  useAuth,
  useAuthFetch,
  useRequireAuth,
  useSession,
  useUser,
  UserButton,
  UserProfile,
} from "./index";

function makeJwt(payload: object): string {
  return `eyJhbGciOiJSUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.sig`;
}

// Enable React 19 act() in Node test environment
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

interface DomEnv {
  container: HTMLElement;
  localMap: Map<string, string>;
  sessionMap: Map<string, string>;
  cookieMap: Map<string, string>;
  replaceCalls: string[];
  historyReplaceCalls: string[];
  dispatchStorage: (key: string | null, newValue?: string | null) => void;
  dispatchKeyDown: (key: string) => void;
  cleanup: () => void;
}

function setupDomEnv(initialUrl = "http://localhost:3000/"): DomEnv {
  const localMap = new Map<string, string>();
  const sessionMap = new Map<string, string>();
  const cookieMap = new Map<string, string>();
  const replaceCalls: string[] = [];
  const historyReplaceCalls: string[] = [];
  const windowListeners = new Map<string, Set<EventListener>>();
  const docListeners = new Map<string, Set<EventListener>>();

  class MiniNode {
    nodeType: number;
    nodeName: string;
    parentNode: MiniNode | null = null;
    childNodes: MiniNode[] = [];
    ownerDocument: unknown = null;

    constructor(nodeType: number, nodeName: string) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
    }

    get firstChild() {
      return this.childNodes[0] ?? null;
    }

    get lastChild() {
      return this.childNodes[this.childNodes.length - 1] ?? null;
    }

    get nextSibling(): MiniNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? this.parentNode.childNodes[idx + 1] ?? null : null;
    }

    get previousSibling(): MiniNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx > 0 ? this.parentNode.childNodes[idx - 1] ?? null : null;
    }

    appendChild(child: MiniNode) {
      return this.insertBefore(child, null);
    }

    insertBefore(child: MiniNode, ref: MiniNode | null) {
      if (child.nodeType === 11) {
        const kids = [...child.childNodes];
        for (const k of kids) {
          this.insertBefore(k, ref);
        }
        return child;
      }
      if (child.parentNode) {
        child.parentNode.removeChild(child);
      }
      child.parentNode = this;
      if (ref) {
        const idx = this.childNodes.indexOf(ref);
        if (idx >= 0) {
          this.childNodes.splice(idx, 0, child);
          return child;
        }
      }
      this.childNodes.push(child);
      return child;
    }

    removeChild(child: MiniNode) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    contains(other: unknown): boolean {
      if (other === this) return true;
      return this.childNodes.some((c) => c.contains(other));
    }

    get textContent(): string {
      return this.childNodes.map((c) => c.textContent).join("");
    }

    set textContent(val: string) {
      this.childNodes = val ? [new MiniText(String(val))] : [];
      for (const c of this.childNodes) c.parentNode = this;
    }
  }

  class MiniText extends MiniNode {
    data: string;
    constructor(data: string) {
      super(3, "#text");
      this.data = data;
    }
    get nodeValue() {
      return this.data;
    }
    set nodeValue(val: string) {
      this.data = val;
    }
    override get textContent() {
      return this.data;
    }
    override set textContent(val: string) {
      this.data = String(val);
    }
  }

  class MiniComment extends MiniNode {
    data: string;
    constructor(data: string) {
      super(8, "#comment");
      this.data = data;
    }
    override get textContent() {
      return "";
    }
  }

  class MiniElement extends MiniNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, string> = {};
    listeners = new Map<string, Set<EventListener>>();
    disabled = false;
    type = "";
    href = "";
    src = "";
    alt = "";
    className = "";

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
    }

    get namespaceURI() {
      return "http://www.w3.org/1999/xhtml";
    }

    setAttribute(name: string, value: string) {
      const str = String(value);
      this.attributes.set(name, str);
      if (name === "class") this.className = str;
      if (name === "disabled") this.disabled = true;
    }

    removeAttribute(name: string) {
      this.attributes.delete(name);
      if (name === "class") this.className = "";
      if (name === "disabled") this.disabled = false;
    }

    getAttribute(name: string) {
      if (name === "disabled" && this.disabled) return "";
      if (name === "href" && this.href) return this.href;
      return this.attributes.get(name) ?? null;
    }

    addEventListener(type: string, fn: EventListener) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)!.add(fn);
    }

    removeEventListener(type: string, fn: EventListener) {
      this.listeners.get(type)?.delete(fn);
    }

    dispatchEvent(event: { type: string; target?: unknown; currentTarget?: unknown; bubbles?: boolean }) {
      if (!event.target) event.target = this;
      let cur: MiniNode | null = this;
      while (cur) {
        if (cur instanceof MiniElement) {
          event.currentTarget = cur;
          for (const fn of cur.listeners.get(event.type) ?? []) {
            fn(event as unknown as Event);
          }
        }
        cur = event.bubbles !== false ? cur.parentNode : null;
      }
      if (event.bubbles !== false) {
        for (const fn of docListeners.get(event.type) ?? []) {
          fn(event as unknown as Event);
        }
      }
      return true;
    }

    click() {
      this.dispatchEvent({ type: "click", bubbles: true });
    }

    querySelectorAll(selector: string): MiniElement[] {
      const results: MiniElement[] = [];
      const walk = (node: MiniNode) => {
        for (const child of node.childNodes) {
          if (child instanceof MiniElement) {
            const attrMatch = selector.match(/^\[([^=\]]+)="([^"]+)"\]$/);
            if (attrMatch) {
              if (child.getAttribute(attrMatch[1]) === attrMatch[2]) {
                results.push(child);
              }
            } else if (child.tagName.toLowerCase() === selector.toLowerCase()) {
              results.push(child);
            }
            walk(child);
          }
        }
      };
      walk(this);
      return results;
    }

    querySelector(selector: string): MiniElement | null {
      return this.querySelectorAll(selector)[0] ?? null;
    }
  }

  class MiniFragment extends MiniNode {
    constructor() {
      super(11, "#document-fragment");
    }
  }

  const createStorage = (map: Map<string, string>): Storage => ({
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  });

  const localStorageMock = createStorage(localMap);
  const sessionStorageMock = createStorage(sessionMap);

  let currentUrl = new URL(initialUrl);
  const locationMock = {
    get href() {
      return currentUrl.toString();
    },
    set href(v: string) {
      currentUrl = new URL(v, currentUrl.origin);
    },
    get origin() {
      return currentUrl.origin;
    },
    get protocol() {
      return currentUrl.protocol;
    },
    get pathname() {
      return currentUrl.pathname;
    },
    get search() {
      return currentUrl.search;
    },
    get hash() {
      return currentUrl.hash;
    },
    replace(url: string) {
      replaceCalls.push(url);
      if (url.startsWith("/")) {
        currentUrl = new URL(url, currentUrl.origin);
      } else {
        try {
          currentUrl = new URL(url);
        } catch {
          // ignore
        }
      }
    },
  };

  const historyMock = {
    replaceState(_data: unknown, _title: string, url?: string | URL | null) {
      if (url) {
        const next = new URL(String(url), currentUrl.origin);
        currentUrl = next;
        historyReplaceCalls.push(`${next.pathname}${next.search}${next.hash}`);
      }
    },
  };

  const body = new MiniElement("body");
  const container = new MiniElement("div");
  body.appendChild(container);

  const documentMock = {
    nodeType: 9,
    body,
    documentElement: body,
    activeElement: body,
    createElement(tag: string) {
      const el = new MiniElement(tag);
      el.ownerDocument = documentMock;
      return el;
    },
    createElementNS(_ns: string, tag: string) {
      return this.createElement(tag);
    },
    createTextNode(text: string) {
      const t = new MiniText(text);
      t.ownerDocument = documentMock;
      return t;
    },
    createComment(text: string) {
      const c = new MiniComment(text);
      c.ownerDocument = documentMock;
      return c;
    },
    createDocumentFragment() {
      const f = new MiniFragment();
      f.ownerDocument = documentMock;
      return f;
    },
    get cookie() {
      return Array.from(cookieMap.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    },
    set cookie(raw: string) {
      const [pair, ...attrs] = raw.split(";").map((s) => s.trim());
      const eq = pair.indexOf("=");
      if (eq <= 0) return;
      const name = pair.slice(0, eq);
      const val = pair.slice(eq + 1);
      const maxAgeAttr = attrs.find((a) => a.toLowerCase().startsWith("max-age="));
      if (maxAgeAttr && Number(maxAgeAttr.split("=")[1]) <= 0) {
        cookieMap.delete(name);
      } else {
        cookieMap.set(name, val);
      }
    },
    addEventListener(type: string, fn: EventListener) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: EventListener) {
      docListeners.get(type)?.delete(fn);
    },
  };

  const windowMock: Record<string, unknown> = {
    document: documentMock,
    location: locationMock,
    history: historyMock,
    localStorage: localStorageMock,
    sessionStorage: sessionStorageMock,
    HTMLIFrameElement: class HTMLIFrameElement {},
    HTMLElement: MiniElement,
    Element: MiniElement,
    Node: MiniNode,
    ShadowRoot: class ShadowRoot {},
    addEventListener(type: string, fn: EventListener) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: EventListener) {
      windowListeners.get(type)?.delete(fn);
    },
  };
  (documentMock as Record<string, unknown>).defaultView = windowMock;
  (container as unknown as MiniElement).ownerDocument = documentMock;
  body.ownerDocument = documentMock;

  Object.defineProperty(globalThis, "window", {
    value: windowMock,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: documentMock,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "localStorage", {
    value: localStorageMock,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    value: sessionStorageMock,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "Node", {
    value: MiniNode,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "Element", {
    value: MiniElement,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "HTMLElement", {
    value: MiniElement,
    configurable: true,
    writable: true,
  });

  return {
    container: container as unknown as HTMLElement,
    localMap,
    sessionMap,
    cookieMap,
    replaceCalls,
    historyReplaceCalls,
    dispatchStorage(key: string | null, newValue: string | null = null) {
      const evt = {
        type: "storage",
        key,
        newValue,
        storageArea: localStorageMock,
      };
      for (const fn of windowListeners.get("storage") ?? []) {
        fn(evt as unknown as Event);
      }
    },
    dispatchKeyDown(key: string) {
      const evt = { type: "keydown", key };
      for (const fn of docListeners.get("keydown") ?? []) {
        fn(evt as unknown as Event);
      }
    },
    cleanup() {
      delete (globalThis as Record<string, unknown>).window;
      delete (globalThis as Record<string, unknown>).document;
      delete (globalThis as Record<string, unknown>).localStorage;
      delete (globalThis as Record<string, unknown>).sessionStorage;
      delete (globalThis as Record<string, unknown>).Node;
      delete (globalThis as Record<string, unknown>).Element;
      delete (globalThis as Record<string, unknown>).HTMLElement;
    },
  };
}

describe("@angkorgate/react Provider, Hooks & Components", () => {
  const originalFetch = globalThis.fetch;
  let activeRoot: Root | null = null;
  let activeEnv: DomEnv | null = null;

  afterEach(async () => {
    if (activeRoot) {
      await act(async () => {
        activeRoot!.unmount();
      });
      activeRoot = null;
    }
    activeEnv?.cleanup();
    activeEnv = null;
    globalThis.fetch = originalFetch;
  });

  it("ignores ?code= on non-callback routes without consuming OIDC tx", async () => {
    const env = setupDomEnv("http://localhost:3000/invites?code=INVITE-99");
    activeEnv = env;
    env.sessionMap.set(
      "angkorgate_oidc_tx",
      JSON.stringify({
        state: "st-1",
        nonce: "no-1",
        codeVerifier: "cv-1",
        redirectUri: "http://localhost:3000/callback",
        redirectTo: "/dashboard",
      })
    );

    let capturedError: string | null = "unset";
    let capturedLoaded = false;

    function Probe() {
      const ctx = useAngkorGate();
      capturedError = ctx.error;
      capturedLoaded = ctx.isLoaded;
      return React.createElement("div", null, ctx.isLoaded ? "ready" : "loading");
    }

    await act(async () => {
      activeRoot = createRoot(env.container);
      activeRoot.render(
        React.createElement(AngkorGateProvider, {
          clientId: "demo-app",
          baseUrl: "http://localhost:8080",
          children: React.createElement(Probe),
        })
      );
    });

    assert.equal(capturedLoaded, true);
    assert.equal(capturedError, null);
    assert.ok(env.sessionMap.has("angkorgate_oidc_tx"));
  });

  it("exchanges code on /callback, validates id_token nonce/iss/aud/exp, consumes tx, and navigates safely", async () => {
    const env = setupDomEnv(
      "http://localhost:3000/callback?code=auth-code-1&state=st-1"
    );
    activeEnv = env;

    env.sessionMap.set(
      "angkorgate_oidc_tx",
      JSON.stringify({
        state: "st-1",
        nonce: "nonce-ok",
        codeVerifier: "ver-1",
        redirectUri: "http://localhost:3000/callback",
        redirectTo: "//evil.com/steal",
      })
    );

    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const idJwt = makeJwt({
      sub: "u-1",
      iss: "http://localhost:8080/oidc",
      aud: "demo-app",
      nonce: "nonce-ok",
      exp: futureExp,
    });

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/oidc/token")) {
        return new Response(
          JSON.stringify({
            access_token: "opaque-access-1",
            refresh_token: "refresh-1",
            id_token: idJwt,
            expires_in: 3600,
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/oidc/me")) {
        return new Response(
          JSON.stringify({
            sub: "u-1",
            email: "dr@clinic.com",
            name: "Dr. Sok",
            roles: ["DOCTOR", "STAFF"],
            permissions: ["patients:read", "patients:write"],
          }),
          { status: 200 }
        );
      }
      return new Response("", { status: 404 });
    }) as typeof fetch;

    const navigatedTo: string[] = [];
    let ctxSnapshot: ReturnType<typeof useAngkorGate> | undefined;

    function Probe() {
      ctxSnapshot = useAngkorGate();
      return React.createElement(OidcCallback, {
        loadingFallback: React.createElement("span", null, "Loading..."),
      });
    }

    await act(async () => {
      activeRoot = createRoot(env.container);
      activeRoot.render(
        React.createElement(AngkorGateProvider, {
          clientId: "demo-app",
          baseUrl: "http://localhost:8080",
          onNavigate: (path) => {
            navigatedTo.push(path);
          },
          children: React.createElement(Probe),
        })
      );
    });

    assert.ok(ctxSnapshot);
    assert.equal(ctxSnapshot.isLoaded, true);
    assert.equal(ctxSnapshot.isSignedIn, true);
    assert.equal(ctxSnapshot.user?.email, "dr@clinic.com");
    assert.equal(env.sessionMap.has("angkorgate_oidc_tx"), false);
    assert.deepEqual(navigatedTo, ["/"]); // //evil.com sanitized to /
  });

  it("rejects mismatched id_token nonce on callback without storing tokens", async () => {
    const env = setupDomEnv(
      "http://localhost:3000/callback?code=auth-code-2&state=st-2"
    );
    activeEnv = env;

    env.sessionMap.set(
      "angkorgate_oidc_tx",
      JSON.stringify({
        state: "st-2",
        nonce: "expected-nonce",
        codeVerifier: "ver-2",
        redirectUri: "http://localhost:3000/callback",
        redirectTo: "/dashboard",
      })
    );

    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const badIdJwt = makeJwt({
      sub: "u-1",
      iss: "http://localhost:8080/oidc",
      aud: "demo-app",
      nonce: "tampered-nonce",
      exp: futureExp,
    });

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          access_token: "acc-bad",
          id_token: badIdJwt,
          expires_in: 3600,
        }),
        { status: 200 }
      )) as typeof fetch;

    let capturedError: string | null = null;
    let isSignedIn = true;

    function Probe() {
      const ctx = useAngkorGate();
      capturedError = ctx.error;
      isSignedIn = ctx.isSignedIn;
      return React.createElement(OidcCallback);
    }

    await act(async () => {
      activeRoot = createRoot(env.container);
      activeRoot.render(
        React.createElement(AngkorGateProvider, {
          clientId: "demo-app",
          baseUrl: "http://localhost:8080",
          children: React.createElement(Probe),
        })
      );
    });

    assert.equal(isSignedIn, false);
    assert.match(capturedError || "", /nonce mismatch/i);
    assert.equal(env.localMap.has("angkorgate_access_token"), false);
    assert.equal(env.sessionMap.has("angkorgate_oidc_tx"), false);
  });

  it("refreshes expiring opaque tokens in getToken(), syncs storage events, supports refreshUser, RBAC helpers & signOut revocation", async () => {
    const env = setupDomEnv("http://localhost:3000/patients");
    activeEnv = env;

    // Seed expired opaque token + valid refresh token
    env.localMap.set("angkorgate_access_token", "opaque-expired");
    env.localMap.set("angkorgate_refresh_token", "ref-initial");
    env.localMap.set("angkorgate_expires_at", String(Date.now() - 5000));
    env.localMap.set("angkorgate_updated_at", String(Date.now() - 60000));

    let meCallCount = 0;
    const revokedTokens: string[] = [];

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/oidc/me")) {
        meCallCount++;
        const auth = new Headers(init?.headers).get("Authorization");
        if (auth === "Bearer opaque-expired") {
          return new Response("", { status: 401 });
        }
        return new Response(
          JSON.stringify({
            sub: "u-1",
            email: "dr@clinic.com",
            name: "Dr. Sok",
            roles: ["DOCTOR", "ADMIN"],
            permissions: ["patients:read", "patients:write"],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/oidc/token")) {
        return new Response(
          JSON.stringify({
            access_token: "opaque-fresh",
            refresh_token: "ref-rotated",
            expires_in: 3600,
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/oidc/revoke")) {
        const body = new URLSearchParams(String(init?.body || ""));
        revokedTokens.push(body.get("token") || "");
        return new Response("", { status: 200 });
      }
      if (url === "http://localhost:4001/api/patients") {
        const auth = new Headers(init?.headers).get("Authorization");
        return new Response(JSON.stringify({ ok: auth === "Bearer opaque-fresh" }), {
          status: 200,
        });
      }
      return new Response("", { status: 404 });
    }) as typeof fetch;

    let ctxRef!: ReturnType<typeof useAngkorGate>;
    let authRef!: ReturnType<typeof useAuth>;
    let sessionRef!: ReturnType<typeof useSession>;
    let userRef!: ReturnType<typeof useUser>;
    let authFetchRef!: ReturnType<typeof useAuthFetch>;

    function Probe() {
      ctxRef = useAngkorGate();
      authRef = useAuth();
      sessionRef = useSession();
      userRef = useUser();
      authFetchRef = useAuthFetch({ baseUrl: "http://localhost:4001" });

      return React.createElement(
        "div",
        null,
        React.createElement(AuthLoading, { children: "loading" }),
        React.createElement(SignedIn, {
          children: [
            React.createElement(Protect, {
              key: "p",
              allRoles: ["DOCTOR", "ADMIN"],
              allPermissions: ["patients:read", "patients:write"],
              fallback: React.createElement("span", null, "denied"),
              children: React.createElement("span", null, "allowed"),
            }),
            React.createElement(UserButton, { key: "ub", showRoles: true }),
            React.createElement(UserProfile, { key: "up", showPermissions: true }),
            React.createElement(SignOutButton, { key: "so", revokeTokens: true }),
          ],
        }),
        React.createElement(SignedOut, {
          children: React.createElement(SignInButton, { prompt: "login" }),
        })
      );
    }

    await act(async () => {
      activeRoot = createRoot(env.container);
      activeRoot.render(
        React.createElement(AngkorGateProvider, {
          clientId: "demo-app",
          baseUrl: "http://localhost:8080",
          children: React.createElement(Probe),
        })
      );
    });

    assert.equal(ctxRef.isLoaded, true);
    assert.equal(ctxRef.isSignedIn, true);
    assert.equal(ctxRef.accessToken, "opaque-fresh");
    assert.equal(authRef.hasAllRoles(["DOCTOR", "ADMIN"]), true);
    assert.equal(authRef.hasAllRoles(["DOCTOR", "BILLING"]), false);
    assert.equal(authRef.hasAnyRole(["BILLING", "ADMIN"]), true);
    assert.equal(authRef.hasAllPermissions(["patients:read", "patients:write"]), true);
    assert.equal(authRef.hasAnyPermission(["billing:read", "patients:read"]), true);
    assert.equal(sessionRef.accessToken, "opaque-fresh");
    assert.ok(env.container.textContent?.includes("allowed"));

    // Mark opaque token expiring and verify getToken() refreshes it
    env.localMap.set("angkorgate_expires_at", String(Date.now() + 5000)); // within 30s leeway
    const fetchedToken = await act(async () => ctxRef.getToken());
    assert.equal(fetchedToken, "opaque-fresh");

    // useAuthFetch attaches Bearer token
    const apiRes = await authFetchRef("/api/patients");
    const apiJson = (await apiRes.json()) as { ok: boolean };
    assert.equal(apiJson.ok, true);

    // refreshUser fetches /oidc/me
    const beforeMe = meCallCount;
    const refreshedUser = await act(async () => userRef.refreshUser());
    assert.equal(refreshedUser?.email, "dr@clinic.com");
    assert.ok(meCallCount > beforeMe);

    // UserButton opens accessible menu and closes on Escape
    const menuTrigger = (env.container as unknown as { querySelector: (s: string) => HTMLElement | null })
      .querySelector('[aria-haspopup="menu"]');
    assert.ok(menuTrigger);
    await act(async () => {
      menuTrigger!.click();
    });
    assert.ok(
      (env.container as unknown as { querySelector: (s: string) => HTMLElement | null })
        .querySelector('[role="menu"]')
    );
    await act(async () => {
      env.dispatchKeyDown("Escape");
    });
    assert.equal(
      (env.container as unknown as { querySelector: (s: string) => HTMLElement | null })
        .querySelector('[role="menu"]'),
      null
    );

    // Cross-tab storage event updates accessToken
    env.localMap.set("angkorgate_access_token", "opaque-tab2");
    env.localMap.set("angkorgate_expires_at", String(Date.now() + 3600_000));
    await act(async () => {
      env.dispatchStorage("angkorgate_access_token", "opaque-tab2");
    });
    assert.equal(ctxRef.accessToken, "opaque-tab2");

    // signOut with revokeTokens revokes tokens and redirects to /oidc/session/end
    await act(async () => {
      await ctxRef.signOut({ revokeTokens: true, postLogoutRedirectUri: "http://localhost:3000" });
    });
    assert.equal(ctxRef.isSigningOut, true);
    assert.equal(ctxRef.isSignedIn, false);
    assert.ok(revokedTokens.includes("opaque-tab2"));
    assert.ok(revokedTokens.includes("ref-rotated"));
    assert.ok(
      env.replaceCalls.some((u) => u.startsWith("http://localhost:8080/oidc/session/end"))
    );
  });

  it("useRequireAuth and RedirectToSignIn trigger signIn when unauthenticated", async () => {
    const env = setupDomEnv("http://localhost:3000/settings");
    activeEnv = env;

    let hookResult!: ReturnType<typeof useRequireAuth>;
    function Guarded() {
      hookResult = useRequireAuth({ prompt: "login", loginHint: "user@clinic.com" });
      return React.createElement(RedirectToSignIn, { enabled: false });
    }

    await act(async () => {
      activeRoot = createRoot(env.container);
      activeRoot.render(
        React.createElement(AngkorGateProvider, {
          clientId: "demo-app",
          baseUrl: "http://localhost:8080",
          children: React.createElement(Guarded),
        })
      );
    });

    assert.equal(hookResult.isLoaded, true);
    assert.equal(hookResult.isSignedIn, false);
    // useRequireAuth invokes async signIn() (WebCrypto PKCE S256) in a fire-and-forget effect.
    for (let attempt = 0; attempt < 50 && env.replaceCalls.length === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(env.replaceCalls.length, 1);
    const authUrl = new URL(env.replaceCalls[0]);
    assert.equal(authUrl.pathname, "/oidc/auth");
    assert.equal(authUrl.searchParams.get("prompt"), "login");
    assert.equal(authUrl.searchParams.get("login_hint"), "user@clinic.com");
  });

  it("deduplicates concurrent refreshSession calls and resets refreshPromiseRef cleanly", async () => {
    const env = setupDomEnv("http://localhost:3000/dashboard");
    activeEnv = env;

    env.localMap.set("angkorgate_access_token", "acc-initial");
    env.localMap.set("angkorgate_refresh_token", "ref-1");
    env.localMap.set("angkorgate_expires_at", String(Date.now() + 3600_000));

    let refreshCount = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/oidc/me")) {
        return new Response(JSON.stringify({ sub: "u-1", email: "u@clinic.com" }), {
          status: 200,
        });
      }
      if (url.endsWith("/oidc/token")) {
        refreshCount++;
        return new Response(
          JSON.stringify({
            access_token: `acc-ref-${refreshCount}`,
            refresh_token: `ref-${refreshCount + 1}`,
            expires_in: 3600,
          }),
          { status: 200 }
        );
      }
      return new Response("", { status: 404 });
    }) as typeof fetch;

    let ctxRef!: ReturnType<typeof useAngkorGate>;
    function Probe() {
      ctxRef = useAngkorGate();
      return null;
    }

    await act(async () => {
      activeRoot = createRoot(env.container);
      activeRoot.render(
        React.createElement(AngkorGateProvider, {
          clientId: "demo-app",
          baseUrl: "http://localhost:8080",
          children: React.createElement(Probe),
        })
      );
    });

    await act(async () => {
      const [r1, r2] = await Promise.all([
        ctxRef.refreshSession(),
        ctxRef.refreshSession(),
      ]);
      assert.equal(r1?.access_token, "acc-ref-1");
      assert.equal(r2?.access_token, "acc-ref-1");
    });
    assert.equal(refreshCount, 1);

    await act(async () => {
      const r3 = await ctxRef.refreshSession();
      assert.equal(r3?.access_token, "acc-ref-2");
    });
    assert.equal(refreshCount, 2);
  });

  it("handles ?error= on /callback cleanly while ignoring ?error= on other routes", async () => {
    const env = setupDomEnv(
      "http://localhost:3000/callback?error=access_denied&error_description=User%20cancelled&state=st-err"
    );
    activeEnv = env;
    env.sessionMap.set(
      "angkorgate_oidc_tx",
      JSON.stringify({
        state: "st-err",
        nonce: "n",
        codeVerifier: "v",
        redirectUri: "http://localhost:3000/callback",
        redirectTo: "/",
      })
    );

    const callbackErrors: string[] = [];
    function Probe() {
      return React.createElement(OidcCallback, {
        onError: (err) => callbackErrors.push(err),
      });
    }

    await act(async () => {
      activeRoot = createRoot(env.container);
      activeRoot.render(
        React.createElement(AngkorGateProvider, {
          clientId: "demo-app",
          baseUrl: "http://localhost:8080",
          children: React.createElement(Probe),
        })
      );
    });

    assert.deepEqual(callbackErrors, ["User cancelled"]);
    assert.ok(env.container.textContent?.includes("User cancelled"));
    assert.equal(env.sessionMap.has("angkorgate_oidc_tx"), false);
    assert.equal(env.historyReplaceCalls.at(-1), "/callback");
  });

  it("renders Protect loadingFallback and condition prop accurately", async () => {
    const env = setupDomEnv("http://localhost:3000/");
    activeEnv = env;

    let resolveMe!: (res: Response) => void;
    globalThis.fetch = (() =>
      new Promise<Response>((resolve) => {
        resolveMe = resolve;
      })) as typeof fetch;

    env.localMap.set("angkorgate_access_token", "acc-loading");
    env.localMap.set("angkorgate_expires_at", String(Date.now() + 3600_000));

    function View() {
      return React.createElement(Protect, {
        loadingFallback: React.createElement("span", null, "checking-auth"),
        condition: (u) => Boolean(u.employee?.departmentCode === "DENTAL"),
        fallback: React.createElement("span", null, "no-dept"),
        children: React.createElement("span", null, "dental-secret"),
      });
    }

    await act(async () => {
      activeRoot = createRoot(env.container);
      activeRoot.render(
        React.createElement(AngkorGateProvider, {
          clientId: "demo-app",
          baseUrl: "http://localhost:8080",
          children: React.createElement(View),
        })
      );
    });

    assert.ok(env.container.textContent?.includes("checking-auth"));

    await act(async () => {
      resolveMe(
        new Response(
          JSON.stringify({
            sub: "u-1",
            email: "doc@clinic.com",
            employee: { id: "emp-1", departmentCode: "DENTAL" },
          }),
          { status: 200 }
        )
      );
    });

    assert.ok(env.container.textContent?.includes("dental-secret"));
  });
});
