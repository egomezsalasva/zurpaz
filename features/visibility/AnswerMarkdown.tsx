import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "@/app/page.module.css";

export function AnswerMarkdown({ text }: { text: string }) {
  return (
    <div className={styles.answer}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}
