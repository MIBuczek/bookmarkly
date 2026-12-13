import { ThemedText } from '@/components/ui/ThemedText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Button } from '@/components/button/Button';
import { BottomSheet } from '@/components/bottom-sheet/BottomSheet';
import { ModalBackDrop } from '@/components/modal/ModalBackDrop';
import {
  APP_ROUTES,
  SETTING_CONTENT_OPTIONS,
  SETTINGS_CONTENT_SIZE,
  TSettingsContent,
  TSettingsContentSize,
  TSettingsOptions,
} from '@bookmarkly/shared/utils';
import { storeActions, useAppDispatch, useAppSelector } from '@bookmarkly/data-access';
import { FontAwesome } from '@expo/vector-icons';
import { AvatarSvg } from '@/components/svg/AvatarIcon';
import { Appearance, Avatars, Language, Notification, Storage } from '@/components/bottom-sheet/SettingsBottomSheet';
import { AVATARS_OPTIONS } from '@/constants/avatars';
import { Options } from '@dicebear/core';
import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';
import { ActionButton } from '@/components/button/ActionButton';

export default function SettingScreen() {
  const { t } = useTranslation();

  const [logOutModalVisible, setLogoutModalVisible] = useState<boolean>(false);
  const [settingOption, setSettingOption] = useState<TSettingsOptions>('none');
  const [showBottomSheet, setShowBottomSheet] = useState<boolean>(false);
  const [avatar, setAvatar] = useState<Options | null>(null);

  const dispatch = useAppDispatch();
  const { user } = useAppSelector(({ user }) => user);

  const settingsButtons: TSettingsOptions[] = useMemo(() => SETTING_CONTENT_OPTIONS, []);

  const initialAvatarState = () => {
    const _avatar =
      AVATARS_OPTIONS.find((av) => {
        return av.seed === user?.settings.avatar;
      }) || AVATARS_OPTIONS[0];
    if (_avatar) setAvatar(_avatar);
  };

  useEffect(initialAvatarState, []);

  const updateAvatar = (_avatar: Options) => {
    setAvatar(_avatar);
  };

  const handleCloseSettingOption = () => {
    setSettingOption('none');
    setShowBottomSheet(false);
  };

  const settingsContent = useMemo(
    (): TSettingsContent => ({
      avatar: <Avatars avatar={avatar} updateAvatar={updateAvatar} handleClose={handleCloseSettingOption} />,
      notification: <Notification handleClose={handleCloseSettingOption} />,
      appearance: <Appearance handleClose={handleCloseSettingOption} />,
      language: <Language handleClose={handleCloseSettingOption} />,
      storage: <Storage handleClose={handleCloseSettingOption} />,
      none: null,
    }),
    [avatar],
  );

  const settingContentSize = useMemo((): TSettingsContentSize => SETTINGS_CONTENT_SIZE, []);

  const logOut = useCallback(() => {
    router.navigate(APP_ROUTES.SIGN_IN);
    dispatch(storeActions.user.logout());
    setLogoutModalVisible(false);
  }, [router, dispatch]);

  return (
    <ScreenContainer withBottomTabs>
      <View className="flex h-[30%] w-full items-center justify-start gap-4">
        <ThemedText type={'title'} className={'pb-6'} size={'lg'}>
          {t('settings')}
        </ThemedText>
        <View className="relative size-28 rounded-3xl border border-primary-500">
          <AvatarSvg options={avatar || AVATARS_OPTIONS[0]} size={100} />
          <TouchableOpacity
            className="absolute -bottom-4 right-[50%] z-10 flex size-8 translate-x-1/2 items-center justify-center rounded-full bg-primary-500"
            onPress={() => {
              setSettingOption('avatar');
              setShowBottomSheet(true);
            }}
          >
            <FontAwesome name="pencil" size={16} color={'white'} />
          </TouchableOpacity>
        </View>
        <View className="flex items-center">
          <ThemedText type="title" size="md">
            {user?.name}
          </ThemedText>
          <ThemedText size={'sm'}>{user?.email}</ThemedText>
        </View>
      </View>
      <View className={'mt-10 flex-1 justify-start'}>
        <View className="flex w-full">
          {settingsButtons.map((option, index) => (
            <TouchableOpacity
              key={`${option}_${index}`}
              className={'flex-row items-center justify-between gap-1 border-t border-t-dark-200 px-4 py-6'}
              onPress={() => {
                setSettingOption(option);
                setShowBottomSheet(true);
              }}
            >
              <ThemedText className={'px-1 capitalize'} size={'sm'}>
                {option}
              </ThemedText>
              <IconSymbol name={'chevron.right'} color={'gray'} size={16} />
            </TouchableOpacity>
          ))}
        </View>
        <View className={'mt-auto w-full'}>
          <ActionButton
            title={t('logout')}
            buttonClassName={'p-2'}
            containerClassName={'mb-0'}
            onPress={() => {
              setLogoutModalVisible(true);
            }}
          />
        </View>
      </View>
      <BottomSheet
        visible={showBottomSheet}
        onRequestClose={() => {
          setSettingOption('none');
          setShowBottomSheet(false);
        }}
        title={settingOption}
        height={settingContentSize[settingOption]}
      >
        {settingsContent[settingOption]}
      </BottomSheet>
      <ModalBackDrop
        visible={logOutModalVisible}
        onRequestClose={() => {
          setLogoutModalVisible(false);
        }}
      >
        <View className={'flex items-center justify-center gap-2 px-4'}>
          <ThemedText type="title" size={'lg'}>
            {t('logout')}
          </ThemedText>
          <ThemedText size={'sm'}>{t('are_you_sure_you_want_to_log_out')}</ThemedText>
          <View className={'mt-4 flex-row items-center justify-center gap-2'}>
            <Button
              buttonClassName={'flex-1 py-2'}
              type={'secondary'}
              title={t('cancel')}
              onPress={() => {
                setLogoutModalVisible(false);
              }}
            />
            <Button buttonClassName={'flex-1 py-2'} type={'primary'} title={t('logout')} onPress={logOut} />
          </View>
        </View>
      </ModalBackDrop>
    </ScreenContainer>
  );
}
