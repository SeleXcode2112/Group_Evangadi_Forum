/*
 * ============ START OF ROBA'S CODE ============
 * Task: RAG Documents Page (Knowledge Base)  |  Name: Roba
 * Path: /frontend/src/pages/RagDocuments/RagDocuments.jsx
 * Route: /rag-documents
 * LEFT: upload, list, pick, delete PDFs.
 * RIGHT: Reader (preview), Semantic search, Ask with AI.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { FileUp, Upload, Trash2, Sparkles } from "lucide-react";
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

// Show the real server message when there is one
const errText = (err, fallback) =>
  err?.response?.data?.message ||
  err?.response?.data?.error ||
  err?.response?.data?.msg ||
  err?.message ||
  fallback;

export default function RagDocuments() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState(null);

  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [libError, setLibError] = useState("");
  const fileInput = useRef(null);

  const [pdfUrl, setPdfUrl] = useState("");

  const [searchText, setSearchText] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState(null);
  const [searchError, setSearchError] = useState("");

  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState(null);
  const [askError, setAskError] = useState("");

  const active = docs.find((d) => d.id === activeId) || null;
  const ready = active?.status === "ready";
  const blocked = !active || !ready;

  // 1) Page opens -> load all documents
  const loadDocs = useCallback(async () => {
    try {
      const list = await listDocuments();
      setDocs((Array.isArray(list) ? list : []).map(fix));
    } catch {
      setLibError("Could not load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  // 2) While something is processing, check again every 4 seconds
  useEffect(() => {
    if (!docs.some((d) => d.status === "processing")) return undefined;
    const timer = setInterval(loadDocs, 4000);
    return () => clearInterval(timer);
  }, [docs, loadDocs]);

  // 3) Selected doc is ready -> load PDF preview, free it on cleanup
  useEffect(() => {
    if (!active || !ready) {
      setPdfUrl("");
      return undefined;
    }
    let url = "";
    let cancelled = false;
    fetchPdfObjectUrl(active.id)
      .then((u) => {
        if (cancelled) URL.revokeObjectURL(u);
        else {
          url = u;
          setPdfUrl(u);
        }
      })
      .catch(() => setPdfUrl(""));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url); // task rule: free memory
    };
  }, [active?.id, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id) => {
    setActiveId(id);
    setResults(null);
    setSearchError("");
    setAnswer(null);
    setAskError("");
  };

  // Upload -> send file, reload library, and auto-pick the new doc
  const onUpload = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!file) {
      setLibError("Please select a PDF file first.");
      return;
    }
    setUploading(true);
    setLibError("");
    try {
      const created = await uploadPdf(file);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await loadDocs();
      if (created) pick(fix(created).id);
    } catch (err) {
      setLibError(errText(err, "Upload failed."));
    } finally {
      setUploading(false);
    }
  };

  // Delete -> remove from list only AFTER the server says OK
  const onDelete = async (id, e) => {
    e.stopPropagation();
    try {
      await deleteDocument(id);
      setDocs((p) => p.filter((d) => d.id !== id));
      if (activeId === id) setActiveId(null);
    } catch (err) {
      setLibError(errText(err, "Could not delete document."));
    }
  };

  const onSearch = async () => {
    if (blocked || !searchText.trim()) return;
    setSearching(true);
    setSearchError("");
    setResults(null);
    try {
      const data = await searchInDocument(active.id, searchText.trim());
      setResults(data?.results || []);
    } catch (err) {
      setSearchError(errText(err, "Search failed."));
    } finally {
      setSearching(false);
    }
  };

  const onAsk = async () => {
    if (blocked || !question.trim()) return;
    setAsking(true);
    setAskError("");
    setAnswer(null);
    try {
      setAnswer(await queryDocument(active.id, question.trim()));
    } catch (err) {
      setAskError(errText(err, "Could not get an answer."));
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className={styles.page}>
      <section className={`${styles.card} ${styles.hero}`}>
        <p className={styles.eyebrow}>Knowledge base</p>
        <h1>Private PDF library</h1>
        <p className={styles.heroText}>
          Upload study or reference PDFs to your own workspace. Each file is
          indexed for semantic search and optional AI answers that cite passages
          from that document only. File size limits apply on the server; other
          users never see your uploads.
        </p>
      </section>

      <div className={styles.grid}>
        {/* ===== LEFT: library ===== */}
        <aside className={`${styles.card} ${styles.library}`}>
          <h2>Library</h2>
          <p className={styles.sub}>
            Add PDFs here. Processing runs once per upload.
          </p>

          <div className={styles.dropzone}>
            <p>
              Accepted format: PDF. Maximum file size is enforced by the server.
            </p>
            <div className={styles.dropzoneActions}>
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,application/pdf"
                hidden
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline}`}
                onClick={() => fileInput.current?.click()}
              >
                <FileUp size={16} /> Choose file
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={!file || uploading}
                onClick={onUpload}
              >
                <Upload size={16} /> {uploading ? "Uploading…" : "Upload"}
              </button>
            </div>
            <p className={styles.fileName}>
              {file ? file.name : "No file selected."}
            </p>
          </div>

          {libError && <div className={styles.error}>{libError}</div>}

          {loading ? (
            <p className={styles.note}>Loading your library...</p>
          ) : docs.length === 0 ? (
            <p className={styles.note}>
              Your library is empty. Upload a PDF to index it for search and
              Q&amp;A.
            </p>
          ) : (
            <ul className={styles.docList}>
              {docs.map((d) => (
                <li key={d.id}>
                  <div
                    className={`${styles.doc} ${d.id === activeId ? styles.docActive : ""}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => pick(d.id)}
                    onKeyDown={(e) => e.key === "Enter" && pick(d.id)}
                  >
                    <div className={styles.docInfo}>
                      <span className={styles.docTitle}>{d.title}</span>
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
                      className={styles.trash}
                      aria-label={`Delete ${d.title}`}
                      onClick={(e) => onDelete(d.id, e)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* ===== RIGHT: reader, search, ask ===== */}
        <main className={`${styles.card} ${styles.reader}`}>
          <h2>Reader</h2>
          <p className={styles.sub}>Inline preview of the selected PDF.</p>
          <div className={styles.preview}>
            {pdfUrl ? (
              <iframe title="PDF preview" src={pdfUrl} />
            ) : (
              <p className={styles.previewEmpty}>
                {!active && "Select a document to preview it."}
                {active && !ready && `This document is ${active.status}.`}
              </p>
            )}
          </div>

          <section className={styles.section}>
            <h2>Semantic search</h2>
            <p className={styles.sub}>
              Finds passages by meaning (embeddings), not only exact keywords.
            </p>
            <label htmlFor="rag-search">Search query</label>
            <input
              id="rag-search"
              className={styles.input}
              placeholder="Describe the topic or phrase you are looking for"
              value={searchText}
              disabled={blocked}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearch()}
            />
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={blocked || searching || !searchText.trim()}
              onClick={onSearch}
            >
              <Sparkles size={16} /> {searching ? "Searching…" : "Search"}
            </button>

            {searchError && <div className={styles.error}>{searchError}</div>}
            {results && results.length === 0 && (
              <p className={styles.note}>
                No matching passages found. Try a full sentence.
              </p>
            )}
            {results && results.length > 0 && (
              <ul className={styles.results}>
                {results.map((r) => (
                  <li key={r.chunkId ?? r.chunkIndex}>
                    <span className={styles.score}>
                      Chunk #{r.chunkIndex} · Score: {r.score}
                    </span>
                    <p>{r.excerpt}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.section}>
            <h2>Ask with AI</h2>
            <p className={styles.sub}>
              Answers use only retrieved excerpts from this PDF, with citations
              where possible. When the document includes code, the reply may
              show it in formatted blocks you can copy.
            </p>
            <label htmlFor="rag-question">Question</label>
            <textarea
              id="rag-question"
              className={`${styles.input} ${styles.textarea}`}
              rows={3}
              value={question}
              disabled={blocked}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={blocked || asking || !question.trim()}
              onClick={onAsk}
            >
              <Sparkles size={16} /> {asking ? "Asking…" : "Ask"}
            </button>

            {askError && <div className={styles.error}>{askError}</div>}
            {answer?.answer && (
              <div className={styles.answer}>
                <RagAnswerBody>{answer.answer}</RagAnswerBody>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

/*
 * ============ END OF ROBA'S CODE ============
 * Task: RAG Documents Page (Knowledge Base)  |  Name: Roba
 */
