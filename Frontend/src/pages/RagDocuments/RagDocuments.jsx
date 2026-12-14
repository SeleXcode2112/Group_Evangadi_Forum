/*
 * Task: RAG Documents Page (Knowledge Base)
 * Route: /rag-documents
 * Features:
 * - Upload, list, select, and delete PDFs.
 * - Preview selected PDFs.
 * - Semantic search.
 * - Ask AI questions about selected documents.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { FileUp, Upload, Trash2, Sparkles } from "lucide-react";
import RagAnswerBody from "../../components/RagAnswerBody/RagAnswerBody";
import ForumLoader from "../../components/ForumLoader/ForumLoader.jsx";

import {
    listDocuments,
    uploadPdf,
    deleteDocument,
    searchInDocument,
    queryDocument,
    fetchPdfObjectUrl,
} from "../../services/rag/rag.service";

import styles from "./RagDocuments.module.css";

function normalizeDoc(doc) {
  const rawName =
    doc.title || doc.name || doc.fileName || doc.file_name || "document";
  const fileName =
    doc.fileName || doc.file_name || `${rawName.replace(/\.pdf$/i, "")}.pdf`;

  return {
    id: String(doc.id ?? doc._id ?? doc.document_id ?? Date.now()),
    name: String(rawName).replace(/\.pdf$/i, ""),
    fileName,
    status: String(doc.status || "READY").toUpperCase(),
  };
}
// Normalize document data returned by the backend.
const fix = (d) => ({
    id: String(d.document_id ?? d.id ?? d._id),
    title: d.title || d.name || d.fileName || "Untitled.pdf",
    status: String(d.status || "processing").toLowerCase(),
});

// Extract the actual server error message when available.
const errText = (err, fallback) =>
    err?.response?.data?.message || err?.response?.data?.msg || fallback;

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

    // Load all documents.
    const loadDocs = useCallback(async () => {
        try {
            const list = await listDocuments();
            setDocs((Array.isArray(list) ? list : []).map(fix));
            setLibError("");
        } catch (err) {
            setLibError(errText(err, "Could not load documents."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadDocs();
    }, [loadDocs]);

    // Refresh the document list while processing is ongoing.
    useEffect(() => {
        if (!docs.some((d) => d.status === "processing")) {
            return undefined;
        }

        const timer = setInterval(loadDocs, 4000);

        return () => clearInterval(timer);
    }, [docs, loadDocs]);

    // Load the selected PDF preview and release its object URL on cleanup.
    useEffect(() => {
        if (!active || !ready) {
            setPdfUrl("");
            return undefined;
        }

        let url = "";
        let cancelled = false;

        fetchPdfObjectUrl(active.id)
            .then((u) => {
                if (cancelled) {
                    URL.revokeObjectURL(u);
                } else {
                    url = u;
                    setPdfUrl(u);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setPdfUrl("");
                }
            });

        return () => {
            cancelled = true;

            if (url) {
                URL.revokeObjectURL(url);
            }
        };
    }, [active?.id, ready]);

    // Select a document and clear previous search/answer results.
    const pick = (id) => {
        setActiveId(id);
        setResults(null);
        setSearchError("");
        setAnswer(null);
        setAskError("");
    };

    // Upload a PDF and refresh the library.
    const onUpload = async () => {
        if (!file) return;

        setUploading(true);
        setLibError("");

        try {
            const created = await uploadPdf(file);

            setFile(null);

            if (fileInput.current) {
                fileInput.current.value = "";
            }

            await loadDocs();

            if (created) {
                pick(fix(created).id);
            }
        } catch (err) {
            setLibError(errText(err, "Upload failed."));
        } finally {
            setUploading(false);
        }
    };

    // Delete a document only after the server confirms success.
    const onDelete = async (id, e) => {
        e.stopPropagation();

        try {
            await deleteDocument(id);

            setDocs((previous) => previous.filter((d) => d.id !== id));

            if (activeId === id) {
                setActiveId(null);
            }
        } catch (err) {
            setLibError(errText(err, "Could not delete document."));
        }
    };

    // Search within the selected document.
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

    // Ask AI a question about the selected document.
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
                    Upload study or reference PDFs to your own workspace. Each
                    file is indexed for semantic search and optional AI answers
                    that cite passages from that document only. File size limits
                    apply on the server; other users never see your uploads.
                </p>
            </section>

            <div className={styles.grid}>
                {/* LEFT: Document library */}
                <aside className={`${styles.card} ${styles.library}`}>
                    <h2>Library</h2>

                    <p className={styles.sub}>
                        Add PDFs here. Processing runs once per upload.
                    </p>

                    <div className={styles.dropzone}>
                        <p>
                            Accepted format: PDF. Maximum file size is enforced
                            by the server.
                        </p>

                        <div className={styles.dropzoneActions}>
                            <input
                                ref={fileInput}
                                type="file"
                                accept=".pdf,application/pdf"
                                hidden
                                onChange={(e) =>
                                    setFile(e.target.files?.[0] || null)
                                }
                            />

                            <button
                                type="button"
                                className={`${styles.btn} ${styles.btnOutline}`}
                                onClick={() => fileInput.current?.click()}
                            >
                                <FileUp size={16} />
                                Choose file
                            </button>

                            <button
                                type="button"
                                className={`${styles.btn} ${styles.btnPrimary}`}
                                disabled={!file || uploading}
                                onClick={onUpload}
                            >
                                <Upload size={16} />
                                {uploading ? "Uploading…" : "Upload"}
                            </button>
                        </div>

                        <p className={styles.fileName}>
                            {file ? file.name : "No file selected."}
                        </p>
                    </div>

                    {libError && <div className={styles.error}>{libError}</div>}

                    {loading ? (
                        <ForumLoader
                            variant="content"
                            label="Loading your library..."
                        />
                    ) : docs.length === 0 ? (
                        <p className={styles.note}>
                            Your library is empty. Upload a PDF to index it for
                            search and Q&amp;A.
                        </p>
                    ) : (
                        <ul className={styles.docList}>
                            {docs.map((d) => (
                                <li key={d.id}>
                                    <div
                                        className={`${styles.doc} ${
                                            d.id === activeId
                                                ? styles.docActive
                                                : ""
                                        }`}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => pick(d.id)}
                                        onKeyDown={(e) => {
                                            if (
                                                e.key === "Enter" ||
                                                e.key === " "
                                            ) {
                                                e.preventDefault();
                                                pick(d.id);
                                            }
                                        }}
                                    >
                                        <div className={styles.docInfo}>
                                            <span className={styles.docTitle}>
                                                {d.title}
                                            </span>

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

                {/* RIGHT: Reader, semantic search, and AI questions */}
                <main className={`${styles.card} ${styles.reader}`}>
                    <h2>Reader</h2>

                    <p className={styles.sub}>
                        Inline preview of the selected PDF.
                    </p>

                    <div className={styles.preview}>
                        {pdfUrl ? (
                            <iframe title="PDF preview" src={pdfUrl} />
                        ) : (
                            <p className={styles.previewEmpty}>
                                {!active && "Select a document to preview it."}

                                {active &&
                                    !ready &&
                                    `This document is ${active.status}.`}
                            </p>
                        )}
                    </div>

                    {/* Semantic search */}
                    <section className={styles.section}>
                        <h2>Semantic search</h2>

                        <p className={styles.sub}>
                            Finds passages by meaning (embeddings), not only
                            exact keywords.
                        </p>

                        <label htmlFor="rag-search">Search query</label>

                        <input
                            id="rag-search"
                            className={styles.input}
                            placeholder="Describe the topic or phrase you are looking for"
                            value={searchText}
                            disabled={blocked}
                            onChange={(e) => setSearchText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    onSearch();
                                }
                            }}
                        />

                        <button
                            type="button"
                            className={`${styles.btn} ${styles.btnPrimary}`}
                            disabled={
                                blocked || searching || !searchText.trim()
                            }
                            onClick={onSearch}
                        >
                            <Sparkles size={16} />
                            {searching ? "Searching…" : "Search"}
                        </button>

                        {searchError && (
                            <div className={styles.error}>{searchError}</div>
                        )}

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
                                            Chunk #{r.chunkIndex}
                                            {" · "}
                                            Score: {r.score}
                                        </span>

                                        <p>{r.excerpt}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    {/* Ask AI */}
                    <section className={styles.section}>
                        <h2>Ask with AI</h2>

                        <p className={styles.sub}>
                            Answers use only retrieved excerpts from this PDF,
                            with citations where possible. When the document
                            includes code, the reply may show it in formatted
                            blocks you can copy.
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
                            <Sparkles size={16} />
                            {asking ? "Asking…" : "Ask"}
                        </button>

                        {askError && (
                            <div className={styles.error}>{askError}</div>
                        )}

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
