import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getGitlabAppConfig,
  gitlabAuthorizeUrl,
  gitlabRedirectUri,
} from "@/lib/gitlab/gitlab";
import {
  GITLAB_ENABLED,
  gitlabDisabledResponse,
} from "@/lib/gitlab/gitlab-feature";

const STATE_COOKIE = "gitlab_oauth_state";

export async function GET(request: Request) {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();

  const config = getGitlabAppConfig();
  if (!config) {
    return NextResponse.redirect(
      new URL(
        "/settings/integrations?gitlab=error&reason=not_configured",
        request.url,
      ),
    );
  }

  const state = randomBytes(24).toString("hex");
  const cookieStore = await cookies();
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 10,
  });

  const redirectUri = gitlabRedirectUri(request.url);
  const authorizeUrl = gitlabAuthorizeUrl({
    applicationId: config.applicationId,
    redirectUri,
    state,
  });

  return NextResponse.redirect(authorizeUrl);
}
