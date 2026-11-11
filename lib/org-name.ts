/** Temporary org label until onboarding sets the company name. */
export function temporaryOrgName(username: string | null | undefined): string {
  const value = username?.trim();
  return value ? `${value} org` : "Workspace";
}

/** True for Clerk placeholders like "Workspace" or "{username} org". */
export function isTemporaryOrgName(name: string | null | undefined): boolean {
  const value = name?.trim();
  if (!value) return true;
  if (value === "Workspace") return true;
  return / org$/i.test(value);
}
