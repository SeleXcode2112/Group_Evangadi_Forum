/*
 * front -end  task 234and 25  rag document pade by robel
 *
 * Knowledge Base (RAG Documents) Page:
 * Left column manages PDF upload, library listing, selection, and deletion.
 * Right column shows empty/pending states or Reader, Semantic Search, and Ask AI.
 */
import { useEffect, useRef, useState } from "react";
import { FileUp, FileText, Trash2, Sparkles } from "lucide-react";
import RagAnswerBody from "../../components/RagAnswerBody/RagAnswerBody";
import {
  listDocuments,
  uploadPdf,
  deleteDocument,
  searchInDocument,
  queryDocument,
  fetchPdfObjectUrl,
} from "../../services/rag/rag.service";
import styles from "./RagDocuments.module.css";

// Normalize document fields returned by the API into a consistent shape
function normalizeDoc(doc) {
  const id = doc.document_id ?? doc.id ?? doc._id;
  return {
    id: String(id),
    title: doc.title || doc.name || doc.fileName || "Untitled.pdf",
    status: String(doc.status || "processing").toLowerCase(),
  };
}

// Format byte size into a readable MB label for the upload file badge
function formatSizeMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function RagDocuments() {
  // Library state: document list, loading flag, fetch/upload errors, selection
  const [documents, setDocuments] = useState([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [activeDoc, setActiveDoc] = useState(null);
  const fileInputRef = useRef(null);

  // Reader (PDF iframe blob URL) state
  const [previewUrl, setPreviewUrl] = useState("");
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState("");

  // Semantic search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  // Ask with AI state
  const [askQuery, setAskQuery] = useState("");
  const [askResponse, setAskResponse] = useState(null);
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState("");

  // Fetch all uploaded documents when the page mounts
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await listDocuments();
        if (active) setDocuments(list.map(normalizeDoc));
      } catch {
        if (active) setListError("Could not load documents.");
      } finally {
        if (active) setIsLoadingList(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Poll document list while the selected document is still processing
  useEffect(() => {
    if (!activeDoc || activeDoc.status !== "processing") return;
    const timer = setInterval(async () => {
      try {
        const list = await listDocuments();
        const normalized = list.map(normalizeDoc);
        setDocuments(normalized);
        const updated = normalized.find((d) => d.id === activeDoc.id);
        if (updated) {
          if (updated.status === "ready") setIsLoadingPreview(true);
          setActiveDoc(updated);
        }
      } catch {
        // Keep current state if polling fails transiently
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [activeDoc]);

  // Load PDF blob URL for ready documents and revoke the object URL on cleanup
  useEffect(() => {
    if (!activeDoc || activeDoc.status !== "ready") return;
    let active = true;
    let objectUrl = "";

    (async () => {
      try {
        objectUrl = await fetchPdfObjectUrl(activeDoc.id);
        if (active) setPreviewUrl(objectUrl);
      } catch {
        if (active) setPreviewError("Could not load document preview.");
      } finally {
        if (active) setIsLoadingPreview(false);
      }
    })();

    // Clean up blob URL when switching documents or unmounting
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activeDoc]);

  // Select a document from the library and reset right-column tool states
  const handleSelectDoc = (doc) => {
    setActiveDoc(doc);
    setPreviewUrl("");
    setPreviewError("");
    setIsLoadingPreview(doc.status === "ready");
    setSearchResults(null);
    setSearchError("");
    setAskResponse(null);
    setAskError("");
  };

  // Validate selected file is a PDF before staging it for upload
  const handleFileChange = (e) => {
    setUploadError("");
    const file = e.target.files?.[0];
    if (!file) return;
    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setUploadError("Accepted format: PDF only.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  // Upload the staged PDF and prepend the saved document to the library
  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile || isUploading) return;
    setUploadError("");
    setIsUploading(true);

    try {
      const saved = await uploadPdf(selectedFile);
      const doc = normalizeDoc(saved);
      setDocuments((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setUploadError(
        err.response?.data?.message || err.message || "Upload failed."
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Delete a document on the server and remove it locally on success
  const handleDelete = async (id, e) => {
    e.stopPropagation();
    try {
      await deleteDocument(id);
      setDocuments((prev) => prev.filter((doc) => doc.id !== id));
      if (activeDoc?.id === id) {
        setActiveDoc(null);
        setPreviewUrl("");
        setPreviewError("");
        setIsLoadingPreview(false);
      }
    } catch {
      setListError("Could not delete document.");
    }
  };

  // Run semantic vector search over the active ready document
  const handleSearch = async (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q || !activeDoc) return;
    setIsSearching(true);
    setSearchError("");
    setSearchResults(null);

    try {
      const data = await searchInDocument(activeDoc.id, q);
      setSearchResults(data?.results || []);
    } catch {
      setSearchError("Search failed.");
    } finally {
      setIsSearching(false);
    }
  };

  // Ask an AI question grounded in the active ready document
  const handleAsk = async (e) => {
    e.preventDefault();
    const q = askQuery.trim();
    if (!q || !activeDoc) return;
    setIsAsking(true);
    setAskError("");
    setAskResponse(null);

    try {
      const data = await queryDocument(activeDoc.id, q);
      setAskResponse(data);
    } catch {
      setAskError("Could not get an answer.");
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className={styles.page}>
      {/* Top Knowledge Base banner */}
      <section className={styles.banner}>
        <p className={styles.eyebrow}>KNOWLEDGE BASE</p>
        <h1 className={styles.title}>Private PDF library</h1>
        <p className={styles.description}>
          Upload study or reference PDFs to your own workspace. Each file is
          indexed for semantic search and optional AI answers that cite passages
          from that document only. File size limits apply on the server; other
          users never see your uploads.
        </p>
      </section>

      {/* Global list fetch/delete error banner */}
      {listError && (
        <div className={styles.errorBanner} role="alert">
          {listError}
        </div>
      )}

      {/* Main two-column workspace */}
      <div className={styles.workspace}>
        {/* Left column: Upload dropzone & user document list */}
        <section className={styles.panel}>
          <h2 className={styles.panelHeading}>Library</h2>
          <p className={styles.panelSubtext}>
            Add PDFs here. Processing runs once per upload.
          </p>

          <form onSubmit={handleUpload} className={styles.uploadBox}>
            <p className={styles.uploadHint}>
              Accepted format: PDF. Maximum file size is enforced by the server.
            </p>

            {/* Hidden file input triggered by the Choose file button */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              className={styles.hiddenInput}
            />

            <div className={styles.buttonRow}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className={styles.chooseBtn}
              >
                <FileUp size={14} />
                <span>Choose file</span>
              </button>

              <button
                type="submit"
                disabled={!selectedFile || isUploading}
                className={styles.uploadBtn}
              >
                <span>{isUploading ? "Uploading..." : "Upload"}</span>
              </button>
            </div>

            {/* Selected file badge or placeholder hint */}
            {selectedFile ? (
              <div className={styles.selectedFilePill}>
                <span className={styles.selectedFileName}>
                  <FileText size={14} color="#ea580c" />
                  <span>{selectedFile.name}</span>
                </span>
                <span className={styles.selectedFileSize}>
                  {formatSizeMb(selectedFile.size)}
                </span>
              </div>
            ) : (
              <p className={styles.fileStatusText}>No file selected.</p>
            )}

            {uploadError && <p className={styles.inlineErrorText}>{uploadError}</p>}
          </form>

          {/* Library states: loading, empty, or document cards */}
          {isLoadingList ? (
            <p className={styles.libraryStateText}>Loading your library...</p>
          ) : documents.length === 0 ? (
            <p className={styles.libraryStateText}>
              Your library is empty. Upload a PDF to index it for search and
              Q&amp;A.
            </p>
          ) : (
            <div className={styles.fileList}>
              {documents.map((doc) => {
                const isSelected = activeDoc?.id === doc.id;
                const badgeClass =
                  doc.status === "ready"
                    ? styles.badgeReady
                    : doc.status === "failed"
                    ? styles.badgeFailed
                    : styles.badgeProcessing;

                return (
                  <div
                    key={doc.id}
                    onClick={() => handleSelectDoc(doc)}
                    className={`${styles.fileCard} ${
                      isSelected ? styles.fileCardSelected : ""
                    }`}
                  >
                    <div className={styles.fileMeta}>
                      <p className={styles.fileName}>{doc.title}</p>
                      <span className={`${styles.badge} ${badgeClass}`}>
                        {doc.status.toUpperCase()}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleDelete(doc.id, e)}
                      aria-label={`Delete ${doc.title}`}
                      className={styles.deleteBtn}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right column: Active document Reader, Semantic Search, and Ask AI */}
        <section className={styles.panel}>
          {!activeDoc ? (
            // Empty selection state
            <div className={styles.dashedStateBox}>
              <p className={styles.dashedStateText}>
                Choose a document from the library to open the reader, run
                semantic search over its text, and ask questions with
                AI-assisted answers grounded in that file.
              </p>
            </div>
          ) : activeDoc.status !== "ready" ? (
            // Pending or failed document state
            <div className={styles.dashedStateBox}>
              <p className={styles.dashedStateText}>
                This document is not ready for preview or AI tools. Current
                status: <strong>{activeDoc.status}</strong>.
              </p>
            </div>
          ) : (
            // Ready document tools: Reader + Semantic Search + Ask with AI
            <div className={styles.toolsStack}>
              {/* 1. PDF Preview Reader */}
              <div className={styles.toolSection}>
                <h2 className={styles.panelHeading}>Reader</h2>
                <p className={styles.panelSubtext}>
                  Inline preview of the selected PDF.
                </p>

                {isLoadingPreview ? (
                  <div className={styles.previewBox}>
                    <p className={styles.previewStatus}>
                      Loading document preview...
                    </p>
                  </div>
                ) : previewError ? (
                  <div className={styles.inlineAlert} role="alert">
                    {previewError}
                  </div>
                ) : (
                  <iframe
                    src={previewUrl}
                    title={activeDoc.title}
                    className={styles.previewFrame}
                  />
                )}
              </div>

              {/* 2. Semantic Search */}
              <form
                onSubmit={handleSearch}
                className={`${styles.toolSection} ${styles.toolDivider}`}
              >
                <h2 className={styles.panelHeading}>Semantic search</h2>
                <p className={styles.panelSubtext}>
                  Finds passages by meaning (embeddings), not only exact
                  keywords.
                </p>

                <label htmlFor="rag-search-input" className={styles.fieldLabel}>
                  Search query
                </label>
                <input
                  id="rag-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Describe the topic or phrase you are looking for"
                  className={styles.textInput}
                />

                <button
                  type="submit"
                  disabled={isSearching || !searchQuery.trim()}
                  className={styles.actionBtn}
                >
                  <Sparkles size={14} />
                  <span>{isSearching ? "Searching..." : "Search"}</span>
                </button>

                {searchError && (
                  <div className={styles.inlineAlert} role="alert">
                    {searchError}
                  </div>
                )}

                {searchResults && (
                  <div className={styles.resultsList}>
                    {searchResults.length === 0 ? (
                      <p className={styles.panelSubtext}>
                        No matching passages found.
                      </p>
                    ) : (
                      searchResults.map((chunk) => (
                        <div
                          key={chunk.chunkId ?? chunk.chunkIndex}
                          className={styles.excerptCard}
                        >
                          <div className={styles.excerptMeta}>
                            <span>Chunk #{chunk.chunkIndex}</span>
                            <span>Score: {chunk.score}</span>
                          </div>
                          <p className={styles.excerptBody}>{chunk.excerpt}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </form>

              {/* 3. Ask with AI */}
              <form
                onSubmit={handleAsk}
                className={`${styles.toolSection} ${styles.toolDivider}`}
              >
                <h2 className={styles.panelHeading}>Ask with AI</h2>
                <p className={styles.panelSubtext}>
                  Answers use only retrieved excerpts from this PDF, with
                  citations where possible. When the document includes code, the
                  reply may show it in formatted blocks you can copy.
                </p>

                <label htmlFor="rag-ask-input" className={styles.fieldLabel}>
                  Question
                </label>
                <textarea
                  id="rag-ask-input"
                  rows={3}
                  value={askQuery}
                  onChange={(e) => setAskQuery(e.target.value)}
                  placeholder="Ask a clear question in plain language. If the document does not cover it, the model should say so."
                  className={styles.textArea}
                />

                <button
                  type="submit"
                  disabled={isAsking || !askQuery.trim()}
                  className={styles.actionBtn}
                >
                  <Sparkles size={14} />
                  <span>{isAsking ? "Asking..." : "Ask"}</span>
                </button>

                {askError && (
                  <div className={styles.inlineAlert} role="alert">
                    {askError}
                  </div>
                )}

                {askResponse?.answer && (
                  <div className={styles.answerBox}>
                    <RagAnswerBody>{askResponse.answer}</RagAnswerBody>
                    {Array.isArray(askResponse.citations) &&
                      askResponse.citations.length > 0 && (
                        <p className={styles.citationsText}>
                          Citations:{" "}
                          {askResponse.citations
                            .map((c) => `[${c.ref}] Chunk #${c.chunkIndex}`)
                            .join(", ")}
                        </p>
                      )}
                  </div>
                )}
              </form>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/*
 * front -end  task 234and 25  rag document pade by robel
 */
