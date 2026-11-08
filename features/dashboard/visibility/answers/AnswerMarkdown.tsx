import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import vis from "@/features/dashboard/visibility/visibility.module.css";

export function AnswerMarkdown({ text }: { text: string }) {
  return (
    <div className={vis.answer}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}
