import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  exchangeGitlabCode,
  gitlabRedirectUri,
  writeGitlabConnection,
} from "@/lib/gitlab/gitlab";
import {
  GITLAB_ENABLED,
  gitlabDisabledResponse,
} from "@/lib/gitlab/gitlab-feature";

const STATE_COOKIE = "gitlab_oauth_state";

export async function GET(request: Request) {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(STATE_COOKIE)?.value;
  cookieStore.delete(STATE_COOKIE);

  if (oauthError) {
    return NextResponse.redirect(
      new URL(
        `/settings/integrations?gitlab=error&reason=${encodeURIComponent(oauthError)}`,
        request.url,
      ),
    );
  }

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(
      new URL(
        "/settings/integrations?gitlab=error&reason=invalid_state",
        request.url,
      ),
    );
  }

  try {
    const connection = await exchangeGitlabCode({
      code,
      redirectUri: gitlabRedirectUri(request.url),
    });
    await writeGitlabConnection(connection);
    return NextResponse.redirect(
      new URL("/settings/integrations?gitlab=connected", request.url),
    );
  } catch {
    return NextResponse.redirect(
      new URL(
        "/settings/integrations?gitlab=error&reason=token_exchange",
        request.url,
      ),
    );
  }
}
