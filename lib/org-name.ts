/** Temporary Clerk org label until onboarding sets the company name. */
export function temporaryOrgName(username: string | null | undefined): string {
  const value = username?.trim();
  return value ? `${value} org` : "Workspace";
}
