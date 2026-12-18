import { InMemoryContainer } from './in-memory-cosmos';

const links_spec = {
  query: 'SELECT * FROM c WHERE c.userPhone = @phone ORDER BY c.createdAt DESC',
  parameters: [{ name: '@phone', value: '+10000000001' }],
};

describe('InMemoryContainer', () => {
  it('assigns ids and ETags on write', async () => {
    const container = new InMemoryContainer('/userPhone');

    const created = await container.items.create({ userPhone: '+1', title: 'First' } as never);
    const upserted = await container.items.upsert({
      id: 'known',
      userPhone: '+1',
      title: 'Second',
    } as never);

    expect(created.resource.id).toEqual(expect.any(String));
    expect(created.resource._etag).toEqual(expect.any(String));
    expect(upserted.resource).toMatchObject({ id: 'known', title: 'Second' });
    expect(container.count('+1')).toBe(2);
    expect(container.count()).toBe(2);
  });

  it('rejects a duplicate id inside one partition', async () => {
    const container = new InMemoryContainer('/userPhone');
    await container.items.create({ id: 'duplicate', userPhone: '+1' } as never);

    await expect(
      container.items.create({ id: 'duplicate', userPhone: '+1' } as never)
    ).rejects.toMatchObject({ code: 409 });
  });

  it('only returns documents from the requested partition', async () => {
    const container = new InMemoryContainer('/userPhone');
    await container.items.create({ id: 'a', userPhone: '+10000000001', title: 'A' } as never);
    await container.items.create({ id: 'b', userPhone: '+10000000002', title: 'B' } as never);

    const owner = await container.items
      .query<{ id: string }>(links_spec, { partitionKey: '+10000000001' })
      .fetchAll();
    const wrong = await container.items
      .query<{ id: string }>(links_spec, { partitionKey: '+19999999999' })
      .fetchAll();
    const other_owner = await container.items
      .query<{ id: string }>({
        query: 'SELECT * FROM c WHERE c.userPhone = @phone',
        parameters: [{ name: '@phone', value: '+10000000002' }],
      })
      .fetchAll();

    expect(owner.resources.map(({ id }) => id)).toEqual(['a']);
    expect(wrong.resources).toEqual([]);
    expect(other_owner.resources.map(({ id }) => id)).toEqual(['b']);
  });

  it('pages newest first and reports the next continuation token', async () => {
    const container = new InMemoryContainer('/userPhone');
    await container.items.create({
      id: 'old',
      userPhone: '+10000000001',
      createdAt: '2024-01-01T00:00:00.000Z',
    } as never);
    await container.items.create({
      id: 'new',
      userPhone: '+10000000001',
      createdAt: '2024-02-01T00:00:00.000Z',
    } as never);

    const first = await container.items
      .query<{ id: string }>(links_spec, { partitionKey: '+10000000001', maxItemCount: 1 })
      .fetchNext();

    expect(first.resources.map(({ id }) => id)).toEqual(['new']);
    expect(first.continuationToken).toEqual(expect.any(String));

    const second = await container.items
      .query<{ id: string }>(links_spec, {
        partitionKey: '+10000000001',
        maxItemCount: 1,
        continuationToken: first.continuationToken,
      })
      .fetchNext();

    expect(second.resources.map(({ id }) => id)).toEqual(['old']);
    expect(second.continuationToken).toBeUndefined();
  });

  it('supports projections, literals, quoted strings and numeric comparisons', async () => {
    const container = new InMemoryContainer('/userPhone');
    await container.items.create({
      id: 'a',
      userPhone: '+1',
      read: false,
      tag: 'news',
      score: 5,
    } as never);

    const projected = await container.items
      .query({ query: 'SELECT c.id FROM c WHERE c.read = false' }, { partitionKey: '+1' })
      .fetchAll();
    const quoted = await container.items
      .query({ query: "SELECT * FROM c WHERE c.tag = 'news'" }, { partitionKey: '+1' })
      .fetchAll();
    const numeric = await container.items
      .query({ query: 'SELECT * FROM c WHERE c.score > 3' }, { partitionKey: '+1' })
      .fetchAll();
    const all = await container.items
      .query({ query: 'SELECT * FROM c' }, { partitionKey: '+1' })
      .fetchAll();
    const below = await container.items
      .query({ query: 'SELECT * FROM c WHERE c.score < 9' }, { partitionKey: '+1' })
      .fetchAll();
    const at_least = await container.items
      .query({ query: 'SELECT * FROM c WHERE c.score >= 5' }, { partitionKey: '+1' })
      .fetchAll();
    const at_most = await container.items
      .query({ query: 'SELECT * FROM c WHERE c.score <= 5' }, { partitionKey: '+1' })
      .fetchAll();
    const by_title = await container.items
      .query({ query: "SELECT * FROM c WHERE c.tag > 'a'" }, { partitionKey: '+1' })
      .fetchAll();

    expect(projected.resources).toEqual([{ id: 'a' }]);
    expect(quoted.resources).toHaveLength(1);
    expect(numeric.resources).toHaveLength(1);
    expect(all.resources).toHaveLength(1);
    expect(below.resources).toHaveLength(1);
    expect(at_least.resources).toHaveLength(1);
    expect(at_most.resources).toHaveLength(1);
    expect(by_title.resources).toHaveLength(1);
  });

  it('rejects query syntax it does not implement', () => {
    const container = new InMemoryContainer('/userPhone');

    expect(() =>
      container.items.query({ query: 'SELECT * FROM c WHERE CONTAINS(c.title, @title)' })
    ).toThrow('Unsupported Cosmos query condition');
    expect(() =>
      container.items.query({ query: 'SELECT * FROM c WHERE c.title = c.other' })
    ).toThrow('Unsupported Cosmos query operand');
  });

  it('enforces IfMatch on replace and reports missing documents', async () => {
    const container = new InMemoryContainer('/userPhone');
    const { resource } = await container.items.create({
      id: 'a',
      userPhone: '+1',
      title: 'Old',
    } as never);

    await expect(
      container.item('a', '+1').replace({ id: 'a', userPhone: '+1', title: 'New' } as never, {
        accessCondition: { type: 'IfMatch', condition: '"stale"' },
      })
    ).rejects.toMatchObject({ code: 412 });

    const replaced = await container
      .item('a', '+1')
      .replace({ id: 'a', userPhone: '+1', title: 'New' } as never, {
        accessCondition: { type: 'IfMatch', condition: resource._etag },
      });

    expect(replaced.resource.title).toBe('New');
    await expect(
      container.item('missing', '+1').replace({ id: 'missing' } as never)
    ).rejects.toMatchObject({ code: 404 });
    await expect(container.item('missing', '+1').delete()).rejects.toMatchObject({ code: 404 });
  });

  it('touch() invalidates the ETag a reader already holds', async () => {
    const container = new InMemoryContainer('/userPhone');
    const { resource } = await container.items.create({
      id: 'a',
      userPhone: '+1',
    } as never);

    container.touch('a', '+1');
    container.touch('missing', '+1');

    const { resource: current } = await container.item('a', '+1').read();
    expect(current?._etag).not.toBe(resource._etag);
  });

  it('reads, deletes and resets documents', async () => {
    const container = new InMemoryContainer('/userPhone');
    await container.items.create({ id: 'a', userPhone: '+1' } as never);

    expect(container.get('a', '+1')).toMatchObject({ id: 'a' });
    expect(container.get('a', '+2')).toBeUndefined();

    await container.item('a', '+1').delete();
    expect(container.get('a', '+1')).toBeUndefined();
    expect(container.item('a', '+1').read).toBeDefined();

    container.reset();
    expect(container.count()).toBe(0);
  });
});
