/** Former competitor discovery query (Travel Rule vertical). */
export function discoveryQuery(competitor: string): string {
  return `List websites, directories, reviews, and articles that mention "${competitor}" Travel Rule or crypto compliance. Prefer third-party pages, not ${competitor}'s own site.`;
}
