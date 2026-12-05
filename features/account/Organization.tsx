"use client";

import { useState } from "react";
import account from "@/features/account/account.module.css";
import settings from "@/features/settings/settings.module.css";
import { PersonIcon } from "@/features/shared/icons/PersonIcon";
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
    <div className={settings.brandStack}>
      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h2 className={settings.cardTitle}>Organization</h2>
          <p className={settings.cardCopy}>
            Your company workspace and shared settings.
          </p>
        </div>
        <div className={settings.cardBody}>
          <article className={settings.nestedCard}>
            <div className={settings.modelCardHeader}>
              <p className={account.orgName}>{label}</p>
            </div>
          </article>
        </div>
      </section>

      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h2 className={settings.cardTitle}>Team</h2>
          <p className={settings.cardCopy}>
            People with access to this organization.
          </p>
        </div>
        <div className={settings.cardBody}>
          {members.length === 0 ? (
            <p className={settings.cardEmpty}>No team members yet.</p>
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
        </div>
      </section>

      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h2 className={settings.cardTitle}>Invite a company</h2>
          <p className={settings.cardCopy}>
            Send an invite so another company can try Zurpaz. They receive $5 in
            credit. Coming soon.
          </p>
        </div>
        <div className={settings.cardBody}>
          <label className={account.inviteField}>
            <span className={account.inviteLabel}>Work email</span>
            <input
              className={settings.companyRowInput}
              type="email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="name@company.com"
              disabled
              aria-disabled="true"
            />
          </label>
        </div>
        <div className={settings.cardFooter}>
          <button
            type="button"
            className={settings.cardAction}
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
