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

function getPageSection(pageId) {
  return document.getElementById(pageId === 'library' ? 'resources' : pageId);
}

function PageLayout() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const inDashboard = pathname.startsWith('/dashboard');
    document.getElementById('dashboard-view').style.display = inDashboard ? 'block' : 'none';
    document.getElementById('landing-view').style.display = inDashboard ? 'none' : 'block';
    const page = pages.find(([pageId]) => pathname.split('/')[2] === pageId);
    document.title = page ? page[1] + ' · Elevate' : 'Elevate · Student placement portal';
    if (!inDashboard) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return <Outlet />;
}

const compactScreen = window.matchMedia('(max-width: 1024px)');

function MobileMenu({ children }) {
  const dialog = useRef(null);
  return <>
    {createPortal(<button type="button" className="dashboard-menu-button" aria-label="Open dashboard sections"
      aria-haspopup="dialog" aria-controls="sections-menu" onClick={() => dialog.current.showModal()}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M3 6h18M3 12h18M3 18h18" />
      </svg>
    </button>, document.getElementById('dashboard-menu-slot'))}
    {createPortal(<dialog ref={dialog} id="sections-menu" aria-labelledby="menu-heading"
      onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div className="sections-menu-content">
        <header><h2 id="menu-heading" className="sidebar-title">Placement Studio</h2>
          <button type="button" aria-label="Close dashboard sections" onClick={() => dialog.current.close()}>×</button>
        </header>
        <nav className="sidebar-nav" aria-label="Dashboard navigation"
          onClick={event => { if (event.target.closest('a')) dialog.current.close(); }}>{children}</nav>
      </div>
    </dialog>, document.body)}
  </>;
}

function Dashboard() {
  const location = useLocation();
  const pageId = location.pathname.split('/')[2];
  const [compact, setCompact] = useState(compactScreen.matches);
  const firstVisit = useRef(true);
  const [visibleSection, setVisibleSection] = useState('profile');
  const [profile, setProfile] = useState(() => window.ElevateAuth.getCurrentUser());
  const [profileVersion, setProfileVersion] = useState(0);
  const [draft, setDraft] = useState(null);
  useEffect(() => {
    if (pageId === 'placements') window.ElevateApp?.fetchLiveOpportunities();
  }, [pageId]);
  useLayoutEffect(() => {
    const update = () => setCompact(compactScreen.matches);
    compactScreen.addEventListener('change', update);
    update();
    return () => compactScreen.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const refresh = () => {
      setProfile(window.ElevateAuth.getCurrentUser());
      setProfileVersion(version => version + 1);
    };
    refresh();
    window.addEventListener('elevate:profile', refresh);
    return () => window.removeEventListener('elevate:profile', refresh);
  }, []);
  const owner = profile?.id || profile?._id || profile?.email || 'guest';
  useEffect(() => { setDraft(null); }, [owner]);

  useEffect(() => {
    const section = getPageSection(pageId);
    if (!section) return;
    const isFirstProfileVisit = firstVisit.current && pageId === 'profile';
    firstVisit.current = false;
    if (isFirstProfileVisit) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    section.focus({ preventScroll: true });
    const scrollToSection = () => section.scrollIntoView({ behavior: 'instant', block: 'start' });
    scrollToSection();
    // Keep the destination in view while earlier sections load, until the reader scrolls away.
    const sectionObserver = new ResizeObserver(scrollToSection);
    sectionObserver.observe(section.closest('.platform-layout-grid'));
    const scrollListeners = new AbortController();
    const stop = () => {
      sectionObserver.disconnect();
      scrollListeners.abort();
    };
    for (const event of ['wheel', 'pointerdown', 'touchstart', 'keydown']) {
      window.addEventListener(event, stop, { passive: true, signal: scrollListeners.signal });
    }
    return stop;
  }, [location.key, pageId]);

  useEffect(() => {
    if (pageId === 'resume' || !getPageSection(pageId)) return;
    const sections = pages.filter(([id]) => id !== 'resume')
      .map(([id]) => [id, getPageSection(id)]);
    const update = () => {
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      const headerBottom = document.getElementById('topbar').getBoundingClientRect().bottom;
      let current = 'profile';
      for (const [id, section] of sections) {
        if (section && section.getBoundingClientRect().top <= headerBottom + 24) current = id;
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
  }, [pageId]);

  const active = pageId === 'resume' ? pageId : visibleSection;
  const links = pages.map(([id, label]) =>
    <Link key={id} to={'/dashboard/' + id} aria-current={active === id ? 'location' : undefined}
      className={'nav-link-custom' + (active === id ? ' active' : '')}>{label}</Link>
  );
  return <>
    {pageId !== 'resume' && createPortal(<InterviewFeed />, document.getElementById('interview-list'))}
    {compact ? <MobileMenu>{links}</MobileMenu> : createPortal(links, document.getElementById('dashboard-nav'))}
    {createPortal(<Link to="/dashboard/resume" className="btn btn-primary btn-sm">Build Resume</Link>,
      document.getElementById('resume-builder-action'))}
    <Outlet context={{ profile, profileVersion, draft: draft?.owner === owner ? draft.value : null,
      saveDraft: value => setDraft({ owner, value }) }} />
  </>;
}

const router = createBrowserRouter([{ element: <PageLayout />, children: [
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
