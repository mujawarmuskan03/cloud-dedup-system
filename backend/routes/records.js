const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const { Readable } = require('stream');
const Record = require('../models/Record');
const { hashRecord, normalizeValue, detectKeyField } = require('../utils/dedupe');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

/**
 * Core function: try to save one record.
 * Returns { status: 'saved' | 'duplicate' | 'invalid', reason, record }
 */
async function processRecord(data, source) {
  if (!data || Object.keys(data).length === 0) {
    return { status: 'invalid', reason: 'Empty record' };
  }

  const keyField = detectKeyField(data);
  const keyValue = keyField ? normalizeValue(data[keyField]) : null;
  const recordHash = hashRecord(data);

  // Check 1: full-record duplicate (catches duplicates even with no key field)
  const hashMatch = await Record.findOne({ recordHash });
  if (hashMatch) {
    return { status: 'duplicate', reason: 'Identical record already exists' };
  }

  // Check 2: key field duplicate (e.g. same email, different other fields)
  if (keyField && keyValue) {
    const keyMatch = await Record.findOne({ keyValue });
    if (keyMatch) {
      return {
        status: 'duplicate',
        reason: `Duplicate ${keyField}: "${data[keyField]}" already exists`,
      };
    }
  }

  const record = await Record.create({
    data,
    keyField,
    keyValue: keyValue || null,
    recordHash,
    source,
  });

  return { status: 'saved', record };
}

// POST /api/records - single form entry
router.post('/', async (req, res) => {
  try {
    const result = await processRecord(req.body, 'form');
    const httpStatus = result.status === 'saved' ? 201 : 200;
    res.status(httpStatus).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', reason: 'Server error saving record' });
  }
});

// POST /api/records/upload-csv - bulk CSV upload
router.post('/upload-csv', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ status: 'error', reason: 'No file uploaded' });
  }

  const rows = [];
  const stream = Readable.from(req.file.buffer.toString('utf-8'));

  stream
    .pipe(csv())
    .on('data', (row) => rows.push(row))
    .on('end', async () => {
      const results = { saved: 0, duplicate: 0, invalid: 0, details: [] };

      for (const row of rows) {
        try {
          const result = await processRecord(row, 'csv');
          results[result.status] = (results[result.status] || 0) + 1;
          results.details.push({ row, ...result });
        } catch (err) {
          results.invalid += 1;
          results.details.push({ row, status: 'invalid', reason: err.message });
        }
      }

      res.json(results);
    })
    .on('error', (err) => {
      res.status(500).json({ status: 'error', reason: 'Failed to parse CSV: ' + err.message });
    });
});

// GET /api/records - list all saved (unique) records
router.get('/', async (req, res) => {
  try {
    const records = await Record.find().sort({ createdAt: -1 }).limit(500);
    res.json(records);
  } catch (err) {
    res.status(500).json({ status: 'error', reason: 'Server error fetching records' });
  }
});

// GET /api/records/stats - quick counts for the dashboard
router.get('/stats', async (req, res) => {
  try {
    const total = await Record.countDocuments();
    const fromCsv = await Record.countDocuments({ source: 'csv' });
    const fromForm = await Record.countDocuments({ source: 'form' });
    res.json({ total, fromCsv, fromForm });
  } catch (err) {
    res.status(500).json({ status: 'error', reason: 'Server error fetching stats' });
  }
});

module.exports = router;
