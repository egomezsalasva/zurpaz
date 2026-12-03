import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  // Pending org sessions are treated as signed-out; task UI must stay public.
  "/session-tasks(.*)",
  // Marketing Request Access → Resend (no Clerk session).
  "/api/request-access",
  // Inngest authenticates with INNGEST_SIGNING_KEY, not Clerk.
  "/api/inngest",
  // Stripe authenticates with STRIPE_WEBHOOK_SECRET, not Clerk.
  "/api/stripe/webhook",
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
