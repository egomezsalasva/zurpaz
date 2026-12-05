import type { Preview } from "@storybook/nextjs-vite";
import { useEffect } from "react";
import { geistMono, suisse } from "@/app/shell/fonts";
import "@/styles/globals.css";

function FontStyles({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.add(suisse.variable, geistMono.variable);
    return () => {
      document.documentElement.classList.remove(
        suisse.variable,
        geistMono.variable,
      );
    };
  }, []);

  return children;
}

const preview: Preview = {
  decorators: [
    (Story) => (
      <FontStyles>
        <Story />
      </FontStyles>
    ),
  ],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      test: "todo",
    },
  },
};

export default preview;
