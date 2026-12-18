const appJson = require('./app.json');

const isProductionBuild =
  process.env.EAS_BUILD_PROFILE === 'production' || process.env.NODE_ENV === 'production';
const allowCleartextTraffic = !isProductionBuild;

const googleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim() || './google-services.json';

const googleIosUrlScheme =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.trim() ||
  'com.googleusercontent.apps.placeholder';

const plugins = [
  ...(appJson.expo.plugins || []).map((plugin) => {
    if (plugin === '@react-native-google-signin/google-signin') {
      return [
        '@react-native-google-signin/google-signin',
        {
          iosUrlScheme: googleIosUrlScheme,
        },
      ];
    }
    if (Array.isArray(plugin) && plugin[0] === 'expo-build-properties') {
      const [, pluginConfig = {}] = plugin;
      return [
        'expo-build-properties',
        {
          ...pluginConfig,
          android: {
            ...pluginConfig.android,
            usesCleartextTraffic: allowCleartextTraffic,
          },
        },
      ];
    }
    return plugin;
  }),
  './plugins/withAndroidTextBoundsFix',
];

module.exports = {
  expo: {
    ...appJson.expo,
    android: {
      ...appJson.expo.android,
      googleServicesFile,
      usesCleartextTraffic: allowCleartextTraffic,
    },
    ios: {
      ...appJson.expo.ios,
      bundleIdentifier: 'com.jbdev23.easycare',
    },
    plugins,
  },
};
