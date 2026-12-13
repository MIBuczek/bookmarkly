import React, { memo, useCallback, useState } from 'react';
import { Pressable, TouchableOpacity, View } from 'react-native';
import { ThemedText } from '@/components/ui/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { baseColors } from '@assets/theme/base-theme';
import { router } from 'expo-router';
import { storeActions, useAppDispatch } from '@bookmarkly/data-access';
import { Tags } from '@/components/Tags';
import { FadeInView } from '@/components/ui/FadeInView';
import { ModalBackDrop } from '@/components/modal/ModalBackDrop';
import { DeleteItemModal } from '@/components/modal/DeleteItemModal';
import { TLink } from '@bookmarkly/shared/types';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import ActionLinkItemBottomSheet from '@/components/bottom-sheet/ActionLinkItemBottomSheet';

interface LinkItemProps {
  link: TLink;
}

const LinkItem = memo(({ link }: Readonly<LinkItemProps>) => {
  const dispatch = useAppDispatch();
  const [showActions, setShowActions] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);

  const handleDetailsPress = useCallback(() => {
    router.push({ pathname: APP_ROUTES.DETAILS, params: { id: link.id } });
  }, [link.id]);

  const handleActionBottomSheet = useCallback(() => {
    setShowActions(!showActions);
  }, [showActions]);

  const handleDeleteModalConfirmation = useCallback(() => {
    setShowActions(false);
    setShowDeleteModal(!showDeleteModal);
  }, [showDeleteModal]);

  const handleDeletePress = useCallback(() => {
    dispatch(storeActions.links.deleteLink({ id: link.id }));
  }, [link.id]);

  return (
    <>
      <FadeInView isActive={true} className="h-fit">
        <View className={'flex-row gap-2 border-b border-b-dark-200 px-2 py-4'}>
          <Pressable className={'flex w-5/6'} onPress={handleActionBottomSheet}>
            <ThemedText size={'md'} type={'title'} className={'text-primary-700'}>
              {link.title}
            </ThemedText>
            <ThemedText size={'sm'}>{link.description}</ThemedText>
            <Tags containerClassName={'py-0 pt-3'} tags={link.tags.slice(0, 3)} />
          </Pressable>
          <TouchableOpacity
            className={'my-auto flex h-20 w-1/6 items-center justify-center rounded-xl'}
            onPress={handleDetailsPress}
          >
            <IconSymbol name={'chevron.right'} color={baseColors.colors.primary['500']} size={16} />
          </TouchableOpacity>
        </View>
        <ActionLinkItemBottomSheet
          link={link}
          showActions={showActions}
          handleActionBottomSheet={handleActionBottomSheet}
          handleDeleteModalConfirmation={handleDeleteModalConfirmation}
        />
      </FadeInView>
      <ModalBackDrop visible={showDeleteModal} onRequestClose={handleDeleteModalConfirmation}>
        <DeleteItemModal handleConfirmAction={handleDeletePress} handleCancelAction={handleDeleteModalConfirmation} />
      </ModalBackDrop>
    </>
  );
});

LinkItem.displayName = 'LinkItem';

export default LinkItem;
