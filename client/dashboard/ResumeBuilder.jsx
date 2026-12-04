import React, { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';

function savedProjects(entries) {
  const { mergeProjects, projectKey } = window.ElevateProjects;
  return mergeProjects(entries || []).map(project => ({
    id: projectKey(project.name), name: project.name, details: project.desc,
    stack: project.stack.join(', '), status: project.status || ''
  }));
}

function savedCertificates(entries) {
  const saved = new Map();
  for (const entry of entries || []) {
    const name = entry.name || entry.title;
    if (!name) continue;
    const fields = { name, details: entry.issuer || '', tag: entry.tag || '', issueDate: entry.issueDate || '' };
    const id = entry._id || JSON.stringify(fields);
    saved.set(id, { id, ...fields });
  }
  return [...saved.values()];
}

const skillCategories = [
  ['Programming Languages', /^(?:java|javascript|typescript|python|c\+\+|c#|c|sql|go|rust|ruby|php|kotlin|swift|r)(?:\s|$)/i],
  ['Backend & Web Development', /^(?:html5?|css3?|bootstrap|react(?:\.?js)?|node\.?js|express(?:\.?js)?|fastapi|django|flask|rest(?:ful)?|dom|async\/await|chrome extensions?)(?:\s|$)/i],
  ['Data Science & ML', /^(?:numpy|pandas|scikit-learn|sklearn|opencv|mediapipe|tensorflow|pytorch|machine learning|deep learning|llm\b|ollama|azure ai|azure speech)(?:\s|$)/i],
  ['Databases & Tools', /^(?:mongodb|sqlite|mysql|postgres(?:ql)?|redis|git|github|docker|aws|azure)(?:\s|$)/i]
];

function skillGroups(text) {
  const groups = new Map();
  for (const line of text.split(/\r?\n/)) {
    const [label, ...rest] = line.replace(/^\s*[•*-]\s+/, '').split(':');
    const explicitCategory = rest.length ? label.trim() : '';
    const entries = (rest.length ? rest.join(':') : label).split(',');
    for (const skill of entries.map(entry => entry.trim()).filter(Boolean)) {
      const category = explicitCategory || skillCategories.find(([, pattern]) => pattern.test(skill))?.[0] || 'Other Skills';
      if (!groups.has(category)) groups.set(category, new Set());
      groups.get(category).add(skill);
    }
  }
  const labels = text.includes(':') ? [...groups.keys()] : [...skillCategories.map(([label]) => label), 'Other Skills'];
  return labels.filter(label => groups.has(label)).map(label => ({ label, text: [...groups.get(label)].join(', ') }));
}

function fromProfile(profile) {
  const seed = window.ElevateData;
  const user = profile || { ...seed.DEFAULT_USERS[0], ...window.ElevateApp.getState().data };
  return {
    name: user.name || '', email: user.email || '', branch: user.branch || '',
    year: String(user.graduationYear || user.year || ''), cgpa: String(user.cgpa ?? ''),
    showCgpa: true, skills: skillGroups((user.skills || []).join('\n')).map(group => group.label + ': ' + group.text).join('\n'),
    projects: savedProjects(user.projects),
    certificates: savedCertificates(user.certificates)
  };
}

function Field({ label, value, onChange, multiline = false }) {
  const props = { value, onChange: e => onChange(e.target.value) };
  return <label className="ws-field">{label}{multiline ? <textarea rows="3" {...props} /> : <input {...props} />}</label>;
}

function Entries({ type, saved, items, onChange }) {
  const project = type === 'project';
  const title = project ? 'Projects' : 'Certifications';
  const change = (id, field, value) => onChange(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  function select(entry, included) {
    if (items.some(item => item.id === entry.id)) change(entry.id, 'included', included);
    else if (included) onChange([...items, { ...entry }]);
  }
  return <fieldset><legend>{title}</legend>
    {saved.length > 0 && <fieldset className="saved-entries"><legend>Include saved {title.toLowerCase()}</legend>
      {saved.map(entry => <label key={entry.id} className="ws-check">
        <input type="checkbox" checked={items.some(item => item.id === entry.id && item.included !== false)}
          onChange={event => select(entry, event.target.checked)} />
        {entry.name}{!project && entry.details && ' · ' + entry.details}
      </label>)}
    </fieldset>}
    {items.filter(item => item.included !== false).map(item => <div className="ws-entry" key={item.id}>
      <Field label={project ? 'Project name' : 'Certificate title'} value={item.name} onChange={v => change(item.id, 'name', v)} />
      <Field label={project ? 'Description' : 'Issuer'} multiline={project} value={item.details} onChange={v => change(item.id, 'details', v)} />
      {project && <Field label="Technologies" value={item.stack} onChange={v => change(item.id, 'stack', v)} />}
      {project && <Field label="Project status" value={item.status} onChange={v => change(item.id, 'status', v)} />}
      {!project && <Field label="Domain" value={item.tag} onChange={v => change(item.id, 'tag', v)} />}
      {!project && <Field label="Issue date" value={item.issueDate} onChange={v => change(item.id, 'issueDate', v)} />}
      <button type="button" className="ws-link" onClick={() => saved.some(entry => entry.id === item.id)
        ? select(item, false) : onChange(items.filter(row => row.id !== item.id))}>Remove {type}</button>
    </div>)}
    <button type="button" className="ws-secondary" onClick={() => onChange([...items, { id: crypto.randomUUID(), name: '', details: '',
      ...(project ? { stack: '', status: '' } : { tag: '', issueDate: '' }) }])}>Add {type}</button>
  </fieldset>;
}

function resumeContent(value) {
  const education = [value.branch, value.year && 'Graduating ' + value.year, value.showCgpa && value.cgpa && 'CGPA ' + value.cgpa].filter(Boolean);
  const projects = value.projects.filter(row => row.included !== false && (row.name || row.details || row.stack));
  const certificates = value.certificates.filter(row => row.included !== false && (row.name || row.details))
    .map(row => ({ id: row.id, text: [row.name, row.details, row.tag, row.issueDate].filter(Boolean).join(' · ') }));
  return { name: value.name, email: value.email, education: education.join(' · '),
    skills: skillGroups(value.skills), projects, certificates };
}

function Preview({ value }) {
  return <article id="resume-preview" className="resume-paper" aria-label="Résumé preview">
    <h2>{value.name || 'Your name'}</h2>{value.email && <p>{value.email}</p>}
    {value.education && <section><h3>Education</h3><p>{value.education}</p></section>}
    {value.skills.length > 0 && <section><h3>Technical Skills</h3><ul>{value.skills.map(group =>
      <li key={group.label}><strong>{group.label}: </strong>{group.text}</li>)}</ul></section>}
    {value.projects.length > 0 && <section><h3>Projects</h3>{value.projects.map(p => <div className="paper-entry" key={p.id}><strong>{p.name}</strong>{p.status && ' · ' + p.status}
      {p.details && <p>{p.details}</p>}{p.stack && <small>{p.stack}</small>}</div>)}</section>}
    {value.certificates.length > 0 && <section><h3>Certifications</h3><ul>{value.certificates.map(c => <li key={c.id}>{c.text}</li>)}</ul></section>}
  </article>;
}

export function ResumeBuilder() {
  const { profile, draft, saveDraft } = useOutletContext();
  const initial = useMemo(() => fromProfile(profile), [profile]);
  const value = draft || initial;
  const resume = resumeContent(value);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  async function download() {
    setDownloading(true);
    setDownloadError('');
    try {
      const { downloadResume } = await import('./downloadResume');
      await downloadResume(resume);
    } catch {
      setDownloadError('Could not download your PDF. Please try again.');
    } finally {
      setDownloading(false);
    }
  }
  const change = (field, next) => saveDraft({ ...value, [field]: next });
  return <section id="resume" tabIndex={-1} className="elevate-card workspace-page builder" aria-labelledby="builder-heading">
    <div className="ws-actions"><h1 id="builder-heading" className="section-heading-editorial">Resume Builder</h1>
      <button type="button" className="btn btn-primary btn-sm" disabled={downloading} onClick={download}>
        {downloading ? 'Preparing PDF…' : 'Download PDF'}</button></div>
    {downloadError && <p role="alert">{downloadError}</p>}
    <p className="workspace-muted">{!profile && 'Demo profile. '}Draft edits last for this visit.</p>
    <div className="builder-grid"><form className="builder-form" aria-label="Resume editor" tabIndex={0} onSubmit={e => e.preventDefault()}>
      <fieldset><legend>Personal details</legend>
        <Field label="Full name" value={value.name} onChange={v => change('name', v)} />
        <Field label="Email" value={value.email} onChange={v => change('email', v)} />
      </fieldset>
      <fieldset><legend>Education & skills</legend>
        <Field label="Degree or branch" value={value.branch} onChange={v => change('branch', v)} />
        <Field label="Graduation year" value={value.year} onChange={v => change('year', v)} />
        <Field label="CGPA" value={value.cgpa} onChange={v => change('cgpa', v)} />
        <label className="ws-check"><input type="checkbox" checked={value.showCgpa} onChange={e => change('showCgpa', e.target.checked)} /> Include CGPA</label>
        <Field label="Technical skills (one category per line)" multiline value={value.skills} onChange={v => change('skills', v)} />
      </fieldset>
      <Entries type="project" saved={initial.projects} items={value.projects} onChange={items => change('projects', items)} />
      <Entries type="certificate" saved={initial.certificates} items={value.certificates} onChange={items => change('certificates', items)} />
    </form><div className="builder-preview" role="region" aria-label="Live resume preview" tabIndex={0}><Preview value={resume} /></div></div>
  </section>;
}
