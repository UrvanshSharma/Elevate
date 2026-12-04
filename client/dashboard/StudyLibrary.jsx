import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDashboardFeed } from './useDashboardFeed';
import { ResourceCard, ResourceGrid } from './ResourceCard';

export function StudyLibrary() {
  const { documentId } = useParams();
  const [query, setQuery] = useState('');
  const { data, error, retry } = useDashboardFeed('/api/study-library');

  const documents = data?.documents || [];
  const term = query.trim().toLowerCase();
  const visible = documents.filter(doc => doc.title.toLowerCase().includes(term));
  const selected = documents.find(doc => doc.id === documentId);
  const pdfUrl = id => '/api/study-library/' + id + '/pdf';
  return <section id="resources" tabIndex={-1} className="elevate-card workspace-page mb-4" aria-labelledby="resources-heading">
    <h2 id="resources-heading" className="section-heading-editorial">Preparation Study Packs</h2>
    <p className="workspace-muted"><a href="https://jeffe.cs.illinois.edu/teaching/algorithms/" target="_blank" rel="noreferrer">Algorithms by Jeff Erickson</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
    {error && <p role="alert">Couldn’t load the library. <button className="ws-link" onClick={retry}>Try again</button></p>}
    {!data && !error && <p role="status">Loading study documents…</p>}
    {data && <>
      {data.failed && <p role="status">{documents.length ? 'Couldn’t refresh the library. Showing saved PDFs.' : 'The PDF source is unavailable.'}</p>}
      {selected && <section className="reader-panel" aria-label="Document preview">
        <div className="ws-actions"><h2>{selected.title}</h2><Link to="/dashboard/library">Close preview</Link></div>
        <iframe title={selected.title} src={pdfUrl(selected.id)} />
        <a href={pdfUrl(selected.id)} target="_blank" rel="noreferrer">Open PDF in a new tab ↗</a>
      </section>}
      {documentId && !selected && !data.refreshing && <p role="status">This document isn’t in the saved collection.</p>}
      <label className="ws-field">Search by topic<input type="search" placeholder="Try recursion or graphs" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <ResourceGrid key={term} label="PDFs">{visible.map(doc => <ResourceCard key={doc.id}
        title={<Link to={'/dashboard/library/' + doc.id}>{doc.title}</Link>}>
        <Link aria-label={'Read ' + doc.title} to={'/dashboard/library/' + doc.id}>Read PDF</Link>
        <a aria-label={'Download ' + doc.title} href={pdfUrl(doc.id) + '?download=1'} download>Download</a>
      </ResourceCard>)}</ResourceGrid>
      {!visible.length && (documents.length > 0 || !data.failed) && <p role="status">{documents.length ? 'No chapters match your search.' : data.refreshing ? 'Loading chapters…' : 'No chapters available yet.'}</p>}
    </>}
  </section>;
}
