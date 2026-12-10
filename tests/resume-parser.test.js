const assert = require('node:assert/strict');
const test = require('node:test');
const { extractResumeData, extractTextFromBuffer } = require('../server/resume-parser');
const { mergeCertificates } = require('../server/certificates');
const { readBounded } = require('../server/read-response');

test('printed skills and project technologies survive partial or unavailable Gemini results', async t => {
  const text = ['TECHNICAL SKILLS', 'Languages: Java, C++, SQL', 'Data & ML: NumPy, Pandas,',
    'Scikit-learn', 'Tools: SQLite | GitHub', 'PROJECTS', 'Camera | OpenCV, Python',
    '• Detected shapes.', 'EDUCATION', 'B.Tech'].join('\n');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ candidates: [
    { content: { parts: [{ text: JSON.stringify({ skills: ['numpy'] }) }] } }
  ] }));
  for (const key of ['', 'test-key']) {
    const result = await extractResumeData(text, 'resume.txt', key);
    assert.deepEqual(result.skills, ['Java', 'C++', 'SQL', 'NumPy', 'Pandas', 'Scikit-learn', 'SQLite', 'GitHub', 'OpenCV', 'Python']);
  }
});

test('keeps a whole PDF certification section even when Gemini returns partial metadata', async t => {
  const resume = ['PROJECTS', 'Weather app | Python', '• Track city forecasts.',
    'CERTIFICATIONS', '• Vendor Certified: Fundamentals • Neural Networks and', 'Deep Learning',
    '• Analytics Simulation — Forage', 'EDUCATION', 'BE Computer Science'].join('\n');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ candidates: [{ content: { parts: [
    { thought: true, text: 'thinking' },
    { text: JSON.stringify({ certifications: [{ title: 'Analytics Simulation', issuer: 'Forage', tag: 'Data' }] }) }
  ] } }] }));
  const local = (await extractResumeData(resume, 'resume.pdf', '')).certifications;
  const assisted = (await extractResumeData(resume, 'resume.pdf', 'test-key')).certifications;
  const titles = ['Vendor Certified: Fundamentals', 'Neural Networks and Deep Learning', 'Analytics Simulation'];
  assert.deepEqual(local.map(item => item.title), titles);
  assert.deepEqual(assisted.map(item => item.title), titles);
  assert.equal(assisted[2].issuer, 'Forage');
  assert.equal(assisted[2].tag, 'Data');
  assert.deepEqual(mergeCertificates(local, assisted, local), assisted);
});

test('an offline résumé parse leaves missing sections empty', async () => {
  const result = await extractResumeData('Student of history and literature.', 'profile.txt', '');
  assert.deepEqual(result.skills, []);
  assert.deepEqual(result.projects, []);
  assert.deepEqual(result.certifications, []);
});

test('a Gemini key rejection preserves local extraction and explains the fallback', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    error: { details: [{ reason: 'API_KEY_INVALID' }] }
  }, { status: 400 }));
  const result = await extractResumeData('Skills: Python', 'student.txt', 'example-test-key');
  assert.deepEqual(result.skills, ['Python']);
  assert.match(result.warning, /review the skills/i);
  assert.doesNotMatch(result.warning, /gemini|api key/i);
});

test('offline parsing preserves explicitly listed credentials and punctuation in skill names', async () => {
  const text = 'Skills: C++, C#, Node.js\nProject: CV\nCertificate: AWS Cloud Practitioner';
  const result = await extractResumeData(text, 'student.txt', '');
  assert.deepEqual(result.skills, ['C++', 'C#', 'Node.js', 'AWS']);
  assert.equal(result.projects[0].name, 'CV');
  assert.equal(result.certifications[0].title, 'AWS Cloud Practitioner');
  assert.equal(result.certifications[0].issuer, '');
});

test('binary documents are never interpreted as plain résumé text', async () => {
  assert.equal(await extractTextFromBuffer(Buffer.from('Word file content'), 'cv.docx'), '');
  assert.equal(await extractTextFromBuffer(Buffer.from('Résumé'), 'cv.txt'), 'Résumé');
});

test('labeled project and certificate details stay with their entries for the builder', async () => {
  const text = ['Project: Garden Map', 'Description: I mapped local gardens.', 'Tech stack: React, SQLite',
    'Status: Active', 'Certificate: GIS Basics', 'Issued by: Campus GIS Club', 'Issue date: May 2025',
    'Domain: Mapping', 'Education: BA', 'Issuer: Another school'].join('\n');
  const parsed = await extractResumeData(text, 'student.txt', '');
  assert.deepEqual(parsed.projects, [{ name: 'Garden Map', desc: 'I mapped local gardens.', points: ['I mapped local gardens.'], stack: ['React', 'SQLite'], status: 'Active' }]);
  assert.deepEqual(parsed.certifications, [{ title: 'GIS Basics', issuer: 'Campus GIS Club', tag: 'Mapping', issueDate: 'May 2025' }]);
});

test('wrapped project bullets come from the résumé and stay under their own heading with or without Gemini', async t => {
  const text = ['PROJECTS', 'Voice Studio | Python, Azure', 'Speech | Apr 2026',
    '• Built 12 commands for', 'voice input.', '• Added clipboard support.',
    'Campus Map (In Progress) | JavaScript | 2026', '• Mapped three sites.', 'CERTIFICATIONS', '• Cloud basics.'].join('\n');
  const suggestions = { projects: [{ name: 'Voice Studio', desc: 'Implemented hundreds of integrations.' }] };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ candidates: [
    { content: { parts: [{ text: JSON.stringify(suggestions) }] } }
  ] }));
  for (const key of ['', 'fixture']) {
    const { projects } = await extractResumeData(text, 'example.pdf', key);
    assert.deepEqual(projects.map(p => [p.name, p.points]), [
      ['Voice Studio', ['Built 12 commands for voice input.', 'Added clipboard support.']],
      ['Campus Map', ['Mapped three sites.']]
    ]);
    assert.deepEqual(projects[0].stack, ['Python', 'Azure Speech']);
    assert.equal(projects[1].status, 'Active');
    assert.equal(projects[0].desc, projects[0].points.join('\n'));
  }
});

test('mergeCertificates keeps distinct issuers separate and fills missing fields on matches', () => {
  const first = [null, { title: 'Cloud Basics', issuer: 'Coursera' }, { title: '   ' }];
  const second = [
    { name: 'Cloud Basics', issuer: 'Udemy', tag: 'Cloud' },
    { title: 'Cloud Basics', issuer: 'Coursera', tag: 'Fundamentals', issueDate: 'Jan 2026' }
  ];
  assert.deepEqual(mergeCertificates('ignored', first, second), [
    { title: 'Cloud Basics', issuer: 'Coursera', tag: 'Fundamentals', issueDate: 'Jan 2026' },
    { title: 'Cloud Basics', issuer: 'Udemy', tag: 'Cloud', issueDate: '' }
  ]);
});

test('readBounded concatenates chunks within the limit and rejects oversized or error responses', async () => {
  const okBody = (async function* () {
    yield Buffer.from('hello ');
    yield Buffer.from('elevate');
  })();
  const buffer = await readBounded({ ok: true, status: 200, body: okBody }, 32);
  assert.equal(buffer.toString('utf8'), 'hello elevate');

  await assert.rejects(
    () => readBounded({ ok: false, status: 502, body: [] }, 32),
    /Source returned HTTP 502/
  );

  const largeBody = (async function* () {
    yield Buffer.alloc(10);
    yield Buffer.alloc(10);
  })();
  await assert.rejects(
    () => readBounded({ ok: true, status: 200, body: largeBody }, 15),
    /exceeds the size limit/
  );

  const empty = await readBounded({ ok: true, status: 204, body: null }, 15);
  assert.equal(empty.length, 0);
});
