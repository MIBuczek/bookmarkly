import { registrationSchema, TRegistrationForm } from './SignUp';

const validRegistration: TRegistrationForm = {
  name: 'Jane Doe',
  email: 'jane@example.com',
  country: { code: 'PL', name: 'Poland' },
  phone: '123456789',
  terms: true,
};

const errorsFor = async (payload: unknown) => {
  try {
    await registrationSchema.validate(payload, { abortEarly: false });
    return [];
  } catch (error) {
    return (error as { errors: string[] }).errors;
  }
};

describe('registrationSchema', () => {
  it('accepts a valid registration payload', async () => {
    await expect(registrationSchema.validate(validRegistration)).resolves.toMatchObject(validRegistration);
  });

  it('requires name, email, country, phone, and terms', async () => {
    const errors = await errorsFor({});

    expect(errors).toEqual(
      expect.arrayContaining(['name_required', 'email_required', 'phone_number_required', 'terms_required']),
    );
    expect(errors.join(' ')).toContain('country');
  });

  it('enforces the name length bounds', async () => {
    await expect(errorsFor({ ...validRegistration, name: 'J' })).resolves.toContain('name_min_length');
    await expect(errorsFor({ ...validRegistration, name: 'J'.repeat(51) })).resolves.toContain('name_max_length');
  });

  it('rejects malformed email addresses', async () => {
    await expect(errorsFor({ ...validRegistration, email: 'not-an-email' })).resolves.toContain('invalid_email');
  });

  it('requires a 9–15 digit phone number', async () => {
    await expect(errorsFor({ ...validRegistration, phone: '12345678' })).resolves.toContain('phone_number_digits');
    await expect(errorsFor({ ...validRegistration, phone: '1234567890123456' })).resolves.toContain(
      'phone_number_digits',
    );
    await expect(errorsFor({ ...validRegistration, phone: '12345abc9' })).resolves.toContain('phone_number_digits');
  });

  it('requires the terms checkbox to be checked', async () => {
    await expect(errorsFor({ ...validRegistration, terms: false })).resolves.toContain('terms_required');
    await expect(errorsFor({ ...validRegistration, terms: undefined })).resolves.toContain('terms_required');
  });

  it('requires country code and name', async () => {
    const errors = await errorsFor({ ...validRegistration, country: {} });

    expect(errors.join(' ')).toContain('country.code');
    expect(errors.join(' ')).toContain('country.name');
  });
});
