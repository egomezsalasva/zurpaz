import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TaskCard } from "@/features/recommendations/action-plan/task/TaskCard";
import type { RecommendationTask } from "@/lib/overall-recommendation-fields";

function task(
  partial: Partial<RecommendationTask> &
    Pick<RecommendationTask, "id" | "title">,
): RecommendationTask {
  return {
    why: "Brand shows up rarely in answers for this prompt cluster.",
    action: "Publish a comparison page that cites primary sources.",
    priority: "high",
    category: "content",
    status: "open",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    sampleId: "sample-1",
    ...partial,
  };
}

const meta = {
  title: "Recommendations/TaskCard",
  component: TaskCard,
  args: {
    busy: false,
    gitlabConnected: true,
    onDone: () => undefined,
    onClose: () => undefined,
    onGitlab: () => undefined,
    onUnlinkGitlab: async () => true,
    onSave: async () => true,
  },
} satisfies Meta<typeof TaskCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {
  args: {
    task: task({ id: "1", title: "Ship comparison landing page" }),
  },
};

export const WithGitlabLink: Story = {
  args: {
    task: task({
      id: "2",
      title: "Fix docs crawl gaps",
      category: "docs",
      priority: "medium",
      gitlab: {
        projectId: 1,
        issueIid: 42,
        webUrl: "https://gitlab.com/example/project/-/issues/42",
      },
    }),
  },
};

export const GitlabDisconnected: Story = {
  args: {
    gitlabConnected: false,
    task: task({
      id: "3",
      title: "Refresh listing profiles",
      category: "listings",
    }),
  },
};
