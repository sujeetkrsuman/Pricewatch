import mongoose from 'mongoose';
import { config } from './config.js';

let isConnected = false;
let connectionError = null;
let memoryServer = null;
let usingInMemory = false;

export function isUsingInMemoryDb() {
  return usingInMemory;
}

export async function connectDatabase() {
  let targetUri = config.mongoUri;
  const shouldUseMemory =
    config.useInMemoryDb ||
    !targetUri ||
    targetUri.includes('<username>');

  if (shouldUseMemory) {
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create({
        instance: { dbName: 'pricewatch', launchTimeout: 30000 },
      });
      targetUri = memoryServer.getUri();
      usingInMemory = true;
      console.log('⚡ Starting in-memory MongoDB instance (mongodb-memory-server)');
    } catch (err) {
      connectionError = err;
      console.error('❌ Failed to start in-memory MongoDB:', err.message);
      return false;
    }
  }

  try {
    await mongoose.connect(targetUri, {
      serverSelectionTimeoutMS: 5000,
    });
    isConnected = true;
    connectionError = null;
    console.log(
      usingInMemory
        ? '✅ In-memory MongoDB connected successfully'
        : '✅ MongoDB connected successfully'
    );
    return true;
  } catch (err) {
    isConnected = false;
    connectionError = err;
    console.error('❌ MongoDB connection failed:', err.message);
    console.error('   The application will start but database operations will fail.');
    console.error('   Check your MONGODB_URI in .env');
    return false;
  }
}

export async function stopDatabase() {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (memoryServer) {
      await memoryServer.stop();
      memoryServer = null;
      usingInMemory = false;
    }
  } catch (err) {
    console.error('Error stopping database:', err.message);
  }
}

export function getDatabaseStatus() {
  return {
    connected: isConnected && mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
    // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
    readyStateLabel: ['disconnected', 'connected', 'connecting', 'disconnecting'][
      mongoose.connection.readyState
    ] || 'unknown',
    error: connectionError ? connectionError.message : null,
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
  };
}

mongoose.connection.on('disconnected', () => {
  isConnected = false;
  console.warn('⚠️  MongoDB disconnected');
});

mongoose.connection.on('reconnected', () => {
  isConnected = true;
  console.log('✅ MongoDB reconnected');
});
