import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import styles from "./CodeBlock.module.css";

function extractLanguageFromClassName(className) {
  if (typeof className !== "string") return null;
  const match = className.match(/language-([\w+#.-]+)/i);
  return match ? match[1] : null;
}

async function copyTextToClipboard(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }

  if (typeof document !== "undefined") {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    const succeeded = document.execCommand("copy");
    document.body.removeChild(textarea);
    if (succeeded) return true;
  }

  return false;
}

/**
 * Renders a formatted code block with a language label and one-click copy button.
 */
export default function CodeBlock({
  children,
  language,
  codeText,
  compact = false,
  className = "",
}) {
  const preRef = useRef(null);
  const resetTimerRef = useRef(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleCopy = useCallback(
    async (event) => {
      event.stopPropagation();
      const raw =
        typeof codeText === "string"
          ? codeText
          : (preRef.current?.textContent ?? "");

      try {
        const ok = await copyTextToClipboard(raw);
        if (!ok) {
          setCopied(false);
          return;
        }
        setCopied(true);
        if (resetTimerRef.current) {
          window.clearTimeout(resetTimerRef.current);
        }
        resetTimerRef.current = window.setTimeout(() => {
          setCopied(false);
          resetTimerRef.current = null;
        }, 2000);
      } catch {
        setCopied(false);
      }
    },
    [codeText],
  );

  const firstChild = Array.isArray(children) ? children[0] : children;
  const detectedLang =
    language || extractLanguageFromClassName(firstChild?.props?.className);
  const langLabel = detectedLang || "code";

  return (
    <div className={`${styles.codeWrap} ${className}`.trim()}>
      <div className={styles.codeToolbar}>
        <span className={styles.codeLang}>{langLabel}</span>
        <button
          type="button"
          className={`${styles.copyBtn} ${copied ? styles.copyBtnCopied : ""}`.trim()}
          onClick={handleCopy}
          aria-label={
            copied ? "Copied to clipboard" : "Copy code to clipboard"
          }
        >
          {copied ? (
            <>
              <Check size={14} aria-hidden />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy size={14} aria-hidden />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre
        ref={preRef}
        className={`${styles.pre} ${compact ? styles.preCompact : ""}`.trim()}
      >
        {children}
      </pre>
    </div>
  );
}
