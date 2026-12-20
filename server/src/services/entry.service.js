const Entry = require('../models/Entry');
const ApiError = require('../utils/ApiError');

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const VERIFICATION_REQUIRED_MSG =
  'At least one verification step is required when outcome is accepted or modified';
const UPDATABLE_FIELDS = [
  'task',
  'tool',
  'prompt',
  'outputSummary',
  'verificationSteps',
  'bugsFound',
  'outcome',
  'tags',
];

const assertValidObjectId = (id) => {
  if (!OBJECT_ID_REGEX.test(String(id))) {
    throw new ApiError(400, 'Invalid entry ID');
  }
};

const assertVerificationRule = (outcome, verificationSteps) => {
  const steps = Array.isArray(verificationSteps)
    ? verificationSteps.map((s) => String(s).trim()).filter(Boolean)
    : [];

  if ((outcome === 'accepted' || outcome === 'modified') && steps.length === 0) {
    throw new ApiError(400, 'Validation failed', [
      { field: 'verificationSteps', message: VERIFICATION_REQUIRED_MSG },
    ]);
  }
};

const createEntry = async (userId, payload) => {
  assertVerificationRule(payload.outcome, payload.verificationSteps);

  const data = {};
  for (const field of UPDATABLE_FIELDS) {
    if (payload[field] !== undefined) data[field] = payload[field];
  }
  data.user = userId;

  return Entry.create(data);
};

const listEntries = async (userId, query) => {
  const { outcome, tool, tag, q, page, limit } = query;
  const filter = { user: userId };

  if (outcome) filter.outcome = outcome;
  if (tool) filter.tool = tool.toLowerCase();
  if (tag) filter.tags = tag.toLowerCase();
  if (q) filter.$text = { $search: q };

  const skip = (page - 1) * limit;
  const [data, total] = await Promise.all([
    Entry.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Entry.countDocuments(filter),
  ]);

  return {
    data,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
};

const getEntryById = async (userId, id) => {
  assertValidObjectId(id);

  const entry = await Entry.findOne({ _id: id, user: userId });
  if (!entry) throw new ApiError(404, 'Entry not found');

  return entry;
};

const updateEntry = async (userId, id, updates) => {
  assertValidObjectId(id);

  if (!updates || Object.keys(updates).length === 0) {
    throw new ApiError(400, 'At least one field must be provided for update');
  }

  const entry = await Entry.findOne({ _id: id, user: userId });
  if (!entry) throw new ApiError(404, 'Entry not found');

  const mergedOutcome =
    updates.outcome !== undefined ? updates.outcome : entry.outcome;
  const mergedSteps =
    updates.verificationSteps !== undefined
      ? updates.verificationSteps
      : entry.verificationSteps;

  assertVerificationRule(mergedOutcome, mergedSteps);

  for (const field of UPDATABLE_FIELDS) {
    if (updates[field] !== undefined) {
      entry[field] = updates[field];
    }
  }

  await entry.save();
  return entry;
};

const deleteEntry = async (userId, id) => {
  assertValidObjectId(id);

  const entry = await Entry.findOneAndDelete({ _id: id, user: userId });
  if (!entry) throw new ApiError(404, 'Entry not found');
};

module.exports = {
  createEntry,
  listEntries,
  getEntryById,
  updateEntry,
  deleteEntry,
};
