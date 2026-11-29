/*
 * ============ START OF ROBA'S CODE ============
 * Task: RAG Documents Page (Knowledge Base)  |  Name: Roba
 * Path: /frontend/src/pages/RagDocuments/RagDocuments.jsx
 * Route: /rag-documents
 * LEFT: upload, list, pick, delete PDFs.
 * RIGHT: 3 tabs -> Ask AI, Search, Preview.
 */

// React tools: memory (useState), run code at a moment (useEffect), grab element (useRef)
import { useEffect, useRef, useState } from "react";
import { FileUp, Trash2 } from "lucide-react"; // two icons
// Teammate's component: shows the AI answer. We only use it.
import RagAnswerBody from "../../components/RagAnswerBody/RagAnswerBody";
// The 6 API functions, one per backend endpoint
import {
  listDocuments,
  uploadPdf,
  deleteDocument,
  searchInDocument,
  queryDocument,
  fetchPdfObjectUrl,
} from "../../services/rag/rag.service";
import styles from "./RagDocuments.module.css";

// Make every doc look the same, even if backend names differ
const fix = (d) => ({
  id: String(d.document_id ?? d.id ?? d._id),
  title: d.title || d.name || d.fileName || d.file_name || "Untitled.pdf",
  status: String(d.status || "processing").toLowerCase(),
});

export default function RagDocuments() {
  // ----- memory (state) -----
  const [docs, setDocs] = useState([]); // my documents
  const [loading, setLoading] = useState(true); // list is loading
  const [error, setError] = useState(""); // any error message
  const [file, setFile] = useState(null); // chosen file, not uploaded yet
  const [uploading, setUploading] = useState(false); // upload running
  const [active, setActive] = useState(null); // clicked document
  const [tab, setTab] = useState("ask"); // ask | search | preview
  const [query, setQuery] = useState(""); // text in the box
  const [answer, setAnswer] = useState(null); // AI answer
  const [results, setResults] = useState(null); // search excerpts
  const [pdfUrl, setPdfUrl] = useState(""); // blob url for iframe
  const fileInput = useRef(null); // hidden file input

  // 1) Page opens -> load all documents
  useEffect(() => {
    listDocuments()
      .then((l) => setDocs(l.map(fix)))
      .catch(() => setError("Could not load documents."))
      .finally(() => setLoading(false));
  }, []);

  // 2) Preview tab -> get PDF blob url, show in iframe, free it on cleanup
  useEffect(() => {
    if (!active || active.status !== "ready" || tab !== "preview") return;
    let url = "";
    fetchPdfObjectUrl(active.id)
      .then((u) => setPdfUrl((url = u)))
      .catch(() => setError("Could not load preview."));
    return () => {
      if (url) URL.revokeObjectURL(url); // task rule: free memory
      setPdfUrl("");
    };
  }, [active, tab]);

  // Clear old results but keep the typed text
  const clearOld = () => {
    setAnswer(null);
    setResults(null);
    setError("");
  };

  // Click a doc or a tab -> clear everything
  const reset = () => {
    setQuery("");
    clearOld();
  };

  // Upload -> send file, put new doc on top of the list
  const onUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError("Please select a PDF file first.");
      return;
    }
    setError("");
    setUploading(true);
    try {
      const newDoc = await uploadPdf(file);
      setDocs((p) => [fix(newDoc), ...p]);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
    } catch (err) {
      const serverMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        "Upload failed.";
      setError(serverMsg);
    } finally {
      setUploading(false);
    }
  };

  // Delete -> remove from list only AFTER the server says OK
  const onDelete = async (id, e) => {
    e.stopPropagation(); // do not also pick the doc
    try {
      await deleteDocument(id);
      setDocs((p) => p.filter((d) => d.id !== id));
      if (active?.id === id) setActive(null);
    } catch {
      setError("Could not delete document.");
    }
  };

  // Ask or Search button
  const onRun = async (e) => {
    e.preventDefault();
    clearOld();
    try {
      if (tab === "ask") setAnswer(await queryDocument(active.id, query));
      else setResults((await searchInDocument(active.id, query)).results || []);
    } catch {
      setError(tab === "ask" ? "Could not get an answer." : "Search failed.");
    }
  };

  // ----- what we draw -----
  return (
    <div className={styles.page}>
      <section className={styles.banner}>
        <p className={styles.eyebrow}>KNOWLEDGE BASE</p>
        <h1 className={styles.title}>Private PDF library</h1>
      </section>

      {/* red error bar */}
      {error && <div className={styles.errorBanner}>{error}</div>}

      <div className={styles.workspace}>
        {/* ===== LEFT: upload + list ===== */}
        <section className={styles.panel}>
          <h2 className={styles.panelHeading}>Library</h2>

          <form onSubmit={onUpload} className={styles.uploadBox}>
            {/* hidden input, the button below clicks it */}
            <input
              ref={fileInput}
              type="file"
              accept=".pdf"
              className={styles.hiddenInput}
              onChange={(e) => setFile(e.target.files[0])}
            />
            <div className={styles.buttonRow}>
              <button
                type="button"
                className={styles.chooseBtn}
                onClick={() => fileInput.current.click()}
              >
                <FileUp size={14} /> Choose file
              </button>
              <button className={styles.uploadBtn} disabled={!file || uploading}>
                {uploading ? "Uploading..." : "Upload"}
              </button>
            </div>
            <p className={styles.fileStatusText}>
              {file ? file.name : "No file selected."}
            </p>
          </form>

          {/* loading -> empty -> list */}
          {loading ? (
            <p className={styles.libraryStateText}>Loading your library...</p>
          ) : docs.length === 0 ? (
            <p className={styles.libraryStateText}>
              Your library is empty. Upload a PDF to index it for search and Q&amp;A.
            </p>
          ) : (
            <div className={styles.fileList}>
              {docs.map((d) => (
                <div
                  key={d.id}
                  className={`${styles.fileCard} ${
                    active?.id === d.id ? styles.fileCardSelected : ""
                  }`}
                  onClick={() => {
                    setActive(d);
                    setTab("ask");
                    reset();
                  }}
                >
                  <div className={styles.fileMeta}>
                    <p className={styles.fileName}>{d.title}</p>
                    <span
                      className={`${styles.badge} ${
                        d.status === "ready"
                          ? styles.badgeReady
                          : d.status === "failed"
                          ? styles.badgeFailed
                          : styles.badgeProcessing
                      }`}
                    >
                      {d.status.toUpperCase()}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={(e) => onDelete(d.id, e)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ===== RIGHT: picked document ===== */}
        <section className={styles.panel}>
          {!active ? (
            // nothing picked
            <div className={styles.dashedStateBox}>
              <p className={styles.dashedStateText}>
                Choose a document from the library to open the reader, run
                semantic search over its text, and ask questions with
                AI-assisted answers grounded in that file.
              </p>
            </div>
          ) : active.status !== "ready" ? (
            // processing or failed
            <div className={styles.dashedStateBox}>
              <p className={styles.dashedStateText}>
                This document is not ready for preview or AI tools. Current
                status: <strong>{active.status}</strong>.
              </p>
            </div>
          ) : (
            <>
              <h2 className={styles.panelHeading}>{active.title}</h2>

              {/* 3 tab buttons */}
              <div className={styles.tabRow}>
                {["ask", "search", "preview"].map((t) => (
                  <button
                    key={t}
                    className={`${styles.tab} ${tab === t ? styles.tabActive : ""}`}
                    onClick={() => {
                      setTab(t);
                      reset();
                    }}
                  >
                    {t === "ask" ? "Ask AI" : t === "search" ? "Search" : "Preview"}
                  </button>
                ))}
              </div>

              {/* PREVIEW tab */}
              {tab === "preview" &&
                (pdfUrl ? (
                  <iframe src={pdfUrl} title={active.title} className={styles.previewFrame} />
                ) : (
                  <p className={styles.previewStatus}>Loading document preview...</p>
                ))}

              {/* ASK + SEARCH tabs share one form */}
              {tab !== "preview" && (
                <form onSubmit={onRun}>
                  <input
                    className={styles.textInput}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={tab === "ask" ? "Ask a question..." : "Search the document..."}
                  />
                  <button className={styles.actionBtn} disabled={!query.trim()}>
                    {tab === "ask" ? "Ask" : "Search"}
                  </button>
                </form>
              )}

              {/* ASK result */}
              {tab === "ask" && answer?.answer && (
                <div className={styles.answerBox}>
                  <RagAnswerBody>{answer.answer}</RagAnswerBody>
                </div>
              )}

              {/* SEARCH result: excerpts + score */}
              {tab === "search" &&
                results?.map((r) => (
                  <div key={r.chunkId ?? r.chunkIndex} className={styles.excerptCard}>
                    <div className={styles.excerptMeta}>
                      <span>Chunk #{r.chunkIndex}</span>
                      <span>Score: {r.score}</span>
                    </div>
                    <p className={styles.excerptBody}>{r.excerpt}</p>
                  </div>
                ))}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

/*
 * ============ END OF ROBA'S CODE ============
 * Task: RAG Documents Page (Knowledge Base)  |  Name: Roba
 */