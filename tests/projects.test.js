const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeProjects, projectKey } = require('../client/js/projects');
const { extractResumeData } = require('../server/resume-parser');
const { User } = require('../server/models');

test('existing profile duplicates keep the fuller description, links and combined stack in their original position', () => {
  const short = { name: 'Layer Learn — AI Desktop Copilot', desc: 'A desktop assistant.', status: 'Active',
    stack: ['Python'], githubUrl: 'https://example.com/source' };
  const detailed = { name: ' layer  learn - AI Desktop Copilot ', desc: 'A desktop assistant with voice input and screen analysis.',
    status: 'Completed', stack: ['python', 'Ollama'], liveUrl: 'https://example.com/demo' };
  const profile = new User({ projects: [short, { name: 'C++ tools' }, { name: 'C# tools' }, detailed] });
  const projects = profile.toSafeObject().projects;
  assert.deepEqual(projects.map(p => p.name), [short.name, 'C++ tools', 'C# tools']);
  assert.deepEqual(projects[0], { ...short, desc: detailed.desc, stack: ['Python', 'Ollama'], liveUrl: detailed.liveUrl });
  assert.deepEqual(mergeProjects([...projects, detailed]), projects);
});

test('an uploaded résumé that lists a project twice provides one selection to the builder', async () => {
  const result = await extractResumeData([
    'Project: Garden Map', 'Description: Maps gardens.', 'Stack: SQLite',
    'Project: GARDEN MAP', 'Description: Maps gardens near campus.', 'Stack: React, sqlite'
  ].join('\n'), 'sample.txt', '');
  assert.deepEqual(result.projects, [
    { name: 'Garden Map', desc: 'Maps gardens near campus.', points: ['Maps gardens near campus.'], stack: ['SQLite', 'React'], status: '' }
  ]);
});

test('current original points replace old summaries and survive duplicate legacy rows', () => {
  const summary = { name: 'Map', desc: 'An older generated summary with more words than the actual point.' };
  const current = { name: 'Map', points: ['Mapped 3 parks.'] };
  const user = new User({ projects: [summary, { name: 'Map', points: ['Old point.'] }, current, summary] });
  const [project] = user.toSafeObject().projects;
  assert.deepEqual(project.points, current.points);
  assert.equal(project.desc, current.points[0]);
  assert.equal(projectKey(null), '');
});
