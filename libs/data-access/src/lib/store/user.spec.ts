import type { Country } from 'country-telephone-data';
import type { TUser, TUserSettings } from '@bookmarkly/shared/types';
import { userSlice } from './user';

const settings: TUserSettings = {
  avatar: '',
  fontSize: 16,
  notification: 'granted' as TUserSettings['notification'],
  appearance: 'light',
  language: 'en',
};

const user: TUser = {
  id: 'user-1',
  phone: '+10000000000',
  tokenVersion: 1,
  email: 'user@example.com',
  name: 'User',
  settings,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

const country = { name: 'United States', dialCode: '1', iso2: 'us' } as Country;
const initialState = userSlice.getInitialState();

describe('userSlice', () => {
  it('sets the phone', () => {
    const state = userSlice.reducer(initialState, userSlice.actions.setPhone({ phone: '+10000000000' }));

    expect(state.phone).toBe('+10000000000');
  });

  it('sets the phone code', () => {
    const state = userSlice.reducer(initialState, userSlice.actions.setPhoneCode({ phoneCode: country }));

    expect(state.phoneCode).toEqual(country);
  });

  it('sets the user and marks the session logged in', () => {
    const state = userSlice.reducer(initialState, userSlice.actions.setUser({ user }));

    expect(state.user).toEqual(user);
    expect(state.phone).toBe(user.phone);
    expect(state.isLoggedIn).toBe(true);
    expect(state.lastLoggedIn).toEqual(expect.any(String));
  });

  it('sets the token', () => {
    const state = userSlice.reducer(initialState, userSlice.actions.setToken({ token: 'token' }));

    expect(state.token).toBe('token');
  });

  it('sets the onboarding and terms flags', () => {
    const onboarded = userSlice.reducer(initialState, userSlice.actions.setOnboarded({ onboarded: true }));
    const terms = userSlice.reducer(
      initialState,
      userSlice.actions.setTermsAndConditions({ termsAndConditions: true }),
    );

    expect(onboarded.onboarded).toBe(true);
    expect(terms.termsAndConditions).toBe(true);
  });

  it('merges user settings', () => {
    const withUser = userSlice.reducer(initialState, userSlice.actions.setUser({ user }));
    const state = userSlice.reducer(withUser, userSlice.actions.updateUserSettings({ ...settings, fontSize: 22 }));

    expect(state.user?.settings.fontSize).toBe(22);
    expect(state.user?.settings.language).toBe('en');
  });

  it('ignores settings updates without a user', () => {
    const state = userSlice.reducer(initialState, userSlice.actions.updateUserSettings({ ...settings, fontSize: 22 }));

    expect(state.user).toBeNull();
  });

  it('logs out to the initial state', () => {
    const withUser = userSlice.reducer(initialState, userSlice.actions.setUser({ user }));
    const state = userSlice.reducer(withUser, userSlice.actions.logout());

    expect(state).toEqual(initialState);
  });
});
