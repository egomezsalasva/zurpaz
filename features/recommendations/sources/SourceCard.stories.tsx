import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SourceCard } from "@/features/recommendations/sources/SourceCard";
import type { OpportunitySource } from "@/lib/recommendations/sources/recommendation-sources";

function source(
  partial: Partial<OpportunitySource> & Pick<OpportunitySource, "host">,
): OpportunitySource {
  return {
    competitorMentions: 3,
    competitors: ["Acme", "OtherCo"],
    brandMentions: 1,
    brandDomainHits: 0,
    exampleTitle: "Best tools for answer engine visibility",
    exampleUrl: `https://${partial.host}/article`,
    origins: ["run", "search"],
    contactEmail: null,
    contactFormUrl: null,
    contacts: [],
    ...partial,
  };
}

const meta = {
  title: "Recommendations/SourceCard",
  component: SourceCard,
  args: {
    busy: false,
    onDone: () => undefined,
    onClose: () => undefined,
  },
  decorators: [
    (Story) => (
      <ul style={{ listStyle: "none", margin: 0, padding: 0, maxWidth: 640 }}>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof SourceCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Basic: Story = {
  args: {
    source: source({ host: "example.com" }),
  },
};

export const WithContacts: Story = {
  args: {
    source: source({
      host: "press.example.com",
      contactEmail: "editors@press.example.com",
      contactFormUrl: "https://press.example.com/contact",
      contacts: [
        {
          name: "Alex Editor",
          role: "Senior Editor",
          profileUrl: "https://www.linkedin.com/in/alex-editor",
          source: "linkedin",
        },
      ],
    }),
  },
};

export const Archived: Story = {
  args: {
    source: source({ host: "closed.example.com", origins: ["search"] }),
    archivedStatus: "done",
    onDone: undefined,
    onClose: undefined,
  },
};
