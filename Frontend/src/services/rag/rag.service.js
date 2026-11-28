/*
 * front -end  task 234and 25  rag document pade by robel
 *
 * RAG Documents API service: wraps all backend endpoints for listing,
 * uploading, deleting, previewing, searching, and querying user PDFs.
 */
import { apiClient } from "../core/api.client.js";

// Fetch all PDF documents uploaded by the authenticated user
export async function listDocuments() {
  const res = await apiClient.get("/api/rag/documents");
  return res.data?.data || res.data?.documents || res.data || [];
}

// Upload a PDF file and trigger backend chunking/embedding if still processing
export async function uploadPdf(file) {
  const formData = new FormData();
  // Append the PDF binary under the "file" field expected by Multer
  formData.append("file", file);

  let res;
  try {
    // Primary upload route implemented on the backend
    res = await apiClient.post("/api/rag/documents/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000,
    });
  } catch (err) {
    // Fallback to RESTful /api/rag/documents if /upload route is absent
    if (err.response?.status === 404) {
      res = await apiClient.post("/api/rag/documents", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 120000,
      });
    } else {
      throw err;
    }
  }

  const doc = res.data?.data || res.data?.document || res.data;
  const docId = doc?.document_id ?? doc?.id;
  const status = String(doc?.status || "").toLowerCase();

  // If the backend separates upload and processing, run /process now
  if (docId && status === "processing") {
    const procRes = await apiClient.post(
      `/api/rag/documents/${docId}/process`,
      {},
      { timeout: 120000 }
    );
    return procRes.data?.data || procRes.data?.document || doc;
  }

  return doc;
}

// Permanently delete a document and its embeddings on the server
export async function deleteDocument(documentId) {
  const res = await apiClient.delete(`/api/rag/documents/${documentId}`);
  return res.data?.data || res.data;
}

// Perform semantic vector search inside a processed document
export async function searchInDocument(documentId, query) {
  const res = await apiClient.get(`/api/rag/documents/${documentId}/search`, {
    params: { query },
  });
  return res.data?.data || res.data;
}

// Ask an AI question grounded strictly in the selected document's chunks
export async function queryDocument(documentId, query) {
  const res = await apiClient.post(
    `/api/rag/documents/${documentId}/query`,
    { query },
    { timeout: 60000 }
  );
  return res.data?.data || res.data;
}

// Stream the protected PDF as a Blob and create an in-memory object URL for <iframe>
export async function fetchPdfObjectUrl(documentId) {
  const res = await apiClient.get(`/api/rag/documents/${documentId}/file`, {
    responseType: "blob",
  });
  const blob =
    res.data instanceof Blob && res.data.type === "application/pdf"
      ? res.data
      : new Blob([res.data], { type: "application/pdf" });
  return URL.createObjectURL(blob);
}

/*
 * front -end  task 234and 25  rag document pade by robel
 */

