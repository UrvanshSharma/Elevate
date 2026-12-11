// Seed data and default configuration for Elevate
(function (root) {
  "use strict";

  const STORAGE_KEYS = {
    USERS: "elevate_users",
    CURRENT_USER: "elevate_current_user",
    COMPANIES: "elevate_companies"
  };

  const DEFAULT_SKILLS = [
    "JavaScript ES6+",
    "HTML5",
    "CSS3",
    "Bootstrap 5",
    "DOM & Events",
    "Async/Await",
    "REST APIs"
  ];

  const DEFAULT_USERS = [
    {
      id: "user_101",
      name: "Aarav Sharma",
      email: "aarav@elevate.edu",
      rollNumber: "2024CS101",
      branch: "Computer Science & Engineering",
      graduationYear: 2026,
      cgpa: 8.9,
      careerGoal: "Full-Stack Software Engineer & JavaScript Developer",
      skills: [
        "JavaScript ES6+",
        "HTML5",
        "CSS3",
        "Bootstrap 5",
        "DOM & Events",
        "Async/Await",
        "REST APIs"
      ]
    }
  ];

  const SEED_DATA = {
    resumes: [
      {
        title: "Resume v3 - Full Stack JS",
        detail: "Highlighting MERN & Bootstrap skills.",
        status: "Latest"
      },
      {
        title: "Resume v2 - SDE General",
        detail: "Emphasizing Data Structures & Algorithms.",
        status: "Backup"
      }
    ],
    certificates: [
      {
        title: "JavaScript Algorithms & Data Structures",
        issuer: "freeCodeCamp",
        tag: "JS Core"
      },
      {
        title: "Full Stack Web Development",
        issuer: "Coursera",
        tag: "Web Dev"
      },
      {
        title: "Bootstrap 5 & Responsive UI Design",
        issuer: "Udemy",
        tag: "UI/UX"
      }
    ],
    projects: [
      {
        name: "Elevate Platform",
        desc: "Student placement & portfolio portal built using Vanilla JS & Bootstrap 5.",
        stack: ["HTML5", "CSS3", "Bootstrap 5", "JavaScript"],
        status: "Active"
      },
      {
        name: "JS Problem Solver",
        desc: "Interactive algorithm practice tool with local storage persistence.",
        stack: ["JavaScript", "DOM API", "LocalStorage"],
        status: "Completed"
      }
    ],
    companies: [],
    defaultStudent: {
      name: "Aarav Sharma",
      branch: "B.Tech in Computer Science & Engineering",
      cgpa: 8.9,
      year: 2026
    }
  };

  // Snapshot from the student's Gemini chat on December 10, 2026.
  const savedPlacementSuggestions = [
    {
      "companyName": "Flex",
      "role": "Associate Software Engineer - IT",
      "eligibility": "B.E./B.Tech or relevant technical degree in India; knowledge of Python, Java, C#, JavaScript, or SQL and Generative AI tools",
      "salary": "Not Disclosed",
      "deadline": "Dec 11, 2026",
      "status": "Suggested",
      "applyUrl": "https://flextronics.wd1.myworkdayjobs.com/en-US/Careers/job/Associate-Software-Engineer---IT_WD236425"
    },
    {
      "companyName": "IQVIA",
      "role": "Intern",
      "eligibility": "B.E./B.Tech in Computer Science, Information Technology, or related technical discipline; 7th/8th semester or 2026 pass graduate in India",
      "salary": "Not Disclosed",
      "deadline": "Dec 12, 2026",
      "status": "Suggested",
      "applyUrl": "https://iqvia.wd1.myworkdayjobs.com/en-GB/IQVIA/job/Bangalore-India/Intern_R1585023/"
    },
    {
      "companyName": "Uniphore",
      "role": "Full Stack AI Engineer (Internship)",
      "eligibility": "Graduates in CSE, IT, or related engineering discipline in India with programming basics in Python, JavaScript, and React",
      "salary": "Not Disclosed",
      "deadline": "Not Disclosed",
      "status": "Suggested",
      "applyUrl": "https://uniphore.wd503.myworkdayjobs.com/Uniphore/job/India---Bangalore/Full-Stack-AI-Engineer--Internship-_JR101257-1"
    },
    {
      "companyName": "Shell",
      "role": "Associate Software Engineer",
      "eligibility": "Early careers IT and software engineering candidates in India",
      "salary": "Not Disclosed",
      "deadline": "Not Disclosed",
      "status": "Suggested",
      "applyUrl": "https://shell.wd3.myworkdayjobs.com/en-GB/ShellCareers/job/Associate-Software-Engineer_R211866-1"
    },
    {
      "companyName": "Aon",
      "role": "Associate Software Engineer",
      "eligibility": "2025 or 2026 graduates with a Bachelor's degree in IT, Computer Science, Statistics, or Mathematics; 0-1 year experience in Gurgaon, India",
      "salary": "Not Disclosed",
      "deadline": "Not Disclosed",
      "status": "Suggested",
      "applyUrl": "https://jobs.aon.com/jobs/113134"
    },
    {
      "companyName": "Byteridge",
      "role": "Software Development Engineer - 2026 Freshers",
      "eligibility": "B.Tech 2026 batch freshers in CSE, IT, ECE, EEE, or engineering streams with CS subjects in 2nd-4th year in India",
      "salary": "Not Disclosed",
      "deadline": "Not Disclosed",
      "status": "Suggested",
      "applyUrl": "https://byteridge.com/careers/"
    }
  ];

  // Deadlines are calendar dates in India. Some mobile browsers reject the
  // display label if it is passed to Date.parse with a timezone suffix.
  function placementDeadline(label) {
    const match = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(label);
    if (!match) return NaN;
    const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(match[1]);
    if (month < 0) return NaN;
    return Date.UTC(Number(match[3]), month, Number(match[2]), 18, 29, 59, 999);
  }

  function getSavedPlacements(now = Date.now()) {
    // Keep undated suggestions through the evaluation day. Use the listed deadline otherwise.
    return savedPlacementSuggestions.map(job => {
      const end = job.deadline === "Not Disclosed" ? "Dec 11, 2026" : job.deadline;
      return { ...job, expiresAt: placementDeadline(end) };
    }).filter(job => now <= job.expiresAt);
  }

  const ElevateData = Object.freeze({
    getSavedPlacements,
    placementDeadline,
    STORAGE_KEYS: STORAGE_KEYS,
    DEFAULT_SKILLS: DEFAULT_SKILLS,
    DEFAULT_USERS: DEFAULT_USERS,
    SEED_DATA: SEED_DATA
  });

  if (typeof module !== "undefined" && module.exports) {
    module.exports = ElevateData;
  } else {
    root.ElevateData = ElevateData;
  }
})(typeof window !== "undefined" ? window : globalThis);
