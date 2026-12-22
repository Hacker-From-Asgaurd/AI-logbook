const mongoose = require('mongoose');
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

const round1 = (num) => Math.round(num * 10) / 10;
const round2 = (num) => Math.round(num * 100) / 100;

const getEntryStats = async (userId) => {
  const [facetResult] = await Entry.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(userId) } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              totalBugs: { $sum: '$bugsFound' },
              avgBugs: { $avg: '$bugsFound' },
            },
          },
        ],
        byOutcome: [
          {
            $group: {
              _id: '$outcome',
              count: { $sum: 1 },
            },
          },
        ],
        byTool: [
          {
            $group: {
              _id: '$tool',
              count: { $sum: 1 },
              avgBugs: { $avg: '$bugsFound' },
            },
          },
          { $sort: { count: -1, _id: 1 } },
          {
            $project: {
              _id: 0,
              tool: '$_id',
              count: 1,
              avgBugs: 1,
            },
          },
        ],
        topTags: [
          { $unwind: '$tags' },
          {
            $group: {
              _id: '$tags',
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1, _id: 1 } },
          { $limit: 5 },
          {
            $project: {
              _id: 0,
              tag: '$_id',
              count: 1,
            },
          },
        ],
      },
    },
  ]);

  const totalsRow = facetResult?.totals?.[0];
  const total = totalsRow ? totalsRow.total : 0;
  const totalBugs = totalsRow ? totalsRow.totalBugs : 0;
  const avgBugs = totalsRow && total > 0 ? round2(totalsRow.avgBugs) : 0;

  const outcomeCounts = { accepted: 0, modified: 0, rejected: 0 };
  for (const row of facetResult?.byOutcome || []) {
    if (Object.prototype.hasOwnProperty.call(outcomeCounts, row._id)) {
      outcomeCounts[row._id] = row.count;
    }
  }

  const outcomes = {};
  for (const key of ['accepted', 'modified', 'rejected']) {
    const count = outcomeCounts[key];
    outcomes[key] = {
      count,
      percent: total > 0 ? round1((count / total) * 100) : 0,
    };
  }

  const byTool = (facetResult?.byTool || []).map((item) => ({
    tool: item.tool,
    count: item.count,
    avgBugs: round2(item.avgBugs),
  }));

  const topTags = facetResult?.topTags || [];

  return {
    total,
    totalBugs,
    avgBugs,
    outcomes,
    byTool,
    topTags,
  };
};

module.exports = {
  createEntry,
  listEntries,
  getEntryById,
  updateEntry,
  deleteEntry,
  getEntryStats,
};
