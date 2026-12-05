import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CreditsProvider } from "@/app/shell/credits-provider";
import { PromptRow } from "@/features/prompts/prompt-list/PromptRow";
import type { Prompt } from "@/lib/prompts/prompt-fields";

const basePrompt: Prompt = {
  id: "p1",
  text: "What are the best project management tools for remote teams?",
  country: "US",
  language: "en",
  active: true,
};

const meta = {
  title: "Prompts/PromptRow",
  component: PromptRow,
  decorators: [
    (Story) => (
      <CreditsProvider initial={{ balanceUsd: 5, startingBalanceUsd: 5 }}>
        <ul
          style={{ listStyle: "none", margin: 0, padding: 16, maxWidth: 560 }}
        >
          <Story />
        </ul>
      </CreditsProvider>
    ),
  ],
} satisfies Meta<typeof PromptRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Active: Story = {
  args: {
    prompt: basePrompt,
    activeCount: 1,
  },
};

export const Inactive: Story = {
  args: {
    prompt: { ...basePrompt, active: false },
    activeCount: 0,
  },
};
