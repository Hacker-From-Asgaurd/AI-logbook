const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const entryService = require('../services/entry.service');
const { listEntriesQuerySchema } = require('../validators/entry.validator');

const create = asyncHandler(async (req, res) => {
  const entry = await entryService.createEntry(req.user.id, req.body);
  res.status(201).json(entry);
});

const list = asyncHandler(async (req, res) => {
  const parsed = listEntriesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    throw new ApiError(400, 'Validation failed', errors);
  }

  const result = await entryService.listEntries(req.user.id, parsed.data);
  res.status(200).json(result);
});

const getById = asyncHandler(async (req, res) => {
  const entry = await entryService.getEntryById(req.user.id, req.params.id);
  res.status(200).json(entry);
});

const update = asyncHandler(async (req, res) => {
  const entry = await entryService.updateEntry(req.user.id, req.params.id, req.body);
  res.status(200).json(entry);
});

const remove = asyncHandler(async (req, res) => {
  await entryService.deleteEntry(req.user.id, req.params.id);
  res.status(204).send();
});

const stats = asyncHandler(async (req, res) => {
  const result = await entryService.getEntryStats(req.user.id);
  res.status(200).json(result);
});

module.exports = {
  create,
  list,
  getById,
  update,
  remove,
  stats,
};
