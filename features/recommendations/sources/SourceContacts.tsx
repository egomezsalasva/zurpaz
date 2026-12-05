import reco from "@/features/recommendations/recommendations.module.css";
import { EmailContactIcon } from "@/features/recommendations/sources/icons/EmailContactIcon";
import { GlobeContactIcon } from "@/features/recommendations/sources/icons/GlobeContactIcon";
import { LinkedInContactIcon } from "@/features/recommendations/sources/icons/LinkedInContactIcon";
import type { OpportunitySource } from "@/lib/recommendations/sources/recommendation-sources";

export function SourceContacts({ source }: { source: OpportunitySource }) {
  const person = source.contacts[0] ?? null;
  const hasContacts =
    Boolean(source.contactEmail) ||
    Boolean(source.contactFormUrl) ||
    Boolean(person);

  if (!hasContacts) return null;

  const personIsLinkedIn =
    person !== null &&
    (person.source === "linkedin" ||
      /linkedin\.com\/in\//i.test(person.profileUrl));

  return (
    <div className={reco.recoSourceContacts}>
      {source.contactEmail ? (
        <a
          className={reco.recoSourceContactLink}
          href={`mailto:${source.contactEmail}`}
        >
          <EmailContactIcon />
          <span>{source.contactEmail}</span>
        </a>
      ) : null}
      {source.contactFormUrl ? (
        <a
          className={reco.recoSourceContactLink}
          href={source.contactFormUrl}
          target="_blank"
          rel="noreferrer"
        >
          <GlobeContactIcon />
          <span>Contact form</span>
        </a>
      ) : null}
      {person ? (
        <a
          className={reco.recoSourceContactLink}
          href={person.profileUrl}
          target="_blank"
          rel="noreferrer"
        >
          {personIsLinkedIn ? <LinkedInContactIcon /> : <GlobeContactIcon />}
          <span>
            {person.name}
            {person.role ? ` · ${person.role}` : ""}
          </span>
        </a>
      ) : null}
    </div>
  );
}
