const mongoose = require('mongoose');

const urlSchema = new mongoose.Schema(
  {
    originalUrl: {
      type: String,
      required: [true, 'Original URL is required'],
      trim: true
    },
    shortCode: {
      type: String,
      required: [true, 'Short code is required'],
      unique: true,
      trim: true,
      index: true
    },
    shortUrl: {
      type: String,
      required: [true, 'Short URL is required'],
      trim: true
    },
    clicks: {
      type: Number,
      default: 0,
      min: 0
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    lastAccessedAt: {
      type: Date,
      default: null
    }
  },
  {
    versionKey: false
  }
);

module.exports = mongoose.model('Url', urlSchema);
