// MongoDB connection and default demo student seeder
const mongoose = require('mongoose');
const { resolveMongoUri } = require('./config');

// Seed the default demo student if not already present
async function seedDefaultUser() {
  if (process.env.NODE_ENV === 'production') return;
  try {
    const { User } = require('./models');
    const existing = await User.findOne({ email: 'aarav@elevate.edu' });
    if (!existing) {
      const defaultUser = new User({
        name: 'Aarav Sharma',
        email: 'aarav@elevate.edu',
        password: 'password123',
        role: 'student',
        rollNumber: '2024CS101',
        branch: 'Computer Science & Engineering',
        graduationYear: 2026,
        cgpa: 8.9,
        careerGoal: 'Full-Stack Software Engineer & JavaScript Developer',
        skills: [
          'JavaScript ES6+',
          'HTML5',
          'CSS3',
          'Bootstrap 5',
          'DOM & Events',
          'Async/Await',
          'REST APIs',
          'MongoDB',
          'Node.js',
          'Express'
        ],
        projects: [
          {
            name: 'Elevate Platform',
            desc: 'Student placement & portfolio portal built using Vanilla JS, Express, and MongoDB.',
            stack: ['HTML5', 'CSS3', 'Bootstrap 5', 'Node.js', 'MongoDB'],
            status: 'Active'
          }
        ],
        certificates: [
          {
            title: 'JavaScript Algorithms & Data Structures',
            issuer: 'freeCodeCamp',
            tag: 'JS Core'
          }
        ]
      });
      await defaultUser.save();
      console.log('Seeded demo student user into MongoDB (aarav@elevate.edu)');
    }
  } catch (err) {
    console.warn('MongoDB seed warning:', err.message);
  }
}

// Connect to MongoDB using mongoose
async function connectDb(customUri) {
  const uri = customUri || resolveMongoUri();

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  try {
    mongoose.set('strictQuery', false);
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log(`Connected to MongoDB database (${mongoose.connection.name || 'elevate'})`);
    await seedDefaultUser();
    return mongoose.connection;
  } catch (err) {
    console.warn(`[MongoDB Warning] Database connection unavailable (${err.name})`);
    return null;
  }
}

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

async function closeDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDb,
  isDbConnected,
  closeDb,
  resolveMongoUri,
  seedDefaultUser
};
