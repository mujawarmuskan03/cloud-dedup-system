const mongoose = require('mongoose');

// We store:
// - the actual fields the user submits (flexible, so it works for any dataset)
// - a "keyValue" -> normalized value of the chosen key field (e.g. email), used for fast duplicate lookup
// - a "recordHash" -> hash of the ENTIRE record, used as a fallback so we also catch
//   duplicate rows that don't share a key field (bonus-level accuracy)

const RecordSchema = new mongoose.Schema(
  {
    data: {
      type: mongoose.Schema.Types.Mixed, // the raw record fields (name, email, etc.)
      required: true,
    },
    keyField: {
      type: String, // which field name was used as the key (e.g. "email")
      default: null,
    },
    keyValue: {
      type: String, // normalized (lowercase, trimmed) value of that key field
      default: null,
      index: true,
    },
    recordHash: {
      type: String, // sha256 hash of the full normalized record
      required: true,
      index: true,
    },
    source: {
      type: String, // "form" or "csv"
      default: 'form',
    },
  },
  { timestamps: true }
);

// Compound-ish safety: keyValue should be unique when present
RecordSchema.index({ keyValue: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Record', RecordSchema);
