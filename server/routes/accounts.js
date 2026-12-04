const router = require('express').Router();
const { User, Resume } = require('../models');
const { isDbConnected } = require('../db');
const { generateToken, requireAuth, requireRole } = require('../middleware/auth');
const { upload, readUpload } = require('../resume-parser');
const { restoreProjectPoints } = require('../storage/resumes');
const { getApiKey } = require('../gemini');
const { mergeProjects } = require('../../client/js/projects');

// Register user, optionally parse resume, and return JWT
router.post('/auth/register', upload.single('resume'), async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Check valid email format
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    // Password complexity: >= 8 characters, 1 uppercase, 1 number, 1 special character
    if (!/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters with 1 uppercase, 1 number, and 1 special character.'
      });
    }

    if (!isDbConnected()) {
      return res.status(503).json({ error: 'MongoDB database is not currently connected.' });
    }

    // Check if user already exists in database
    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const newUser = User.fromRegistration({ ...req.body, email: cleanEmail });
    let savedResume;
    if (req.file) {
      const { record, parsed, reference } = await readUpload(req.file, await getApiKey(req), newUser._id);
      newUser.set({ activeResume: record._id, resumeName: record.filename, resumes: [reference],
        skills: parsed.skills, projects: parsed.projects, certificates: parsed.certifications });
      await newUser.validate();
      savedResume = await record.save();
    }
    try {
      await newUser.save();
    } catch (error) {
      if (savedResume && (error.code === 11000 || error.name === 'ValidationError')) {
        await Resume.deleteOne({ _id: savedResume._id, userId: newUser._id });
      }
      throw error;
    }

    // Issue JWT token
    const token = generateToken(newUser);

    return res.status(201).json({
      status: 'ok',
      message: 'Account registered successfully.',
      token: token,
      user: newUser.toSafeObject()
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'An account with this email already exists.' });
    if (err.name === 'ValidationError') return res.status(400).json({ error: 'Please check your profile details.' });
    return res.status(500).json({ error: 'Could not register the account.' });
  }
});

// Login user and return JWT
router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();

    // If MongoDB is connected, authenticate against the database
    if (isDbConnected()) {
      const user = await User.findOne({ email: cleanEmail });
      if (!user) {
        return res.status(401).json({ error: 'No account found with this email.' });
      }

      const isPasswordMatch = await user.comparePassword(password);
      if (!isPasswordMatch) {
        return res.status(401).json({ error: 'Invalid password. Please try again.' });
      }

      const refreshed = await restoreProjectPoints(user);
      if (!refreshed) return res.status(401).json({ error: 'Please sign in again.' });
      const token = generateToken(refreshed);
      return res.json({
        status: 'ok',
        message: 'Login successful.',
        token: token,
        user: refreshed.toSafeObject()
      });
    }

    // Fallback demo login when running without database
    if (cleanEmail === 'aarav@elevate.edu' && password === 'password123') {
      const demoUser = {
        id: 'usr_demo_aarav',
        name: 'Aarav Sharma',
        email: 'aarav@elevate.edu',
        role: 'student',
        rollNumber: '2024CS101',
        branch: 'Computer Science & Engineering',
        graduationYear: 2026,
        cgpa: 8.9,
        careerGoal: 'Full-Stack Software Engineer & JavaScript Developer',
        skills: ['JavaScript ES6+', 'HTML5', 'CSS3', 'Node.js', 'MongoDB', 'Express'],
        projects: [{ name: 'Elevate Platform', desc: 'Placement readiness portal.', stack: ['Node.js', 'MongoDB'], status: 'Active' }],
        certificates: [{ title: 'JavaScript Algorithms', issuer: 'freeCodeCamp', tag: 'JS Core' }]
      };
      const token = generateToken(demoUser);
      return res.json({ status: 'ok', token: token, user: demoUser });
    }

    return res.status(503).json({ error: 'MongoDB database is not currently connected.' });
  } catch (err) {
    return res.status(500).json({ error: 'Login error: ' + err.message });
  }
});

// Get current user profile
router.get('/auth/me', requireAuth, async (req, res) => {
  try {
    if (isDbConnected()) {
      const user = await User.findById(req.user.id);
      if (!user) return res.status(401).json({ error: 'Please sign in again.' });
      const refreshed = await restoreProjectPoints(user);
      if (!refreshed) return res.status(401).json({ error: 'Please sign in again.' });
      return res.json({ status: 'ok', user: refreshed.toSafeObject() });
    }
    return res.json({ status: 'ok', user: req.user });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch user profile: ' + err.message });
  }
});

// Update user profile
router.put('/auth/profile', requireAuth, async (req, res) => {
  try {
    if (!isDbConnected()) return res.status(503).json({ error: 'Account storage is unavailable.' });
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const { name, rollNumber, branch, graduationYear, cgpa, careerGoal, skills, projects, certificates } = req.body;

    if (name) user.name = name.trim();
    if (rollNumber) user.rollNumber = rollNumber.trim();
    if (branch) user.branch = branch.trim();
    if (graduationYear) user.graduationYear = parseInt(graduationYear, 10);
    if (cgpa !== undefined && cgpa !== null) user.cgpa = parseFloat(cgpa);
    if (careerGoal) user.careerGoal = careerGoal.trim();
    if (Array.isArray(skills)) user.skills = skills;
    if (Array.isArray(projects)) {
      if (projects.some(project => typeof (project?.name || project?.title) !== 'string' || !(project.name || project.title).trim())) {
        return res.status(400).json({ error: 'Enter a name for every project.' });
      }
      user.projects = mergeProjects(projects);
    }
    if (Array.isArray(certificates)) user.certificates = certificates;

    await user.save();
    return res.json({ status: 'ok', message: 'Profile updated in MongoDB.', user: user.toSafeObject() });
  } catch (err) {
    return res.status(500).json({ error: 'Profile update error: ' + err.message });
  }
});

router.post('/auth/profile/projects', requireAuth, async (req, res) => {
  if (!isDbConnected()) return res.status(503).json({ error: 'Account storage is unavailable.' });
  const { name, desc = '', stack = [], status = 'Completed' } = req.body || {};
  if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ error: 'Enter a project name.' });
  if (typeof desc !== 'string' || !Array.isArray(stack) || !stack.every(tag => typeof tag === 'string') ||
      !['Completed', 'Active'].includes(status)) return res.status(400).json({ error: 'Invalid project details.' });

  const project = { name, desc, stack, status };
  try {
    const user = await User.addProfileProjects(req.user.id, [project]);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ status: 'ok', user: user.toSafeObject() });
  } catch {
    return res.status(500).json({ error: 'Could not save your project. Please try again.' });
  }
});

router.post('/auth/profile/certificates', requireAuth, async (req, res) => {
  if (!isDbConnected()) return res.status(503).json({ error: 'Account storage is unavailable.' });
  const { title, issuer, tag = 'Credential' } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || typeof issuer !== 'string' || !issuer.trim() || typeof tag !== 'string') {
    return res.status(400).json({ error: 'Enter a certification name and issuer.' });
  }
  const certificate = { title: title.trim(), issuer: issuer.trim(), tag: tag.trim() || 'Credential', issueDate: '' };
  // Prepend only if this entry is new, so parallel submissions and retries preserve the list.
  const updated = await User.findOneAndUpdate(
    { _id: req.user.id, certificates: { $not: { $elemMatch: certificate } } },
    { $push: { certificates: { $each: [certificate], $position: 0 } } },
    { returnDocument: 'after', runValidators: true }
  );
  const user = updated || await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  return res.json({ status: 'ok', user: user.toSafeObject() });
});

// List all users (admin or recruiter only)
router.get('/users', requireAuth, requireRole('admin', 'recruiter'), async (req, res) => {
  try {
    if (isDbConnected()) {
      const users = await User.find({}, '-password -geminiApiKey').sort({ createdAt: -1 });
      return res.json({ status: 'ok', count: users.length, users: users });
    }
    return res.json({ status: 'ok', count: 0, users: [] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve users: ' + err.message });
  }
});

// Save or clear user's Gemini API key
router.post('/user/gemini-key', requireAuth, async (req, res) => {
  try {
    const key = (req.body && typeof req.body.geminiApiKey === 'string') ? req.body.geminiApiKey.trim() : '';
    if (!isDbConnected()) return res.status(503).json({ error: 'Account storage is unavailable.' });
    const user = await User.findByIdAndUpdate(req.user.id, { geminiApiKey: key });
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    return res.json({
      status: 'ok',
      hasGeminiKey: Boolean(key),
      message: key ? 'Gemini API key saved successfully.' : 'Gemini API key removed.'
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update Gemini API key: ' + err.message });
  }
});

module.exports = router;
