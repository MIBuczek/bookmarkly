import { CosmosClient } from '@azure/cosmos';
import dotenv from 'dotenv';
import debug from 'debug';

dotenv.config();
const log = debug('app:cosmo');

const endpoint = process.env.COSMOS_ENDPOINT || '';
const key = process.env.COSMOS_KEY || '';
const databaseId = process.env.COSMOS_DATABASE || 'bookmarkly-db';

if (!endpoint || !key) {
  log('Cosmos DB credentials missing in .env file');
  throw new Error('COSMOS_ENDPOINT and COSMOS_KEY must be defined in environment variables');
}

const cosmosClient = new CosmosClient({ endpoint, key });
const database = cosmosClient.database(databaseId);
export const usersContainer = database.container('users');
export const otpContainer = database.container('otps');
export const linksContainer = database.container('links');

/**
 * Releases the Cosmos client and its connection pool.
 *
 * Called during shutdown so the process can exit without waiting for idle sockets.
 */
export async function closeDatabase(): Promise<void> {
  await cosmosClient.dispose();
}

/**
 * Creates a database and two containers in a Cosmos DB account if they do not already exist.
 *
 * The method attempts to verify or create the specified database and two containers:
 * - A container named 'users' with a partition key on the `/phone` field.
 * - A container named 'otps' with a partition key on the `/phone` field.
 *
 * If the resources already exist, they will be reused. Any errors during the process will be logged to the console.
 *
 * @return {Promise<void>} A promise that resolves when the database and containers are successfully verified or created, or rejects if an error occurs.
 */
export async function createDatabaseAndContainer(): Promise<void> {
  try {
    const { database: db } = await cosmosClient.databases.createIfNotExists({
      id: databaseId,
    });
    log(`Database ${databaseId} verified.`);

    await db.containers.createIfNotExists({
      id: 'users',
      partitionKey: { paths: ['/phone'] },
    });

    await db.containers.createIfNotExists({
      id: 'otps',
      partitionKey: { paths: ['/phone'] },
    });

    await db.containers.createIfNotExists({
      id: 'links',
      partitionKey: { paths: ['/userPhone'] },
    });

    log("Containers 'users' , 'otps' or 'links' verified.");
  } catch (error) {
    log('Failed to initialize Cosmos DB:', error);
    throw new Error('Failed to initialize Cosmos DB');
  }
}
