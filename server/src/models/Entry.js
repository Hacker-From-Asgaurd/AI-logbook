const mongoose = require('mongoose');

const OUTCOMES = ['accepted', 'modified', 'rejected'];

const entrySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
    },
    task: {
      type: String,
      required: [true, 'Task is required'],
      trim: true,
      minlength: [3, 'Task must be at least 3 characters'],
      maxlength: [120, 'Task must be at most 120 characters'],
    },
    tool: {
      type: String,
      required: [true, 'Tool is required'],
      trim: true,
      lowercase: true,
      maxlength: [40, 'Tool must be at most 40 characters'],
    },
    prompt: {
      type: String,
      required: [true, 'Prompt is required'],
      trim: true,
      maxlength: [2000, 'Prompt must be at most 2000 characters'],
    },
    outputSummary: {
      type: String,
      required: [true, 'Output summary is required'],
      trim: true,
      maxlength: [2000, 'Output summary must be at most 2000 characters'],
    },
    verificationSteps: {
      type: [
        {
          type: String,
          trim: true,
          minlength: [1, 'Verification step cannot be empty'],
          maxlength: [200, 'Verification step must be at most 200 characters'],
        },
      ],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 10,
        message: 'Verification steps cannot exceed 10 items',
      },
    },
    bugsFound: {
      type: Number,
      default: 0,
      min: [0, 'Bugs found cannot be negative'],
      max: [100, 'Bugs found cannot exceed 100'],
      validate: {
        validator: Number.isInteger,
        message: 'Bugs found must be an integer',
      },
    },
    outcome: {
      type: String,
      enum: {
        values: OUTCOMES,
        message: 'Outcome must be accepted, modified, or rejected',
      },
      required: [true, 'Outcome is required'],
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minlength: [1, 'Tag cannot be empty'],
          maxlength: [30, 'Tag must be at most 30 characters'],
        },
      ],
      default: [],
      set: (arr) =>
        Array.isArray(arr)
          ? [...new Set(arr.map((t) => String(t).trim().toLowerCase()))]
          : arr,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 8,
        message: 'Tags cannot exceed 8 items',
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

entrySchema.index({ user: 1, createdAt: -1 });
entrySchema.index({ user: 1, outcome: 1 });
entrySchema.index({ user: 1, tags: 1 });
entrySchema.index({ task: 'text', prompt: 'text', outputSummary: 'text' });

module.exports = mongoose.model('Entry', entrySchema);
