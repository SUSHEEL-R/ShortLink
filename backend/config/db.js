const mongoose = require('mongoose');

/**
 * Connect to MongoDB using the configured connection string.
 * Never logs credentials or sensitive connection details.
 */
async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGO_URI || 'mongodb://localhost:27017/shortlink';

  mongoose.set('strictQuery', true);

  const conn = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 5000
  });

  const host = conn.connection.host || 'unknown-host';
  const dbName = conn.connection.name || 'shortlink';
  console.log(`MongoDB connected: ${host}/${dbName}`);

  return conn;
}

/**
 * Return human-readable MongoDB connection state.
 */
function getDbStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };
  return states[mongoose.connection.readyState] || 'unknown';
}

module.exports = { connectDB, getDbStatus };
