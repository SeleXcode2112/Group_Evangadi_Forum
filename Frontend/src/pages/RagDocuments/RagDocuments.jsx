import React, { useEffect, useRef, useState } from "react";
import { Upload, FileText, Trash2, BookOpen, Loader2 } from "lucide-react";
import styles from "./RagDocuments.module.css";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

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

export default function RagDocuments() {
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  const getAuthHeaders = () => {
    const token =
      localStorage.getItem("token") ||
      localStorage.getItem("authToken") ||
      localStorage.getItem("accessToken");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  useEffect(() => {
    let active = true;

    async function loadDocuments() {
      try {
        const res = await fetch(`${API_BASE}/api/rag/documents`, {
          headers: getAuthHeaders(),
        });
        if (!res.ok) return;

        const data = await res.json();
        const list = Array.isArray(data)
          ? data
          : data.documents || data.data || [];

        if (active) {
          setFiles(list.map(normalizeDoc));
        }
      } catch {
        // Ignore initial load error if server is unreachable
      }
    }

    loadDocuments();
    return () => {
      active = false;
    };
  }, []);

  // Fetches the selected PDF as a Blob so it can be rendered in an <iframe> with auth headers
  useEffect(() => {
    let active = true;
    let objectUrl = "";

    setPreviewError("");
    setPreviewUrl("");

    if (!selectedDoc || String(selectedDoc.id).startsWith("temp-")) {
      setIsLoadingPreview(false);
      return;
    }

    async function loadPdfPreview() {
      setIsLoadingPreview(true);
      try {
        // Adjust this path if your backend serves the raw PDF on a different route (e.g. /download or /content)
        const res = await fetch(
          `${API_BASE}/api/rag/documents/${selectedDoc.id}/file`,
          {
            headers: getAuthHeaders(),
          }
        );

        if (!res.ok) {
          throw new Error("PDF preview endpoint is not available.");
        }

        const blob = await res.blob();
        const pdfBlob =
          blob.type === "application/pdf"
            ? blob
            : new Blob([blob], { type: "application/pdf" });

        objectUrl = URL.createObjectURL(pdfBlob);
        if (active) {
          setPreviewUrl(objectUrl);
        }
      } catch (err) {
        if (active) {
          setPreviewError(err.message || "Could not load PDF preview.");
        }
      } finally {
        if (active) {
          setIsLoadingPreview(false);
        }
      }
    }

    loadPdfPreview();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [selectedDoc]);

  const handleFileChange = (e) => {
    setError("");
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Accepted format: PDF only.");
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setError("");
    if (!selectedFile) return;

    setIsUploading(true);
    const cleanName = selectedFile.name.replace(/\.pdf$/i, "");
    const tempId = `temp-${Date.now()}`;

    const newItem = {
      id: tempId,
      name: cleanName,
      fileName: selectedFile.name,
      status: "PROCESSING",
    };

    setFiles((prev) => [newItem, ...prev]);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const uploadRes = await fetch(`${API_BASE}/api/rag/documents/upload`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: formData,
      });

      const uploadBody = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok) {
        throw new Error(
          uploadBody.msg || uploadBody.message || "Upload failed on server."
        );
      }

      const savedRaw = uploadBody.document || uploadBody.data || uploadBody;
      const savedDoc = normalizeDoc({
        ...savedRaw,
        name: savedRaw?.name || savedRaw?.title || cleanName,
        fileName:
          savedRaw?.fileName || savedRaw?.file_name || selectedFile.name,
      });

      if (
        savedDoc.status !== "READY" &&
        !String(savedDoc.id).startsWith("temp-")
      ) {
        const processRes = await fetch(
          `${API_BASE}/api/rag/documents/${savedDoc.id}/process`,
          {
            method: "POST",
            headers: getAuthHeaders(),
          }
        );

        const processBody = await processRes.json().catch(() => ({}));
        if (!processRes.ok) {
          setFiles((prev) =>
            prev.map((item) =>
              item.id === tempId ? { ...savedDoc, status: "FAILED" } : item
            )
          );
          throw new Error(
            processBody.msg ||
              processBody.message ||
              "Uploaded PDF, but chunking/embedding failed."
          );
        }

        const processedRaw = processBody.document || processBody.data || {};
        savedDoc.status = String(processedRaw.status || "READY").toUpperCase();
      } else if (!savedRaw?.status) {
        savedDoc.status = "READY";
      }

      setFiles((prev) =>
        prev.map((item) => (item.id === tempId ? savedDoc : item))
      );
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setFiles((prev) =>
        prev.map((item) =>
          item.id === tempId ? { ...item, status: "FAILED" } : item
        )
      );
      setError(err.message || "Upload or processing failed. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    const prevFiles = files;
    setFiles((prev) => prev.filter((item) => item.id !== id));
    if (selectedDoc?.id === id) {
      setSelectedDoc(null);
    }

    if (String(id).startsWith("temp-")) return;

    try {
      const res = await fetch(`${API_BASE}/api/rag/documents/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        throw new Error("Failed to delete document");
      }
    } catch {
      setFiles(prevFiles);
      setError("Could not delete document from the server.");
    }
  };

  const getBadgeClass = (status) => {
    if (status === "READY") return `${styles.badge} ${styles.badgeReady}`;
    if (status === "FAILED") return `${styles.badge} ${styles.badgeFailed}`;
    return `${styles.badge} ${styles.badgeProcessing}`;
  };

  return (
    <div className={styles.page}>
      <section className={styles.banner}>
        <p className={styles.eyebrow}>KNOWLEDGE BASE</p>
        <h1 className={styles.title}>Private PDF library</h1>
        <p className={styles.description}>
          Upload study or reference PDFs to your own workspace. Each file is
          indexed for semantic search and optional AI answers that cite passages
          from that document only.
        </p>
      </section>

      <div className={styles.workspace}>
        <section className={styles.panel}>
          <div>
            <h2 className={styles.panelHeading}>Library</h2>
            <p className={styles.panelSubtext}>
              Add PDFs here. Processing runs once per upload.
            </p>
          </div>

          <form onSubmit={handleUpload} className={styles.uploadBox}>
            <p className={styles.uploadHint}>
              Accepted format: PDF. Maximum file size is enforced by the server.
            </p>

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
                className={styles.chooseBtn}
              >
                <FileText size={14} />
                <span>Choose file</span>
              </button>

              <button
                type="submit"
                disabled={!selectedFile || isUploading}
                className={styles.uploadBtn}
              >
                {isUploading ? (
                  <Loader2 size={14} className={styles.spin} />
                ) : (
                  <Upload size={14} />
                )}
                <span>Upload</span>
              </button>
            </div>

            <p className={styles.fileStatusText}>
              {selectedFile ? selectedFile.name : "No file selected"}
            </p>

            {error && <p className={styles.errorText}>{error}</p>}
          </form>

          <div className={styles.fileList}>
            {files.map((doc) => {
              const isSelected = selectedDoc?.id === doc.id;
              const isReady = doc.status === "READY";
              return (
                <div
                  key={doc.id}
                  onClick={() => isReady && setSelectedDoc(doc)}
                  className={`${styles.fileCard} ${
                    isReady ? styles.fileCardClickable : ""
                  } ${isSelected ? styles.fileCardSelected : ""}`}
                >
                  <div className={styles.fileMeta}>
                    <p className={styles.fileName}>{doc.name}</p>
                    <span className={getBadgeClass(doc.status)}>
                      {doc.status}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleDelete(doc.id, e)}
                    aria-label={`Delete ${doc.name}`}
                    className={styles.deleteBtn}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className={`${styles.panel} ${styles.readerPanel}`}>
          {selectedDoc ? (
            <div className={styles.activeReader}>
              <div className={styles.activeReaderHeader}>
                <div className={styles.activeReaderTitleWrap}>
                  <BookOpen size={16} color="#ea580c" />
                  <h3 className={styles.activeReaderTitle}>
                    {selectedDoc.name}
                  </h3>
                </div>
                <span className={`${styles.badge} ${styles.badgeReady}`}>
                  {selectedDoc.status}
                </span>
              </div>

              <p className={styles.activeReaderBody}>
                Document selected for semantic search and grounded Q&amp;A.
                Connect your search &amp; answer endpoint here to query{" "}
                <strong>{selectedDoc.fileName}</strong>.
              </p>

              {isLoadingPreview && <p>Loading PDF preview...</p>}

              {!isLoadingPreview && previewUrl && (
                <iframe
                  src={previewUrl}
                  title={selectedDoc.fileName}
                  style={{
                    width: "100%",
                    height: "520px",
                    border: "1px solid #e5e7eb",
                    borderRadius: "8px",
                    marginTop: "12px",
                  }}
                />
              )}

              {!isLoadingPreview && previewError && (
                <p className={styles.errorText}>{previewError}</p>
              )}
            </div>
          ) : (
            <div className={styles.emptyReader}>
              <p className={styles.emptyReaderText}>
                Choose a document from the library to open the reader, run
                semantic search over its text, and ask AI-assisted answers
                grounded in that file.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
