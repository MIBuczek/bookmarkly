import { useCallback } from 'react';
import linkServices from '@/services/link.services';
import { storeActions, useAppDispatch, useAppSelector } from '@/store';
import { useToast } from 'react-native-toast-notifications';
import { router } from 'expo-router';
import { APP_ROUTES } from '@bookmarkly/shared/utils';

export const useLoadLinks = () => {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const isLoggedIn = useAppSelector((state) => state.user.isLoggedIn);

  const loadLinks = useCallback(async () => {
    if (!isLoggedIn) {
      router.replace(APP_ROUTES.SIGN_IN);
      return;
    }

    try {
      const { links, count } = await linkServices.getAllLink();
      dispatch(storeActions.links.setLinks({ links, count }));
    } catch (error) {
      console.error('[fetchLinks]:', error);
      toast.show('[Error] : Could not load your links', { type: 'error' });
    }
  }, [dispatch, isLoggedIn, toast]);

  return { loadLinks };
};
