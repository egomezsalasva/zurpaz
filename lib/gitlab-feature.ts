/**
 * GitLab is parked: OAuth tokens + 30s sync were a security/Neon-transfer risk.
 * Flip to true after a dedicated review; libs/schema stay in place.
 */
export const GITLAB_ENABLED = false;

export function gitlabDisabledResponse(): Response {
  return Response.json(
    { error: "GitLab integration is temporarily unavailable." },
    { status: 404 },
  );
}
