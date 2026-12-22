const express = require('express');
const controller = require('../controllers/entry.controller');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  createEntrySchema,
  updateEntrySchema,
} = require('../validators/entry.validator');

const router = express.Router();

router.use(auth);

router.post('/', validate(createEntrySchema), controller.create);
router.get('/', controller.list);
router.get('/stats', controller.stats);
router.get('/:id', controller.getById);
router.patch('/:id', validate(updateEntrySchema), controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
