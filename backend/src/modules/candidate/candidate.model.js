import mongoose from 'mongoose';

export const INITIAL_CANDIDATE_PROFILE = {
  key: 'default',
  name: 'Mayank Srivastava',
  education: 'Final-year B.Tech Computer Science student',
  yearsOfExperience: 0,
  preferredRoles: [
    'Backend Developer',
    'Software Engineer',
    'SDE',
    'Full Stack Developer',
    'Software Engineering Intern',
    'Backend Intern',
  ],
  skills: [
    'C++',
    'JavaScript',
    'Node.js',
    'Express.js',
    'MongoDB',
    'SQL',
    'REST APIs',
    'Data Structures and Algorithms',
    'OOP',
    'DBMS',
    'Operating Systems',
    'Computer Networks',
  ],
  preferredTechnologies: [
    'Node.js',
    'Java',
    'SQL',
    'MongoDB',
    'Backend systems',
    'AI/ML-related software projects',
  ],
  preferredLocations: ['Bengaluru', 'Noida', 'Gurugram', 'Delhi NCR', 'Hyderabad', 'Pune', 'India'],
  preferredWorkModes: ['Remote', 'Hybrid', 'On-site'],
  preferredJobTypes: ['Internship', 'Full-time'],
  allowNonCoreRoles: false,
};

const candidateProfileSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'default',
    },
    name: {
      type: String,
      required: true,
      trim: true,
      default: INITIAL_CANDIDATE_PROFILE.name,
    },
    education: {
      type: String,
      trim: true,
      default: INITIAL_CANDIDATE_PROFILE.education,
    },
    yearsOfExperience: {
      type: Number,
      min: 0,
      max: 50,
      default: INITIAL_CANDIDATE_PROFILE.yearsOfExperience,
    },
    skills: {
      type: [String],
      default: INITIAL_CANDIDATE_PROFILE.skills,
    },
    preferredTechnologies: {
      type: [String],
      default: INITIAL_CANDIDATE_PROFILE.preferredTechnologies,
    },
    preferredRoles: {
      type: [String],
      default: INITIAL_CANDIDATE_PROFILE.preferredRoles,
    },
    preferredLocations: {
      type: [String],
      default: INITIAL_CANDIDATE_PROFILE.preferredLocations,
    },
    preferredWorkModes: {
      type: [String],
      default: INITIAL_CANDIDATE_PROFILE.preferredWorkModes,
    },
    preferredJobTypes: {
      type: [String],
      default: INITIAL_CANDIDATE_PROFILE.preferredJobTypes,
    },
    allowNonCoreRoles: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export const CandidateProfile = mongoose.model('CandidateProfile', candidateProfileSchema);
