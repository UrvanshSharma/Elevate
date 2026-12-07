const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { mergeProjects } = require('../../client/js/projects');
const { mergeCertificates } = require('../certificates');

const ProjectSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  desc: { type: String, default: '' },
  points: { type: [String], default: undefined },
  stack: [{ type: String }],
  status: { type: String, default: 'Completed' },
  githubUrl: { type: String, default: '' },
  liveUrl: { type: String, default: '' }
}, { _id: false });

const CertificateSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  issuer: { type: String, default: 'Verified Platform' },
  tag: { type: String, default: 'Core Tech' },
  issueDate: { type: String, default: '' }
}, { _id: false });

const ResumeRefSchema = new mongoose.Schema({
  title: { type: String, default: 'Resume' },
  detail: { type: String, default: '' },
  status: { type: String, default: 'Active' },
  filename: { type: String, default: '' },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume' },
  uploadedAt: { type: Date, default: Date.now }
}, { _id: false });

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: [true, 'Password is required']
  },
  role: {
    type: String,
    enum: ['student', 'recruiter', 'admin'],
    default: 'student'
  },
  rollNumber: {
    type: String,
    default: '2024CS-NEW',
    trim: true
  },
  branch: {
    type: String,
    default: 'Computer Science & Engineering',
    trim: true
  },
  graduationYear: {
    type: Number,
    default: 2026
  },
  cgpa: {
    type: Number,
    default: 8.5
  },
  careerGoal: {
    type: String,
    default: ''
  },
  skills: [{
    type: String,
    trim: true
  }],
  projects: [ProjectSchema],
  certificates: [CertificateSchema],
  resumes: [ResumeRefSchema],
  activeResume: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Resume'
  },
  resumeName: {
    type: String,
    default: null
  },
  geminiApiKey: {
    type: String,
    default: '',
    trim: true,
    select: false
  }
}, {
  timestamps: true,
  bufferCommands: false
});

// Public signups can set profile fields. Staff roles are assigned separately.
UserSchema.statics.fromRegistration = function({ name, email, password, rollNumber, branch, graduationYear, cgpa, careerGoal }) {
  return new this({
    name, email, password, role: 'student', rollNumber: rollNumber || undefined,
    branch: branch || undefined, graduationYear: graduationYear || undefined,
    cgpa: cgpa === '' ? undefined : cgpa, careerGoal: careerGoal || undefined
  });
};

// An upload, re-analysis and a manual addition can touch the same profile concurrently.
UserSchema.statics.addProfileProjects = async function(userId, additions, update = {}, certificates = []) {
  for (;;) {
    const current = await this.findById(userId).select('projects certificates __v').lean();
    if (!current) return null;
    const projects = mergeProjects([...(current.projects || []), ...additions]);
    const fields = { ...update.$set, projects };
    if (certificates.length) fields.certificates = mergeCertificates(current.certificates, certificates);
    const user = await this.findOneAndUpdate({ _id: userId, __v: current.__v ?? null }, {
      ...update, $set: fields, $inc: { __v: 1 }
    }, { returnDocument: 'after', runValidators: true });
    if (user) return user;
  }
};

// Hash password with bcrypt before saving
UserSchema.pre('save', async function() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

// Check candidate password against hash
UserSchema.methods.comparePassword = async function(candidatePassword) {
  if (!this.password || !candidatePassword) return false;
  try {
    if (await bcrypt.compare(candidatePassword, this.password)) {
      return true;
    }
    if (typeof candidatePassword === 'string') {
      const trimmed = candidatePassword.trim();
      if (trimmed !== candidatePassword && await bcrypt.compare(trimmed, this.password)) {
        return true;
      }
    }
  } catch (err) {
    console.warn('Password comparison error:', err.message);
  }
  return false;
};

// Return user object without sensitive password or internal fields
UserSchema.methods.toSafeObject = function() {
  const obj = this.toObject();
  obj.projects = mergeProjects(obj.projects);
  obj.id = obj._id ? obj._id.toString() : obj.id;
  delete obj.geminiApiKey;
  delete obj.password;
  delete obj.__v;
  return obj;
};

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
