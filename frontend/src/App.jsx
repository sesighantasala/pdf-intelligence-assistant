import { useEffect, useRef, useState } from 'react'
import CitationCard from './components/CitationCard'
import { askQuestion, summarizePdf, uploadPdf } from './services/api'
import './App.css'

function LoadingSpinner({ label }) {
  return (
    <div className="loading-indicator" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

function ErrorBanner({ message }) {
  return (
    <div className="error-banner" role="alert">
      <span className="error-banner-label">Error:</span> {message}
    </div>
  )
}

function App() {
  const [document, setDocument] = useState(null)
  const [isUploading, setIsUploading] = useState(false)
  const [fileError, setFileError] = useState('')

  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([])
  const [isAsking, setIsAsking] = useState(false)
  const [questionError, setQuestionError] = useState('')

  const [summaryResult, setSummaryResult] = useState(null)
  const [isSummarizing, setIsSummarizing] = useState(false)
  const [summaryError, setSummaryError] = useState('')

  const fileInputRef = useRef(null)
  const chatEndRef = useRef(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [messages, isAsking])

  function handleReset() {
    setDocument(null)
    setFileError('')
    setQuestion('')
    setMessages([])
    setQuestionError('')
    setSummaryResult(null)
    setSummaryError('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }

    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf')

    if (!isPdf) {
      setFileError('Please choose a valid .pdf file.')
      return
    }

    setFileError('')
    setQuestionError('')
    setSummaryError('')
    setIsUploading(true)

    try {
      const uploaded = await uploadPdf(file)
      setDocument({
        document_id: uploaded.document_id,
        filename: uploaded.filename,
        total_pages: uploaded.total_pages,
      })
      setMessages([])
      setSummaryResult(null)
      setQuestion('')
    } catch (error) {
      setFileError(
        error instanceof Error
          ? error.message
          : 'Failed to upload and index PDF.',
      )
    } finally {
      setIsUploading(false)
    }
  }

  async function handleAskSubmit(event) {
    event.preventDefault()
    if (!document || isAsking || isUploading) {
      return
    }

    const trimmedQuestion = question.trim()
    if (!trimmedQuestion) {
      setQuestionError('Please enter a question before clicking Ask.')
      return
    }

    const chatHistory = messages.map(({ role, content }) => ({
      role,
      content,
    }))

    setQuestionError('')
    setQuestion('')
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: trimmedQuestion },
    ])
    setIsAsking(true)

    try {
      const response = await askQuestion(
        document.document_id,
        trimmedQuestion,
        chatHistory,
      )
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: response.answer,
          found_in_document: response.found_in_document,
          citations: response.citations || [],
        },
      ])
    } catch (error) {
      setQuestionError(
        error instanceof Error
          ? error.message
          : 'Failed to answer question. Please try again.',
      )
    } finally {
      setIsAsking(false)
    }
  }

  async function handleSummaryClick() {
    if (!document || isSummarizing || isUploading) {
      return
    }

    setSummaryError('')
    setIsSummarizing(true)

    try {
      const response = await summarizePdf(document.document_id)
      setSummaryResult({
        document_id: response.document_id,
        summary: response.summary,
      })
    } catch (error) {
      setSummaryError(
        error instanceof Error
          ? error.message
          : 'Failed to generate document summary.',
      )
    } finally {
      setIsSummarizing(false)
    }
  }

  const qaDisabled = !document || isUploading || isAsking
  const summaryDisabled = !document || isUploading || isSummarizing

  return (
    <main className="app-container">
      <header className="app-header">
        <div className="header-top">
          <h1>PDF Intelligence Assistant</h1>

          {document && (
            <div className="document-status-bar">
              <div className="document-pill" aria-live="polite">
                <span className="document-pill-name">{document.filename}</span>
                <span className="document-pill-pages">
                  {document.total_pages}{' '}
                  {document.total_pages === 1 ? 'page' : 'pages'}
                </span>
              </div>
              <button
                type="button"
                className="btn-reset"
                onClick={handleReset}
                disabled={isUploading || isAsking || isSummarizing}
              >
                Reset / New PDF
              </button>
            </div>
          )}
        </div>
        <p className="subtitle">
          Upload a PDF document to ask follow-up questions with page-level
          citations or generate a concise summary.
        </p>
      </header>

      <section className="card upload-card" aria-labelledby="upload-heading">
        <div className="card-header">
          <h2 id="upload-heading">1. Select a PDF File</h2>
        </div>
        <p className="helper-text">
          Choose a .pdf file from your device to extract text and index pages
          for Q&amp;A and summarization.
        </p>

        <div className="file-picker-row">
          <label
            htmlFor="pdf-file-input"
            className={`file-picker-button${isUploading ? ' is-disabled' : ''}`}
          >
            {isUploading ? 'Uploading...' : 'Choose PDF'}
          </label>
          <input
            ref={fileInputRef}
            id="pdf-file-input"
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFileChange}
            disabled={isUploading}
            className="file-input-hidden"
          />
          <div className="selected-file-box" aria-live="polite">
            <span className="selected-file-label">Active document:</span>
            <strong>
              {document
                ? `${document.filename} (${document.total_pages} ${document.total_pages === 1 ? 'page' : 'pages'})`
                : 'No PDF uploaded yet'}
            </strong>
          </div>
        </div>

        {isUploading && (
          <div className="status-row">
            <LoadingSpinner label="Uploading & indexing PDF..." />
          </div>
        )}

        {fileError && (
          <div className="status-row">
            <ErrorBanner message={fileError} />
          </div>
        )}
      </section>

      <div className="workspace-grid">
        <section className="card" aria-labelledby="qa-heading">
          <div className="card-header">
            <h2 id="qa-heading">2. Ask a Question</h2>
            {messages.length > 0 && (
              <span className="message-count-badge">
                {messages.length}{' '}
                {messages.length === 1 ? 'message' : 'messages'}
              </span>
            )}
          </div>

          <form className="question-form" onSubmit={handleAskSubmit} noValidate>
            <label htmlFor="question-input" className="input-label">
              Your question about the PDF
            </label>
            <div className="question-controls">
              <input
                id="question-input"
                type="text"
                className="question-input"
                placeholder={
                  document
                    ? 'Ask a question or follow-up about this PDF...'
                    : 'Upload a PDF above to start asking questions'
                }
                value={question}
                disabled={qaDisabled}
                onChange={(event) => {
                  setQuestion(event.target.value)
                  if (questionError) {
                    setQuestionError('')
                  }
                }}
              />
              <button
                type="submit"
                className="btn-primary"
                disabled={qaDisabled}
              >
                Ask
              </button>
            </div>
            {questionError && <ErrorBanner message={questionError} />}
          </form>

          <div className="result-panel" aria-live="polite">
            {messages.length === 0 && !isAsking ? (
              <p className="empty-state">
                {document
                  ? 'Your PDF is indexed. Ask your first question above to see cited answers.'
                  : 'Upload a PDF first to enable interactive Q&A.'}
              </p>
            ) : (
              <div className="chat-feed">
                {messages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={`chat-message chat-message--${message.role}`}
                  >
                    <div className="chat-role">
                      {message.role === 'user' ? 'You' : 'Assistant'}
                    </div>

                    {message.role === 'user' ? (
                      <p className="chat-user-text">{message.content}</p>
                    ) : message.found_in_document === false ? (
                      <div className="warning-box" role="status">
                        <strong className="warning-title">
                          Not found in the uploaded PDF
                        </strong>
                        <p>{message.content}</p>
                      </div>
                    ) : (
                      <div className="chat-assistant-body">
                        <p className="chat-answer-text">{message.content}</p>
                        {message.citations && message.citations.length > 0 && (
                          <div className="citations-section">
                            <h3 className="citations-heading">
                              Supporting Passages &amp; Page Citations
                            </h3>
                            <div className="citations-list">
                              {message.citations.map((citation, citIndex) => (
                                <CitationCard
                                  key={`${citation.page}-${citIndex}`}
                                  citation={citation}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {isAsking && <LoadingSpinner label="Searching PDF..." />}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>
        </section>

        <section className="card" aria-labelledby="summary-heading">
          <div className="card-header">
            <h2 id="summary-heading">3. Document Summary</h2>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleSummaryClick}
              disabled={summaryDisabled}
            >
              {isSummarizing ? 'Summarizing...' : 'Generate Summary'}
            </button>
          </div>
          <p className="helper-text">
            Generate a high-level overview of the uploaded PDF document.
          </p>

          {summaryError && (
            <div className="status-row status-row--spaced">
              <ErrorBanner message={summaryError} />
            </div>
          )}

          <div className="summary-display" aria-live="polite">
            {isSummarizing ? (
              <LoadingSpinner label="Generating summary..." />
            ) : summaryResult ? (
              <div>
                <p className="summary-meta">
                  Document: <strong>{document?.filename}</strong>
                </p>
                <p className="summary-text">{summaryResult.summary}</p>
              </div>
            ) : (
              <p className="empty-state">
                {document ? (
                  <>
                    Click <strong>Generate Summary</strong> above to summarize
                    this PDF.
                  </>
                ) : (
                  'Upload a PDF first to generate a document summary.'
                )}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}

export default App
