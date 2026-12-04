const router = require('express').Router();
const { getApiKey, generateJson, geminiFailureMessage } = require('../gemini');
const { optionalAuth } = require('../middleware/auth');

// Prompt for live 2026 campus placement drive searches
function getGeminiSearchPrompt() {
  return `You are an AI career and placement intelligence engine for Indian engineering college students (2026 batch).
Generate a curated list of 10 to 15 genuine, realistic software engineering campus placement drives, graduate engineer trainee (GET) roles, and software internships in India for candidates graduating in 2026.

Include a diverse mix of:
- Major IT Services firms (e.g. TCS NQT, Infosys SP/DSE, Wipro Turbo, Cognizant GenC Next, Accenture ASE/FSE, Capgemini, LTIMindtree)
- Product & Tech Giants (e.g. Amazon WOW / SDE Intern, Microsoft, Google, Cisco, Oracle)
- High-growth Indian tech & SaaS companies (e.g. Zoho, Swiggy, Zomato, PhonePe, Razorpay)

For each opportunity provide strictly these 7 keys in each object:
1. "companyName": Exact name of the employer
2. "role": Job title (e.g. "Graduate Engineer Trainee - Software", "Associate Software Engineer", "SDE Intern (2026)")
3. "eligibility": Requirements for 2026 graduates (degree, branches, CGPA / percentage cutoffs)
4. "salary": CTC or monthly stipend (e.g. "INR 4.5 - 7.5 LPA", "INR 35,000 / month")
5. "deadline": Target application deadline (e.g. "Nov 30, 2026", "Dec 15, 2026", or "Rolling / Ongoing")
6. "status": "Open Drive" or "Shortlisting"
7. "applyUrl": Official career site or application link (e.g. "https://www.tcs.com/careers", "https://careers.infosys.com")

Return ONLY a valid JSON array of objects. No markdown backticks, no comments, no intro text.`;
}

// Mock drives shown when Gemini is offline or key is missing
const STATIC_OFFLINE_DRIVES = [
  {
    companyName: 'Acme Innovations',
    role: 'Junior Web Developer',
    eligibility: 'B.Tech/B.E. (2026 batch)',
    salary: 'INR 4.5–6 LPA',
    deadline: 'Not applicable',
    status: 'Sample drive',
    applyUrl: '#sample-demo',
    isSampleMock: true
  },
  {
    companyName: 'NovaSphere Labs',
    role: 'Software Engineering Intern',
    eligibility: '2026 graduates',
    salary: 'INR 20,000 per month',
    deadline: 'Not applicable',
    status: 'Sample drive',
    applyUrl: '#sample-demo',
    isSampleMock: true
  },
  {
    companyName: 'Apex Digital Systems',
    role: 'QA Automation Associate',
    eligibility: 'All engineering branches (2026 batch)',
    salary: 'INR 3.6–4.8 LPA',
    deadline: 'Not applicable',
    status: 'Sample drive',
    applyUrl: '#sample-demo',
    isSampleMock: true
  }
];

// Fetch 2026 placement drives via Gemini AI or return offline mock
router.get('/drives/live', optionalAuth, async (req, res) => {
  const apiKey = await getApiKey(req);
  let warning;
  if (apiKey) {
    for (const model of ['gemini-3.5-flash-lite', 'gemini-3.8-flash']) {
      try {
        const drives = await generateJson(getGeminiSearchPrompt(), apiKey, { model, timeout: 12000 });
        if (Array.isArray(drives)) {
          const results = drives.filter(drive => typeof drive?.companyName === 'string' && typeof drive.role === 'string');
          if (results.length) return res.json({ status: 'ok', source: 'gemini', drives: results });
        }
      } catch (error) {
        warning = geminiFailureMessage(error);
        if (error.invalidKey || [401, 403, 429].includes(error.status)) break;
      }
    }
  }
  return res.json({ status: 'ok', source: 'offline', drives: STATIC_OFFLINE_DRIVES, ...(warning && { warning }) });
});

module.exports = router;
