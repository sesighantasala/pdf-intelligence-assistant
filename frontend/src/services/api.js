const USE_MOCK_DATA = true;

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
).replace(/\/+$/, '');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(endpoint, options) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, options);

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const errorData = await response.json();
      message = errorData.detail || errorData.message || message;
    } catch {
      // Ignore JSON parse errors on non-JSON error responses.
    }
    throw new Error(message);
  }

  return response.json();
}

function postJson(endpoint, payload) {
  return request(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

/**
 * Upload a PDF file for text extraction and indexing.
 * @param {File} file
 */
export async function uploadPdf(file) {
  if (USE_MOCK_DATA) {
    await delay(1000);
    return {
      document_id: 'doc_101',
      filename: file.name,
      total_pages: 18,
      message: 'PDF processed and indexed successfully.',
    };
  }

  const formData = new FormData();
  formData.append('file', file);

  return request('/api/upload', {
    method: 'POST',
    body: formData,
  });
}

/**
 * Generate a summary for an indexed PDF document.
 * @param {string} documentId
 */
export async function summarizePdf(documentId) {
  if (USE_MOCK_DATA) {
    await delay(1000);
    return {
      document_id: documentId,
      summary:
        'This document outlines key project goals, system architecture, and quarterly milestones across 18 pages.',
    };
  }

  return postJson('/api/summarize', { document_id: documentId });
}

/**
 * Ask a question against an indexed PDF document with optional chat history.
 * @param {string} documentId
 * @param {string} question
 * @param {Array<{ role: string, content: string }>} [chatHistory]
 */
export async function askQuestion(documentId, question, chatHistory = []) {
  if (USE_MOCK_DATA) {
    await delay(1000);
    const normalizedQuestion = String(question || '').toLowerCase();

    if (
      normalizedQuestion.includes('unknown') ||
      normalizedQuestion.includes('salary')
    ) {
      return {
        answer: 'I could not find information about that in the uploaded PDF.',
        found_in_document: false,
        citations: [],
      };
    }

    return {
      answer:
        'Based on the document, text extraction preserves exact page numbers so every answer includes verifiable citations.',
      found_in_document: true,
      citations: [
        {
          page: 4,
          passage:
            'Section 2.1: Extracted text chunks retain metadata mapping back to their original PDF page.',
        },
        {
          page: 11,
          passage:
            'Users can verify AI answers by inspecting supporting passages and page numbers.',
        },
      ],
    };
  }

  return postJson('/api/ask', {
    document_id: documentId,
    question,
    chat_history: chatHistory,
  });
}
