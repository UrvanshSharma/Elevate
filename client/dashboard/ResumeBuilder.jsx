import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';

function getSavedProjects(entries) {
  const { mergeProjects, projectKey } = window.ElevateProjects;
  return mergeProjects(entries || []).map(project => ({
    id: projectKey(project.name), name: project.name, details: project.desc,
    stack: project.stack.join(', '), status: project.status || ''
  }));
}

function getSavedCertificates(entries) {
  const saved = new Map();
  for (const entry of entries || []) {
    const item = typeof entry === 'string' ? { title: entry } : entry;
    const name = item?.name || item?.title;
    if (!name) continue;
    const fields = { name, details: item.issuer || '', tag: item.tag || '', issueDate: item.issueDate || '' };
    const id = item._id || JSON.stringify(fields);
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

function groupSkills(text) {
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

function createResumeDraft(profile) {
  const seed = window.ElevateData;
  const user = profile || { ...seed.DEFAULT_USERS[0], ...window.ElevateApp.getState().data };
  return {
    name: user.name || '', email: user.email || '', branch: user.branch || '',
    year: String(user.graduationYear || user.year || ''), cgpa: String(user.cgpa ?? ''),
    showCgpa: true, skills: groupSkills((user.skills || []).join('\n')).map(group => group.label + ': ' + group.text).join('\n'),
    projects: getSavedProjects(user.projects),
    certificates: getSavedCertificates(user.certificates)
  };
}

function Field({ label, value, onChange, multiline = false, previewTarget }) {
  const id = useId();
  const props = { id, value, onChange: e => onChange(e.target.value) };
  return <div className="ws-field" data-preview-target={previewTarget}><label htmlFor={id}>{label}</label>
    {multiline ? <textarea rows="3" {...props} /> : <input {...props} />}</div>;
}

function ResumeEntries({ type, saved, items, onChange }) {
  const project = type === 'project';
  const title = project ? 'Projects' : 'Certifications';
  const change = (id, field, value) => onChange(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  function select(entry, included) {
    if (items.some(item => item.id === entry.id)) change(entry.id, 'included', included);
    else if (included) onChange([...items, { ...entry }]);
  }
  return <fieldset data-preview-target={'preview-' + type}><legend>{title}</legend>
    <fieldset className="saved-entries"><legend>Include saved {title.toLowerCase()}</legend>
      {saved.length > 0 ? saved.map(entry => <label key={entry.id} className="ws-check">
        <input type="checkbox" checked={items.some(item => item.id === entry.id && item.included !== false)}
          onChange={event => select(entry, event.target.checked)} />
        {entry.name}{!project && entry.details && ' · ' + entry.details}
      </label>) : (
        <p className="workspace-muted">No saved {title.toLowerCase()} in Elevate yet.</p>
      )}
    </fieldset>
    {items.filter(item => item.included !== false).map(item => <div className="ws-entry" key={item.id}
      data-preview-target={entryAnchor(type, item.id)}>
      <Field label={project ? 'Project name' : 'Certificate title'} value={item.name} onChange={v => change(item.id, 'name', v)} />
      <Field label={project ? 'Description' : 'Issuer'} multiline={project} value={item.details} onChange={v => change(item.id, 'details', v)} />
      {project && <Field label="Technologies" value={item.stack} onChange={v => change(item.id, 'stack', v)} />}
      {project && <Field label="Project status" value={item.status} onChange={v => change(item.id, 'status', v)} />}
      {!project && <Field label="Domain" value={item.tag} onChange={v => change(item.id, 'tag', v)} />}
      {!project && <Field label="Issue date" value={item.issueDate} onChange={v => change(item.id, 'issueDate', v)} />}
      <button type="button" className="ws-link" onClick={() => saved.some(entry => entry.id === item.id)
        ? select(item, false) : onChange(items.filter(row => row.id !== item.id))}>Remove {type}</button>
    </div>)}
    <button type="button" className="ws-secondary" onClick={() => onChange([...items, { id: crypto.getRandomValues(new Uint32Array(4)).join('-'), name: '', details: '',
      ...(project ? { stack: '', status: '' } : { tag: '', issueDate: '' }) }])}>Add {type}</button>
  </fieldset>;
}

function buildResumeContent(value) {
  const education = [value.branch, value.year && 'Graduating ' + value.year, value.showCgpa && value.cgpa && 'CGPA ' + value.cgpa].filter(Boolean);
  const projects = value.projects.filter(row => row.included !== false && (row.name || row.details || row.stack));
  const certificates = value.certificates.filter(row => row.included !== false && (row.name || row.details))
    .map(row => ({ id: row.id, text: [row.name, row.details, row.tag, row.issueDate].filter(Boolean).join(' · ') }));
  return { name: value.name, email: value.email, education: education.join(' · '),
    skills: groupSkills(value.skills), projects, certificates };
}

function ResumePreview({ value }) {
  return <article id="resume-preview" className="resume-paper" aria-label="Résumé preview">
    <h2>{value.name || 'Your name'}</h2>{value.email && <p>{value.email}</p>}
    {value.education && <section id="preview-education"><h3>Education</h3><p>{value.education}</p></section>}
    {value.skills.length > 0 && <section id="preview-skills"><h3>Technical Skills</h3><ul>{value.skills.map(group =>
      <li key={group.label}><strong>{group.label}: </strong>{group.text}</li>)}</ul></section>}
    {value.projects.length > 0 && <section id="preview-project"><h3>Projects</h3>{value.projects.map(p => <div className="paper-entry" key={p.id} id={entryAnchor('project', p.id)}><strong>{p.name}</strong>{p.status && ' · ' + p.status}
      {p.details && <p>{p.details}</p>}{p.stack && <small>{p.stack}</small>}</div>)}</section>}
    {value.certificates.length > 0 && <section id="preview-certificate"><h3>Certifications</h3><ul>{value.certificates.map(c => <li key={c.id} id={entryAnchor('certificate', c.id)}>{c.text}</li>)}</ul></section>}
  </article>;
}

function entryAnchor(type, id) {
  return 'preview-' + type + '-' + encodeURIComponent(id);
}

export function ResumeBuilder() {
  const { profile, profileVersion, draft, saveDraft } = useOutletContext();
  const initial = useMemo(() => createResumeDraft(profile), [profile, profileVersion]);
  const value = draft || initial;
  const resume = buildResumeContent(value);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(true);
  const builder = useRef(null);
  const preview = useRef(null);
  const previewButton = useRef(null);
  const pendingTarget = useRef(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    // The phone keyboard reduces the visible area even when the layout viewport stays tall.
    const resize = () => builder.current.style.setProperty('--preview-window', viewport.height * .24 + 'px');
    resize();
    viewport.addEventListener('resize', resize);
    return () => viewport.removeEventListener('resize', resize);
  }, []);

  function followField() {
    if (!pendingTarget.current || !previewButton.current?.offsetHeight || !preview.current?.clientHeight) return;
    const target = document.getElementById(pendingTarget.current);
    if (!target) return;
    preview.current.scrollTop += target.getBoundingClientRect().top - preview.current.getBoundingClientRect().top;
    pendingTarget.current = null;
  }
  // A new field can receive focus before its first character creates a preview entry.
  useLayoutEffect(followField);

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
  return <section id="resume" ref={builder} tabIndex={-1} className="elevate-card workspace-page builder"
    data-preview-open={previewOpen} aria-labelledby="builder-heading">
    <h1 id="builder-heading" className="section-title">Resume Builder</h1>
    <p className="workspace-muted builder-note">{!profile && 'Demo profile. '}Draft edits last for this visit.</p>
    <div className="builder-preview-panel">
      <div className="builder-toolbar">
        <button ref={previewButton} type="button" className="builder-preview-toggle" aria-controls="builder-live-preview"
          aria-expanded={previewOpen} onClick={() => setPreviewOpen(!previewOpen)}>
          {previewOpen ? 'Hide preview' : 'Show preview'}
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={downloading} onClick={download}>
          {downloading ? 'Preparing PDF…' : 'Download PDF'}</button>
      </div>
      {downloadError && <p className="builder-error" role="alert">{downloadError}</p>}
      <div id="builder-live-preview" ref={preview} className="builder-preview" role="region" aria-label="Live resume preview" tabIndex={0}>
        <ResumePreview value={resume} />
      </div>
    </div>
    <form className="builder-form" aria-label="Resume editor" tabIndex={0} onSubmit={e => e.preventDefault()}
      onFocus={event => {
        pendingTarget.current = event.target.closest('[data-preview-target]')?.dataset.previewTarget;
        followField();
      }}>
      <fieldset data-preview-target="resume-preview"><legend>Personal details</legend>
        <Field label="Full name" value={value.name} onChange={v => change('name', v)} />
        <Field label="Email" value={value.email} onChange={v => change('email', v)} />
      </fieldset>
      <fieldset data-preview-target="preview-education"><legend>Education & skills</legend>
        <Field label="Degree or branch" value={value.branch} onChange={v => change('branch', v)} />
        <Field label="Graduation year" value={value.year} onChange={v => change('year', v)} />
        <Field label="CGPA" value={value.cgpa} onChange={v => change('cgpa', v)} />
        <label className="ws-check"><input type="checkbox" checked={value.showCgpa} onChange={e => change('showCgpa', e.target.checked)} /> Include CGPA</label>
        <Field label="Technical skills (one category per line)" previewTarget="preview-skills" multiline value={value.skills} onChange={v => change('skills', v)} />
      </fieldset>
      <ResumeEntries type="project" saved={initial.projects} items={value.projects} onChange={items => change('projects', items)} />
      <ResumeEntries type="certificate" saved={initial.certificates} items={value.certificates} onChange={items => change('certificates', items)} />
    </form>
  </section>;
}
