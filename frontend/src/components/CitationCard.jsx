function CitationCard({ citation }) {
  return (
    <div className="citation-item">
      <span className="citation-page">Page {citation.page}</span>
      <blockquote className="citation-quote">{citation.passage}</blockquote>
    </div>
  )
}

export default CitationCard
