---
name: Clerk Auth setup
description: Clerk provisioned for Flush Flow; key API differences in v6 and guest mode pattern.
---

## Status
Replit-managed Clerk provisioned (appId: app_3F76cBBFQqxoktiYU0eDyB5m1A9). Secrets set: CLERK_SECRET_KEY, CLERK_PUBLISHABLE_KEY, VITE_CLERK_PUBLISHABLE_KEY.

## Key v6 API difference
`signIn.authenticateWithRedirect()` does NOT exist on `SignInFutureResource` in @clerk/react v6. To start OAuth from a custom landing page, navigate to `/sign-in` route — the Clerk `<SignIn>` component handles the social OAuth flow from there.

**Why:** Clerk v6 changed the sign-in resource API. The old `authenticateWithRedirect` was removed or moved.

**How to apply:** Landing page Google/Apple buttons → `navigate("/sign-in")` via wouter. `/sign-in/*?` route has `<SignIn routing="path" path={basePath+"/sign-in"} />`.

## Guest mode
`localStorage.setItem("flushflow_guest", "true")` for guest mode. `AppContent` in App.tsx checks `isSignedIn || guestMode`. Sign-in clears the guest key via `useEffect` on `isSignedIn`.

## Tailwind v4 + Clerk
- `@layer theme, base, clerk, components, utilities;` must come BEFORE `@import "tailwindcss"` in index.css
- `tailwindcss({ optimize: false })` required in vite.config.ts to prevent prod CSS reordering
