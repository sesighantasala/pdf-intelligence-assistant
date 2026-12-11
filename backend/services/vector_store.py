"""FAISS vector store service for indexing and searching PDF chunks with Gemini embeddings."""

import json
import os

from dotenv import load_dotenv
import faiss
from google import genai
import numpy as np

# Load environment variables from .env (such as GEMINI_API_KEY).
load_dotenv()

# Initialize the Gemini API client once so it can be reused across calls.
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

# Root folder where each document's FAISS index and chunk metadata are stored.
INDEX_BASE_DIR = "faiss_indexes"
EMBEDDING_MODEL = "gemini-embedding-001"


def _get_doc_paths(doc_id: str) -> tuple[str, str, str]:
    """Return (doc_dir, index_path, chunks_path) for a given document ID."""
    doc_dir = os.path.join(INDEX_BASE_DIR, doc_id)
    index_path = os.path.join(doc_dir, "index.faiss")
    chunks_path = os.path.join(doc_dir, "chunks.json")
    return doc_dir, index_path, chunks_path


def embed_texts(texts: list[str]) -> np.ndarray:
    """Generate L2-normalized float32 embeddings for a list of strings."""
    if not texts:
        raise ValueError("texts must not be empty")

    # Request embeddings for all texts in the list from Gemini.
    response = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=texts,
    )

    if not response.embeddings:
        raise ValueError("Gemini API returned no embeddings")

    # Convert the list of embedding vectors into a contiguous float32 NumPy array for FAISS.
    vectors = np.array(
        [embedding.values for embedding in response.embeddings],
        dtype=np.float32,
    )
    vectors = np.ascontiguousarray(vectors, dtype=np.float32)

    # Normalize each vector to unit length so inner product equals cosine similarity.
    faiss.normalize_L2(vectors)
    return vectors


def save_document_index(doc_id: str, chunks: list[dict]) -> dict:
    """Embed document chunks and persist the FAISS index and chunk metadata to disk."""
    if not chunks:
        raise ValueError("chunks must not be empty")

    # Extract only the text field from each chunk to generate embeddings.
    texts = [chunk["text"] for chunk in chunks]
    vectors = embed_texts(texts)

    # Build an exact inner-product FAISS index matching the embedding dimensionality.
    dimension = vectors.shape[1]
    index = faiss.IndexFlatIP(dimension)
    index.add(vectors)

    # Ensure faiss_indexes/<doc_id>/ exists, then save both index.faiss and chunks.json.
    doc_dir, index_path, chunks_path = _get_doc_paths(doc_id)
    os.makedirs(doc_dir, exist_ok=True)

    faiss.write_index(index, index_path)
    with open(chunks_path, "w", encoding="utf-8") as f:
        json.dump(chunks, f, ensure_ascii=False, indent=2)

    return {
        "doc_id": doc_id,
        "status": "indexed",
        "total_chunks": len(chunks),
    }


def search_document(doc_id: str, query: str, top_k: int = 4) -> list[dict]:
    """Search a stored document index for the top_k most relevant chunks."""
    _, index_path, chunks_path = _get_doc_paths(doc_id)

    if not os.path.exists(index_path) or not os.path.exists(chunks_path):
        raise FileNotFoundError(
            f"Index files not found for doc_id='{doc_id}' in '{os.path.dirname(index_path)}'"
        )

    # Load the saved FAISS index and the corresponding ordered chunk list.
    index = faiss.read_index(index_path)
    with open(chunks_path, "r", encoding="utf-8") as f:
        chunks: list[dict] = json.load(f)

    if not chunks or top_k <= 0:
        return []

    # Embed the search query and ask FAISS for up to min(top_k, len(chunks)) matches.
    query_vector = embed_texts([query])
    k = min(top_k, len(chunks))
    scores, indices = index.search(query_vector, k)

    # Pair each matched chunk with its similarity score (skipping invalid -1 indices).
    results: list[dict] = []
    for score, idx in zip(scores[0], indices[0]):
        if idx == -1 or idx >= len(chunks):
            continue
        chunk = chunks[idx]
        results.append(
            {
                "chunk_id": chunk["chunk_id"],
                "page_number": chunk["page_number"],
                "text": chunk["text"],
                "score": float(score),
            }
        )

    return results
