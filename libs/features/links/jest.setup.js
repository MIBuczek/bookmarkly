require('react-native-gesture-handler/jestSetup');

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

jest.mock('@dicebear/core', () => ({
  createAvatar: jest.fn(() => ({ toDataUri: () => 'data:image/svg+xml;utf8,<svg />' })),
}));

jest.mock('@dicebear/collection', () => ({ lorelei: {} }));

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Icon = (props) => React.createElement(View, { ...props, testID: props.testID ?? 'vector-icon' });
  return {
    AntDesign: Icon,
    Entypo: Icon,
    Feather: Icon,
    FontAwesome: Icon,
    MaterialIcons: Icon,
    Octicons: Icon,
  };
});

jest.mock('@expo/vector-icons/MaterialIcons', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props) => React.createElement(View, { ...props, testID: props.testID ?? 'material-icon' }),
  };
});

jest.mock('expo-symbols', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SymbolView: (props) => React.createElement(View, { ...props, testID: props.testID ?? 'symbol-view' }),
  };
});

jest.mock('expo-blur', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    BlurView: (props) => React.createElement(View, { ...props, testID: props.testID ?? 'blur-view' }),
  };
});

jest.mock('react-native-country-flag', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props) => React.createElement(View, { ...props, testID: props.testID ?? 'country-flag' }),
  };
});

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  const component = (name) => (props) =>
    React.createElement(View, { ...props, testID: props.testID ?? name }, props.children);

  return {
    __esModule: true,
    default: component('Svg'),
    Svg: component('Svg'),
    SvgUri: component('SvgUri'),
    Circle: component('Circle'),
    Path: component('Path'),
    Polygon: component('Polygon'),
    Ellipse: component('Ellipse'),
    G: component('G'),
    Rect: component('Rect'),
    Defs: component('Defs'),
    LinearGradient: component('LinearGradient'),
    Stop: component('Stop'),
    Mask: component('Mask'),
    Filter: component('Filter'),
    FeBlend: component('FeBlend'),
    FeColorMatrix: component('FeColorMatrix'),
    FeComposite: component('FeComposite'),
    FeFlood: component('FeFlood'),
    FeGaussianBlur: component('FeGaussianBlur'),
    FeOffset: component('FeOffset'),
  };
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: (props) => React.createElement(View, { ...props, testID: props.testID ?? 'safe-area-view' }),
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 10, left: 0 }),
  };
});

jest.mock('expo-router', () => {
  const React = require('react');
  const { Pressable } = require('react-native');
  return {
    Link: ({ children, onPress, ...props }) => React.createElement(Pressable, { ...props, onPress }, children),
  };
});

jest.mock('expo-router/build/react-navigation/elements', () => {
  const React = require('react');
  const { Pressable } = require('react-native');
  return {
    PlatformPressable: (props) => React.createElement(Pressable, props, props.children),
  };
});

jest.mock('expo-router/build/react-navigation/bottom-tabs', () => ({
  useBottomTabBarHeight: () => 100,
}));

jest.mock('react-native-mmkv', () => {
  const store = new Map();
  return {
    MMKV: class {
      get size() {
        return store.size;
      }

      set(key, value) {
        store.set(key, value);
      }

      getString(key) {
        return store.get(key);
      }

      delete(key) {
        store.delete(key);
      }

      clearAll() {
        store.clear();
      }

      getAllKeys() {
        return Array.from(store.keys());
      }
    },
  };
});

jest.mock('redux-persist', () => {
  const actual = jest.requireActual('redux-persist');
  return {
    ...actual,
    persistStore: jest.fn(() => ({
      pause: jest.fn(),
      flush: jest.fn().mockResolvedValue([]),
      purge: jest.fn().mockResolvedValue([]),
    })),
  };
});

const { persistor } = require('@bookmarkly/data-access');

afterAll(() => {
  persistor.pause();
});

jest.mock('expo-device', () => ({ isDevice: true }));

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', languageTag: 'en-US', regionCode: 'US' }],
}));

jest.mock('expo-notifications', () => ({
  PermissionStatus: {
    UNDETERMINED: 'undetermined',
    GRANTED: 'granted',
    DENIED: 'denied',
  },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { MAX: 5 },
}));

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

jest.mock('react-native-elements', () => {
  const React = require('react');
  const { Pressable, View } = require('react-native');

  return {
    CheckBox: ({ title, onPress, checked }) =>
      React.createElement(
        Pressable,
        { testID: 'terms-checkbox', onPress, accessibilityState: { checked } },
        React.createElement(View, null, title),
      ),
  };
});

jest.mock('react-native-elements/dist/helpers', () => ({ ScreenWidth: 375 }));

jest.mock('react-native-confirmation-code-field', () => {
  const React = require('react');
  const { TextInput } = require('react-native');

  return {
    CodeField: ({ value, onChangeText, renderCell }) =>
      React.createElement(
        React.Fragment,
        null,
        React.createElement(TextInput, {
          testID: 'code-field',
          value,
          onChangeText,
        }),
        ...Array.from({ length: 6 }, (_, index) =>
          renderCell({ index, symbol: value?.[index] ?? '', isFocused: index === (value?.length ?? 0) }),
        ),
      ),
    Cursor: () => null,
    useBlurOnFulfill: () => null,
    useClearByFocusCell: () => [{}, () => () => undefined],
  };
});

jest.mock('expo-clipboard', () => ({
  getStringAsync: jest.fn(),
  setStringAsync: jest.fn(),
}));
