import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ChartFrame } from "@/features/shared/chart/ChartFrame";
import { DOT_RADIUS } from "@/features/shared/chart/chart-math";

function DemoChart() {
  const points = [
    { x: 0.15, y: 40 },
    { x: 0.4, y: 62 },
    { x: 0.65, y: 55 },
    { x: 0.85, y: 78 },
  ];

  return (
    <ChartFrame
      ariaLabel="Demo chart frame"
      height={220}
      yMin={0}
      yMax={100}
      tip={null}
    >
      {({ padLeft, padTop, innerWidth, innerHeight, styles }) => {
        const path = points
          .map((point, index) => {
            const x = padLeft + point.x * innerWidth;
            const y = padTop + ((100 - point.y) / 100) * innerHeight;
            return `${index === 0 ? "M" : "L"}${x} ${y}`;
          })
          .join(" ");
        return (
          <>
            <path d={path} fill="none" stroke="#2f6fed" strokeWidth={2} />
            {points.map((point) => {
              const x = padLeft + point.x * innerWidth;
              const y = padTop + ((100 - point.y) / 100) * innerHeight;
              return (
                <circle
                  key={`${point.x}-${point.y}`}
                  className={styles.hit}
                  cx={x}
                  cy={y}
                  r={DOT_RADIUS}
                  fill="#2f6fed"
                />
              );
            })}
          </>
        );
      }}
    </ChartFrame>
  );
}

const meta = {
  title: "Shared/ChartFrame",
  component: DemoChart,
} satisfies Meta<typeof DemoChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyRange: Story = {};
