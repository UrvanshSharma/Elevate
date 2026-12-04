import React, { useState } from 'react';
import { useDashboardFeed } from './useDashboardFeed';
import { ResourceCard, ResourceGrid } from './ResourceCard';

const archive = 'https://www.geeksforgeeks.org/category/experiences/interview-experiences/';

export function InterviewFeed() {
  const { data, error } = useDashboardFeed('/api/interviews');
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const matches = (data?.experiences || []).filter(item => item.title.toLowerCase().includes(term));

  return <>
    <p className="workspace-muted"><a href={archive} target="_blank" rel="noreferrer">GeeksforGeeks interview archive</a></p>
    {!data && !error && <p role="status">Loading interview experiences…</p>}
    {(error || data?.stale) && <p role="status">{data?.lastSuccess
      ? 'Couldn’t refresh the list. Showing saved articles.'
      : 'Interview articles are temporarily unavailable.'}</p>}
    {data && <>
      <label className="ws-field">Search by company or role
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. Infosys or software engineer" />
      </label>
      <ResourceGrid key={term} label="experiences">{matches.map(item => <ResourceCard key={item.url} title={item.title}
        detail={item.updated && <p className="resource-date">Updated <time dateTime={item.updated}>
          {new Date(item.updated).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' })}</time></p>}>
        <a href={item.url} target="_blank" rel="noreferrer" aria-label={'Read experience: ' + item.title}>Read experience</a>
        <a href={'https://www.youtube.com/results?search_query=' + encodeURIComponent(item.title)}
          target="_blank" rel="noreferrer" aria-label={'Find videos on YouTube: ' + item.title}>Find videos on YouTube</a>
      </ResourceCard>)}</ResourceGrid>
      {!matches.length && <p role="status">No articles match your search.</p>}
    </>}
  </>;
}
