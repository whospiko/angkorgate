import "server-only";

throw new Error(
  "@angkorgate/nextjs/server cannot be imported from a Client Component module. It should only be used from a Server Component, Route Handler, or Middleware."
);
