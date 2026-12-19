const mockState = {
  client: {} as any,
};

jest.mock('@azure/cosmos', () => ({
  CosmosClient: jest.fn(() => mockState.client),
}));

const originalEnv = { ...process.env };

const validEnv = {
  COSMOS_ENDPOINT: 'https://dummy.documents.azure.com:443/',
  COSMOS_KEY: 'dGVzdC1rZXk=',
  COSMOS_DATABASE: 'bookmarkly-test-db',
};

function loadCosmoModule() {
  let cosmo: typeof import('../cosmo');

  jest.isolateModules(() => {
    cosmo = jest.requireActual('../cosmo') as typeof import('../cosmo');
  });

  return cosmo!;
}

function mockCosmosClient() {
  const containers = {
    createIfNotExists: jest.fn().mockResolvedValue({}),
  };
  const database = {
    containers,
    container: jest.fn((id: string) => ({ id })),
  };
  const databases = {
    createIfNotExists: jest.fn().mockResolvedValue({ database }),
  };
  const databaseFactory = jest.fn(() => database);

  mockState.client = {
    database: databaseFactory,
    databases,
  };

  return { containers, database, databases, databaseFactory };
}

describe('Cosmos configuration', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env = { ...originalEnv, ...validEnv };
    mockState.client = {};
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('throws when COSMOS_ENDPOINT is missing', () => {
    delete process.env.COSMOS_ENDPOINT;

    expect(() => loadCosmoModule()).toThrow(
      'COSMOS_ENDPOINT and COSMOS_KEY must be defined in environment variables'
    );
  });

  it('throws when COSMOS_KEY is missing', () => {
    delete process.env.COSMOS_KEY;

    expect(() => loadCosmoModule()).toThrow(
      'COSMOS_ENDPOINT and COSMOS_KEY must be defined in environment variables'
    );
  });

  it('uses the default database id when COSMOS_DATABASE is missing', () => {
    delete process.env.COSMOS_DATABASE;
    const { databaseFactory } = mockCosmosClient();

    loadCosmoModule();

    expect(databaseFactory).toHaveBeenCalledWith('bookmarkly-db');
  });

  it('creates the database and all three containers', async () => {
    const { containers, databases } = mockCosmosClient();
    const cosmo = loadCosmoModule();

    await cosmo.createDatabaseAndContainer();

    expect(databases.createIfNotExists).toHaveBeenCalledWith({
      id: 'bookmarkly-test-db',
    });
    expect(containers.createIfNotExists).toHaveBeenNthCalledWith(1, {
      id: 'users',
      partitionKey: { paths: ['/phone'] },
    });
    expect(containers.createIfNotExists).toHaveBeenNthCalledWith(2, {
      id: 'otps',
      partitionKey: { paths: ['/phone'] },
    });
    expect(containers.createIfNotExists).toHaveBeenNthCalledWith(3, {
      id: 'links',
      partitionKey: { paths: ['/userPhone'] },
    });
  });

  it('wraps initialization failures in a stable error', async () => {
    const { databases } = mockCosmosClient();
    databases.createIfNotExists.mockRejectedValue(new Error('Cosmos unavailable'));
    const cosmo = loadCosmoModule();

    await expect(cosmo.createDatabaseAndContainer()).rejects.toThrow(
      'Failed to initialize Cosmos DB'
    );
  });
});
