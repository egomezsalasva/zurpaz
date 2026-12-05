"use client";

import { useState } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import account from "@/features/account/account.module.css";
import { PersonIcon } from "@/features/shared/icons/PersonIcon";
import shared from "@/features/shared/shared.module.css";
import type { OrgMember } from "@/lib/workspace/org-members";

export function Organization({
  companyName,
  members,
}: {
  companyName: string;
  members: OrgMember[];
}) {
  const [inviteEmail, setInviteEmail] = useState("");
  const label = companyName.trim() || "Your organization";

  return (
    <div className={styles.stack}>
      <section className={styles.tagSection}>
        <h2>Organization</h2>
        <p className={account.orgName}>{label}</p>
      </section>

      <section className={styles.tagSection}>
        <h2>Team</h2>
        {members.length === 0 ? (
          <p className={styles.summary}>No team members yet.</p>
        ) : (
          <ul className={account.memberList}>
            {members.map((member) => {
              const showEmail =
                Boolean(member.email) &&
                member.email.toLowerCase() !== member.name.toLowerCase();
              return (
                <li key={member.membershipId} className={account.memberRow}>
                  <span className={account.memberAvatar} aria-hidden="true">
                    <PersonIcon size={28} />
                  </span>
                  <div className={account.memberBody}>
                    <p className={account.memberName}>{member.name}</p>
                    {showEmail ? (
                      <p className={account.memberEmail}>{member.email}</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={styles.tagSection}>
        <h2>Invite a company</h2>
        <p className={styles.summary}>
          Send an invite so another company can try Zurpaz. They receive $5 in
          credit. Coming soon.
        </p>
        <div className={account.inviteRow}>
          <label className={account.inviteField}>
            <span className={account.inviteLabel}>Work email</span>
            <input
              type="email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="name@company.com"
              disabled
              aria-disabled="true"
            />
          </label>
          <button
            type="button"
            className={shared.modalPrimary}
            disabled
            title="Coming soon"
          >
            Send invite · Coming soon
          </button>
        </div>
      </section>
    </div>
  );
}
