import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { createBrowserRouter, Link, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom';
import { StudyLibrary } from './StudyLibrary';
import { InterviewFeed } from './InterviewFeed';
import { ResumeBuilder } from './ResumeBuilder';
import './workspace.css';

const pages = [
  ['profile', 'Student Profile'], ['assets', 'Resume & Certificates'],
  ['resume', 'Resume Builder'], ['portfolio', 'Project Showcase'],
  ['interviews', 'Interview Hub'], ['library', 'Learning Resources'], ['placements', 'Placement Drives']
];

function sectionFor(slug) {
  return document.getElementById(slug === 'library' ? 'resources' : slug);
}

function Shell() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const inDashboard = pathname.startsWith('/dashboard');
    document.getElementById('dashboard-view').style.display = inDashboard ? 'block' : 'none';
    document.getElementById('landing-view').style.display = inDashboard ? 'none' : 'block';
    const page = pages.find(([slug]) => pathname.split('/')[2] === slug);
    document.title = page ? page[1] + ' · Elevate' : 'Elevate · Student placement portal';
    if (!inDashboard) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return <Outlet />;
}

function Dashboard() {
  const location = useLocation();
  const slug = location.pathname.split('/')[2];
  const firstVisit = useRef(true);
  const [visibleSection, setVisibleSection] = useState('profile');
  const [profile, setProfile] = useState(() => window.ElevateAuth.getCurrentUser());
  const [draft, setDraft] = useState(null);
  useEffect(() => {
    const refresh = () => setProfile(window.ElevateAuth.getCurrentUser());
    refresh();
    window.addEventListener('elevate:profile', refresh);
    return () => window.removeEventListener('elevate:profile', refresh);
  }, []);
  const owner = profile?.id || profile?._id || profile?.email || 'guest';
  useEffect(() => { setDraft(null); }, [owner]);

  useEffect(() => {
    const section = sectionFor(slug);
    if (!section) return;
    const showFromTop = firstVisit.current && slug === 'profile';
    firstVisit.current = false;
    if (showFromTop) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    section.focus({ preventScroll: true });
    const align = () => section.scrollIntoView({ behavior: 'instant', block: 'start' });
    align();
    // Keep the destination in view while earlier sections load, until the reader scrolls away.
    const layout = new ResizeObserver(align);
    layout.observe(section.closest('.platform-layout-grid'));
    const input = new AbortController();
    const stop = () => {
      layout.disconnect();
      input.abort();
    };
    for (const event of ['wheel', 'pointerdown', 'touchstart', 'keydown']) {
      window.addEventListener(event, stop, { passive: true, signal: input.signal });
    }
    return stop;
  }, [location.key, slug]);

  useEffect(() => {
    if (slug === 'resume' || !sectionFor(slug)) return;
    const sections = pages.filter(([id]) => id !== 'resume')
      .map(([id]) => [id, sectionFor(id)]);
    const update = () => {
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      const header = document.getElementById('topbar').getBoundingClientRect();
      let current = 'profile';
      for (const [id, section] of sections) {
        if (section && section.getBoundingClientRect().top <= header.bottom + 24) current = id;
      }
      setVisibleSection(atBottom ? 'placements' : current);
    };
    // Content can change height as the library loads or the student edits the profile.
    const observer = new ResizeObserver(update);
    for (const [, section] of sections) if (section) observer.observe(section);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [slug]);

  const active = slug === 'resume' ? 'resume' : visibleSection;
  return <>
    {slug !== 'resume' && createPortal(<InterviewFeed />, document.getElementById('interview-list'))}
    {createPortal(pages.map(([slug, label]) =>
      <Link key={slug} to={'/dashboard/' + slug} aria-current={active === slug ? 'location' : undefined}
        className={'nav-link-custom' + (active === slug ? ' active' : '')}><span>{label}</span></Link>
    ), document.getElementById('dashboard-nav'))}
    {createPortal(<Link to="/dashboard/resume" className="btn btn-primary btn-sm">Build Resume</Link>,
      document.getElementById('resume-builder-action'))}
    <Outlet context={{ profile, draft: draft?.owner === owner ? draft.value : null,
      saveDraft: value => setDraft({ owner, value }) }} />
  </>;
}

const router = createBrowserRouter([{ element: <Shell />, children: [
  { path: '/', element: null }, { path: '/index.html', element: null },
  { path: '/dashboard', element: <Dashboard />, children: [
    { index: true, element: <Navigate replace to="profile" /> },
    ...pages.filter(([id]) => id !== 'resume').map(([id]) => ({
      path: id === 'library' ? 'library/:documentId?' : id, element: <StudyLibrary />
    })),
    { path: 'resume', element: <ResumeBuilder /> },
    { path: '*', element: <Navigate replace to="/dashboard/profile" /> }
  ] }
]}]);
window.ElevateRoutes = router;
createRoot(document.getElementById('workspace-router')).render(<RouterProvider router={router} />);
