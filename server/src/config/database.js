import mongoose from 'mongoose';
import { config } from './config.js';

let isConnected = false;
let connectionError = null;
let memoryServer = null;
let usingInMemory = false;
let connectPromise = null;

export function isUsingInMemoryDb() {
  return usingInMemory;
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export async function connectDatabase() {
  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    return true;
  }
  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    let targetUri = config.mongoUri;
    const isServerless = Boolean(process.env.VERCEL);
    const shouldUseMemory =
      !isServerless &&
      (config.useInMemoryDb || !targetUri || targetUri.includes('<username>'));

    if (isServerless && (!targetUri || targetUri.includes('<username>'))) {
      connectionError = new Error('MONGODB_URI is required when running on Vercel.');
      console.error('❌ MONGODB_URI is not configured for Vercel deployment.');
      return false;
    }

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
        serverSelectionTimeoutMS: 8000,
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
  })().finally(() => {
    connectPromise = null;
  });

  return connectPromise;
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
